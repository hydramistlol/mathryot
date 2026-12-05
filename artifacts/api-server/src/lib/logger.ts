import pino from "pino";

// Определяет, нужен ли форматированный вывод для локальной разработки.
const isProduction = process.env.NODE_ENV === "production";

/**
 * Общий журнал API-сервера.
 * Учитывает LOG_LEVEL, скрывает авторизационные данные и форматирует локальный вывод.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});
