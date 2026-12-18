import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { execute, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

router.use(authenticate, requireRoles('ADMIN', 'STAFF'));

router.get('/dashboard', async (_req, res, next) => {
  try {
    const [kpis] = await query<RowDataPacket[]>(
      `SELECT
        (SELECT COUNT(*) FROM trains) AS total_trains,
        (SELECT COUNT(*) FROM trains WHERE status = 'ACTIVE') AS active_trains,
        (SELECT COUNT(*) FROM stations WHERE is_active = 1) AS total_stations,
        (SELECT COUNT(*) FROM passengers) AS total_passengers,
        (SELECT COUNT(*) FROM bookings) AS total_bookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'CONFIRMED') AS confirmed_bookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'WAITLISTED') AS waitlisted_bookings,
        (SELECT COUNT(*) FROM bookings WHERE booking_status = 'CANCELLED') AS cancelled_bookings,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE payment_status = 'SUCCESS') AS gross_revenue,
        (SELECT COALESCE(SUM(refund_amount), 0) FROM cancellations) AS total_refunds,
        (SELECT COUNT(*) FROM seats WHERE is_active = 1) AS total_seats,
        (SELECT COUNT(DISTINCT seat_id) FROM seat_allocations WHERE allocation_status = 'ACTIVE') AS occupied_seats,
        (SELECT COUNT(*) FROM waitlist WHERE status = 'WAITING') AS waiting_list_count`
    );

    const bookingTrends = await query<RowDataPacket[]>(
      `SELECT
        DATE_FORMAT(booked_at, '%Y-%m-%d') AS date,
        COUNT(*) AS total_bookings,
        SUM(CASE WHEN booking_status = 'CONFIRMED' THEN 1 ELSE 0 END) AS confirmed,
        SUM(CASE WHEN booking_status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled,
        COALESCE(SUM(total_fare), 0) AS revenue
       FROM bookings
       GROUP BY DATE_FORMAT(booked_at, '%Y-%m-%d')
       ORDER BY date ASC
       LIMIT 14`
    );

    const trainOccupancy = await query<RowDataPacket[]>(
      `SELECT
        t.train_number,
        t.train_name,
        COALESCE(SUM(c.total_seats), 0) AS total_seats,
        COUNT(DISTINCT CASE WHEN sa.allocation_status = 'ACTIVE' THEN sa.seat_id END) AS occupied_seats
       FROM trains t
       LEFT JOIN coaches c ON c.train_id = t.id
       LEFT JOIN schedules sc ON sc.train_id = t.id
       LEFT JOIN seat_allocations sa ON sa.schedule_id = sc.id AND sa.allocation_status = 'ACTIVE'
       GROUP BY t.id, t.train_number, t.train_name
       ORDER BY t.train_number ASC`
    );

    const paymentStats = await query<RowDataPacket[]>(
      `SELECT payment_method AS method, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
       FROM payments
       GROUP BY payment_method`
    );

    const revenueByTrain = await query<RowDataPacket[]>(
      'SELECT * FROM v_revenue_by_train ORDER BY net_revenue DESC'
    );

    res.json({
      success: true,
      data: {
        kpis: {
          ...kpis,
          available_seats: Math.max(0, Number(kpis.total_seats || 0) - Number(kpis.occupied_seats || 0)),
          net_revenue: Number(kpis.gross_revenue || 0) - Number(kpis.total_refunds || 0),
        },
        bookingTrends,
        trainOccupancy,
        paymentStats,
        revenueByTrain,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const rows = await query<RowDataPacket[]>(
      `SELECT a.*, u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_user_id
       ORDER BY a.created_at DESC
       LIMIT ?`,
      [limit]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/roles', requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const roles = await query<RowDataPacket[]>('SELECT * FROM roles ORDER BY id ASC');
    const perms = await query<RowDataPacket[]>(
      `SELECT rp.role_id, p.code, p.description
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id`
    );
    const byRole = new Map<number, RowDataPacket[]>();
    for (const p of perms) {
      const list = byRole.get(p.role_id) || [];
      list.push(p);
      byRole.set(p.role_id, list);
    }
    res.json({
      success: true,
      data: roles.map((r) => ({ ...r, permissions: byRole.get(r.id) || [] })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', requireRoles('ADMIN'), async (_req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at, u.created_at,
              r.id AS role_id, r.name AS role_name
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       ORDER BY u.created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(20).optional(),
  password: z.string().min(6),
  roleId: z.coerce.number().int().positive(),
});

router.post('/users', requireRoles('ADMIN'), validateBody(createUserSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof createUserSchema>;
    const hash = await bcrypt.hash(d.password, 10);
    const resUser = await execute(
      'INSERT INTO users (full_name, email, phone, password_hash, role_id) VALUES (?, ?, ?, ?, ?)',
      [d.fullName, d.email.toLowerCase(), d.phone ?? null, hash, d.roleId]
    );
    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'ADMIN_USER_CREATED',
      entityType: 'users',
      entityId: (resUser as ResultSetHeader).insertId,
      details: d.email.toLowerCase(),
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, id: (resUser as ResultSetHeader).insertId });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/role', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const roleId = Number(req.body?.roleId);
    if (!roleId) throw new AppError('roleId is required.', 400, 'VALIDATION_ERROR');
    const id = Number(req.params.id);
    if (id === req.user!.id) {
      throw new AppError('You cannot change your own admin role.', 400, 'SELF_ROLE_LOCK');
    }
    const result = await execute('UPDATE users SET role_id = ? WHERE id = ?', [roleId, id]);
    if (result.affectedRows === 0) throw new AppError('User not found.', 404, 'NOT_FOUND');
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/status', requireRoles('ADMIN'), async (req, res, next) => {
  try {
    const isActive = Boolean(req.body?.isActive);
    const id = Number(req.params.id);
    if (id === req.user!.id && !isActive) {
      throw new AppError('You cannot deactivate your own active admin account.', 400, 'SELF_DEACTIVATE_LOCK');
    }
    const result = await execute('UPDATE users SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, id]);
    if (result.affectedRows === 0) throw new AppError('User not found.', 404, 'NOT_FOUND');
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
