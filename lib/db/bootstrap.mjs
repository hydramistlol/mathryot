import pg from "pg";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { connection } from "./src/timeweb.ts";

let stage = "проверьте DATABASE_URL, MIGRATION_DATABASE_URL и DB_TRANSPORT";

async function connect(config) {
  const client = new pg.Client(config);
  stage = "соединение не установлено, проверьте сеть, порт и TLS";
  await client.connect();
  try {
    const { rows } = await client.query(
      "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()",
    );
    if (rows[0]?.ssl !== Boolean(config.ssl)) throw new Error();
    console.log(
      config.ssl
        ? "PostgreSQL: TLS verified"
        : "WARNING: PostgreSQL without TLS on private network",
    );
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}

async function migrate(runtime, owner, singleRole = false) {
  if (
    (runtime.user === owner.user) !== singleRole ||
    !/^[a-z_][a-z0-9_]{0,62}$/.test(runtime.user) ||
    ["host", "database", "port"].some((key) => runtime[key] !== owner[key])
  )
    throw new Error();
  const client = await connect(owner);
  try {
    stage = "проверьте права владельца и журнал миграций";
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '15s'");
    await client.query("SET LOCAL search_path = public, pg_temp");
    await client.query("SELECT pg_advisory_xact_lock(810493621)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS public.math_migrations (name text PRIMARY KEY, digest text NOT NULL)",
    );
    const history = (
      await client.query(
        'SELECT * FROM public.math_migrations ORDER BY name COLLATE "C"',
      )
    ).rows;
    const files = (await readdir("migrations"))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    if (!files.length || history.length > files.length) throw new Error();
    for (const [i, file] of files.entries()) {
      if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(file)) throw new Error();
      stage = "ошибка миграции " + file;
      const sql = (await readFile("migrations/" + file, "utf8")).replaceAll(
        "\r\n",
        "\n",
      );
      const digest = createHash("sha256").update(sql).digest("hex");
      if (history[i]) {
        if (history[i].name !== file || history[i].digest !== digest)
          throw new Error();
        continue;
      }
      const body = /^BEGIN;\s*([\s\S]+)COMMIT;\s*$/.exec(sql)?.[1];
      if (!body || /^\s*(COMMIT|ROLLBACK|END TRANSACTION)\s*;/im.test(body))
        throw new Error();
      await client.query(body);
      await client.query("INSERT INTO public.math_migrations VALUES ($1,$2)", [
        file,
        digest,
      ]);
    }
    if (!singleRole) {
      stage = "проверьте существование и права роли приложения";
      const grants = await readFile("runtime-grants.sql", "utf8");
      await client.query(
        grants
          .replace(/^BEGIN;|^COMMIT;/gm, "")
          .replaceAll(':"app_role"', '"' + runtime.user + '"'),
      );
    }
    await client.query("COMMIT");
    console.log(
      "PostgreSQL migrations applied:",
      files.length - history.length,
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

async function main() {
  const runtime = connection(process.env.DATABASE_URL);
  if (process.env.DB_SINGLE_ROLE_MIGRATE === "1") {
    if (process.env.MIGRATION_DATABASE_URL) {
      stage = "уберите MIGRATION_DATABASE_URL при DB_SINGLE_ROLE_MIGRATE=1";
      throw new Error();
    }
    console.warn("PostgreSQL: migrating as runtime owner, no role isolation");
    await migrate(runtime, runtime, true);
  } else if (process.env.MIGRATION_DATABASE_URL)
    await migrate(runtime, connection(process.env.MIGRATION_DATABASE_URL));
  const client = await connect(runtime);
  try {
    stage = "проверьте наличие таблиц и права роли приложения";
    for (const table of [
      "users",
      "auth_accounts",
      "auth_sessions",
      "auth_verifications",
      "user_settings",
      "learning_progress",
      "training_sessions",
      "training_answers",
      "daily_statistics",
    ]) {
      await client.query("SELECT * FROM public." + table + " LIMIT 0");
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  const code = error?.code;
  const reason = code === "28P01" ? "неверный логин или пароль" : stage;
  console.error(
    "PostgreSQL:",
    reason,
    /^[A-Z0-9_]{3,48}$/.test(code ?? "") ? code : "",
  );
  process.exitCode = 1;
});
