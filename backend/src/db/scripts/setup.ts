import mysql from 'mysql2/promise';
import { env } from '../../config/env.js';
import { runMigrations } from './migrate.js';
import { diagnoseDatabaseError } from '../../utils/errors.js';

function assertSafeIdentifier(value: string, label: string): string {
  if (!/^[a-zA-Z0-9_]+$/.test(value)) {
    throw new Error(`Unsafe ${label}: only alphanumeric and underscore characters are allowed.`);
  }
  return value;
}

export async function runSetup(): Promise<void> {
  const adminUser = env.DB_ADMIN_USER || env.DB_USER;
  const adminPassword = env.DB_ADMIN_PASSWORD ?? env.DB_PASSWORD;
  const dbName = assertSafeIdentifier(env.DB_NAME, 'DB_NAME');
  const appUser = env.DB_USER;

const conn = await mysql.createConnection({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: adminUser,
  password: adminPassword,
  ssl: {
    rejectUnauthorized: false,
  },
  ...({ allowPublicKeyRetrieval: true } as Record<string, unknown>),
});

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    console.log(`✔ Database \`${dbName}\` ensured.`);

    if (env.DB_ADMIN_USER && env.DB_USER !== env.DB_ADMIN_USER) {
      assertSafeIdentifier(appUser, 'DB_USER');
      await conn.query(
        `CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?`,
        [appUser, env.DB_HOST === '127.0.0.1' ? 'localhost' : env.DB_HOST, env.DB_PASSWORD]
      );
      await conn.query(
        `CREATE USER IF NOT EXISTS ?@'127.0.0.1' IDENTIFIED BY ?`,
        [appUser, env.DB_PASSWORD]
      );
      await conn.query(`GRANT ALL PRIVILEGES ON \`${dbName}\`.* TO ?@'localhost'`, [appUser]);
      await conn.query(`GRANT ALL PRIVILEGES ON \`${dbName}\`.* TO ?@'127.0.0.1'`, [appUser]);
      await conn.query('FLUSH PRIVILEGES');
      console.log(`✔ User \`${appUser}\` privileges ensured on \`${dbName}\`.`);
    }
  } finally {
    await conn.end();
  }

  await runMigrations();
}

if (process.argv[1]?.endsWith('setup.ts')) {
  runSetup()
    .then(() => {
      console.log('✔ Database setup complete.');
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
