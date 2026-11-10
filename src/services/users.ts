import type { Pool } from 'pg';
import { z } from 'zod';
import { hashPassword } from '../auth/password.js';
import { conflict, unprocessable } from '../domain/errors.js';
import type { User } from '../domain/types.js';

const createUserSchema = z.object({
  email: z.string().trim().email().max(320),
  name: z.string().trim().min(1).max(120),
  role: z.enum(['requester', 'agent']),
  password: z
    .string()
    .min(12, 'Use at least 12 characters for a production account.')
    .max(1024),
});

export type CreateUserInput = z.input<typeof createUserSchema>;

/**
 * Creates one account without any demo seeding. This is the production
 * bootstrap path: the first agent is created with this command, then that
 * agent can create requesters the same way.
 */
export async function createUser(
  pool: Pool,
  input: CreateUserInput,
): Promise<User> {
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    throw unprocessable(
      'Check the account details.',
      parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }

  const email = parsed.data.email.toLowerCase();
  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const { rows } = await pool.query<User>(
      `INSERT INTO users (email, name, role, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, name, role`,
      [email, parsed.data.name, parsed.data.role, passwordHash],
    );
    const user = rows[0];
    if (user === undefined) throw new Error('User insert returned no row');
    return user;
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      throw conflict(
        'An account with that email already exists.',
        'email_taken',
      );
    }
    throw error;
  }
}
