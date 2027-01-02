import { spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";

import { mailbox } from "./mailbox.ts";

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
const origin = process.env.APP_ORIGIN || "http://localhost:3000";
const smtp = process.env.MAIL_TRANSPORT === "msmtp";
const sender = process.env.MAIL_FROM || "";
const config = "/etc/masikov/msmtprc";
if (smtp) {
  if (
    !origin.startsWith("https://") ||
    new URL(origin).origin !== origin ||
    process.env.PREVIEW_ORIGIN ||
    !mailbox(sender)
  )
    throw Error("Set a canonical HTTPS origin and MAIL_FROM without a preview");
  accessSync("/usr/bin/msmtp", constants.X_OK);
  accessSync(config, constants.R_OK);
} else {
  localEndpoint(origin);
  if (process.env.MAIL_TRANSPORT && process.env.MAIL_TRANSPORT !== "mailpit")
    throw Error("Unsupported mail transport");
}
const mailpit = smtp
  ? ""
  : localEndpoint(process.env.MAILPIT_URL || "http://127.0.0.1:8025");

export function message(
  from: string,
  to: string,
  subject: string,
  text: string,
) {
  if (!mailbox(from) || !mailbox(to)) throw Error("Invalid mailbox");
  const encode = (s: string) => Buffer.from(s).toString("base64");
  return [
    "From: " + from,
    "To: " + to,
    "Subject: =?UTF-8?B?" + encode(subject) + "?=",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encode(text)
      .match(/.{1,76}/g)
      ?.join("\r\n"),
    "",
  ].join("\r\n");
}

let active = 0;
async function deliver(body: string) {
  if (active >= 6) throw Error("Mail service busy");
  active++;
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(Error("Mail delivery failed"));
      const child = spawn(
        "/usr/bin/msmtp",
        ["--file=" + config, "--account=default", "-t"],
        {
          stdio: ["pipe", "ignore", "pipe"],
          env: { LANG: "C" },
          timeout: 8000,
          killSignal: "SIGKILL",
        },
      );
      // Never log raw msmtp output: it can contain addresses or credentials.
      let diagnostic = "";
      let ioError = false;
      child.stderr.on("data", (chunk: Buffer) => {
        if (diagnostic.length < 4096) diagnostic += chunk.toString().slice(0, 4096);
      });
      const markError = () => { ioError = true; };
      child.once("error", markError);
      child.stdin.on("error", markError);
      child.stderr.on("error", markError);
      child.once("close", (code, signal) => {
        if (code === 0 && !ioError) {
          console.info("SMTP accepted");
          return resolve();
        }
        const status = diagnostic.match(/server message:\s*([45]\d{2})\b/i)?.[1];
        const reason = signal === "SIGKILL" || /timed out/i.test(diagnostic) ? "timeout"
          : /authentication failed|invalid credentials/i.test(diagnostic) || status === "535" ? "authentication"
          : /TLS|certificate/i.test(diagnostic) ? "tls"
          : /cannot connect|cannot locate|network is unreachable/i.test(diagnostic) ? "network"
          : code === 78 ? "configuration"
          : status ? "rejected" : "transport";
        console.error("SMTP failed", { reason, status, code });
        fail();
      });
      child.stdin.end(body);
    });
  } finally {
    active--;
  }
}

export async function send(
  email: string,
  purpose: "verify" | "reset",
  token: string,
) {
  const subject = purpose === "verify" ? "Подтверждение почты" : "Смена пароля";
  const base = process.env.PREVIEW_ORIGIN || origin;
  const text =
    subject +
    ". Ссылка действует 30 минут.\n" +
    base +
    "/#" +
    purpose +
    "=" +
    token;
  return dispatch(email,subject,text);
}

export async function feedback(text:string) {
  const to = smtp ? process.env.FEEDBACK_TO || sender : "feedback@masikov.local";
  if (!mailbox(to)) throw Error("Invalid feedback mailbox");
  await dispatch(to,"Обратная связь Masikov", text);
  return smtp ? "sent" : "mailpit";
}

async function dispatch(email:string,subject:string,text:string) {
  if (smtp) return deliver(message(sender, email, subject, text));
  const result = await fetch(mailpit + "/api/v1/send", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      From: { Email: "account@masikov.local" },
      To: [{ Email: email }],
      Subject: subject,
      Text: text,
    }),
  });
  if (!result.ok) throw Error("Mailpit unavailable");
}
