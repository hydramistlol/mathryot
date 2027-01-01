import { PGlite } from "../../pglite/dist/index.js";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
const origin = "http://127.0.0.1:3000";
const messages = [];
export function sendLocal(email, subject, purpose, token) {
  messages.unshift({
    email,
    subject,
    url: origin + "/#" + purpose + "=" + token,
    time: Date.now(),
  });
  messages.length = Math.min(50, messages.length);
}
export async function feedback(text) {
  messages.unshift({ email: text, time: Date.now() });
  messages.length = Math.min(50,messages.length);
  return "portable";
}
let launchUrl;
export function localRoutes(app, installInbox) {
  app.use((req, res, next) => {
    if (req.headers.host !== "127.0.0.1:3000") return res.sendStatus(403);
    next();
  });
  launchUrl = installInbox(app, origin, (_req, res) => {
    const list = messages
      .filter((m) => Date.now() - m.time < 1800000)
      .map(
        (m) =>
          "<article><small>" +
          new Date(m.time).toLocaleTimeString("ru-RU") +
          "</small><p>" +
          m.email
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;") +
          (m.url ? '</p><a href="' +
          m.url +
          '">' +
          m.subject +
          " →</a></article>" : "</p><strong>Обратная связь</strong></article>"),
      )
      .join("");
    res.send(
      '<!doctype html><meta charset=utf-8><title>Masikov · Почта</title><style>body{background:#0b0c0e;color:#eef2fa;font:16px/1.5 system-ui;max-width:560px;margin:6vh auto;padding:16px}article{background:#15171a;border:1px solid #282d35;border-radius:12px;padding:20px;margin-top:16px}a{color:#88baff;text-decoration:none}small{color:#b4bfce}</style><h1>Тестовая почта</h1><a href="/inbox">Обновить</a> · <a href="/">На сайт</a><p>Письма за последние 30 минут</p>' +
        (list || "Писем пока нет."),
    );
  });
}
const keyPath = resolve("../../auth.key");
if (!existsSync(keyPath))
  writeFileSync(keyPath, randomBytes(48).toString("hex"), {
    flag: "wx",
    mode: 0o600,
  });
process.env.BETTER_AUTH_SECRET = readFileSync(keyPath, "utf8");

process.env.NODE_ENV = "production";
process.env.WEB_ROOT = resolve("public");
process.env.APP_ORIGIN = origin;
process.env.PORT = "3000";
delete process.env.PREVIEW_ORIGIN;
console.log("Starting Masikov...");
export const client = new PGlite("../../data");
await client.exec(readFileSync("init.sql", "utf8"));
export const pool = {
  query: async (sql, params) => {
    if (!params) return client.exec(sql);
    const result = await client.query(sql, params);
    return { ...result, rowCount: result.affectedRows };
  },
};
export function ready() {
  process.send?.("ready");
  console.log(origin + "   " + origin + "/inbox");
  if (process.platform === "win32") {
    for (const url of [launchUrl, origin])
      spawn("explorer.exe", [url], { stdio: "ignore" }).unref();
  }
}
