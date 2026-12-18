import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

const trainSchema = z.object({
  trainNumber: z.string().trim().min(3).max(16),
  trainName: z.string().trim().min(2).max(140),
  trainType: z.enum(['EXPRESS', 'SUPERFAST', 'RAJDHANI', 'SHATABDI', 'INTERCITY', 'VANDE_BHARAT']),
  baseFarePerKm: z.coerce.number().positive().max(100),
  runningDays: z.string().trim().min(3).max(64).default('MON,TUE,WED,THU,FRI,SAT,SUN'),
  status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']).default('ACTIVE'),
});

// Route-ordered live train search with segment availability & dynamic fare
router.get('/search', async (req, res, next) => {
  try {
    const fromCode = String(req.query.from || '').trim().toUpperCase();
    const toCode = String(req.query.to || '').trim().toUpperCase();
    const date = String(req.query.date || '').trim();
    const coachClass = String(req.query.coachClass || '').trim().toUpperCase();

    if (!fromCode || !toCode) {
      throw new AppError('Source and destination stations are required.', 400, 'MISSING_STATIONS');
    }
    if (fromCode === toCode) {
      throw new AppError('Source and destination stations must be different.', 400, 'SAME_STATION');
    }

    const params: unknown[] = [fromCode, toCode];
    let dateCondition = 'sc.journey_date >= CURDATE()';
    if (date) {
      dateCondition = 'sc.journey_date = ?';
      params.push(date);
    }

    const matches = await query<
      (RowDataPacket & {
        schedule_id: number;
        journey_date: string;
        departure_datetime: string;
        arrival_datetime: string;
        schedule_status: string;
        delay_minutes: number;
        train_id: number;
        train_number: string;
        train_name: string;
        train_type: string;
        base_fare_per_km: number;
        running_days: string;
        route_id: number;
        route_code: string;
        route_name: string;
        from_station_id: number;
        from_code: string;
        from_name: string;
        from_order: number;
        from_dep_offset: number;
        from_dist: number;
        to_station_id: number;
        to_code: string;
        to_name: string;
        to_order: number;
        to_arr_offset: number;
        to_dist: number;
      })[]
    >(
      `SELECT
        sc.id AS schedule_id,
        DATE_FORMAT(sc.journey_date, '%Y-%m-%d') AS journey_date,
        DATE_ADD(sc.departure_datetime, INTERVAL rs_from.departure_offset_minutes MINUTE) AS departure_datetime,
        DATE_ADD(sc.departure_datetime, INTERVAL rs_to.arrival_offset_minutes MINUTE) AS arrival_datetime,
        sc.schedule_status,
        sc.delay_minutes,
        t.id AS train_id,
        t.train_number,
        t.train_name,
        t.train_type,
        t.base_fare_per_km,
        t.running_days,
        r.id AS route_id,
        r.route_code,
        r.route_name,
        st_from.id AS from_station_id,
        st_from.station_code AS from_code,
        st_from.station_name AS from_name,
        rs_from.stop_order AS from_order,
        rs_from.departure_offset_minutes AS from_dep_offset,
        rs_from.distance_from_origin_km AS from_dist,
        st_to.id AS to_station_id,
        st_to.station_code AS to_code,
        st_to.station_name AS to_name,
        rs_to.stop_order AS to_order,
        rs_to.arrival_offset_minutes AS to_arr_offset,
        rs_to.distance_from_origin_km AS to_dist
       FROM schedules sc
       INNER JOIN trains t ON t.id = sc.train_id AND t.status = 'ACTIVE'
       INNER JOIN routes r ON r.id = sc.route_id
       INNER JOIN route_stops rs_from ON rs_from.route_id = r.id
       INNER JOIN stations st_from ON st_from.id = rs_from.station_id AND st_from.station_code = ?
       INNER JOIN route_stops rs_to ON rs_to.route_id = r.id
       INNER JOIN stations st_to ON st_to.id = rs_to.station_id AND st_to.station_code = ?
       WHERE rs_from.stop_order < rs_to.stop_order
         AND sc.schedule_status <> 'CANCELLED'
         AND ${dateCondition}
       ORDER BY departure_datetime ASC`,
      params
    );

    const enriched = await Promise.all(
      matches.map(async (m) => {
        const segmentDistance = Math.max(10, Number(m.to_dist) - Number(m.from_dist));
        const durationMinutes = Math.max(15, Number(m.to_arr_offset) - Number(m.from_dep_offset));

        const classRows = await query<
          (RowDataPacket & {
            coach_class: string;
            total_seats: number;
            occupied_seats: number;
            available_seats: number;
            fare_multiplier: number;
          })[]
        >(
          `SELECT
            c.coach_class,
            COUNT(st.id) AS total_seats,
            SUM(
              CASE WHEN EXISTS (
                SELECT 1 FROM seat_allocations sa
                WHERE sa.schedule_id = ?
                  AND sa.seat_id = st.id
                  AND sa.allocation_status = 'ACTIVE'
                  AND NOT (sa.to_stop_order <= ? OR sa.from_stop_order >= ?)
              ) THEN 1 ELSE 0 END
            ) AS occupied_seats,
            (
              COUNT(st.id) - SUM(
                CASE WHEN EXISTS (
                  SELECT 1 FROM seat_allocations sa
                  WHERE sa.schedule_id = ?
                    AND sa.seat_id = st.id
                    AND sa.allocation_status = 'ACTIVE'
                    AND NOT (sa.to_stop_order <= ? OR sa.from_stop_order >= ?)
                ) THEN 1 ELSE 0 END
              )
            ) AS available_seats,
            MAX(c.fare_multiplier) AS fare_multiplier
           FROM coaches c
           INNER JOIN seats st ON st.coach_id = c.id AND st.is_active = 1
           WHERE c.train_id = ?
           GROUP BY c.coach_class
           ORDER BY FIELD(c.coach_class, '1A', 'EC', '2A', '3A', 'CC', 'SL')`,
          [m.schedule_id, m.from_order, m.to_order, m.schedule_id, m.from_order, m.to_order, m.train_id]
        );

        const classes = classRows
          .filter((c) => !coachClass || c.coach_class === coachClass)
          .map((c) => ({
            coachClass: c.coach_class,
            totalSeats: Number(c.total_seats),
            occupiedSeats: Number(c.occupied_seats),
            availableSeats: Number(c.available_seats),
            fare: Math.round(segmentDistance * Number(m.base_fare_per_km) * Number(c.fare_multiplier)),
          }));

        return {
          ...m,
          distance_km: segmentDistance,
          duration_minutes: durationMinutes,
          classes,
        };
      })
    );

    const filtered = coachClass ? enriched.filter((t) => t.classes.length > 0) : enriched;
    res.json({ success: true, data: filtered });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const trainType = String(req.query.trainType || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      conditions.push('(t.train_number LIKE ? OR t.train_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (trainType) {
      conditions.push('t.train_type = ?');
      params.push(trainType);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [countRow] = await query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM trains t ${where}`,
      params
    );
    const rows = await query<RowDataPacket[]>(
      `SELECT
        t.*,
        COUNT(DISTINCT c.id) AS coach_count,
        COALESCE(SUM(c.total_seats), 0) AS total_seats
       FROM trains t
       LEFT JOIN coaches c ON c.train_id = t.id
       ${where}
       GROUP BY t.id
       ORDER BY t.train_number ASC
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

router.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [train] = await query<RowDataPacket[]>('SELECT * FROM trains WHERE id = ?', [id]);
    if (!train) {
      throw new AppError('Train not found.', 404, 'NOT_FOUND');
    }
    const coaches = await query<RowDataPacket[]>(
      'SELECT * FROM coaches WHERE train_id = ? ORDER BY position_order ASC',
      [id]
    );
    res.json({ success: true, data: { ...train, coaches } });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireRoles('ADMIN'), validateBody(trainSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof trainSchema>;
    const result = await execute(
      `INSERT INTO trains (train_number, train_name, train_type, base_fare_per_km, running_days, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [d.trainNumber, d.trainName, d.trainType, d.baseFarePerKm, d.runningDays, d.status]
    );

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'ADMIN_TRAIN_CREATED',
      entityType: 'trains',
      entityId: result.insertId,
      details: `${d.trainNumber} - ${d.trainName}`,
      ipAddress: req.ip,
    });

    const [created] = await query<RowDataPacket[]>('SELECT * FROM trains WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireRoles('ADMIN'), validateBody(trainSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof trainSchema>;
    const result = await execute(
      `UPDATE trains
       SET train_number = ?, train_name = ?, train_type = ?, base_fare_per_km = ?, running_days = ?, status = ?
       WHERE id = ?`,
      [d.trainNumber, d.trainName, d.trainType, d.baseFarePerKm, d.runningDays, d.status, id]
    );
    if (result.affectedRows === 0) {
      throw new AppError('Train not found.', 404, 'NOT_FOUND');
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'ADMIN_TRAIN_UPDATED',
      entityType: 'trains',
      entityId: id,
      details: `${d.trainNumber} - ${d.trainName}`,
      ipAddress: req.ip,
    });

    const [updated] = await query<RowDataPacket[]>('SELECT * FROM trains WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await execute('DELETE FROM trains WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      throw new AppError('Train not found.', 404, 'NOT_FOUND');
    }
    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'ADMIN_TRAIN_DELETED',
      entityType: 'trains',
      entityId: id,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Train deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
