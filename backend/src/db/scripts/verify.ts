import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { checkDatabaseHealth, query, withTransaction, closePool } from '../../config/database.js';
import { env } from '../../config/env.js';

const EXPECTED_TABLES = [
  'roles', 'permissions', 'role_permissions', 'users', 'passengers',
  'stations', 'trains', 'routes', 'route_stops', 'schedules',
  'coaches', 'seats', 'bookings', 'booking_passengers', 'seat_allocations',
  'payments', 'cancellations', 'waitlist', 'notifications', 'audit_logs',
  'query_history', 'schema_migrations',
];

const EXPECTED_VIEWS = [
  'v_schedule_availability', 'v_booking_summary', 'v_revenue_by_train', 'v_waitlist_queue',
];

const EXPECTED_TRIGGERS = [
  'trg_trains_after_insert', 'trg_trains_after_update',
  'trg_bookings_after_insert', 'trg_bookings_after_update',
  'trg_cancellations_after_insert', 'trg_seat_allocations_before_insert',
];

const EXPECTED_PROCEDURES = ['sp_get_segment_availability', 'sp_get_dashboard_metrics'];

export async function verifyDatabase(): Promise<void> {
  console.log('1. Checking database health (SELECT 1)...');
  const health = await checkDatabaseHealth();
  if (!health.connected) {
    console.error(`✖ ${health.diagnostic?.title || 'DB FAILED'}: ${health.diagnostic?.possibleReason}`);
    if (health.diagnostic?.suggestedSolutions) {
      health.diagnostic.suggestedSolutions.forEach((s, i) => console.error(`   ${i + 1}. ${s}`));
    }
    throw new Error('Database connection verification failed.');
  }
  console.log(`✔ Connected to ${health.database} (${health.serverVersion}) in ${health.latencyMs}ms`);

  console.log('2. Verifying expected tables...');
  const tableRows = await query<(RowDataPacket & { TABLE_NAME: string })[]>(
    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
    [env.DB_NAME]
  );
  const existingTables = new Set(tableRows.map((r) => r.TABLE_NAME));
  const missingTables = EXPECTED_TABLES.filter((t) => !existingTables.has(t));
  if (missingTables.length > 0) {
    throw new Error(`Missing tables: ${missingTables.join(', ')}`);
  }
  console.log(`✔ All ${EXPECTED_TABLES.length} tables verified.`);

  console.log('3. Verifying foreign keys, views, triggers, and stored procedures...');
  const fkRows = await query<(RowDataPacket & { cnt: number })[]>(
    `SELECT COUNT(*) AS cnt FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
    [env.DB_NAME]
  );
  if ((fkRows[0]?.cnt || 0) < 15) {
    throw new Error(`Expected >= 15 foreign keys, found ${fkRows[0]?.cnt || 0}`);
  }

  const viewRows = await query<(RowDataPacket & { TABLE_NAME: string })[]>(
    `SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA = ?`,
    [env.DB_NAME]
  );
  const viewSet = new Set(viewRows.map((v) => v.TABLE_NAME));
  const missingViews = EXPECTED_VIEWS.filter((v) => !viewSet.has(v));
  if (missingViews.length > 0) throw new Error(`Missing views: ${missingViews.join(', ')}`);

  const trigRows = await query<(RowDataPacket & { TRIGGER_NAME: string })[]>(
    `SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?`,
    [env.DB_NAME]
  );
  const trigSet = new Set(trigRows.map((t) => t.TRIGGER_NAME));
  const missingTrigs = EXPECTED_TRIGGERS.filter((t) => !trigSet.has(t));
  if (missingTrigs.length > 0) throw new Error(`Missing triggers: ${missingTrigs.join(', ')}`);

  const procRows = await query<(RowDataPacket & { ROUTINE_NAME: string })[]>(
    `SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ? AND ROUTINE_TYPE = 'PROCEDURE'`,
    [env.DB_NAME]
  );
  const procSet = new Set(procRows.map((p) => p.ROUTINE_NAME));
  const missingProcs = EXPECTED_PROCEDURES.filter((p) => !procSet.has(p));
  if (missingProcs.length > 0) throw new Error(`Missing procedures: ${missingProcs.join(', ')}`);

  console.log(`✔ Foreign keys (${fkRows[0].cnt}), Views (${viewSet.size}), Triggers (${trigSet.size}), Procedures (${procSet.size}) verified.`);

  console.log('4. Verifying seed data...');
  const [counts] = await query<(RowDataPacket & { trains: number; stations: number; schedules: number })[]>(
    'SELECT (SELECT COUNT(*) FROM trains) AS trains, (SELECT COUNT(*) FROM stations) AS stations, (SELECT COUNT(*) FROM schedules) AS schedules'
  );
  console.log(`✔ Seed counts -> Trains: ${counts.trains}, Stations: ${counts.stations}, Schedules: ${counts.schedules}`);

  console.log('5. Verifying INSERT / SELECT / UPDATE / DELETE round-trip inside isolated test transaction...');
  await withTransaction(async (conn) => {
    const code = 'TST99';
    const [ins] = await conn.query<ResultSetHeader>(
      `INSERT INTO stations (station_code, station_name, city, state, zone, platforms_count) VALUES (?, 'Verify Station', 'VerifyCity', 'VerifyState', 'NR', 2)`,
      [code]
    );
    const id = ins.insertId;
    const [sel] = await conn.query<(RowDataPacket & { station_name: string })[]>(
      'SELECT station_name FROM stations WHERE id = ?',
      [id]
    );
    if (sel[0]?.station_name !== 'Verify Station') throw new Error('SELECT check failed');

    await conn.query('UPDATE stations SET station_name = ? WHERE id = ?', ['Verify Updated', id]);
    const [sel2] = await conn.query<(RowDataPacket & { station_name: string })[]>(
      'SELECT station_name FROM stations WHERE id = ?',
      [id]
    );
    if (sel2[0]?.station_name !== 'Verify Updated') throw new Error('UPDATE check failed');

    await conn.query('DELETE FROM stations WHERE id = ?', [id]);
    const [sel3] = await conn.query<RowDataPacket[]>('SELECT id FROM stations WHERE id = ?', [id]);
    if (sel3.length !== 0) throw new Error('DELETE check failed');
  });
  console.log('✔ Real MariaDB/MySQL INSERT, SELECT, UPDATE, DELETE round-trip verified!');
}

if (process.argv[1]?.endsWith('verify.ts')) {
  verifyDatabase()
    .then(async () => {
      await closePool();
      console.log('\n✔ ALL DATABASE CHECKS PASSED.');
      process.exit(0);
    })
    .catch(async (err) => {
      await closePool().catch(() => undefined);
      console.error('\n✖ Verification failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
