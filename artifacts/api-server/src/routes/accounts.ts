import { mailbox } from "./mailbox";
import { guard, validState, count } from "./guard";
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { auth, origin } from "./auth";
import { record, statistics, answers, cleanup, mistakes, review } from "./statistics";
const api = Router();
export default api;
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.get("X-Math-App") !== "1" ||
    (req.get("Origin") &&
      req.get("Origin") !== origin &&
      req.get("Origin") !== process.env.PREVIEW_ORIGIN) ||
    (req.method === "POST" && !req.is("application/json"))
  )
    return res.sendStatus(403);
  if (req.method === "POST" && !/^\/[a-z-]+$/.test(req.path))
    return res.sendStatus(400);
  return next();
});
api.use(guard);
function sessionHeaders(req: Request) {
  return new Headers({
    cookie: req.get("cookie") || "",
    "user-agent": req.get("user-agent") || "",
  });
}
function forwardCookies(res: Response, headers: Headers) {
  for (const value of headers.getSetCookie()) res.append("Set-Cookie", value);
}
// Keep the application contract. Only cookies cross this boundary, never session tokens in JSON.
async function respond(res: Response, response: globalThis.Response) {
  forwardCookies(res, response.headers);
  if (response.ok) return res.json({});
  const { code } = (await response.json().catch(() => ({}))) as {
    code: string;
  };
  const messages: Record<string, string> = {
    EMAIL_NOT_VERIFIED: "Подтвердите почту. Проверьте входящие.",
    INVALID_EMAIL_OR_PASSWORD: "Неверная почта или пароль.",
    INVALID_PASSWORD: "Неверный текущий пароль.",
    INVALID_EMAIL: "Проверьте адрес почты.",
    INVALID_TOKEN: "Ссылка недействительна или устарела.",
    PASSWORD_TOO_SHORT: "Введите не менее 8 символов.",
    PASSWORD_TOO_LONG: "Пароль слишком длинный.",
  };
  return res.status(response.status).json({
    error: messages[code] || "Не удалось выполнить запрос. Попробуйте ещё раз.",
  });
}
api.post(["/register", "/forgot", "/login"], async (req, res) => {
  const email = String(req.body.email || "")
    .trim()
    .toLowerCase();
  const password = req.body.password;
  if (req.path === "/register" && process.env.MAIL_TRANSPORT === "msmtp" && !mailbox(email))
    return res.status(400).json({error: "Проверьте адрес почты."});
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: "Проверьте адрес почты." });
  if (req.path === "/forgot")
    return respond(
      res,
      await auth.api.requestPasswordReset({
        body: { email },
        asResponse: true,
      }),
    );
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  )
    return res.status(400).json({ error: "Введите не менее 8 символов." });
  if (req.path === "/register")
    return respond(
      res,
      await auth.api.signUpEmail({
        body: { email, password, name: "Юзер", termsVersion: req.body.rules },
        asResponse: true,
      }),
    );
  return respond(
    res,
    await auth.api.signInEmail({ body: { email, password }, asResponse: true }),
  );
});
api.post("/verify", async (req, res) =>
  respond(
    res,
    await auth.api.verifyEmail({
      query: { token: req.body.token },
      asResponse: true,
    }),
  ),
);
api.post("/reset", async (req, res) =>
  respond(
    res,
    await auth.api.resetPassword({
      body: { token: req.body.token, newPassword: req.body.password },
      asResponse: true,
    }),
  ),
);
api.post("/logout", async (req, res) =>
  respond(
    res,
    await auth.api.signOut({ headers: sessionHeaders(req), asResponse: true }),
  ),
);
api.use(async (req, res, next) => {
  const { headers, response } = await auth.api.getSession({
    headers: sessionHeaders(req),
    returnHeaders: true,
  });
  forwardCookies(res, headers);
  if (!response?.user.emailVerified)
    return req.path === "/me" ? res.json(null) : res.sendStatus(401);
  if (Date.now() - new Date(response.session.createdAt).getTime() >= 86400000) {
    const ended = await auth.api.signOut({
      headers: sessionHeaders(req),
      asResponse: true,
    });
    forwardCookies(res, ended.headers);
    return req.path === "/me" ? res.json(null) : res.sendStatus(401);
  }
  const { id, email, nickname } = response.user;
  if (req.path !== "/me" && req.get("X-Account") !== id)
    return res.sendStatus(403);
  if (["/mistakes", "/review"].includes(req.path.toLowerCase().replace(/\/$/, "")) &&
      count("practice:" + id, 60000) > 60) {
    res.set("Retry-After", "60");
    return res.status(429).json({error: "Слишком много запросов. Повторите позже."});
  }
  res.locals.sessionId = response.session.id;
  res.locals.user = { id, email, nickname: nickname ?? null };
  return next();
});
api.get("/devices", async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id=$2 AS current, user_agent AS agent, updated_at AS seen
     FROM auth_sessions WHERE user_id=$1 AND expires_at>now()
       AND created_at>now()-interval '24 hours' ORDER BY updated_at DESC`,
    [res.locals.user.id, res.locals.sessionId],
  );
  res.json(rows);
});
api.post("/delete-account", async (req, res) => {
  const password = req.body.password;
  if (typeof password !== "string" || !password.trim())
    return res.sendStatus(400);
  return respond(
    res,
    await auth.api.deleteUser({
      headers: sessionHeaders(req),
      body: { password },
      asResponse: true,
    }),
  );
});
api.post("/logout-all", async (req, res) => {
  const headers = sessionHeaders(req);
  await auth.api.revokeSessions({ headers });
  return respond(res, await auth.api.signOut({ headers, asResponse: true }));
});
api.post("/password", async (req, res) =>
  respond(
    res,
    await auth.api.changePassword({
      headers: sessionHeaders(req),
      body: {
        currentPassword: req.body.current,
        newPassword: req.body.password,
        revokeOtherSessions: true,
      },
      asResponse: true,
    }),
  ),
);
api.get("/me", async (_, res) => {
  const user = res.locals.user;
  const { rows } = await pool.query(
    "SELECT kind,data FROM learning_progress WHERE user_id=$1 UNION ALL SELECT 'settings',settings FROM user_settings WHERE user_id=$1",
    [user.id],
  );
  res.json({
    ...user,
    state: Object.fromEntries(rows.map((r) => [r.kind, r.data])),
  });
});
api.post("/profile", async (req, res) => {
  const { nickname } = req.body;
  if (
    typeof nickname !== "string" ||
    (nickname && !/^[а-яёa-z0-9_]{3,18}$/i.test(nickname))
  )
    return res
      .status(400)
      .json({ error: "От 3 до 18 букв, цифр или знаков подчёркивания." });
  try {
    await pool.query(
      "UPDATE users SET nickname=$1,nickname_key=$2 WHERE id=$3",
      [nickname || null, nickname.toLowerCase() || null, res.locals.user.id],
    );
    return res.json({ nickname: nickname || null });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return res.status(409).json({ error: "Этот никнейм уже занят." });
    throw error;
  }
});
api.post("/state", async (req, res) => {
  const { kind, data } = req.body;
  if (!validState(kind, data)) return res.sendStatus(400);
  const id = res.locals.user.id;
  if (kind === "settings")
    await pool.query(
      "INSERT INTO user_settings VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings",
      [id, data],
    );
  else
    await pool.query(
      "INSERT INTO learning_progress VALUES($1,$2,$3) ON CONFLICT(user_id,kind) DO UPDATE SET data=excluded.data",
      [id, kind, data],
    );
  return res.json({});
});
api.post("/goal", async (req, res) => {
  const { target } = req.body;
  if (![0, 10, 20, 30, 50, 100].includes(target)) return res.sendStatus(400);
  await pool.query("UPDATE users SET daily_goal=$2 WHERE id=$1", [res.locals.user.id, target]);
  return res.json({ target });
});
api.post("/answer", record);
api.get("/mistakes", mistakes);
api.post("/review", review);
api.get("/stats", statistics);
api.get("/answers", answers);
api.use((err: Error, _req: Request, res: Response, _next: Function) => {
  console.error("account_service_error");
  res.status(503).json({ error: "Сервис временно недоступен." });
});
void cleanup();
setInterval(cleanup, 3600000).unref();
