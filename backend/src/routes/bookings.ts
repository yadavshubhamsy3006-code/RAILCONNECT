import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import {
  cancelTransactionalBooking,
  createTransactionalBooking,
} from '../services/bookingService.js';

const router = Router();

const createBookingSchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
  sourceStationId: z.coerce.number().int().positive(),
  destinationStationId: z.coerce.number().int().positive(),
  coachClass: z.enum(['1A', '2A', '3A', 'SL', 'CC', 'EC']),
  paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING', 'WALLET']).default('UPI'),
  preferredSeatIds: z.array(z.coerce.number().int().positive()).optional(),
  passengers: z
    .array(
      z.object({
        fullName: z.string().trim().min(2).max(120),
        age: z.coerce.number().int().min(1).max(120),
        gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
        berthPreference: z.string().trim().max(24).optional(),
        idProofType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID', 'DRIVING_LICENSE']).optional(),
        idProofNumber: z.string().trim().max(64).optional(),
      })
    )
    .min(1)
    .max(6),
});

const cancelSchema = z.object({
  reason: z.string().trim().min(3).max(255).default('Passenger requested cancellation'),
});

// Public PNR enquiry
router.get('/pnr/:pnr', async (req, res, next) => {
  try {
    const pnr = String(req.params.pnr || '').trim();
    const [booking] = await query<RowDataPacket[]>(
      `SELECT
        b.*,
        DATE_FORMAT(sc.journey_date, '%Y-%m-%d') AS journey_date,
        sc.departure_datetime,
        sc.arrival_datetime,
        sc.schedule_status,
        t.train_number,
        t.train_name,
        t.train_type,
        src.station_code AS source_code,
        src.station_name AS source_name,
        dst.station_code AS destination_code,
        dst.station_name AS destination_name,
        u.full_name AS booked_by_name,
        u.email AS booked_by_email
       FROM bookings b
       INNER JOIN schedules sc ON sc.id = b.schedule_id
       INNER JOIN trains t ON t.id = sc.train_id
       INNER JOIN stations src ON src.id = b.source_station_id
       INNER JOIN stations dst ON dst.id = b.destination_station_id
       INNER JOIN users u ON u.id = b.user_id
       WHERE b.pnr = ?`,
      [pnr]
    );

    if (!booking) {
      throw new AppError(`No reservation found for PNR ${pnr}.`, 404, 'PNR_NOT_FOUND');
    }

    const passengers = await query<RowDataPacket[]>(
      `SELECT
        bp.*,
        st.seat_number,
        st.berth_type,
        c.coach_code,
        sa.allocation_status
       FROM booking_passengers bp
       LEFT JOIN seat_allocations sa ON sa.booking_passenger_id = bp.id AND sa.allocation_status = 'ACTIVE'
       LEFT JOIN seats st ON st.id = sa.seat_id
       LEFT JOIN coaches c ON c.id = st.coach_id
       WHERE bp.booking_id = ?
       ORDER BY bp.id ASC`,
      [booking.id]
    );

    const [payment] = await query<RowDataPacket[]>(
      'SELECT * FROM payments WHERE booking_id = ? ORDER BY created_at DESC LIMIT 1',
      [booking.id]
    );

    const [cancellation] = await query<RowDataPacket[]>(
      'SELECT * FROM cancellations WHERE booking_id = ? ORDER BY cancelled_at DESC LIMIT 1',
      [booking.id]
    );

    res.json({
      success: true,
      data: {
        ...booking,
        passengers,
        payment: payment || null,
        cancellation: cancellation || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Logged-in user's bookings
router.get('/my', authenticate, async (req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT
        b.*,
        DATE_FORMAT(sc.journey_date, '%Y-%m-%d') AS journey_date,
        sc.departure_datetime,
        sc.arrival_datetime,
        t.train_number,
        t.train_name,
        src.station_code AS source_code,
        src.station_name AS source_name,
        dst.station_code AS destination_code,
        dst.station_name AS destination_name,
        COUNT(bp.id) AS passenger_count
       FROM bookings b
       INNER JOIN schedules sc ON sc.id = b.schedule_id
       INNER JOIN trains t ON t.id = sc.train_id
       INNER JOIN stations src ON src.id = b.source_station_id
       INNER JOIN stations dst ON dst.id = b.destination_station_id
       LEFT JOIN booking_passengers bp ON bp.booking_id = b.id
       WHERE b.user_id = ?
       GROUP BY b.id
       ORDER BY b.booked_at DESC`,
      [req.user!.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// Admin/Staff: list all bookings
router.get('/', authenticate, requireRoles('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      conditions.push('(b.pnr LIKE ? OR u.full_name LIKE ? OR t.train_number LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push('b.booking_status = ?');
      params.push(status);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [countRow] = await query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total
       FROM bookings b
       INNER JOIN users u ON u.id = b.user_id
       INNER JOIN schedules sc ON sc.id = b.schedule_id
       INNER JOIN trains t ON t.id = sc.train_id
       ${where}`,
      params
    );

    const rows = await query<RowDataPacket[]>(
      `SELECT
        b.*,
        u.full_name AS booked_by_name,
        u.email AS booked_by_email,
        DATE_FORMAT(sc.journey_date, '%Y-%m-%d') AS journey_date,
        t.train_number,
        t.train_name,
        src.station_code AS source_code,
        dst.station_code AS destination_code,
        COUNT(bp.id) AS passenger_count
       FROM bookings b
       INNER JOIN users u ON u.id = b.user_id
       INNER JOIN schedules sc ON sc.id = b.schedule_id
       INNER JOIN trains t ON t.id = sc.train_id
       INNER JOIN stations src ON src.id = b.source_station_id
       INNER JOIN stations dst ON dst.id = b.destination_station_id
       LEFT JOIN booking_passengers bp ON bp.booking_id = b.id
       ${where}
       GROUP BY b.id
       ORDER BY b.booked_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total: countRow.total, totalPages: Math.ceil(countRow.total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

// Create booking (transactional with seat locking + PNR + payment)
router.post('/', authenticate, validateBody(createBookingSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof createBookingSchema>;
    const result = await createTransactionalBooking({
      userId: req.user!.id,
      ...body,
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Cancel booking (transactional refund + waitlist promotion)
router.post('/:id/cancel', authenticate, validateBody(cancelSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof cancelSchema>;
    const result = await cancelTransactionalBooking({
      bookingId: Number(req.params.id),
      actorUserId: req.user!.id,
      isAdminOrStaff: req.user!.role === 'ADMIN' || req.user!.role === 'STAFF',
      reason: body.reason,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
