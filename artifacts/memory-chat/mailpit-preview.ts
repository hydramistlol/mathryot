import type { Plugin } from "vite";

type Letter = {
  ID: string;
  From: { Address: string };
  To: { Address: string }[];
  Subject: string;
  Created: string;
};
const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function privateInbox(host: string): Plugin {
  return {
    name: "private-mailpit-inbox",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/mailpit", async (req, res) => {
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
        );
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        if (
          req.method !== "GET" ||
          req.headers.host !== host ||
          (req.headers["sec-fetch-site"] === "cross-site" &&
            req.headers["sec-fetch-mode"] !== "navigate")
        ) {
          res.writeHead(404).end();
          return;
        }
        try {
          const get = async (path: string) => {
            const response = await fetch(
              "http://127.0.0.1:8025/api/v1/" + path,
              { signal: AbortSignal.timeout(4000) },
            );
            if (!response.ok) throw Error();
            return response.json();
          };
          const { messages }: { messages: Letter[] } =
            await get("messages?limit=100");
          const id = new URL(
            req.url || "/",
            "https://" + host,
          ).searchParams.get("id");
          const list = messages.filter(
            (m) =>
              m.From.Address === "account@masikov.local" &&
              /^[\w-]+$/.test(m.ID) &&
              ["Подтверждение почты", "Смена пароля"].includes(m.Subject),
          );
          const selected = list.find((m) => m.ID === id);
          const rows = selected ? [selected] : list;
          let body = "";
          for (const m of rows) {
            const date = new Date(m.Created);
            body +=
              '<article><a href="/mailpit/?id=' +
              m.ID +
              '">' +
              escapeText(m.Subject) +
              "</a><p>" +
              escapeText(m.To[0].Address) +
              "</p><small>" +
              date.toLocaleString("ru-RU", { timeZone: "Europe/Moscow" }) +
              " МСК</small>";
            if (selected) {
              const { Text } = await get("message/" + m.ID);
              const link = String(Text).trim().split("\n").at(-1) || "";
              const target = new URL(link, "https://" + host);
              if (
                target.origin === "https://" + host &&
                /^#(verify|reset)=[a-zA-Z0-9._-]{16,4096}$/.test(target.hash) &&
                Date.now() - date.getTime() < 1800000
              ) {
                body +=
                  '<p>Ссылка действует 30 минут с момента отправки.</p><a class="action" href="/' +
                  target.hash +
                  '">' +
                  (target.hash.startsWith("#verify")
                    ? "Подтвердить почту"
                    : "Сменить пароль") +
                  "</a>";
              } else
                body += "<p>Ссылка устарела или относится к другой среде.</p>";
            }
            body += "</article>";
          }
          res.end(`<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mailpit · Входящие</title>
          <style>body{color-scheme:light dark;background:light-dark(#f6f8fa,#090a0b);color:light-dark(#171b20,#eef2f6);font:16px/1.45 system-ui;max-width:620px;margin:5vh auto;padding:16px}article{margin:12px 0;border:1px solid #80889055;border-radius:12px;padding:18px;background:light-dark(white,#141619);overflow-wrap:anywhere}p{margin:6px 0}small{opacity:.72}a{color:light-dark(#155bc7,#78b5ff);text-decoration:none;font-weight:600}a:hover{text-decoration:underline}.action{display:inline-block;background:#2563eb;color:white;border-radius:8px;margin-top:12px;padding:10px 16px}</style>
          <h1>Mailpit · Входящие</h1><a href="/mailpit/">${selected ? "← Все письма" : "Обновить"}</a> · <a href="/">На сайт</a>${body || "<p>Писем пока нет.</p>"}</html>`);
        } catch {
          res.writeHead(503).end("Mailpit временно недоступен.");
        }
      });
    },
  };
}
