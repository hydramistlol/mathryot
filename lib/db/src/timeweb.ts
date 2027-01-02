import { isIPv4 } from "node:net";

export function connection(raw: string) {
  const url = new URL(raw);
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.search ||
    url.hash ||
    !url.hostname ||
    !url.username ||
    !url.password ||
    url.pathname.length < 2
  ) {
    throw new Error("Invalid database configuration");
  }
  const mode = process.env.DB_TRANSPORT ?? "verify-full";
  const privateHost =
    isIPv4(url.hostname) &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname);
  if (
    mode !== "verify-full" &&
    !(mode === "private-unencrypted" && privateHost)
  ) {
    throw new Error("Invalid database transport");
  }
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: mode === "verify-full" ? { rejectUnauthorized: true } : false,
    connectionTimeoutMillis: 10000,
  };
}
