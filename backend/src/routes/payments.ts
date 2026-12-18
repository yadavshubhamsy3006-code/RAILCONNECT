import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, requireRoles('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim();
    const method = String(req.query.method || '').trim();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status) {
      conditions.push('p.payment_status = ?');
      params.push(status);
    }
    if (method) {
      conditions.push('p.payment_method = ?');
      params.push(method);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query<RowDataPacket[]>(
      `SELECT p.*, b.pnr, b.booking_status, u.full_name AS passenger_user, u.email
       FROM payments p
       INNER JOIN bookings b ON b.id = p.booking_id
       INNER JOIN users u ON u.id = b.user_id
       ${where}
       ORDER BY p.created_at DESC
       LIMIT 200`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
