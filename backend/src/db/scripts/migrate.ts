import mysql from 'mysql2/promise';
import path from 'node:path';
import { env } from '../../config/env.js';
import { runSqlFile } from './sqlRunner.js';
import { diagnoseDatabaseError } from '../../utils/errors.js';

export async function runMigrations(): Promise<void> {
  const sqlDir = path.join(env.backendRoot, 'src', 'db', 'sql');
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_ADMIN_USER || env.DB_USER,
    password: env.DB_ADMIN_PASSWORD ?? env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl:{
      rejectUnauthorized:false ,
    },
    multipleStatements: false,
    ...( { allowPublicKeyRetrieval: true } as Record<string, unknown> ),
  });

  try {
    const files = [
      '001_schema.sql',
      '002_views.sql',
      '003_triggers.sql',
      '004_procedures.sql',
    ];

    for (const file of files) {
      const count = await runSqlFile(conn, path.join(sqlDir, file));
      await conn.query(
        'INSERT INTO schema_migrations (migration_name) VALUES (?) ON DUPLICATE KEY UPDATE applied_at = CURRENT_TIMESTAMP',
        [file]
      );
      console.log(`✔ Applied ${file} (${count} statements)`);
    }
  } finally {
    await conn.end();
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('migrate.ts')) {
  runMigrations()
    .then(() => {
      console.log('✔ Database migrations complete.');
      process.exit(0);
    })
    .catch((err) => {
      const diag = diagnoseDatabaseError(err);
      console.error(`\n✖ ${diag.title}: ${diag.possibleReason}`);
      console.error('Suggested solutions:\n' + diag.suggestedSolutions.map((s, i) => `  ${i + 1}. ${s}`).join('\n'));
      console.error('\nRaw error:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
