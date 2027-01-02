import { connection } from "./timeweb";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

// Проверяет обязательную конфигурацию до создания пула подключений.
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

/**
 * Создаёт общий пул PostgreSQL и экземпляр Drizzle с подключённой схемой.
 * DATABASE_URL берётся из окружения; экспортируются пул, ORM-клиент и таблицы схемы.
 */
export const pool = new Pool(
  process.env.TIMEWEB_DB === "1"
    ? connection(process.env.DATABASE_URL)
    : { connectionString: process.env.DATABASE_URL },
);
export const db = drizzle(pool, { schema });

export * from "./schema";
