/**
 * Configuration from the environment. No secrets are defaulted: a missing
 * database URL in production is a startup failure, not a fallback to something
 * that silently works.
 */

export interface Config {
  port: number;
  host: string;
  databaseUrl: string | null;
  handoverTtlMinutes: number;
  logger: boolean;
}

function integer(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, received ${JSON.stringify(value)}`);
  }
  return parsed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: integer(env.PORT, 8080),
    host: env.HOST ?? "0.0.0.0",
    databaseUrl: env.DATABASE_URL ?? null,
    handoverTtlMinutes: integer(env.HANDOVER_TTL_MINUTES, 60 * 24 * 7),
    logger: env.LOG_LEVEL !== "silent",
  };
}
