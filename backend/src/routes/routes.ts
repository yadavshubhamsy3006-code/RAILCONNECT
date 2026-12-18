import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { execute, query, withTransaction } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const router = Router();

const routeStopSchema = z.object({
  stationId: z.coerce.number().int().positive(),
  stopOrder: z.coerce.number().int().positive(),
  arrivalOffsetMinutes: z.coerce.number().int().min(0),
  departureOffsetMinutes: z.coerce.number().int().min(0),
  distanceFromOriginKm: z.coerce.number().min(0),
  haltMinutes: z.coerce.number().int().min(0).default(2),
  platformNumber: z.coerce.number().int().min(1).default(1),
});

const routeSchema = z.object({
  routeCode: z.string().trim().min(2).max(32).transform((v) => v.toUpperCase()),
  routeName: z.string().trim().min(3).max(160),
  originStationId: z.coerce.number().int().positive(),
  destinationStationId: z.coerce.number().int().positive(),
  totalDistanceKm: z.coerce.number().positive(),
  stops: z.array(routeStopSchema).min(2),
});

router.get('/', async (_req, res, next) => {
  try {
    const routes = await query<RowDataPacket[]>(
      `SELECT r.*, o.station_code AS origin_code, o.station_name AS origin_name,
              d.station_code AS destination_code, d.station_name AS destination_name
       FROM routes r
       INNER JOIN stations o ON o.id = r.origin_station_id
       INNER JOIN stations d ON d.id = r.destination_station_id
       ORDER BY r.route_code ASC`
    );

    const stops = await query<RowDataPacket[]>(
      `SELECT rs.*, st.station_code, st.station_name, st.city
       FROM route_stops rs
       INNER JOIN stations st ON st.id = rs.station_id
       ORDER BY rs.route_id ASC, rs.stop_order ASC`
    );

    const stopsByRoute = new Map<number, RowDataPacket[]>();
    for (const s of stops) {
      const list = stopsByRoute.get(s.route_id) || [];
      list.push(s);
      stopsByRoute.set(s.route_id, list);
    }

    res.json({
      success: true,
      data: routes.map((r) => ({ ...r, stops: stopsByRoute.get(r.id) || [] })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireRoles('ADMIN'), validateBody(routeSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof routeSchema>;
    if (d.originStationId === d.destinationStationId) {
      throw new AppError('Origin and destination stations cannot be the same.', 400, 'INVALID_ROUTE');
    }

    const createdId = await withTransaction(async (conn) => {
      const [resRoute] = await conn.query<ResultSetHeader>(
        `INSERT INTO routes (route_code, route_name, origin_station_id, destination_station_id, total_distance_km)
         VALUES (?, ?, ?, ?, ?)`,
        [d.routeCode, d.routeName, d.originStationId, d.destinationStationId, d.totalDistanceKm]
      );
      for (const s of d.stops) {
        await conn.query(
          `INSERT INTO route_stops (route_id, station_id, stop_order, arrival_offset_minutes, departure_offset_minutes, distance_from_origin_km, halt_minutes, platform_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [resRoute.insertId, s.stationId, s.stopOrder, s.arrivalOffsetMinutes, s.departureOffsetMinutes, s.distanceFromOriginKm, s.haltMinutes, s.platformNumber]
        );
      }
      return resRoute.insertId;
    });

    const [created] = await query<RowDataPacket[]>('SELECT * FROM routes WHERE id = ?', [createdId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireRoles('ADMIN'), validateBody(routeSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof routeSchema>;
    if (d.originStationId === d.destinationStationId) {
      throw new AppError('Origin and destination stations cannot be the same.', 400, 'INVALID_ROUTE');
    }

    await withTransaction(async (conn) => {
      const [upd] = await conn.query<ResultSetHeader>(
        `UPDATE routes SET route_code = ?, route_name = ?, origin_station_id = ?, destination_station_id = ?, total_distance_km = ? WHERE id = ?`,
        [d.routeCode, d.routeName, d.originStationId, d.destinationStationId, d.totalDistanceKm, id]
      );
      if (upd.affectedRows === 0) throw new AppError('Route not found.', 404, 'NOT_FOUND');
      await conn.query('DELETE FROM route_stops WHERE route_id = ?', [id]);
      for (const s of d.stops) {
        await conn.query(
          `INSERT INTO route_stops (route_id, station_id, stop_order, arrival_offset_minutes, departure_offset_minutes, distance_from_origin_km, halt_minutes, platform_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, s.stationId, s.stopOrder, s.arrivalOffsetMinutes, s.departureOffsetMinutes, s.distanceFromOriginKm, s.haltMinutes, s.platformNumber]
        );
      }
    });

    const [updated] = await query<RowDataPacket[]>('SELECT * FROM routes WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const result = await execute('DELETE FROM routes WHERE id = ?', [Number(req.params.id)]);
    if (result.affectedRows === 0) throw new AppError('Route not found.', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Route deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
