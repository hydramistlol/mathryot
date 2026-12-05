import { defineConfig } from "drizzle-kit";
import path from "path";

// Без строки подключения CLI не сможет читать или изменять схему базы данных.
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

/**
 * Настраивает Drizzle Kit для схемы PostgreSQL.
 * Использует исходный файл схемы и DATABASE_URL; конфигурация применяется командами миграции.
 */
export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
