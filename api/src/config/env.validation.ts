// Runs once at startup. If a required variable is missing or invalid,
// the app refuses to start with a clear message instead of failing later
// in the middle of a request.

export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_ACCESS_TTL_SECONDS: number;
  JWT_REFRESH_TTL_DAYS: number;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const errors: string[] = [];

  const nodeEnv = (raw.NODE_ENV ?? 'development') as string;
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    errors.push(
      `NODE_ENV must be development, test or production (got "${nodeEnv}")`,
    );
  }

  const port = Number(raw.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    errors.push(
      `PORT must be an integer between 1 and 65535 (got "${String(raw.PORT)}")`,
    );
  }

  const databaseUrl = raw.DATABASE_URL;
  if (
    typeof databaseUrl !== 'string' ||
    !databaseUrl.startsWith('postgresql://')
  ) {
    errors.push('DATABASE_URL is required and must start with postgresql://');
  }

  const jwtSecret = raw.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.length < 32) {
    errors.push('JWT_SECRET is required and must be at least 32 characters');
  }

  const jwtAccessTtlSeconds = Number(raw.JWT_ACCESS_TTL_SECONDS);
  if (!Number.isInteger(jwtAccessTtlSeconds) || jwtAccessTtlSeconds <= 0) {
    errors.push(
      `JWT_ACCESS_TTL_SECONDS must be an integer (got "${String(
        raw.JWT_ACCESS_TTL_SECONDS,
      )}")`,
    );
  }
  const jwtRefreshTtlDays = Number(raw.JWT_REFRESH_TTL_DAYS);
  if (!Number.isInteger(jwtRefreshTtlDays) || jwtRefreshTtlDays <= 0) {
    errors.push(
      `JWT_REFRESH_TTL_DAYS must be an integer (got "${String(
        raw.JWT_REFRESH_TTL_DAYS,
      )}")`,
    );
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment variables:\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv as Env['NODE_ENV'],
    PORT: port,
    DATABASE_URL: databaseUrl as string,
    JWT_SECRET: jwtSecret as string,
    JWT_ACCESS_TTL_SECONDS: jwtAccessTtlSeconds,
    JWT_REFRESH_TTL_DAYS: jwtRefreshTtlDays,
  };
}
