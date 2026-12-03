import { config } from 'dotenv';
import { join } from 'path';

// Loads backend/.env.test over whatever the shell has, and refuses any database
// whose name doesn't end in _test: the e2e suite truncates every table.
export function loadTestEnv(): string {
  config({
    path: join(__dirname, '..', '.env.test'),
    override: true,
    quiet: true,
  });
  process.env.NODE_ENV = 'test';

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'backend/.env.test needs DATABASE_URL (e.g. postgresql://postgres:…@localhost:5432/workflow_test) and JWT.',
    );
  }
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run e2e tests against database "${name}": its name must end in _test.`,
    );
  }
  return url;
}
