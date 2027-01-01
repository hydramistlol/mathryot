import express, { type Express } from "express";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { count, tag } from "./routes/guard";
import { mailbox } from "./routes/mailbox";

const pages = new Map([
  [
    "/",
    [
      "Тренажёр устного счёта онлайн — Masikov",
      "Тренируйтесь в уме бесплатно. Выбирайте сложность, решайте примеры без регистрации или сохраняйте прогресс в профиле.",
    ],
  ],
  [
    "/math",
    [
      "Математика — Masikov",
      "Выберите тренировку по арифметике или текстовые задачи по математике разной сложности.",
    ],
  ],
  [
    "/math/arithmetic",
    [
      "Примеры для устного счёта — Masikov",
      "Практикуйте сложение, вычитание, умножение и деление. Настройте числа, длину серии и таймер.",
    ],
  ],
  [
    "/math/tasks",
    [
      "Задачи по математике — Masikov",
      "Решайте текстовые задачи, выбирайте уровень сложности и проверяйте свои ответы.",
    ],
  ],
]);
const utility = new Map(
  Object.entries({
    "/profile": "Мой профиль",
    "/statistics": "Статистика",
    "/feedback": "Обратная связь",
    "/rules": "Правила сайта",
    "/terms": "Пользовательское соглашение",
    "/privacy": "Политика обработки персональных данных",
  }),
);

export function installWeb(
  app: Express,
  deliver: (text: string) => Promise<string>,
) {
  const origin = new URL(process.env.APP_ORIGIN || "http://localhost:3000")
    .origin;
  const live = origin.startsWith("https://") && !process.env.PREVIEW_ORIGIN;
  app.post("/api/feedback", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (
      req.get("X-Math-App") !== "1" ||
      !req.is("application/json") ||
      (req.get("origin") &&
        req.get("origin") !== origin &&
        req.get("origin") !== process.env.PREVIEW_ORIGIN)
    )
      return res.sendStatus(403);
    const { email, message } = req.body ?? {};
    if (
      typeof email !== "string" ||
      (email && !mailbox(email)) ||
      typeof message !== "string" ||
      message.trim().length < 10 ||
      message.length > 2000 ||
      message.includes("\0") ||
      Object.keys(req.body).some((k) => !["email", "message"].includes(k))
    )
      return res
        .status(400)
        .json({ error: "Проверьте почту и текст сообщения." });
    if (
      count("feedback:" + tag(req.ip || "local"), 60000) > 3 ||
      count("feedback-global", 60000) > 30
    )
      return res
        .set("Retry-After", "60")
        .status(429)
        .json({ error: "Повторите через минуту." });
    try {
      const delivery = await deliver(
        "Для ответа — " + (email || "без адреса") + "\n\n" + message.trim(),
      );
      return res.json({ delivery });
    } catch {
      return res
        .status(503)
        .json({ error: "Не удалось отправить сообщение. Попробуйте позже." });
    }
  });
  const root = process.env.WEB_ROOT;
  if (!root) return;
  const template = readFileSync(join(root, "index.html"), "utf8");
  app.get("/robots.txt", (_, res) =>
    res
      .type("text/plain")
      .send(
        live
          ? "User-agent: *\nDisallow: /api/\nDisallow: /inbox\nSitemap: " +
              origin +
              "/sitemap.xml\n"
          : "User-agent: *\nDisallow: /\n",
      ),
  );
  app.get("/sitemap.xml", (_, res) =>
    res
      .type("application/xml")
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          [...pages.keys()]
            .map((path) => "<url><loc>" + origin + path + "</loc></url>")
            .join("") +
          "</urlset>",
      ),
  );
  app.get(["/503", "/503.html"], (_, res) =>
    res
      .status(503)
      .set({
        "Retry-After": "300",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      })
      .sendFile("503.html", { root }),
  );
  app.get("/index.html", (_, res) => res.redirect(301, "/"));
  app.use(express.static(root, { index: false, redirect: false }));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    const path = req.path.replace(/\/$/, "") || "/";
    const page = pages.get(path);
    const known = page || utility.has(path);
    const [title, description] = page || [
      (utility.get(path) || "Страница не найдена") + " — Masikov",
      "Тренажёр устного счёта Masikov",
    ];
    const robots = live && page ? "index, follow" : "noindex, nofollow";
    const canonical = page
      ? '<link rel="canonical" href="' +
        origin +
        path +
        '"><meta property="og:url" content="' +
        origin +
        path +
        '">'
      : "";
    const head = `<title>${title}</title><meta name="description" content="${description}">
      <meta name="robots" content="${robots}">${canonical}
      <meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
      <meta property="og:image" content="${origin}/preview.png">
      <meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}">
      <meta name="twitter:image" content="${origin}/preview.png">`;
    res
      .status(known ? 200 : 404)
      .set("X-Robots-Tag", robots)
      .send(template.replace(/<title>[^]*?<\/title>/, head));
  });
}
