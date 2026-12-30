import express, { type Express, type ErrorRequestHandler } from "express";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function installSecurity(app: Express) {
  const https = process.env.APP_ORIGIN?.startsWith("https://");
  const root = process.env.WEB_ROOT;
  // Authorise the inline theme bootstrap in the installed build, without unsafe-inline scripts.
  const html = root ? readFileSync(join(root, "index.html"), "utf8") : "";
  const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  const theme = bootstrap
    ? "'sha256-" +
      createHash("sha256")
        .update(bootstrap.replace(/\r\n/g, "\n"))
        .digest("base64") +
      "'"
    : "";
  const csp = [
    "default-src 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' " + theme,
  ].join("; ");
  app.disable("x-powered-by");
  if (process.env.TRUST_LOCAL_PROXY === "1") app.set("trust proxy", "loopback");
  app.use((_req, res, next) => {
    res.set({
      "Content-Security-Policy": csp,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    if (https) res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });
  app.use("/api", express.json({ limit: "96kb", inflate: false }));
  const parseError: ErrorRequestHandler = (err, _req, res, _next) => {
    const code = err.status === 413 ? 413 : err.status === 415 ? 415 : 400;
    res
      .status(code)
      .json({
        error:
          code === 413 ? "Запрос слишком большой." : "Некорректный запрос.",
      });
  };
  app.use(parseError);
}
export function finishSecurity(app: Express) {
  app.use((_req, res) => {
    res.status(404).json({ error: "Страница не найдена." });
  });
  const failure: ErrorRequestHandler = (_err, _req, res, _next) => {
    if (!res.headersSent) res.status(500).json({ error: "Ошибка сервера." });
    else res.end();
  };
  app.use(failure);
}
