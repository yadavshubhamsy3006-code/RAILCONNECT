import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

const stationSchema = z.object({
  stationCode: z.string().trim().min(2).max(12).transform((v) => v.toUpperCase()),
  stationName: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  zone: z.string().trim().min(1).max(32).default('NR'),
  platformsCount: z.coerce.number().int().min(1).max(40).default(4),
  isActive: z.boolean().default(true),
});

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const activeOnly = req.query.activeOnly === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      conditions.push('(station_code LIKE ? OR station_name LIKE ? OR city LIKE ? OR state LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (activeOnly) {
      conditions.push('is_active = 1');
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [countRow] = await query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM stations ${where}`,
      params
    );
    const rows = await query<RowDataPacket[]>(
      `SELECT id, station_code, station_name, city, state, zone, platforms_count, is_active, created_at, updated_at
       FROM stations ${where}
       ORDER BY station_name ASC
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

router.post('/', authenticate, requireRoles('ADMIN'), validateBody(stationSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof stationSchema>;
    const result = await execute(
      `INSERT INTO stations (station_code, station_name, city, state, zone, platforms_count, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.stationCode, d.stationName, d.city, d.state, d.zone, d.platformsCount, d.isActive ? 1 : 0]
    );

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'STATION_CREATED',
      entityType: 'stations',
      entityId: result.insertId,
      details: `${d.stationCode} - ${d.stationName}`,
      ipAddress: req.ip,
    });

    const [created] = await query<RowDataPacket[]>('SELECT * FROM stations WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireRoles('ADMIN'), validateBody(stationSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof stationSchema>;
    const result = await execute(
      `UPDATE stations
       SET station_code = ?, station_name = ?, city = ?, state = ?, zone = ?, platforms_count = ?, is_active = ?
       WHERE id = ?`,
      [d.stationCode, d.stationName, d.city, d.state, d.zone, d.platformsCount, d.isActive ? 1 : 0, id]
    );
    if (result.affectedRows === 0) {
      throw new AppError('Station not found.', 404, 'NOT_FOUND');
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'STATION_UPDATED',
      entityType: 'stations',
      entityId: id,
      details: `${d.stationCode} - ${d.stationName}`,
      ipAddress: req.ip,
    });

    const [updated] = await query<RowDataPacket[]>('SELECT * FROM stations WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await execute('DELETE FROM stations WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      throw new AppError('Station not found.', 404, 'NOT_FOUND');
    }
    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'STATION_DELETED',
      entityType: 'stations',
      entityId: id,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Station deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
