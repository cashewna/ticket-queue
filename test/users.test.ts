import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Pool } from 'pg';
import { verifyPassword } from '../src/auth/password.js';
import { AppError } from '../src/domain/errors.js';
import { createUser } from '../src/services/users.js';
import { resetDatabase } from './helpers/db.js';

let pool: Pool;

before(async () => {
  pool = await resetDatabase();
});

after(async () => {
  await pool.end();
});

test('a production user is created without demo seeding', async () => {
  const user = await createUser(pool, {
    email: 'First.Agent@Example.com',
    name: 'First Agent',
    role: 'agent',
    password: 'a-long-production-password',
  });

  assert.equal(user.email, 'first.agent@example.com');
  assert.equal(user.role, 'agent');

  const row = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [user.id],
  );
  assert.equal(
    await verifyPassword('a-long-production-password', row.rows[0]?.password_hash ?? ''),
    true,
  );
});

test('duplicate emails are rejected case-insensitively', async () => {
  await createUser(pool, {
    email: 'duplicate@example.com',
    name: 'Duplicate One',
    role: 'requester',
    password: 'a-long-production-password',
  });

  await assert.rejects(
    createUser(pool, {
      email: 'DUPLICATE@example.com',
      name: 'Duplicate Two',
      role: 'requester',
      password: 'a-long-production-password',
    }),
    (error: unknown) =>
      error instanceof AppError && error.code === 'email_taken',
  );
});

test('production passwords must be at least 12 characters', async () => {
  await assert.rejects(
    createUser(pool, {
      email: 'short@example.com',
      name: 'Short Password',
      role: 'requester',
      password: 'too-short',
    }),
    (error: unknown) =>
      error instanceof AppError && error.code === 'validation_failed',
  );
});
