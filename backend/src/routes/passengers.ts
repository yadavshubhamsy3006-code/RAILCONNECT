import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2/promise';
import { execute, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const router = Router();

const passengerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  age: z.coerce.number().int().min(1).max(120),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(20).optional(),
  idProofType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID', 'DRIVING_LICENSE']).optional(),
  idProofNumber: z.string().trim().max(64).optional(),
  address: z.string().trim().max(255).optional(),
});

router.get('/', authenticate, requireRoles('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const where = search ? 'WHERE (p.full_name LIKE ? OR p.email LIKE ? OR p.phone LIKE ?)' : '';
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];

    const [countRow] = await query<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) AS total FROM passengers p ${where}`,
      params
    );
    const rows = await query<RowDataPacket[]>(
      `SELECT p.*, u.email AS account_email
       FROM passengers p
       LEFT JOIN users u ON u.id = p.user_id
       ${where}
       ORDER BY p.created_at DESC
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

router.post('/', authenticate, requireRoles('ADMIN', 'STAFF'), validateBody(passengerSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof passengerSchema>;
    const result = await execute(
      `INSERT INTO passengers (full_name, age, gender, email, phone, id_proof_type, id_proof_number, address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.fullName, d.age, d.gender, d.email || null, d.phone || null, d.idProofType || null, d.idProofNumber || null, d.address || null]
    );
    const [created] = await query<RowDataPacket[]>('SELECT * FROM passengers WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, requireRoles('ADMIN', 'STAFF'), validateBody(passengerSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const d = req.body as z.infer<typeof passengerSchema>;
    const result = await execute(
      `UPDATE passengers SET full_name = ?, age = ?, gender = ?, email = ?, phone = ?, id_proof_type = ?, id_proof_number = ?, address = ? WHERE id = ?`,
      [d.fullName, d.age, d.gender, d.email || null, d.phone || null, d.idProofType || null, d.idProofNumber || null, d.address || null, id]
    );
    if (result.affectedRows === 0) throw new AppError('Passenger not found.', 404, 'NOT_FOUND');
    const [updated] = await query<RowDataPacket[]>('SELECT * FROM passengers WHERE id = ?', [id]);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const result = await execute('DELETE FROM passengers WHERE id = ?', [Number(req.params.id)]);
    if (result.affectedRows === 0) throw new AppError('Passenger not found.', 404, 'NOT_FOUND');
    res.json({ success: true, message: 'Passenger deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
