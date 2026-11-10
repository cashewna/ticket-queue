import { config } from '../config.js';
import { createUser } from '../services/users.js';
import { migrate } from './migrate.js';
import { createPool } from './pool.js';

function argument(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

const email = argument('--email');
const name = argument('--name');
const role = argument('--role');
const password = process.env.USER_PASSWORD;

if (
  email === undefined ||
  name === undefined ||
  (role !== 'agent' && role !== 'requester')
) {
  console.error(
    'Usage: USER_PASSWORD=... node dist/db/create-user-cli.js ' +
      '--email user@example.com --name "Full Name" --role agent|requester',
  );
  process.exitCode = 2;
} else if (password === undefined || password === '') {
  console.error('Set USER_PASSWORD in the environment; it is never passed as an argument.');
  process.exitCode = 2;
} else {
  const pool = createPool(config.DATABASE_URL);
  try {
    await migrate(pool);
    const user = await createUser(pool, { email, name, role, password });
    console.log(`Created ${user.role} account ${user.email}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
