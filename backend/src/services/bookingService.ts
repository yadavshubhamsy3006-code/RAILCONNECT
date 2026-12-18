import crypto from 'node:crypto';
import type { PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { withTransaction } from '../config/database.js';
import { AppError } from '../utils/errors.js';

export interface PassengerInput {
  fullName: string;
  age: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  berthPreference?: string;
  idProofType?: 'AADHAAR' | 'PAN' | 'PASSPORT' | 'VOTER_ID' | 'DRIVING_LICENSE';
  idProofNumber?: string;
}

export interface CreateBookingInput {
  userId: number;
  scheduleId: number;
  sourceStationId: number;
  destinationStationId: number;
  coachClass: '1A' | '2A' | '3A' | 'SL' | 'CC' | 'EC';
  paymentMethod: 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET';
  preferredSeatIds?: number[];
  passengers: PassengerInput[];
}

function generatePnr(): string {
  const digits = crypto.randomInt(1000000000, 9999999999);
  return String(digits);
}

function generateTxnRef(): string {
  return `TXN-RC-${Date.now()}-${crypto.randomInt(1000, 9999)}`;
}

async function getSegmentStopOrders(
  conn: PoolConnection,
  routeId: number,
  sourceStationId: number,
  destinationStationId: number
): Promise<{ fromOrder: number; toOrder: number; distanceKm: number }> {
  const [stops] = await conn.query<
    (RowDataPacket & { station_id: number; stop_order: number; distance_from_origin_km: number })[]
  >(
    'SELECT station_id, stop_order, distance_from_origin_km FROM route_stops WHERE route_id = ? AND station_id IN (?, ?)',
    [routeId, sourceStationId, destinationStationId]
  );

  const src = stops.find((s) => s.station_id === sourceStationId);
  const dst = stops.find((s) => s.station_id === destinationStationId);
  if (!src || !dst || src.stop_order >= dst.stop_order) {
    throw new AppError('Invalid source and destination stations for the selected train route.', 400, 'INVALID_SEGMENT');
  }

  return {
    fromOrder: src.stop_order,
    toOrder: dst.stop_order,
    distanceKm: Math.max(10, Number(dst.distance_from_origin_km) - Number(src.distance_from_origin_km)),
  };
}

export async function createTransactionalBooking(input: CreateBookingInput) {
  return withTransaction(async (conn) => {
    // 1. Lock schedule row to serialize concurrent reservations on this train departure
    const [schedRows] = await conn.query<
      (RowDataPacket & {
        id: number;
        train_id: number;
        route_id: number;
        schedule_status: string;
        base_fare_per_km: number;
        train_number: string;
        train_name: string;
      })[]
    >(
      `SELECT sc.id, sc.train_id, sc.route_id, sc.schedule_status, t.base_fare_per_km, t.train_number, t.train_name
       FROM schedules sc
       INNER JOIN trains t ON t.id = sc.train_id
       WHERE sc.id = ?
       FOR UPDATE`,
      [input.scheduleId]
    );

    const schedule = schedRows[0];
    if (!schedule) {
      throw new AppError('Selected train schedule not found.', 404, 'SCHEDULE_NOT_FOUND');
    }
    if (schedule.schedule_status === 'CANCELLED' || schedule.schedule_status === 'COMPLETED') {
      throw new AppError(`Cannot book on a ${schedule.schedule_status} schedule.`, 400, 'SCHEDULE_UNAVAILABLE');
    }

    // 2. Validate segment stop order and calculate fare
    const { fromOrder, toOrder, distanceKm } = await getSegmentStopOrders(
      conn,
      schedule.route_id,
      input.sourceStationId,
      input.destinationStationId
    );

    const [coachClassRow] = await conn.query<(RowDataPacket & { fare_multiplier: number })[]>(
      `SELECT MAX(fare_multiplier) AS fare_multiplier
       FROM coaches
       WHERE train_id = ? AND coach_class = ?`,
      [schedule.train_id, input.coachClass]
    );
    if (!coachClassRow[0] || !coachClassRow[0].fare_multiplier) {
      throw new AppError(`Coach class ${input.coachClass} is not available on this train.`, 400, 'CLASS_UNAVAILABLE');
    }

    const perPassengerFare = Math.round(distanceKm * Number(schedule.base_fare_per_km) * Number(coachClassRow[0].fare_multiplier));
    const totalFare = perPassengerFare * input.passengers.length;

    // 3. Find and lock available seats for this exact segment (overlapping segment check)
    const [availableSeats] = await conn.query<
      (RowDataPacket & { seat_id: number; seat_number: number; berth_type: string; coach_code: string })[]
    >(
      `SELECT st.id AS seat_id, st.seat_number, st.berth_type, c.coach_code
       FROM seats st
       INNER JOIN coaches c ON c.id = st.coach_id
       WHERE c.train_id = ?
         AND c.coach_class = ?
         AND st.is_active = 1
         AND NOT EXISTS (
           SELECT 1
           FROM seat_allocations sa
           WHERE sa.schedule_id = ?
             AND sa.seat_id = st.id
             AND sa.allocation_status = 'ACTIVE'
             AND NOT (sa.to_stop_order <= ? OR sa.from_stop_order >= ?)
         )
       ORDER BY c.position_order ASC, st.seat_number ASC
       FOR UPDATE`,
      [schedule.train_id, input.coachClass, input.scheduleId, fromOrder, toOrder]
    );

    // Prioritize user-selected seats if they are indeed available
    const availableMap = new Map(availableSeats.map((s) => [s.seat_id, s]));
    const orderedSeats: typeof availableSeats = [];
    const usedIds = new Set<number>();

    if (input.preferredSeatIds && input.preferredSeatIds.length > 0) {
      for (const sid of input.preferredSeatIds) {
        const match = availableMap.get(sid);
        if (match && !usedIds.has(sid)) {
          orderedSeats.push(match);
          usedIds.add(sid);
        }
      }
    }
    for (const seat of availableSeats) {
      if (!usedIds.has(seat.seat_id)) {
        orderedSeats.push(seat);
      }
    }

    // Determine initial waitlist position if any passengers exceed available seats
    const [wlMaxRow] = await conn.query<(RowDataPacket & { max_pos: number | null })[]>(
      `SELECT MAX(waitlist_position) AS max_pos FROM waitlist WHERE schedule_id = ? AND coach_class = ?`,
      [input.scheduleId, input.coachClass]
    );
    let nextWlPos = Number(wlMaxRow[0]?.max_pos || 0) + 1;

    const pnr = generatePnr();
    const confirmedCount = Math.min(input.passengers.length, orderedSeats.length);
    const waitlistedCount = input.passengers.length - confirmedCount;
    const bookingStatus =
      waitlistedCount === 0 ? 'CONFIRMED' : confirmedCount === 0 ? 'WAITLISTED' : 'PARTIAL';

    const [bookingRes] = await conn.query<ResultSetHeader>(
      `INSERT INTO bookings (pnr, user_id, schedule_id, source_station_id, destination_station_id, coach_class, booking_status, payment_status, total_fare)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PAID', ?)`,
      [pnr, input.userId, input.scheduleId, input.sourceStationId, input.destinationStationId, input.coachClass, bookingStatus, totalFare]
    );
    const bookingId = bookingRes.insertId;

    const allocatedResults: Array<{
      passengerName: string;
      status: 'CONFIRMED' | 'WAITLISTED';
      coachCode: string | null;
      seatNumber: number | null;
      berthType: string | null;
      waitlistNumber: number | null;
      fare: number;
    }> = [];

    for (let i = 0; i < input.passengers.length; i++) {
      const p = input.passengers[i];
      const [pRes] = await conn.query<ResultSetHeader>(
        `INSERT INTO passengers (user_id, full_name, age, gender, id_proof_type, id_proof_number)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [input.userId, p.fullName, p.age, p.gender, p.idProofType ?? null, p.idProofNumber ?? null]
      );

      // Try matching berth preference first among remaining seats
      let assignedSeatIdx = -1;
      if (orderedSeats.length > 0) {
        if (p.berthPreference) {
          assignedSeatIdx = orderedSeats.findIndex((s) => s.berth_type === p.berthPreference);
        }
        if (assignedSeatIdx === -1) assignedSeatIdx = 0;
      }

      if (assignedSeatIdx !== -1) {
        const seat = orderedSeats.splice(assignedSeatIdx, 1)[0];
        const [bpRes] = await conn.query<ResultSetHeader>(
          `INSERT INTO booking_passengers (booking_id, passenger_id, passenger_name, age, gender, berth_preference, passenger_status, fare_amount)
           VALUES (?, ?, ?, ?, ?, ?, 'CONFIRMED', ?)`,
          [bookingId, pRes.insertId, p.fullName, p.age, p.gender, p.berthPreference ?? null, perPassengerFare]
        );
        await conn.query(
          `INSERT INTO seat_allocations (schedule_id, seat_id, booking_id, booking_passenger_id, from_stop_order, to_stop_order, allocation_status)
           VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
          [input.scheduleId, seat.seat_id, bookingId, bpRes.insertId, fromOrder, toOrder]
        );
        allocatedResults.push({
          passengerName: p.fullName,
          status: 'CONFIRMED',
          coachCode: seat.coach_code,
          seatNumber: seat.seat_number,
          berthType: seat.berth_type,
          waitlistNumber: null,
          fare: perPassengerFare,
        });
      } else {
        const wlPos = nextWlPos++;
        const [bpRes] = await conn.query<ResultSetHeader>(
          `INSERT INTO booking_passengers (booking_id, passenger_id, passenger_name, age, gender, berth_preference, passenger_status, fare_amount, waitlist_number)
           VALUES (?, ?, ?, ?, ?, ?, 'WAITLISTED', ?, ?)`,
          [bookingId, pRes.insertId, p.fullName, p.age, p.gender, p.berthPreference ?? null, perPassengerFare, wlPos]
        );
        await conn.query(
          `INSERT INTO waitlist (schedule_id, booking_id, booking_passenger_id, coach_class, waitlist_position, status)
           VALUES (?, ?, ?, ?, ?, 'WAITING')`,
          [input.scheduleId, bookingId, bpRes.insertId, input.coachClass, wlPos]
        );
        allocatedResults.push({
          passengerName: p.fullName,
          status: 'WAITLISTED',
          coachCode: null,
          seatNumber: null,
          berthType: null,
          waitlistNumber: wlPos,
          fare: perPassengerFare,
        });
      }
    }

    const txnRef = generateTxnRef();
    await conn.query(
      `INSERT INTO payments (booking_id, transaction_ref, amount, payment_method, payment_status, paid_at)
       VALUES (?, ?, ?, ?, 'SUCCESS', NOW())`,
      [bookingId, txnRef, totalFare, input.paymentMethod]
    );

    await conn.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES (?, ?, ?, ?)`,
      [
        input.userId,
        `Booking ${bookingStatus} (${pnr})`,
        `Train ${schedule.train_number} ${schedule.train_name} booked for ${input.passengers.length} passenger(s). Total: ₹${totalFare}.`,
        bookingStatus === 'CONFIRMED' ? 'SUCCESS' : 'WARNING',
      ]
    );

    return {
      bookingId,
      pnr,
      bookingStatus,
      paymentStatus: 'PAID',
      transactionRef: txnRef,
      totalFare,
      perPassengerFare,
      distanceKm,
      passengers: allocatedResults,
    };
  });
}

export async function promoteEligibleWaitlist(
  conn: PoolConnection,
  scheduleId: number,
  coachClass: string
): Promise<number> {
  let promotedCount = 0;

  const [waitingRows] = await conn.query<
    (RowDataPacket & {
      waitlist_id: number;
      booking_id: number;
      booking_passenger_id: number;
      user_id: number;
      pnr: string;
      source_station_id: number;
      destination_station_id: number;
      route_id: number;
      train_id: number;
      passenger_name: string;
    })[]
  >(
    `SELECT
      w.id AS waitlist_id,
      w.booking_id,
      w.booking_passenger_id,
      b.user_id,
      b.pnr,
      b.source_station_id,
      b.destination_station_id,
      sc.route_id,
      sc.train_id,
      bp.passenger_name
     FROM waitlist w
     INNER JOIN bookings b ON b.id = w.booking_id
     INNER JOIN schedules sc ON sc.id = w.schedule_id
     INNER JOIN booking_passengers bp ON bp.id = w.booking_passenger_id
     WHERE w.schedule_id = ? AND w.coach_class = ? AND w.status = 'WAITING'
     ORDER BY w.waitlist_position ASC
     FOR UPDATE`,
    [scheduleId, coachClass]
  );

  for (const w of waitingRows) {
    const { fromOrder, toOrder } = await getSegmentStopOrders(
      conn,
      w.route_id,
      w.source_station_id,
      w.destination_station_id
    );

    const [freeSeats] = await conn.query<(RowDataPacket & { seat_id: number; seat_number: number; coach_code: string })[]>(
      `SELECT st.id AS seat_id, st.seat_number, c.coach_code
       FROM seats st
       INNER JOIN coaches c ON c.id = st.coach_id
       WHERE c.train_id = ?
         AND c.coach_class = ?
         AND st.is_active = 1
         AND NOT EXISTS (
           SELECT 1 FROM seat_allocations sa
           WHERE sa.schedule_id = ?
             AND sa.seat_id = st.id
             AND sa.allocation_status = 'ACTIVE'
             AND NOT (sa.to_stop_order <= ? OR sa.from_stop_order >= ?)
         )
       ORDER BY c.position_order ASC, st.seat_number ASC
       LIMIT 1
       FOR UPDATE`,
      [w.train_id, coachClass, scheduleId, fromOrder, toOrder]
    );

    if (freeSeats.length === 0) {
      break;
    }

    const seat = freeSeats[0];
    await conn.query(
      `INSERT INTO seat_allocations (schedule_id, seat_id, booking_id, booking_passenger_id, from_stop_order, to_stop_order, allocation_status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [scheduleId, seat.seat_id, w.booking_id, w.booking_passenger_id, fromOrder, toOrder]
    );
    await conn.query(
      `UPDATE booking_passengers SET passenger_status = 'CONFIRMED', waitlist_number = NULL WHERE id = ?`,
      [w.booking_passenger_id]
    );
    await conn.query(
      `UPDATE waitlist SET status = 'PROMOTED', promoted_at = NOW() WHERE id = ?`,
      [w.waitlist_id]
    );

    // Recalculate parent booking status
    const [remainingWl] = await conn.query<(RowDataPacket & { cnt: number })[]>(
      `SELECT COUNT(*) AS cnt FROM booking_passengers WHERE booking_id = ? AND passenger_status = 'WAITLISTED'`,
      [w.booking_id]
    );
    const newBookingStatus = remainingWl[0].cnt === 0 ? 'CONFIRMED' : 'PARTIAL';
    await conn.query(`UPDATE bookings SET booking_status = ? WHERE id = ?`, [newBookingStatus, w.booking_id]);

    await conn.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES (?, ?, ?, 'SUCCESS')`,
      [
        w.user_id,
        `Waitlist Promoted (${w.pnr})`,
        `Passenger ${w.passenger_name} has been promoted and assigned seat ${seat.coach_code}-${seat.seat_number}.`,
      ]
    );

    promotedCount++;
  }

  return promotedCount;
}

export async function cancelTransactionalBooking(params: {
  bookingId: number;
  actorUserId: number;
  isAdminOrStaff: boolean;
  reason: string;
}) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query<
      (RowDataPacket & {
        id: number;
        pnr: string;
        user_id: number;
        schedule_id: number;
        coach_class: string;
        booking_status: string;
        payment_status: string;
        total_fare: number;
        departure_datetime: string;
      })[]
    >(
      `SELECT b.*, sc.departure_datetime
       FROM bookings b
       INNER JOIN schedules sc ON sc.id = b.schedule_id
       WHERE b.id = ?
       FOR UPDATE`,
      [params.bookingId]
    );

    const booking = rows[0];
    if (!booking) {
      throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
    }
    if (!params.isAdminOrStaff && booking.user_id !== params.actorUserId) {
      throw new AppError('You do not have permission to cancel this booking.', 403, 'FORBIDDEN');
    }
    if (booking.booking_status === 'CANCELLED') {
      throw new AppError('This booking is already cancelled.', 400, 'ALREADY_CANCELLED');
    }

    // Calculate refund tier based on hours before departure
    const hoursUntilDep = (new Date(booking.departure_datetime).getTime() - Date.now()) / (1000 * 60 * 60);
    const totalFare = Number(booking.total_fare);
    let chargePct = 0.1; // 10% standard cancellation fee if >= 24h
    if (booking.booking_status === 'WAITLISTED') {
      chargePct = 0.05; // nominal clerical fee for waitlisted
    } else if (hoursUntilDep < 4) {
      chargePct = 0.5;
    } else if (hoursUntilDep < 24) {
      chargePct = 0.25;
    }

    const cancellationCharge = Math.round(totalFare * chargePct * 100) / 100;
    const refundAmount = Math.max(0, Math.round((totalFare - cancellationCharge) * 100) / 100);

    // Release active seat allocations & update passenger/waitlist/booking statuses
    await conn.query(
      `UPDATE seat_allocations
       SET allocation_status = 'RELEASED', released_at = NOW()
       WHERE booking_id = ? AND allocation_status = 'ACTIVE'`,
      [booking.id]
    );
    await conn.query(
      `UPDATE booking_passengers SET passenger_status = 'CANCELLED' WHERE booking_id = ?`,
      [booking.id]
    );
    await conn.query(
      `UPDATE waitlist SET status = 'CANCELLED' WHERE booking_id = ? AND status = 'WAITING'`,
      [booking.id]
    );
    await conn.query(
      `UPDATE bookings SET booking_status = 'CANCELLED', payment_status = ? WHERE id = ?`,
      [booking.payment_status === 'PAID' ? 'REFUNDED' : booking.payment_status, booking.id]
    );

    const [cancelRes] = await conn.query<ResultSetHeader>(
      `INSERT INTO cancellations (booking_id, cancelled_by_user_id, reason, cancellation_charge, refund_amount, refund_status)
       VALUES (?, ?, ?, ?, ?, 'PROCESSED')`,
      [booking.id, params.actorUserId, params.reason, cancellationCharge, refundAmount]
    );

    await conn.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES (?, ?, ?, 'INFO')`,
      [
        booking.user_id,
        `Ticket Cancelled (${booking.pnr})`,
        `Your booking was cancelled. Refund of ₹${refundAmount} (charge ₹${cancellationCharge}) has been processed.`,
      ]
    );

    const promotedCount = await promoteEligibleWaitlist(conn, booking.schedule_id, booking.coach_class);

    return {
      cancellationId: cancelRes.insertId,
      bookingId: booking.id,
      pnr: booking.pnr,
      cancellationCharge,
      refundAmount,
      promotedWaitlistCount: promotedCount,
    };
  });
}
