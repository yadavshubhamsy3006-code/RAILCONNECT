import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { env } from '../config/env.js';
import { execute, getPool, query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';

const router = Router();

router.use(authenticate, requireRoles('ADMIN', 'STUDENT_SQL', 'STAFF'));

const executeSqlSchema = z.object({
  sql: z.string().trim().min(1).max(8000),
  mode: z.enum(['READ_ONLY', 'ADMIN', 'SANDBOX']).default('READ_ONLY'),
});

const saveSqlSchema = z.object({
  queryTitle: z.string().trim().min(2).max(120),
  sqlText: z.string().trim().min(1).max(8000),
  executionMode: z.enum(['READ_ONLY', 'ADMIN', 'SANDBOX']).default('READ_ONLY'),
});

const PRESET_QUERIES = [
  { id: 1, category: 'DQL & Joins', title: 'Train Schedules with Origin & Destination', sql: `SELECT sc.id, t.train_number, t.train_name, r.route_code, o.station_code AS origin, d.station_code AS destination, sc.journey_date, sc.schedule_status\nFROM schedules sc\nINNER JOIN trains t ON t.id = sc.train_id\nINNER JOIN routes r ON r.id = sc.route_id\nINNER JOIN stations o ON o.id = r.origin_station_id\nINNER JOIN stations d ON d.id = r.destination_station_id\nORDER BY sc.journey_date ASC;` },
  { id: 2, category: 'Views', title: 'Schedule Seat Availability View', sql: `SELECT * FROM v_schedule_availability ORDER BY journey_date ASC, train_number ASC;` },
  { id: 3, category: 'Views', title: 'Revenue By Train View', sql: `SELECT * FROM v_revenue_by_train ORDER BY net_revenue DESC;` },
  { id: 4, category: 'Views', title: 'Booking Summary View', sql: `SELECT * FROM v_booking_summary ORDER BY booked_at DESC;` },
  { id: 5, category: 'Views', title: 'Active Waitlist Queue View', sql: `SELECT * FROM v_waitlist_queue ORDER BY journey_date ASC, waitlist_position ASC;` },
  { id: 6, category: 'Aggregates & GROUP BY', title: 'Bookings & Revenue by Coach Class', sql: `SELECT coach_class, COUNT(*) AS total_bookings, SUM(total_fare) AS gross_fare, ROUND(AVG(total_fare), 2) AS avg_fare\nFROM bookings\nGROUP BY coach_class\nORDER BY gross_fare DESC;` },
  { id: 7, category: 'GROUP BY & HAVING', title: 'High-Demand Trains (Bookings >= 1)', sql: `SELECT t.train_number, t.train_name, COUNT(b.id) AS booking_count, COALESCE(SUM(b.total_fare), 0) AS total_sales\nFROM trains t\nLEFT JOIN schedules s ON s.train_id = t.id\nLEFT JOIN bookings b ON b.schedule_id = s.id\nGROUP BY t.id, t.train_number, t.train_name\nHAVING COUNT(b.id) >= 1\nORDER BY total_sales DESC;` },
  { id: 8, category: 'Subqueries', title: 'Trains Above Average Base Fare', sql: `SELECT train_number, train_name, train_type, base_fare_per_km\nFROM trains\nWHERE base_fare_per_km > (SELECT AVG(base_fare_per_km) FROM trains)\nORDER BY base_fare_per_km DESC;` },
  { id: 9, category: 'Correlated Subquery', title: 'Stations with Route Stop Frequency', sql: `SELECT s.station_code, s.station_name, s.city,\n  (SELECT COUNT(*) FROM route_stops rs WHERE rs.station_id = s.id) AS stop_appearances\nFROM stations s\nORDER BY stop_appearances DESC, s.station_name ASC;` },
  { id: 10, category: 'Multi-Table Join', title: 'Passenger Ticket & Allocated Seat Details', sql: `SELECT b.pnr, bp.passenger_name, bp.age, bp.gender, bp.passenger_status, c.coach_code, st.seat_number, st.berth_type\nFROM bookings b\nINNER JOIN booking_passengers bp ON bp.booking_id = b.id\nLEFT JOIN seat_allocations sa ON sa.booking_passenger_id = bp.id AND sa.allocation_status = 'ACTIVE'\nLEFT JOIN seats st ON st.id = sa.seat_id\nLEFT JOIN coaches c ON c.id = st.coach_id\nORDER BY b.booked_at DESC;` },
  { id: 11, category: 'Route Ordering', title: 'Ordered Intermediate Stops per Route', sql: `SELECT r.route_code, rs.stop_order, s.station_code, s.station_name, rs.distance_from_origin_km, rs.halt_minutes, rs.platform_number\nFROM route_stops rs\nINNER JOIN routes r ON r.id = rs.route_id\nINNER JOIN stations s ON s.id = rs.station_id\nORDER BY r.route_code, rs.stop_order;` },
  { id: 12, category: 'Payments & Refunds', title: 'Payment Method Breakdown', sql: `SELECT payment_method, payment_status, COUNT(*) AS txn_count, SUM(amount) AS total_amount\nFROM payments\nGROUP BY payment_method, payment_status;` },
  { id: 13, category: 'Cancellations', title: 'Cancellation & Refund Ledger', sql: `SELECT c.id, b.pnr, b.total_fare, c.cancellation_charge, c.refund_amount, c.refund_status, c.reason, c.cancelled_at\nFROM cancellations c\nINNER JOIN bookings b ON b.id = c.booking_id\nORDER BY c.cancelled_at DESC;` },
  { id: 14, category: 'Stored Procedure', title: 'Call Dashboard Metrics Procedure', sql: `CALL sp_get_dashboard_metrics();` },
  { id: 15, category: 'Stored Procedure', title: 'Segment Availability Procedure (Schedule 1, Stops 1..5)', sql: `CALL sp_get_segment_availability(1, 1, 5);` },
  { id: 16, category: 'Execution Plan', title: 'EXPLAIN Segment Overlap Query', sql: `EXPLAIN SELECT st.id, st.seat_number\nFROM seats st\nINNER JOIN coaches c ON c.id = st.coach_id\nWHERE c.train_id = 1\n  AND NOT EXISTS (\n    SELECT 1 FROM seat_allocations sa\n    WHERE sa.schedule_id = 1 AND sa.seat_id = st.id AND sa.allocation_status = 'ACTIVE'\n  );` },
  { id: 17, category: 'Indexes', title: 'Inspect Seat Allocation Indexes', sql: `SHOW INDEX FROM seat_allocations;` },
  { id: 18, category: 'Schema Metadata', title: 'Inspect Foreign Key Constraints', sql: `SELECT TABLE_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME\nFROM information_schema.KEY_COLUMN_USAGE\nWHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL\nORDER BY TABLE_NAME;` },
  { id: 19, category: 'Triggers', title: 'List Active Database Triggers', sql: `SHOW TRIGGERS;` },
  { id: 20, category: 'Audit Trail', title: 'Recent Trigger & App Audit Logs', sql: `SELECT id, action, entity_type, entity_id, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 25;` },
  { id: 21, category: 'DML (Sandbox Demo)', title: 'Sandbox UPDATE Fare Simulation (Auto-Rolled Back)', sql: `UPDATE trains SET base_fare_per_km = base_fare_per_km * 1.10 WHERE train_type = 'RAJDHANI';` },
  { id: 22, category: 'RBAC', title: 'Roles and Assigned Permissions', sql: `SELECT r.name AS role_name, p.code AS permission_code, p.description\nFROM roles r\nLEFT JOIN role_permissions rp ON rp.role_id = r.id\nLEFT JOIN permissions p ON p.id = rp.permission_id\nORDER BY r.id, p.code;` },
];

function stripLeadingComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*--.*$/gm, '')
    .trim();
}

