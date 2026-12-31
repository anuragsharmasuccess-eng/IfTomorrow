/**
 * Server bootstrap.
 *
 * Without DATABASE_URL the service runs on the in-memory store, which is useful
 * for local work and useless for anything else: it says so loudly at startup
 * rather than letting someone discover it after a restart.
 */

import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { MemoryStore } from "./store/memory.js";
import { PostgresStore } from "./store/postgres.js";
import type { VaultStore } from "./store/types.js";

const config = loadConfig();

const store: VaultStore = config.databaseUrl
  ? new PostgresStore({ connectionString: config.databaseUrl })
  : new MemoryStore();

if (!config.databaseUrl) {
  console.warn(
    "DATABASE_URL is not set. Running on the in-memory store: everything is lost on restart.",
  );
}

const app = buildApp({
  store,
  handoverTtlMinutes: config.handoverTtlMinutes,
  logger: config.logger,
});

/** Expired handovers are removed hourly, so nothing lingers past its window. */
const purge = setInterval(
  () => {
    void store.purgeExpired(new Date()).catch((error: unknown) => {
      app.log.error({ err: String(error) }, "purge failed");
    });
  },
  60 * 60 * 1000,
);
purge.unref();

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "shutting down");
  clearInterval(purge);
  await app.close();
  await store.close();
  process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => void shutdown(signal));
}

try {
  await app.listen({ port: config.port, host: config.host });
} catch (error) {
  app.log.error({ err: String(error) }, "failed to start");
  process.exit(1);
}
