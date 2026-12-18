import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('Express API Security, Health & Validation', () => {
  it('GET /api/health returns structured API and DB status without leaking secrets', async () => {
    const res = await request(app).get('/api/health');
    assert.ok(res.status === 200 || res.status === 503);
    assert.equal(res.body.api, 'ONLINE');
    assert.ok('database' in res.body);
    assert.equal(JSON.stringify(res.body).includes('password'), false);
  });

  it('POST /api/auth/login validates input via Zod', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: '' });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('GET /api/admin/dashboard blocks unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/admin/dashboard');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  it('POST /api/sql/execute blocks unauthenticated requests with 401', async () => {
    const res = await request(app).post('/api/sql/execute').send({ sql: 'SELECT 1' });
    assert.equal(res.status, 401);
  });

  it('GET /api/unknown-route returns structured 404 JSON', async () => {
    const res = await request(app).get('/api/nonexistent-endpoint');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });
});
