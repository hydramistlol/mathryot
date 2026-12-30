import {installSecurity,finishSecurity} from "./security";
import express, { type Express } from "express";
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
          url: req.url?.startsWith("/api/") ? "/api" : "/site",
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

installSecurity(app);
// Все прикладные маршруты доступны с общего префикса /api.
app.use("/api", router);

if (process.env.WEB_ROOT) {
  const root = process.env.WEB_ROOT;
  app.use(express.static(root));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile("index.html", { root }));
}

finishSecurity(app);
export default app;
