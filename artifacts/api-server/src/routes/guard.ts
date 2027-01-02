import { commonPasswordHashes } from "./common-passwords.ts";
import { createHash, randomBytes, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import type { RequestHandler } from "express";
const localKey = randomBytes(32);
export const tag = (value: string) =>
  createHmac("sha256", localKey).update(value).digest("hex").slice(0, 24);
const counts = new Map<string, { until: number; count: number }>();
export function count(key: string, ms: number, now = Date.now()) {
  let bucket = counts.get(key);
  if (!bucket || bucket.until <= now) {
    if (counts.size >= 20000) counts.delete(counts.keys().next().value!);
    bucket = { count: 0, until: now + ms };
    counts.set(key, bucket);
  }
  return ++bucket.count;
}
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of counts)
    if (bucket.until <= now) counts.delete(key);
}, 60000).unref();
const authPaths = new Set([
  "/register",
  "/delete-account",
  "/login",
  "/password",
  "/forgot",
  "/reset",
  "/verify",
]);
const fields: Record<string, string[]> = {
  "/register": ["email", "password", "rules"],
  "/login": ["email", "password"],
  "/forgot": ["email"],
  "/verify": ["token"],
  "/reset": ["token", "password"],
  "/password": ["current", "password"],
  "/logout": [],
  "/delete-account": ["password"],
  "/logout-all": [],
  "/state": ["kind", "data"],
  "/profile": ["nickname"],
  "/goal": ["target"],
  "/review": ["id", "answer"],
  "/answer": [
    "id",
    "training",
    "categories",
    "category",
    "expression",
    "mode",
    "assisted",
    "answer",
    "outcome",
    "ms",
    "time",
    "zone",
  ],
};
export function validTree(data: unknown, level = 0): boolean {
  if (level > 12) return false;
  if (typeof data === "number") return Number.isFinite(data);
  if (typeof data === "string")
    return data.length <= 4096 && !data.includes("\0");
  if (data === null || typeof data !== "object") return true;
  return Object.entries(data).every(
    ([k, v]) =>
      k.length <= 4096 &&
      !k.includes("\0") &&
      !["__proto__", "prototype", "constructor"].includes(k) &&
      validTree(v, level + 1),
  );
}
const dataset = process.env.COMPROMISED_PASSWORD_FILE;
const blocked = new Set(commonPasswordHashes);
if (dataset) {
  const extra = readFileSync(dataset, "utf8").trim().toLowerCase().split(/\s+/);
  for (const hash of extra) blocked.add(hash);
}
if (blocked.size < 500 || [...blocked].some((s) => !/^[0-9a-f]{64}$/.test(s)))
  throw Error("Invalid SHA-256 password blocklist");
