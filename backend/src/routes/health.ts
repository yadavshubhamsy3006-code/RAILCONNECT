import { Router } from 'express';
import { checkDatabaseHealth } from '../config/database.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', async (_req, res) => {
  const dbHealth = await checkDatabaseHealth();
  const statusCode = dbHealth.connected ? 200 : 503;

  res.status(statusCode).json({
    success: dbHealth.connected,
    status: dbHealth.connected ? 'OK' : 'DEGRADED',
    api: 'ONLINE',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    database: {
      connected: dbHealth.connected,
      name: dbHealth.database,
      serverVersion: dbHealth.serverVersion,
      latencyMs: dbHealth.latencyMs,
      ...(dbHealth.diagnostic ? { diagnostic: dbHealth.diagnostic } : {}),
    },
  });
});

router.get('/database', async (_req, res) => {
  const dbHealth = await checkDatabaseHealth();
  res.status(dbHealth.connected ? 200 : 503).json({
    success: dbHealth.connected,
    queryExecuted: 'SELECT 1 AS ok, VERSION() AS version, DATABASE() AS db',
    ...dbHealth,
    timestamp: new Date().toISOString(),
  });
});

export default router;
