import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { env } from './env.js';
import { logger } from '../utils/logger.js';
import { diagnoseDatabaseError } from '../utils/errors.js';

let pool: Pool | null = null;
let lastDbError: { code: string; reason: string; timestamp: string } | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      waitForConnections: true,
      connectionLimit: env.DB_CONNECTION_LIMIT,
      maxIdle: env.DB_CONNECTION_LIMIT,
      idleTimeout: 60000,
      queueLimit: 0,
      connectTimeout: env.DB_CONNECT_TIMEOUT_MS,
      ssl: {
    rejectUnauthorized: false
},
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      multipleStatements: false,
      decimalNumbers: true,
      // Required for MySQL 8.0 caching_sha2_password over local non-TLS connections
      ...( { allowPublicKeyRetrieval: true } as Record<string, unknown> ),
    });

    logger.info('MariaDB/MySQL connection pool initialized', {
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      connectionLimit: env.DB_CONNECTION_LIMIT,
    });
  }
  return pool;
}

export async function query<T extends RowDataPacket[]>(
  sql: string,
  params: unknown[] = []
): Promise<T> {
  const activePool = getPool();
  try {
    const [rows] = await activePool.query<T>({
      sql,
      values: params,
      timeout: env.DB_QUERY_TIMEOUT_MS,
    });
    lastDbError = null;
    return rows;
  } catch (err) {
    const diag = diagnoseDatabaseError(err);
    lastDbError = { code: diag.code, reason: diag.possibleReason, timestamp: new Date().toISOString() };
    logger.error('Database query failed', { code: diag.code, reason: diag.possibleReason });
    throw err;
  }
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<ResultSetHeader> {
  const activePool = getPool();
  try {
    const [result] = await activePool.execute<ResultSetHeader>({
      sql,
      values: params,
      timeout: env.DB_QUERY_TIMEOUT_MS,
    });
    lastDbError = null;
    return result;
  } catch (err) {
    const diag = diagnoseDatabaseError(err);
    lastDbError = { code: diag.code, reason: diag.possibleReason, timestamp: new Date().toISOString() };
    logger.error('Database execute failed', { code: diag.code, reason: diag.possibleReason });
    throw err;
  }
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (rollbackErr) {
      logger.error('Transaction rollback failed', {
        message: rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr),
      });
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  database: string;
  serverVersion: string | null;
  latencyMs: number;
  diagnostic?: ReturnType<typeof diagnoseDatabaseError>;
  lastError?: typeof lastDbError;
}> {
  const start = Date.now();
  try {
    const rows = await query<(RowDataPacket & { ok: number; version: string; db: string })[]>(
      'SELECT 1 AS ok, VERSION() AS version, DATABASE() AS db'
    );
    const first = rows[0];
    return {
      connected: first?.ok === 1,
      database: first?.db || env.DB_NAME,
      serverVersion: first?.version || null,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    const diag = diagnoseDatabaseError(err);
    return {
      connected: false,
      database: env.DB_NAME,
      serverVersion: null,
      latencyMs: Date.now() - start,
      diagnostic: diag,
      lastError: lastDbError,
    };
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    const current = pool;
    pool = null;
    await current.end();
    logger.info('Database connection pool closed gracefully');
  }
}
