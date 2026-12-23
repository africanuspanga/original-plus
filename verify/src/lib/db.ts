import "server-only";
import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;
const store = globalThis as unknown as { opSql?: Sql };

/**
 * Signs in as originalplus_app, which can open the "originalplus" schema and
 * nothing else in the database.
 */
export function db(): Sql {
  if (store.opSql) return store.opSql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  store.opSql = postgres(url, {
    ssl: local ? false : "require",
    // The pooler hands out a different connection per transaction, so nothing
    // may depend on a statement prepared earlier, or on a session setting.
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    transform: { undefined: null },
  });
  return store.opSql;
}
