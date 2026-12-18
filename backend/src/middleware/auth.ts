import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';
import { query } from '../config/database.js';
import { AppError } from '../utils/errors.js';

export type RoleName = 'ADMIN' | 'STAFF' | 'PASSENGER' | 'STUDENT_SQL';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: RoleName;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: number;
  email: string;
  role: RoleName;
}

export function signToken(user: { id: number; email: string; role: RoleName }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required. Please log in.', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, env.JWT_SECRET) as unknown as JwtPayload;

    const rows = await query<
      (RowDataPacket & { id: number; email: string; full_name: string; role_name: RoleName; is_active: number })[]
    >(
      `SELECT u.id, u.email, u.full_name, r.name AS role_name, u.is_active
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [decoded.sub]
    );

    const userRow = rows[0];
    if (!userRow || !userRow.is_active) {
      throw new AppError('User account is inactive or no longer exists.', 401, 'UNAUTHORIZED');
    }

    const permRows = await query<(RowDataPacket & { code: string })[]>(
      `SELECT p.code
       FROM permissions p
       INNER JOIN role_permissions rp ON rp.permission_id = p.id
       INNER JOIN roles r ON r.id = rp.role_id
       WHERE r.name = ?`,
      [userRow.role_name]
    );

    req.user = {
      id: userRow.id,
      email: userRow.email,
      fullName: userRow.full_name,
      role: userRow.role_name,
      permissions: permRows.map((p) => p.code),
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError('Invalid or expired session token. Please log in again.', 401, 'INVALID_TOKEN'));
  }
}

export function requireRoles(...allowedRoles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(`Access denied. Required role: ${allowedRoles.join(' or ')}.`, 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}
