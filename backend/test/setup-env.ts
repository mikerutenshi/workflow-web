import { loadTestEnv } from './env';

// Each test file runs in its own module registry; load the env before
// AppModule reads it.
loadTestEnv();
