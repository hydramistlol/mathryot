// This transport is only for local development. Do not silently use it on a public server.
function localEndpoint(value: string) {
  const url = new URL(value);
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("Test email requires a loopback endpoint");
  return url.origin;
}
const localOrigin = localEndpoint(
  process.env.APP_ORIGIN || "http://localhost:3000",
);
const mailpit = localEndpoint(
  process.env.MAILPIT_URL || "http://127.0.0.1:8025",
);
export async function send(
  email: string,
  purpose: "verify" | "reset",
  token: string,
) {
  const subject = purpose === "verify" ? "Подтверждение почты" : "Смена пароля";
  const base = process.env.PREVIEW_ORIGIN || localOrigin;
  const result = await fetch(mailpit + "/api/v1/send", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      From: { Email: "account@masikov.local" },
      To: [{ Email: email }],
      Subject: subject,
      Text:
        subject +
        ". Ссылка действует 30 минут.\n" +
        base +
        "/#" +
        purpose +
        "=" +
        token,
    }),
  });
  if (!result.ok) throw Error("Mailpit unavailable");
}
