import { loadConfig } from '../config/env';
import { initializeDatabase } from './init';
import { createDatabasePool } from './pool';

async function runSeed(): Promise<void> {
  const config = loadConfig();
  const pool = createDatabasePool(config);

  if (!pool) {
    console.error('ERROR: DATABASE_URL environment variable is required to initialize the database.');
    process.exit(1);
  }

  try {
    const result = await initializeDatabase(pool, true);
    console.log(
      `Database initialized successfully. Seeded ${result.seededCount} sample task(s).`
    );
  } catch (err) {
    console.error('Database initialization failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void runSeed();
