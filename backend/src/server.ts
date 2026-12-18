import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabaseHealth, closePool } from './config/database.js';
import { logger } from './utils/logger.js';

const app = createApp();

const server = app.listen(env.PORT, async () => {
  logger.info(`RAILCONNECT API listening on http://localhost:${env.PORT}`, {
    env: env.NODE_ENV,
  });

  const db = await checkDatabaseHealth();
  if (db.connected) {
    logger.info('Initial database connectivity verified', {
      database: db.database,
      serverVersion: db.serverVersion,
      latencyMs: db.latencyMs,
    });
  } else {
    logger.warn('Database connectivity warning on startup', {
      reason: db.diagnostic?.possibleReason || 'Unable to connect to MariaDB/MySQL',
    });
  }
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}, closing HTTP server and DB pool...`);
  server.close(async () => {
    await closePool().catch(() => undefined);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
