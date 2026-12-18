import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const router = Router();

const seatPatchSchema = z.object({
  berthType: z.enum(['LOWER', 'MIDDLE', 'UPPER', 'SIDE_LOWER', 'SIDE_UPPER', 'WINDOW', 'AISLE', 'MIDDLE_SEAT']).optional(),
  isActive: z.boolean().optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const coachId = req.query.coachId ? Number(req.query.coachId) : null;
    const trainId = req.query.trainId ? Number(req.query.trainId) : null;
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (coachId) {
      conditions.push('s.coach_id = ?');
      params.push(coachId);
    }
    if (trainId) {
      conditions.push('c.train_id = ?');
      params.push(trainId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query<RowDataPacket[]>(
      `SELECT s.*, c.coach_code, c.coach_class, t.id AS train_id, t.train_number, t.train_name
       FROM seats s
       INNER JOIN coaches c ON c.id = s.coach_id
       INNER JOIN trains t ON t.id = c.train_id
       ${where}
       ORDER BY t.train_number ASC, c.position_order ASC, s.seat_number ASC
       LIMIT 300`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', authenticate, requireRoles('ADMIN'), validateBody(seatPatchSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof seatPatchSchema>;
    const updates: string[] = [];
    const params: unknown[] = [];

    if (d.berthType !== undefined) {
      updates.push('berth_type = ?');
      params.push(d.berthType);
    }
    if (d.isActive !== undefined) {
      updates.push('is_active = ?');
      params.push(d.isActive ? 1 : 0);
    }
    if (updates.length === 0) throw new AppError('No seat updates specified.', 400, 'EMPTY_UPDATE');

    params.push(id);
    const result = await execute(`UPDATE seats SET ${updates.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) throw new AppError('Seat not found.', 404, 'NOT_FOUND');

    const [updated] = await query<RowDataPacket[]>('SELECT * FROM seats WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
