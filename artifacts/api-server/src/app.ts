import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

/**
 * Создаёт Express-приложение и подключает общие middleware и API-маршруты.
 * Решает задачу единой настройки обработки запросов; получает настройки из
 * окружения через middleware и экспортирует готовое приложение для запуска.
 */
const app: Express = express();

// Логирование запроса сохраняет только нужные поля и не записывает query-параметры.
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// Поддержка запросов из браузера и разбор данных JSON и URL-форм.
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Все прикладные маршруты доступны с общего префикса /api.
app.use("/api", router);

export default app;
