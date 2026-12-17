import dotenv from 'dotenv';

dotenv.config();

export type NodeEnv = 'development' | 'production' | 'test';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  databaseUrl: string | undefined;
  databaseSsl: boolean;
  databaseSslRejectUnauthorized: boolean;
  corsOrigins: string[];
  seedSampleData: boolean;
}

function parsePort(rawPort: string | undefined): number {
  if (!rawPort) {
    return 4000;
  }
  const parsed = Number(rawPort);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: "${rawPort}"`);
  }
  return parsed;
}

function parseNodeEnv(rawEnv: string | undefined): NodeEnv {
  if (rawEnv === 'production' || rawEnv === 'test' || rawEnv === 'development') {
    return rawEnv;
  }
  return 'development';
}

function parseCorsOrigins(rawOrigin: string | undefined, nodeEnv: NodeEnv): string[] {
  if (!rawOrigin || rawOrigin.trim() === '') {
    return nodeEnv === 'production' ? [] : ['http://localhost:5173'];
  }

  return rawOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
}

function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return defaultValue;
  }
  return value.trim().toLowerCase() === 'true';
}

export function loadConfig(): AppConfig {
  const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
  const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
  const sslModeRequired = databaseUrl?.includes('sslmode=require') ?? false;
  const rawSsl = process.env.DATABASE_SSL?.trim().toLowerCase();

  const databaseSsl =
    rawSsl === 'true' || rawSsl === 'require' || rawSsl === 'no-verify' || sslModeRequired;
  const databaseSslRejectUnauthorized = rawSsl !== 'no-verify';

  return {
    nodeEnv,
    port: parsePort(process.env.PORT),
    databaseUrl,
    databaseSsl,
    databaseSslRejectUnauthorized,
    corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN, nodeEnv),
    seedSampleData: parseBoolean(process.env.SEED_SAMPLE_DATA, true),
  };
}
