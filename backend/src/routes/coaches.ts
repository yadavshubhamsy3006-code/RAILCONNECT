import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { execute, query, withTransaction } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const router = Router();

const coachSchema = z.object({
  trainId: z.coerce.number().int().positive(),
  coachCode: z.string().trim().min(1).max(12).transform((v) => v.toUpperCase()),
  coachClass: z.enum(['1A', '2A', '3A', 'SL', 'CC', 'EC']),
  totalSeats: z.coerce.number().int().min(4).max(120),
  fareMultiplier: z.coerce.number().positive().max(10),
  positionOrder: z.coerce.number().int().min(1).default(1),
});

const berthCycle3A = ['LOWER', 'MIDDLE', 'UPPER', 'LOWER', 'MIDDLE', 'UPPER', 'SIDE_LOWER', 'SIDE_UPPER'];
const berthCycle2A = ['LOWER', 'UPPER', 'LOWER', 'UPPER', 'SIDE_LOWER', 'SIDE_UPPER'];
const berthCycleCC = ['WINDOW', 'AISLE', 'MIDDLE_SEAT', 'AISLE', 'WINDOW'];

router.get('/', async (req, res, next) => {
  try {
    const trainId = req.query.trainId ? Number(req.query.trainId) : null;
    const rows = await query<RowDataPacket[]>(
      `SELECT c.*, t.train_number, t.train_name,
              (SELECT COUNT(*) FROM seats s WHERE s.coach_id = c.id AND s.is_active = 1) AS active_seats
       FROM coaches c
       INNER JOIN trains t ON t.id = c.train_id
       ${trainId ? 'WHERE c.train_id = ?' : ''}
       ORDER BY t.train_number ASC, c.position_order ASC`,
      trainId ? [trainId] : []
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, requireRoles('ADMIN'), validateBody(coachSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof coachSchema>;
    const coachId = await withTransaction(async (conn) => {
      const [ins] = await conn.query<ResultSetHeader>(
        `INSERT INTO coaches (train_id, coach_code, coach_class, total_seats, fare_multiplier, position_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [d.trainId, d.coachCode, d.coachClass, d.totalSeats, d.fareMultiplier, d.positionOrder]
      );
      const cycle = d.coachClass === 'CC' || d.coachClass === 'EC' ? berthCycleCC : d.coachClass === '2A' || d.coachClass === '1A' ? berthCycle2A : berthCycle3A;
      for (let s = 1; s <= d.totalSeats; s++) {
        await conn.query(
          'INSERT INTO seats (coach_id, seat_number, berth_type, is_active) VALUES (?, ?, ?, 1)',
          [ins.insertId, s, cycle[(s - 1) % cycle.length]]
        );
      }
      return ins.insertId;
    });

    const [created] = await query<RowDataPacket[]>('SELECT * FROM coaches WHERE id = ?', [coachId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireRoles('ADMIN'), validateBody(coachSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof coachSchema>;
    const result = await execute(
      `UPDATE coaches SET train_id = ?, coach_code = ?, coach_class = ?, fare_multiplier = ?, position_order = ? WHERE id = ?`,
      [d.trainId, d.coachCode, d.coachClass, d.fareMultiplier, d.positionOrder, id]
    );
    if (result.affectedRows === 0) throw new AppError('Coach not found.', 404, 'NOT_FOUND');
    const [updated] = await query<RowDataPacket[]>('SELECT * FROM coaches WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const result = await execute('DELETE FROM coaches WHERE id = ?', [Number(req.params.id)]);
    if (result.affectedRows === 0) throw new AppError('Coach not found.', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Coach deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
