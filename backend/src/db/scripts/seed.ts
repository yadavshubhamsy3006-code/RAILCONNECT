import bcrypt from 'bcryptjs';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { getPool, withTransaction, closePool } from '../../config/database.js';
import { diagnoseDatabaseError } from '../../utils/errors.js';

function formatDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function formatDateTime(dateStr: string, minutesFromMidnight: number): string {
  const base = new Date(`${dateStr}T00:00:00`);
  base.setMinutes(base.getMinutes() + minutesFromMidnight);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())} ${pad(base.getHours())}:${pad(base.getMinutes())}:00`;
}

export async function runSeed(): Promise<void> {
  await withTransaction(async (conn) => {
    // 1. Roles & Permissions
    const roles = [
      ['ADMIN', 'Full system administrator with CRUD, SQL admin, and user management privileges'],
      ['STAFF', 'Railway operations staff with schedule, booking, and waitlist management'],
      ['PASSENGER', 'Registered passenger who can search trains, book tickets, and manage trips'],
      ['STUDENT_SQL', 'Read-only DBMS student role for SQL Command Center exploration'],
    ];
    for (const [name, description] of roles) {
      await conn.query(
        'INSERT INTO roles (name, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE description = VALUES(description)',
        [name, description]
      );
    }

    const perms = [
      ['trains:write', 'Create, update, and delete trains'],
      ['stations:write', 'Create, update, and delete stations'],
      ['bookings:manage', 'View and manage all bookings'],
      ['sql:read', 'Execute read-only SELECT/EXPLAIN queries'],
      ['sql:admin', 'Execute privileged SQL queries in admin mode'],
      ['users:manage', 'Manage users and role assignments'],
      ['reports:view', 'View analytical and operational reports'],
    ];
    for (const [code, description] of perms) {
      await conn.query(
        'INSERT INTO permissions (code, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE description = VALUES(description)',
        [code, description]
      );
    }

    const [roleRows] = await conn.query<(RowDataPacket & { id: number; name: string })[]>('SELECT id, name FROM roles');
    const roleMap = new Map(roleRows.map((r) => [r.name, r.id]));

    const [permRows] = await conn.query<(RowDataPacket & { id: number; code: string })[]>('SELECT id, code FROM permissions');
    const permMap = new Map(permRows.map((p) => [p.code, p.id]));

    const rolePermAssign: Record<string, string[]> = {
      ADMIN: ['trains:write', 'stations:write', 'bookings:manage', 'sql:read', 'sql:admin', 'users:manage', 'reports:view'],
      STAFF: ['bookings:manage', 'reports:view'],
      STUDENT_SQL: ['sql:read'],
      PASSENGER: [],
    };
    for (const [rName, pCodes] of Object.entries(rolePermAssign)) {
      const rId = roleMap.get(rName);
      if (!rId) continue;
      for (const code of pCodes) {
        const pId = permMap.get(code);
        if (!pId) continue;
        await conn.query(
          'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
          [rId, pId]
        );
      }
    }

    // 2. Demo Users (hashed with bcrypt)
    const adminHash = await bcrypt.hash('Admin@1234', 10);
    const passengerHash = await bcrypt.hash('Passenger@1234', 10);
    const studentHash = await bcrypt.hash('Student@1234', 10);

    const demoUsers = [
      ['System Administrator', 'admin@railconnect.in', '9800000001', adminHash, roleMap.get('ADMIN')!],
      ['Operations Staff', 'staff@railconnect.in', '9800000002', adminHash, roleMap.get('STAFF')!],
      ['Aarav Sharma', 'aarav@railconnect.in', '9876543210', passengerHash, roleMap.get('PASSENGER')!],
      ['Priya Nair', 'priya@railconnect.in', '9876543211', passengerHash, roleMap.get('PASSENGER')!],
      ['DBMS Student Lab', 'student@railconnect.in', '9800000003', studentHash, roleMap.get('STUDENT_SQL')!],
    ];
    for (const [fullName, email, phone, passwordHash, roleId] of demoUsers) {
      await conn.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role_id)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), phone = VALUES(phone)`,
        [fullName, email, phone, passwordHash, roleId]
      );
    }

    const [userRows] = await conn.query<(RowDataPacket & { id: number; email: string })[]>('SELECT id, email FROM users');
    const userMap = new Map(userRows.map((u) => [u.email, u.id]));

    // 3. Stations
    const stations = [
      ['NDLS', 'New Delhi Junction', 'New Delhi', 'Delhi', 'NR', 16],
      ['CNB', 'Kanpur Central', 'Kanpur', 'Uttar Pradesh', 'NCR', 10],
      ['PRYJ', 'Prayagraj Junction', 'Prayagraj', 'Uttar Pradesh', 'NCR', 10],
      ['DDU', 'Pt. Deen Dayal Upadhyaya Jn', 'Mughalsarai', 'Uttar Pradesh', 'ECR', 8],
      ['HWH', 'Howrah Junction', 'Kolkata', 'West Bengal', 'ER', 23],
      ['BCT', 'Mumbai Central', 'Mumbai', 'Maharashtra', 'WR', 9],
      ['ST', 'Surat', 'Surat', 'Gujarat', 'WR', 4],
      ['BRC', 'Vadodara Junction', 'Vadodara', 'Gujarat', 'WR', 7],
      ['KOTA', 'Kota Junction', 'Kota', 'Rajasthan', 'WCR', 6],
      ['MAS', 'MGR Chennai Central', 'Chennai', 'Tamil Nadu', 'SR', 12],
      ['SBC', 'KSR Bengaluru City', 'Bengaluru', 'Karnataka', 'SWR', 10],
      ['PUNE', 'Pune Junction', 'Pune', 'Maharashtra', 'CR', 6],
    ];
    for (const [code, name, city, state, zone, platforms] of stations) {
      await conn.query(
        `INSERT INTO stations (station_code, station_name, city, state, zone, platforms_count)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE station_name = VALUES(station_name), platforms_count = VALUES(platforms_count)`,
        [code, name, city, state, zone, platforms]
      );
    }

    const [stationRows] = await conn.query<(RowDataPacket & { id: number; station_code: string })[]>('SELECT id, station_code FROM stations');
    const stMap = new Map(stationRows.map((s) => [s.station_code, s.id]));

    // 4. Trains
    const trains = [
      ['12302', 'Howrah Rajdhani Express', 'RAJDHANI', 2.20, 'MON,TUE,WED,THU,FRI,SAT,SUN', 'ACTIVE'],
      ['12952', 'Mumbai Rajdhani Express', 'RAJDHANI', 2.15, 'MON,TUE,WED,THU,FRI,SAT,SUN', 'ACTIVE'],
      ['22436', 'Vande Bharat Express', 'VANDE_BHARAT', 2.40, 'MON,TUE,WED,FRI,SAT,SUN', 'ACTIVE'],
      ['12002', 'Bhopal Shatabdi Express', 'SHATABDI', 2.00, 'MON,TUE,WED,THU,FRI,SAT,SUN', 'ACTIVE'],
      ['12627', 'Karnataka Superfast Express', 'SUPERFAST', 1.45, 'MON,TUE,WED,THU,FRI,SAT,SUN', 'ACTIVE'],
    ];
    for (const [num, name, type, fare, days, status] of trains) {
      await conn.query(
        `INSERT INTO trains (train_number, train_name, train_type, base_fare_per_km, running_days, status)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE train_name = VALUES(train_name), base_fare_per_km = VALUES(base_fare_per_km)`,
        [num, name, type, fare, days, status]
      );
    }

    const [trainRows] = await conn.query<(RowDataPacket & { id: number; train_number: string })[]>('SELECT id, train_number FROM trains');
    const trMap = new Map(trainRows.map((t) => [t.train_number, t.id]));

    // 5. Coaches & Seats for each train (idempotent)
    const coachConfigs: Record<string, Array<[string, string, number, number, number]>> = {
      '12302': [
        ['H1', '1A', 12, 2.50, 1],
        ['A1', '2A', 18, 1.75, 2],
        ['B1', '3A', 24, 1.25, 3],
        ['S1', 'SL', 24, 0.70, 4],
      ],
      '12952': [
        ['H1', '1A', 12, 2.50, 1],
        ['A1', '2A', 18, 1.75, 2],
        ['B1', '3A', 24, 1.25, 3],
      ],
      '22436': [
        ['E1', 'EC', 16, 2.10, 1],
        ['C1', 'CC', 24, 1.35, 2],
        ['C2', 'CC', 24, 1.35, 3],
      ],
      '12002': [
        ['E1', 'EC', 16, 2.00, 1],
        ['C1', 'CC', 24, 1.30, 2],
      ],
      '12627': [
        ['A1', '2A', 18, 1.75, 1],
        ['B1', '3A', 24, 1.25, 2],
        ['S1', 'SL', 24, 0.65, 3],
      ],
    };

    const berthCycle3A = ['LOWER', 'MIDDLE', 'UPPER', 'LOWER', 'MIDDLE', 'UPPER', 'SIDE_LOWER', 'SIDE_UPPER'];
    const berthCycle2A = ['LOWER', 'UPPER', 'LOWER', 'UPPER', 'SIDE_LOWER', 'SIDE_UPPER'];
    const berthCycleCC = ['WINDOW', 'AISLE', 'MIDDLE_SEAT', 'AISLE', 'WINDOW'];

    for (const [trainNum, coaches] of Object.entries(coachConfigs)) {
      const trainId = trMap.get(trainNum)!;
      for (const [code, cls, totalSeats, mult, order] of coaches) {
        await conn.query(
          `INSERT INTO coaches (train_id, coach_code, coach_class, total_seats, fare_multiplier, position_order)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE total_seats = VALUES(total_seats), fare_multiplier = VALUES(fare_multiplier)`,
          [trainId, code, cls, totalSeats, mult, order]
        );
        const [cRow] = await conn.query<(RowDataPacket & { id: number })[]>(
          'SELECT id FROM coaches WHERE train_id = ? AND coach_code = ?',
          [trainId, code]
        );
        const coachId = cRow[0].id;
        for (let s = 1; s <= totalSeats; s++) {
          const cycle = cls === 'CC' || cls === 'EC' ? berthCycleCC : cls === '2A' || cls === '1A' ? berthCycle2A : berthCycle3A;
          const berth = cycle[(s - 1) % cycle.length];
          await conn.query(
            `INSERT IGNORE INTO seats (coach_id, seat_number, berth_type, is_active) VALUES (?, ?, ?, 1)`,
            [coachId, s, berth]
          );
        }
      }
    }

    // 6. Routes & Stops
    const routeDefs = [
      {
        code: 'RT-NDLS-HWH',
        name: 'New Delhi – Howrah Trunk Corridor',
        origin: 'NDLS',
        dest: 'HWH',
        distance: 1450,
        stops: [
          ['NDLS', 1, 0, 0, 0, 0, 1],
          ['CNB', 2, 270, 275, 440, 5, 4],
          ['PRYJ', 3, 395, 400, 635, 5, 2],
          ['DDU', 4, 510, 520, 785, 10, 3],
          ['HWH', 5, 1020, 1020, 1450, 0, 9],
        ] as Array<[string, number, number, number, number, number, number]>,
      },
      {
        code: 'RT-NDLS-BCT',
        name: 'New Delhi – Mumbai Western Corridor',
        origin: 'NDLS',
        dest: 'BCT',
        distance: 1384,
        stops: [
          ['NDLS', 1, 0, 0, 0, 0, 3],
          ['KOTA', 2, 280, 285, 465, 5, 2],
          ['BRC', 3, 595, 600, 992, 5, 1],
          ['ST', 4, 680, 685, 1121, 5, 2],
          ['BCT', 5, 945, 945, 1384, 0, 5],
        ] as Array<[string, number, number, number, number, number, number]>,
      },
      {
        code: 'RT-NDLS-PRYJ',
        name: 'New Delhi – Prayagraj High-Speed Corridor',
        origin: 'NDLS',
        dest: 'PRYJ',
        distance: 635,
        stops: [
          ['NDLS', 1, 0, 0, 0, 0, 16],
          ['CNB', 2, 240, 244, 440, 4, 1],
          ['PRYJ', 3, 360, 360, 635, 0, 1],
        ] as Array<[string, number, number, number, number, number, number]>,
      },
      {
        code: 'RT-SBC-NDLS',
        name: 'Bengaluru – Pune – Mumbai – Delhi South-North Line',
        origin: 'SBC',
        dest: 'NDLS',
        distance: 2150,
        stops: [
          ['SBC', 1, 0, 0, 0, 0, 1],
          ['PUNE', 2, 840, 850, 840, 10, 2],
          ['ST', 3, 1140, 1145, 1180, 5, 3],
          ['KOTA', 4, 1520, 1525, 1685, 5, 1],
          ['NDLS', 5, 1920, 1920, 2150, 0, 6],
        ] as Array<[string, number, number, number, number, number, number]>,
      },
    ];

    for (const r of routeDefs) {
      await conn.query(
        `INSERT INTO routes (route_code, route_name, origin_station_id, destination_station_id, total_distance_km)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE route_name = VALUES(route_name), total_distance_km = VALUES(total_distance_km)`,
        [r.code, r.name, stMap.get(r.origin)!, stMap.get(r.dest)!, r.distance]
      );
      const [rRow] = await conn.query<(RowDataPacket & { id: number })[]>('SELECT id FROM routes WHERE route_code = ?', [r.code]);
      const routeId = rRow[0].id;
      for (const [stCode, order, arrOff, depOff, distKm, halt, plat] of r.stops) {
        await conn.query(
          `INSERT INTO route_stops (route_id, station_id, stop_order, arrival_offset_minutes, departure_offset_minutes, distance_from_origin_km, halt_minutes, platform_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE arrival_offset_minutes = VALUES(arrival_offset_minutes), departure_offset_minutes = VALUES(departure_offset_minutes), distance_from_origin_km = VALUES(distance_from_origin_km)`,
          [routeId, stMap.get(stCode)!, order, arrOff, depOff, distKm, halt, plat]
        );
      }
    }

    const [routeRows] = await conn.query<(RowDataPacket & { id: number; route_code: string })[]>('SELECT id, route_code FROM routes');
    const rtMap = new Map(routeRows.map((r) => [r.route_code, r.id]));

    // 7. Schedules across next 4 days (idempotent per train+date)
    const schedulePlan: Array<[string, string, number, number, number]> = [
      ['12302', 'RT-NDLS-HWH', 0, 1010, 1020],
      ['12302', 'RT-NDLS-HWH', 1, 1010, 1020],
      ['12302', 'RT-NDLS-HWH', 2, 1010, 1020],
      ['12952', 'RT-NDLS-BCT', 0, 1015, 945],
      ['12952', 'RT-NDLS-BCT', 1, 1015, 945],
      ['12952', 'RT-NDLS-BCT', 2, 1015, 945],
      ['22436', 'RT-NDLS-PRYJ', 0, 360, 360],
      ['22436', 'RT-NDLS-PRYJ', 1, 360, 360],
      ['22436', 'RT-NDLS-PRYJ', 2, 360, 360],
      ['12002', 'RT-NDLS-PRYJ', 1, 420, 360],
      ['12627', 'RT-SBC-NDLS', 1, 1160, 1920],
      ['12627', 'RT-SBC-NDLS', 3, 1160, 1920],
    ];

    for (const [trainNum, routeCode, dayOffset, depMin, durationMin] of schedulePlan) {
      const dateStr = formatDateOffset(dayOffset);
      const depDt = formatDateTime(dateStr, depMin);
      const arrDt = formatDateTime(dateStr, depMin + durationMin);
      await conn.query(
        `INSERT IGNORE INTO schedules (train_id, route_id, journey_date, departure_datetime, arrival_datetime, schedule_status)
         VALUES (?, ?, ?, ?, ?, 'SCHEDULED')`,
        [trMap.get(trainNum)!, rtMap.get(routeCode)!, dateStr, depDt, arrDt]
      );
    }

    // 8. Seed Sample Bookings only if bookings table is empty (preserve existing data!)
    const [existingBookings] = await conn.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM bookings');
    if (existingBookings[0].cnt === 0) {
      const aaravId = userMap.get('aarav@railconnect.in')!;
      const priyaId = userMap.get('priya@railconnect.in')!;

      const [sched1] = await conn.query<(RowDataPacket & { id: number; train_id: number })[]>(
        'SELECT id, train_id FROM schedules WHERE train_id = ? ORDER BY journey_date ASC LIMIT 1',
        [trMap.get('12302')!]
      );
      const [sched2] = await conn.query<(RowDataPacket & { id: number; train_id: number })[]>(
        'SELECT id, train_id FROM schedules WHERE train_id = ? ORDER BY journey_date ASC LIMIT 1',
        [trMap.get('22436')!]
      );

      if (sched1.length > 0) {
        const [p1Res] = await conn.query<ResultSetHeader>(
          `INSERT INTO passengers (user_id, full_name, age, gender, email, phone, id_proof_type, id_proof_number)
           VALUES (?, 'Aarav Sharma', 29, 'MALE', 'aarav@railconnect.in', '9876543210', 'AADHAAR', 'XXXX-XXXX-4521')`,
          [aaravId]
        );
        const [b1Res] = await conn.query<ResultSetHeader>(
          `INSERT INTO bookings (pnr, user_id, schedule_id, source_station_id, destination_station_id, coach_class, booking_status, payment_status, total_fare)
           VALUES ('8421950312', ?, ?, ?, ?, '3A', 'CONFIRMED', 'PAID', 3987.50)`,
          [aaravId, sched1[0].id, stMap.get('NDLS')!, stMap.get('HWH')!]
        );
        const [bp1Res] = await conn.query<ResultSetHeader>(
          `INSERT INTO booking_passengers (booking_id, passenger_id, passenger_name, age, gender, berth_preference, passenger_status, fare_amount)
           VALUES (?, ?, 'Aarav Sharma', 29, 'MALE', 'LOWER', 'CONFIRMED', 3987.50)`,
          [b1Res.insertId, p1Res.insertId]
        );
        const [seat1] = await conn.query<(RowDataPacket & { id: number })[]>(
          `SELECT s.id FROM seats s INNER JOIN coaches c ON c.id = s.coach_id
           WHERE c.train_id = ? AND c.coach_class = '3A' ORDER BY s.id ASC LIMIT 1`,
          [sched1[0].train_id]
        );
        if (seat1.length > 0) {
          await conn.query(
            `INSERT INTO seat_allocations (schedule_id, seat_id, booking_id, booking_passenger_id, from_stop_order, to_stop_order, allocation_status)
             VALUES (?, ?, ?, ?, 1, 5, 'ACTIVE')`,
            [sched1[0].id, seat1[0].id, b1Res.insertId, bp1Res.insertId]
          );
        }
        await conn.query(
          `INSERT INTO payments (booking_id, transaction_ref, amount, payment_method, payment_status, paid_at)
           VALUES (?, 'TXN-RC-8421950312', 3987.50, 'UPI', 'SUCCESS', NOW())`,
          [b1Res.insertId]
        );
      }

      if (sched2.length > 0) {
        const [p2Res] = await conn.query<ResultSetHeader>(
          `INSERT INTO passengers (user_id, full_name, age, gender, email, phone, id_proof_type, id_proof_number)
           VALUES (?, 'Priya Nair', 26, 'FEMALE', 'priya@railconnect.in', '9876543211', 'PAN', 'ABCDE1234F')`,
          [priyaId]
        );
        const [b2Res] = await conn.query<ResultSetHeader>(
          `INSERT INTO bookings (pnr, user_id, schedule_id, source_station_id, destination_station_id, coach_class, booking_status, payment_status, total_fare)
           VALUES ('7319402815', ?, ?, ?, ?, 'CC', 'CONFIRMED', 'PAID', 2057.40)`,
          [priyaId, sched2[0].id, stMap.get('NDLS')!, stMap.get('PRYJ')!]
        );
        const [bp2Res] = await conn.query<ResultSetHeader>(
          `INSERT INTO booking_passengers (booking_id, passenger_id, passenger_name, age, gender, berth_preference, passenger_status, fare_amount)
           VALUES (?, ?, 'Priya Nair', 26, 'FEMALE', 'WINDOW', 'CONFIRMED', 2057.40)`,
          [b2Res.insertId, p2Res.insertId]
        );
        const [seat2] = await conn.query<(RowDataPacket & { id: number })[]>(
          `SELECT s.id FROM seats s INNER JOIN coaches c ON c.id = s.coach_id
           WHERE c.train_id = ? AND c.coach_class = 'CC' ORDER BY s.id ASC LIMIT 1`,
          [sched2[0].train_id]
        );
        if (seat2.length > 0) {
          await conn.query(
            `INSERT INTO seat_allocations (schedule_id, seat_id, booking_id, booking_passenger_id, from_stop_order, to_stop_order, allocation_status)
             VALUES (?, ?, ?, ?, 1, 3, 'ACTIVE')`,
            [sched2[0].id, seat2[0].id, b2Res.insertId, bp2Res.insertId]
          );
        }
        await conn.query(
          `INSERT INTO payments (booking_id, transaction_ref, amount, payment_method, payment_status, paid_at)
           VALUES (?, 'TXN-RC-7319402815', 2057.40, 'CARD', 'SUCCESS', NOW())`,
          [b2Res.insertId]
        );
      }

      await conn.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES (?, 'Welcome to RailConnect', 'Your booking PNR 8421950312 is confirmed.', 'SUCCESS')`,
        [aaravId]
      );
    }

    // 9. Sample Query History (saved starter query if empty)
    const [qhCnt] = await conn.query<(RowDataPacket & { cnt: number })[]>('SELECT COUNT(*) AS cnt FROM query_history');
    if (qhCnt[0].cnt === 0) {
      const adminId = userMap.get('admin@railconnect.in')!;
      await conn.query(
        `INSERT INTO query_history (user_id, sql_text, execution_mode, status, execution_time_ms, row_count, is_saved, query_title)
         VALUES (?, 'SELECT * FROM v_revenue_by_train ORDER BY net_revenue DESC;', 'READ_ONLY', 'SUCCESS', 12, 5, 1, 'Train Revenue Overview')`,
        [adminId]
      );
    }

    void getPool;
  });
}

if (process.argv[1]?.endsWith('seed.ts')) {
  runSeed()
    .then(async () => {
      await closePool();
      console.log('✔ Database seed complete.');
      process.exit(0);
    })
    .catch(async (err) => {
      await closePool().catch(() => undefined);
      const diag = diagnoseDatabaseError(err);
      console.error(`\n✖ ${diag.title}: ${diag.possibleReason}`);
      console.error('\nRaw error:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
