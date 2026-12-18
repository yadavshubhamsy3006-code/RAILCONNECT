import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseDatabaseError } from '../src/utils/errors.js';
import { parseSqlStatements } from '../src/db/scripts/sqlRunner.js';

describe('Database Error Diagnostics', () => {
  it('diagnoses ECONNREFUSED accurately', () => {
    const diag = diagnoseDatabaseError({ code: 'ECONNREFUSED' });
    assert.equal(diag.title, 'DATABASE CONNECTION FAILED');
    assert.equal(diag.httpStatus, 503);
    assert.match(diag.possibleReason, /Connection refused/);
  });

  it('diagnoses access denied errors (1045)', () => {
    const diag = diagnoseDatabaseError({ code: 'ER_ACCESS_DENIED_ERROR', errno: 1045 });
    assert.equal(diag.code, 'ER_ACCESS_DENIED_ERROR');
    assert.match(diag.possibleReason, /Access denied/);
  });

  it('diagnoses missing database (1049)', () => {
    const diag = diagnoseDatabaseError({ code: 'ER_BAD_DB_ERROR', errno: 1049 });
    assert.equal(diag.title, 'DATABASE NOT FOUND');
  });

  it('diagnoses duplicate record (1062)', () => {
    const diag = diagnoseDatabaseError({ code: 'ER_DUP_ENTRY', errno: 1062 });
    assert.equal(diag.httpStatus, 409);
  });

  it('diagnoses foreign key constraint errors (1451)', () => {
    const diag = diagnoseDatabaseError({ code: 'ER_ROW_IS_REFERENCED_2', errno: 1451 });
    assert.equal(diag.httpStatus, 409);
    assert.match(diag.title, /FOREIGN KEY/);
  });
});

describe('SQL Delimiter Statement Parser', () => {
  it('splits standard and DELIMITER // trigger blocks cleanly', () => {
    const raw = `
      -- comment
      DROP TRIGGER IF EXISTS trg_demo;
      DELIMITER //
      CREATE TRIGGER trg_demo AFTER INSERT ON trains FOR EACH ROW
      BEGIN
        INSERT INTO audit_logs (action) VALUES ('A');
      END //
      DELIMITER ;
      SELECT 1;
    `;
    const stmts = parseSqlStatements(raw);
    assert.equal(stmts.length, 3);
    assert.equal(stmts[0], 'DROP TRIGGER IF EXISTS trg_demo');
    assert.ok(stmts[1].includes('CREATE TRIGGER trg_demo'));
    assert.ok(stmts[1].includes("VALUES ('A');"));
    assert.equal(stmts[2], 'SELECT 1');
  });
});
