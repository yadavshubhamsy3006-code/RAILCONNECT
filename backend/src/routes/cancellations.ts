import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, requireRoles('ADMIN', 'STAFF'), async (_req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT c.*, b.pnr, b.total_fare, t.train_number, t.train_name, u.full_name AS cancelled_by_name
       FROM cancellations c
       INNER JOIN bookings b ON b.id = c.booking_id
       INNER JOIN schedules sc ON sc.id = b.schedule_id
       INNER JOIN trains t ON t.id = sc.train_id
       INNER JOIN users u ON u.id = c.cancelled_by_user_id
       ORDER BY c.cancelled_at DESC
       LIMIT 200`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