export function passwordError(p: string, email?: string) {
  const size = [...p].length;
  if (size < 8 || p.length > 128) return "Используйте не менее 8 символов.";
  const folded = p.toLowerCase().normalize("NFKC").trim();
  if (
    !folded ||
    folded === email ||
    /^(?:12345678|87654321|98765432)[0-9]*$/.test(folded) ||
    /^(?:password|пароль|qwerty|masikov|йцукен|admin|letmein|iloveyou|welcome)[\d\W_]*$/i.test(
      folded,
    ) ||
    /^(.{1,10})\1+.{0,3}$/u.test(folded) ||
    blocked.has(createHash("sha256").update(p).digest("hex"))
  )
    return "Пароль слишком простой или небезопасный. Выберите другой.";
  return "";
}
let active = 0;
export const guard: RequestHandler = async (req, res, next) => {
  const path = req.path;
  const source = tag(req.ip || "local");
  function reject() {
    if (count("event:" + source, 60000) === 1)
      console.warn(JSON.stringify({ event: "rate_limit", source }));
    res
      .set("Retry-After", "60")
      .status(429)
      .json({ error: "Слишком много запросов. Повторите позже." });
  }
  if (count("api:" + source, 60000) > 300) return reject();
  if (req.method !== "POST") return next();
  const body = req.body;
  const allowed = fields[path];
  if (
    !allowed ||
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((k) => !allowed.includes(k)) ||
    !validTree(body)
  )
    return res.sendStatus(400);
  if (!authPaths.has(path)) return next();
  if (path === "/register" && body.rules !== "terms-v2")
    return res
      .status(400)
      .json({ error: "Примите соглашение и правила сайта." });
  if (count("auth:" + source, 60000) > 25 || active >= 6) return reject();
  if (
    allowed.some((k) => typeof body[k] !== "string") ||
    body.token?.length > 4096 ||
    body.current?.length > 128 ||
    body.password?.length > 128 ||
    body.email?.length > 254
  )
    return res.sendStatus(400);
  const email = body.email?.trim().toLowerCase();
  if (path === "/password" && body.current === body.password)
    return res
      .status(400)
      .json({ error: "Новый пароль должен отличаться от текущего." });
  if (["/register", "/reset", "/password"].includes(path)) {
    const error = passwordError(body.password, email);
    if (error) return res.status(400).json({ error });
  }
  if (path === "/register" && count("reg:" + source, 600000) > 6)
    return reject();
  if (path === "/forgot" && count("forgot:" + source, 600000) > 8)
    return reject();
  if (path === "/login" || path === "/password" || path === "/delete-account") {
    const key = tag(email || req.get("cookie") || source);
    const attempts = count("attempt:" + key, 60000);
    if (attempts === 6)
      console.warn(
        JSON.stringify({ event: "repeated_auth", source, subject: key }),
      );
    if (attempts > 4) {
      if (count("pair:" + source + key, 60000) > 6) return reject();
      await delay(Math.min(1500, (attempts - 4) * 250));
      if (res.destroyed) return;
    }
  }
  if (active >= 6) return reject();
  active++;
  const release = () => {
    res.off("finish", release);
    res.off("close", release);
    active--;
  };
  res.once("finish", release);
  res.once("close", release);
  return next();
};
export function allowMessage(email: string, purpose: string) {
  const key = tag(email.toLowerCase() + ":" + purpose);
  return (
    count("mail:" + key, 60000) === 1 && count("hour:" + key, 3600000) <= 5
  );
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const natural = (x: unknown) =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
function samples(value: unknown, max: number) {
  return (
    Array.isArray(value) &&
    value.length <= max &&
    value.every(
      (s) =>
        record(s) &&
        typeof s.correct === "boolean" &&
        typeof s.ms === "number" &&
        s.ms >= 0 &&
        typeof s.format === "string" &&
        (s.credited === undefined || typeof s.credited === "boolean"),
    )
  );
}
const operations = ["addition", "subtraction", "multiplication", "division"];
export function validState(kind: string, value: unknown) {
  if (!record(value)) return false;
  if (kind === "memory")
    return (
      natural(value.turn) &&
      record(value.entries) &&
      Object.values(value.entries).every(
        (e) =>
          record(e) &&
          natural(e.last) &&
          Array.isArray(e.answers) &&
          e.answers.length <= 8 &&
          e.answers.every((a) => typeof a === "boolean"),
      )
    );
  if (kind === "adaptive")
    return Object.values(value).every(
      (e) =>
        record(e) &&
        natural(e.index) &&
        Number(e.index) <= 12 &&
        natural(e.sinceProbe) &&
        samples(e.recent, 8) &&
        samples(e.probes, 3) &&
        record(e.pace) &&
        Object.values(e.pace).every(
          (t) =>
            Array.isArray(t) &&
            t.length <= 12 &&
            t.every((n) => typeof n === "number" && n > 0),
        ),
    );
  if (kind !== "settings") return false;
  const sections = [
    "enabled",
    "adaptive",
    "ranges",
    "operandLengths",
    "answerTimes",
    "seriesLengths",
    "multiplication",
    "addition",
    "subtraction",
    "productTasks",
  ];
  return Object.entries(value).every(([key, v]) => {
    if (key === "seriesEnabled") return typeof v === "boolean";
    if (!sections.includes(key) || !record(v)) return false;
    if (["addition", "subtraction", "multiplication"].includes(key))
      return true;
    return Object.entries(v).every(
      ([op, x]) =>
        operations.includes(op) &&
        (key === "enabled"
          ? typeof x === "boolean"
          : key === "seriesLengths"
            ? x === null || [10, 20, 30].includes(Number(x))
            : key === "answerTimes"
              ? x === null || natural(x)
              : key === "ranges"
                ? ["1-9", "10-99", "100-999", "1000-9999", "off"].includes(
                    String(x),
                  )
                : true),
    );
  });
}