function hasMultipleStatements(sql: string): boolean {
  const withoutTrailing = sql.trim().replace(/;+\s*$/, '');
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < withoutTrailing.length; i++) {
    const ch = withoutTrailing[i];
    const prev = i > 0 ? withoutTrailing[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
    else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
    else if (ch === ';' && !inSingle && !inDouble) return true;
  }
  return false;
}

router.get('/presets', (_req, res) => {
  res.json({ success: true, data: PRESET_QUERIES });
});

router.get('/explorer', async (_req, res, next) => {
  try {
    const tables = await query<RowDataPacket[]>(
      `SELECT TABLE_NAME, TABLE_ROWS, ENGINE, CREATE_TIME
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME ASC`,
      [env.DB_NAME]
    );
    const columns = await query<RowDataPacket[]>(
      `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME ASC, ORDINAL_POSITION ASC`,
      [env.DB_NAME]
    );
    const views = await query<RowDataPacket[]>(
      `SELECT TABLE_NAME AS view_name, VIEW_DEFINITION
       FROM information_schema.VIEWS
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME ASC`,
      [env.DB_NAME]
    );
    const triggers = await query<RowDataPacket[]>(
      `SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE, ACTION_TIMING, ACTION_STATEMENT
       FROM information_schema.TRIGGERS
       WHERE TRIGGER_SCHEMA = ?
       ORDER BY TRIGGER_NAME ASC`,
      [env.DB_NAME]
    );
    const procedures = await query<RowDataPacket[]>(
      `SELECT ROUTINE_NAME, ROUTINE_TYPE, CREATED
       FROM information_schema.ROUTINES
       WHERE ROUTINE_SCHEMA = ?
       ORDER BY ROUTINE_NAME ASC`,
      [env.DB_NAME]
    );

    const colMap = new Map<string, RowDataPacket[]>();
    for (const c of columns) {
      const list = colMap.get(c.TABLE_NAME) || [];
      list.push(c);
      colMap.set(c.TABLE_NAME, list);
    }

    res.json({
      success: true,
      data: {
        database: env.DB_NAME,
        tables: tables.map((t) => ({ ...t, columns: colMap.get(t.TABLE_NAME) || [] })),
        views,
        triggers,
        procedures,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT id, sql_text, execution_mode, status, execution_time_ms, affected_rows, row_count, error_message, is_saved, query_title, executed_at
       FROM query_history
       WHERE user_id = ?
       ORDER BY executed_at DESC
       LIMIT 50`,
      [req.user!.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/save', validateBody(saveSqlSchema), async (req, res, next) => {
  try {
    const d = req.body as z.infer<typeof saveSqlSchema>;
    const result = await execute(
      `INSERT INTO query_history (user_id, sql_text, execution_mode, status, is_saved, query_title)
       VALUES (?, ?, ?, 'SUCCESS', 1, ?)`,
      [req.user!.id, d.sqlText, d.executionMode, d.queryTitle]
    );
    res.status(201).json({ success: true, id: (result as ResultSetHeader).insertId });
  } catch (err) {
    next(err);
  }
});

router.post('/execute', validateBody(executeSqlSchema), async (req, res, next) => {
  const { sql, mode } = req.body as z.infer<typeof executeSqlSchema>;
  const userId = req.user!.id;
  const isAdmin = req.user!.role === 'ADMIN';
  const effectiveMode = isAdmin ? mode : 'READ_ONLY';

  const cleaned = stripLeadingComments(sql);
  const normalized = cleaned.replace(/;+\s*$/, '').trim();
  const upper = normalized.toUpperCase();

  const logHistory = async (
    status: 'SUCCESS' | 'ERROR' | 'BLOCKED',
    durationMs: number,
    affectedRows: number,
    rowCount: number,
    errorMessage?: string
  ) => {
    await execute(
      `INSERT INTO query_history (user_id, sql_text, execution_mode, status, execution_time_ms, affected_rows, row_count, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, sql, effectiveMode, status, durationMs, affectedRows, rowCount, errorMessage ?? null]
    ).catch(() => undefined);
  };

  try {
    if (!normalized) {
      throw new AppError('SQL query cannot be empty.', 400, 'EMPTY_SQL');
    }

    if (hasMultipleStatements(sql)) {
      await logHistory('BLOCKED', 0, 0, 0, 'Multi-statement SQL execution is blocked for security.');
      throw new AppError('Multi-statement execution (semicolon chaining) is blocked for security.', 403, 'MULTI_STATEMENT_BLOCKED');
    }

    const dangerousAlwaysBlocked = /\b(DROP\s+DATABASE|DROP\s+SCHEMA|SHUTDOWN|CREATE\s+USER|DROP\s+USER|GRANT\s+|REVOKE\s+|INTO\s+OUTFILE|INTO\s+DUMPFILE|LOAD_FILE\s*\()\b/i;
    if (dangerousAlwaysBlocked.test(normalized)) {
      await logHistory('BLOCKED', 0, 0, 0, 'Privileged server-level command blocked.');
      throw new AppError('Server-level destructive or file-access SQL commands are blocked.', 403, 'SQL_BLOCKED');
    }

    if (effectiveMode === 'READ_ONLY') {
      const allowedStart = /^(SELECT|SHOW|DESCRIBE|DESC|EXPLAIN|CALL\s+sp_get_)\b/i.test(upper);
      if (!allowedStart) {
        await logHistory('BLOCKED', 0, 0, 0, 'Only SELECT, SHOW, DESCRIBE, EXPLAIN, or read procedures are allowed in Read-Only mode.');
        throw new AppError(
          'Read-Only mode permits only SELECT, SHOW, DESCRIBE, EXPLAIN, or read-only stored procedures.',
          403,
          'READ_ONLY_VIOLATION'
        );
      }
    } else if (effectiveMode === 'ADMIN') {
      if (/\b(DROP\s+TABLE|TRUNCATE\s+TABLE)\b/i.test(normalized)) {
        await logHistory('BLOCKED', 0, 0, 0, 'DROP TABLE and TRUNCATE TABLE are blocked outside Sandbox.');
        throw new AppError(
          'Destructive DROP TABLE / TRUNCATE TABLE statements are blocked in live Admin mode.',
          403,
          'DESTRUCTIVE_SQL_BLOCKED'
        );
      }
    }

    const start = Date.now();
    const conn = await getPool().getConnection();
    let rows: RowDataPacket[] = [];
    let affectedRows = 0;
    let rolledBackSandbox = false;

    try {
      if (effectiveMode === 'SANDBOX') {
        await conn.beginTransaction();
        const [result] = await conn.query<RowDataPacket[] | ResultSetHeader>({
          sql: normalized,
          timeout: env.SQL_QUERY_TIMEOUT_MS,
        });
        if (Array.isArray(result)) {
          const first = result[0];
          if (Array.isArray(first)) {
            rows = first.slice(0, env.SQL_MAX_ROWS) as RowDataPacket[];
          } else {
            rows = result.slice(0, env.SQL_MAX_ROWS);
          }
        } else {
          affectedRows = result.affectedRows || 0;
        }
        await conn.rollback();
        rolledBackSandbox = true;
      } else {
        const [result] = await conn.query<RowDataPacket[] | ResultSetHeader>({
          sql: normalized,
          timeout: env.SQL_QUERY_TIMEOUT_MS,
        });
        if (Array.isArray(result)) {
          const first = result[0];
          if (Array.isArray(first)) {
            rows = first.slice(0, env.SQL_MAX_ROWS) as RowDataPacket[];
          } else {
            rows = result.slice(0, env.SQL_MAX_ROWS);
          }
        } else {
          affectedRows = result.affectedRows || 0;
        }
      }
    } finally {
      conn.release();
    }

    const executionTimeMs = Date.now() - start;
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    await logHistory('SUCCESS', executionTimeMs, affectedRows, rows.length);

    res.json({
      success: true,
      data: {
        mode: effectiveMode,
        rolledBackSandbox,
        executionTimeMs,
        affectedRows,
        rowCount: rows.length,
        truncated: rows.length >= env.SQL_MAX_ROWS,
        maxRows: env.SQL_MAX_ROWS,
        columns,
        rows,
      },
    });
  } catch (err) {
    if (!(err instanceof AppError)) {
      const msg = err instanceof Error ? err.message : 'SQL execution failed';
      await logHistory('ERROR', 0, 0, 0, msg);
    }
    next(err);
  }
});

export default router;
