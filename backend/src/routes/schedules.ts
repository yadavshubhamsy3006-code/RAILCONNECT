import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const router = Router();

const scheduleSchema = z.object({
  trainId: z.coerce.number().int().positive(),
  routeId: z.coerce.number().int().positive(),
  journeyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departureDatetime: z.string().min(10),
  arrivalDatetime: z.string().min(10),
  scheduleStatus: z.enum(['SCHEDULED', 'DELAYED', 'DEPARTED', 'COMPLETED', 'CANCELLED']).default('SCHEDULED'),
  delayMinutes: z.coerce.number().int().min(0).max(1440).default(0),
});

router.get('/', async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim();
    const date = String(req.query.date || '').trim();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status) {
      conditions.push('s.schedule_status = ?');
      params.push(status);
    }
    if (date) {
      conditions.push('s.journey_date = ?');
      params.push(date);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query<RowDataPacket[]>(
      `SELECT
        s.id,
        s.train_id,
        s.route_id,
        DATE_FORMAT(s.journey_date, '%Y-%m-%d') AS journey_date,
        s.departure_datetime,
        s.arrival_datetime,
        s.schedule_status,
        s.delay_minutes,
        t.train_number,
        t.train_name,
        t.train_type,
        r.route_code,
        r.route_name,
        o.station_code AS origin_code,
        d.station_code AS destination_code
       FROM schedules s
       INNER JOIN trains t ON t.id = s.train_id
       INNER JOIN routes r ON r.id = s.route_id
       INNER JOIN stations o ON o.id = r.origin_station_id
       INNER JOIN stations d ON d.id = r.destination_station_id
       ${where}
       ORDER BY s.journey_date DESC, s.departure_datetime ASC`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/availability', async (req, res, next) => {
  try {
    const scheduleId = Number(req.params.id);
    const fromStationId = Number(req.query.fromStationId);
    const toStationId = Number(req.query.toStationId);

    const [sched] = await query<(RowDataPacket & { id: number; train_id: number; route_id: number })[]>(
      'SELECT id, train_id, route_id FROM schedules WHERE id = ?',
      [scheduleId]
    );
    if (!sched) throw new AppError('Schedule not found.', 404, 'NOT_FOUND');

    let fromOrder = 1;
    let toOrder = 999;

    if (fromStationId && toStationId) {
      const stops = await query<(RowDataPacket & { station_id: number; stop_order: number })[]>(
        'SELECT station_id, stop_order FROM route_stops WHERE route_id = ? AND station_id IN (?, ?)',
        [sched.route_id, fromStationId, toStationId]
      );
      const fromStop = stops.find((s) => s.station_id === fromStationId);
      const toStop = stops.find((s) => s.station_id === toStationId);
      if (!fromStop || !toStop || fromStop.stop_order >= toStop.stop_order) {
        throw new AppError('Invalid boarding and destination stations for this route.', 400, 'INVALID_SEGMENT');
      }
      fromOrder = fromStop.stop_order;
      toOrder = toStop.stop_order;
    }

    const seats = await query<RowDataPacket[]>(
      `SELECT
        st.id AS seat_id,
        st.seat_number,
        st.berth_type,
        c.id AS coach_id,
        c.coach_code,
        c.coach_class,
        c.fare_multiplier,
        CASE WHEN EXISTS (
          SELECT 1 FROM seat_allocations sa
          WHERE sa.schedule_id = ?
            AND sa.seat_id = st.id
            AND sa.allocation_status = 'ACTIVE'
            AND NOT (sa.to_stop_order <= ? OR sa.from_stop_order >= ?)
        ) THEN 0 ELSE 1 END AS is_available
       FROM coaches c
       INNER JOIN seats st ON st.coach_id = c.id AND st.is_active = 1
       WHERE c.train_id = ?
       ORDER BY c.position_order ASC, st.seat_number ASC`,
      [scheduleId, fromOrder, toOrder, sched.train_id]
    );

    const routeStops = await query<RowDataPacket[]>(
      `SELECT rs.*, st.station_code, st.station_name
       FROM route_stops rs
       INNER JOIN stations st ON st.id = rs.station_id
       WHERE rs.route_id = ?
       ORDER BY rs.stop_order ASC`,
      [sched.route_id]
    );

    res.json({ success: true, data: { scheduleId, fromOrder, toOrder, seats, routeStops } });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireRoles('ADMIN', 'STAFF'), validateBody(scheduleSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof scheduleSchema>;
    const result = await execute(
      `INSERT INTO schedules (train_id, route_id, journey_date, departure_datetime, arrival_datetime, schedule_status, delay_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.trainId, d.routeId, d.journeyDate, d.departureDatetime, d.arrivalDatetime, d.scheduleStatus, d.delayMinutes]
    );
    const [created] = await query<RowDataPacket[]>('SELECT * FROM schedules WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireRoles('ADMIN', 'STAFF'), validateBody(scheduleSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof scheduleSchema>;
    const result = await execute(
      `UPDATE schedules
       SET train_id = ?, route_id = ?, journey_date = ?, departure_datetime = ?, arrival_datetime = ?, schedule_status = ?, delay_minutes = ?
       WHERE id = ?`,
      [d.trainId, d.routeId, d.journeyDate, d.departureDatetime, d.arrivalDatetime, d.scheduleStatus, d.delayMinutes, id]
    );
    if (result.affectedRows === 0) throw new AppError('Schedule not found.', 404, 'NOT_FOUND');
    const [updated] = await query<RowDataPacket[]>('SELECT * FROM schedules WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const result = await execute('DELETE FROM schedules WHERE id = ?', [Number(req.params.id)]);
    if (result.affectedRows === 0) throw new AppError('Schedule not found.', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Schedule deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
