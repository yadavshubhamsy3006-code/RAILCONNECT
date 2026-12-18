import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { execute, query, withTransaction } from '../config/database.js';
import { authenticate, signToken, type RoleName } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import { recordAuditLog } from '../utils/audit.js';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(7).max(20).optional(),
  password: z.string().min(6).max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

router.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const { fullName, email, phone, password } = req.body as z.infer<typeof registerSchema>;

    const existing = await query<RowDataPacket[]>('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existing.length > 0) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const createdUser = await withTransaction(async (conn) => {
      const [roles] = await conn.query<(RowDataPacket & { id: number })[]>(
        "SELECT id FROM roles WHERE name = 'PASSENGER' LIMIT 1"
      );
      if (roles.length === 0) {
        throw new AppError('System role PASSENGER not initialized. Run db:seed first.', 500, 'ROLE_MISSING');
      }

      const [resUser] = await conn.query<ResultSetHeader>(
        `INSERT INTO users (full_name, email, phone, password_hash, role_id) VALUES (?, ?, ?, ?, ?)`,
        [fullName, email.toLowerCase(), phone ?? null, passwordHash, roles[0].id]
      );

      await conn.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES (?, 'Welcome to RailConnect', 'Your passenger account is ready. Search trains and book tickets seamlessly.', 'SUCCESS')`,
        [resUser.insertId]
      );

      return { id: resUser.insertId, fullName, email: email.toLowerCase(), role: 'PASSENGER' as RoleName };
    });

    const token = signToken(createdUser);
    await recordAuditLog({
      actorUserId: createdUser.id,
      action: 'USER_REGISTERED',
      entityType: 'users',
      entityId: createdUser.id,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      token,
      user: { ...createdUser, permissions: [] },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const rows = await query<
      (RowDataPacket & {
        id: number;
        full_name: string;
        email: string;
        phone: string | null;
        password_hash: string;
        role_name: RoleName;
        is_active: number;
      })[]
    >(
      `SELECT u.id, u.full_name, u.email, u.phone, u.password_hash, r.name AS role_name, u.is_active
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.email = ?`,
      [email.toLowerCase()]
    );

    const user = rows[0];
    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }
    if (!user.is_active) {
      throw new AppError('This account has been deactivated. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
    }

    const matches = await bcrypt.compare(password, user.password_hash);
    if (!matches) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    await execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const permRows = await query<(RowDataPacket & { code: string })[]>(
      `SELECT p.code
       FROM permissions p
       INNER JOIN role_permissions rp ON rp.permission_id = p.id
       INNER JOIN roles r ON r.id = rp.role_id
       WHERE r.name = ?`,
      [user.role_name]
    );

    const token = signToken({ id: user.id, email: user.email, role: user.role_name });

    await recordAuditLog({
      actorUserId: user.id,
      action: 'USER_LOGIN',
      entityType: 'users',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role_name,
        permissions: permRows.map((p) => p.code),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    res.json({ success: true, user: req.user });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await recordAuditLog({
      actorUserId: req.user!.id,
      action: 'USER_LOGOUT',
      entityType: 'users',
      entityId: req.user!.id,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications', authenticate, async (req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT id, title, message, type, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.user!.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
  try {
    await execute(
      'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [Number(req.params.id), req.user!.id]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
