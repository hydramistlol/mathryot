import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.TEST_ORIGIN || "http://localhost:3100";
const headers = { "Content-Type": "application/json", "X-Math-App": "1" };
async function request(path, data, status = 200) {
  const r = await fetch(base + "/api/account/" + path, {
    method: data ? "POST" : "GET",
    headers,
    body: JSON.stringify(data),
  });
  const text = await r.text();
  assert.equal(r.status, status, path + " " + text);
  if (r.headers.has("set-cookie"))
    headers.Cookie = r.headers.get("set-cookie").split(";")[0];
  return status === 200 ? JSON.parse(text) : null;
}
const credentials = {
  email: randomUUID() + "@example.test",
  password: randomUUID(),
};
async function token(kind) {
  if (process.env.PORTABLE_TEST === "1") {
    const inbox = await fetch(base + "/inbox", {
      headers: { Cookie: process.env.TEST_INBOX_COOKIE || "" },
    });
    assert.equal(
      inbox.status,
      200,
      "Use the isolated test launcher for Portable",
    );
    const html = await inbox.text();
    return html.split("#" + kind + "=")[1].split('"')[0];
  }
  const box = "http://127.0.0.1:8025/api/v1/";
  const list = await (await fetch(box + "messages")).json();
  const msg = list.messages.find((m) => m.To[0].Address === credentials.email);
  const { Text } = await (await fetch(box + "message/" + msg.ID)).json();
  return Text.split("#" + kind + "=")[1].trim();
}
await request("register", credentials, 400);
await request("register", { ...credentials, rules: "accepted" });
await request("login", credentials, 403);
const verify = await token("verify");
await request("verify", { token: verify });
// Verification is idempotent and never signs the user in.
await request("verify", { token: verify });
assert.equal(await request("me"), null);
await request("verify", { token: "invalid" }, 401);
await request("login", credentials);
const me = await request("me");
headers["X-Account"] = me.id;
const nickname = "Тест_" + randomUUID().slice(0, 8);
assert.equal(me.nickname, null);
await request("profile", { nickname: "а!" }, 400);
await request("profile", { nickname });
assert.equal((await request("me")).nickname, nickname);
await request("profile", { nickname: "" });
assert.equal((await request("me")).nickname, null);
const password = randomUUID();
await request("password", { current: randomUUID(), password }, 400);
await request("password", { current: credentials.password, password });
await request("logout", {});
await request("login", credentials, 401);
credentials.password = password;
await request("login", credentials);
await request("state", { kind: "settings", data: { seriesEnabled: true } });
assert.equal((await request("me")).state.settings.seriesEnabled, true);
const answer = {
  id: randomUUID(),
  training: randomUUID(),
  categories: ["addition"],
  category: "addition",
  expression: "2+3",
  answer: "5",
  ms: 500,
  zone: 0,
  time: Date.now(),
  outcome: "correct",
};
await request("answer", answer);
await request("answer", answer);
await request("answer", {
  ...answer,
  id: randomUUID(),
  outcome: "skip",
  answer: null,
});
for (const p of ["day", "week", "month", "half", "year", "all"])
  assert.deepEqual(await request("stats?zone=0&period=" + p), [
    { category: "addition", correct: 1, wrong: 0, skipped: 1, ms: 1000 },
  ]);
headers["X-Account"] = randomUUID();
await request("stats?zone=0&period=day", undefined, 403);
headers["X-Account"] = me.id;
await request("answer", {
  ...answer,
  id: randomUUID(),
  time: Date.now() - 8 * 86400000,
  answer: "6",
  outcome: "correct",
});
assert.equal((await request("stats?zone=0&period=week"))[0].wrong, 0);
assert.equal((await request("stats?zone=0&period=month"))[0].wrong, 1);
await request("forgot", { email: credentials.email });
credentials.password = randomUUID();
const resetToken = await token("reset");
await request("reset", {
  token: resetToken,
  password: credentials.password,
});
assert.equal(await request("me"), null);
await request("login", credentials);
await request("logout", {});
assert.equal(await request("me"), null);
await request("reset", { token: resetToken, password: randomUUID() }, 400);
await request("login", credentials);
const firstSession = headers.Cookie;
assert.ok(firstSession);
const owner = await request("me");
delete headers.Cookie;
credentials.email = randomUUID() + "@example.test";
credentials.password = randomUUID();
await request("register", { ...credentials, rules: "accepted" });
await request("verify", { token: await token("verify") });
await request("login", credentials);
const second = await request("me");
assert.notEqual(owner.id, second.id);
assert.deepEqual(second.state, {});
await request(
  "state",
  { kind: "settings", data: { seriesEnabled: false } },
  403,
);
await request("stats?zone=0&period=all", undefined, 403);
headers["X-Account"] = second.id;
assert.deepEqual(await request("stats?zone=0&period=all"), []);
await request("state", { kind: "settings", data: { seriesEnabled: false } });
await request("state", { kind: "memory", data: { turn: -1 } }, 400);
const otherSession = headers.Cookie;
delete headers.Cookie;
await request("login", credentials);
assert.notEqual(headers.Cookie, otherSession);
await request("logout-all", {});
assert.equal(await request("me"), null);
headers.Cookie = otherSession;
assert.equal(await request("me"), null);
headers.Cookie = firstSession;
headers["X-Account"] = owner.id;
assert.equal((await request("me")).state.settings.seriesEnabled, true);
await request("logout", {});
console.log(
  "Accounts, statistics, reset consumption, isolation and session revocation OK",
);
