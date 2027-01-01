import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.TEST_ORIGIN || "http://localhost:3100";
const headers = { "Content-Type": "application/json", "X-Math-App": "1" };
async function request(path, data, status = 200, client = headers) {
  const r = await fetch(base + "/api/account/" + path, {
    method: data ? "POST" : "GET",
    headers: client,
    body: JSON.stringify(data),
  });
  const text = await r.text();
  assert.equal(r.status, status, path + " " + text);
  if (r.headers.has("set-cookie"))
    client.Cookie = r.headers.get("set-cookie").split(";")[0];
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
await request("register", { ...credentials, rules: "accepted" }, 400);
await request("register", { ...credentials, rules: "terms-v1" });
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
  mode: "series",
  assisted: false,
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
    {
      category: "addition",
      correct: 1,
      wrong: 0,
      skipped: 1,
      ms: 1000,
      independent: 1,
      assisted: 0,
      manual: 1,
      timeouts: 0,
      timed: 1,
      answered_ms: 500,
    },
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
// Two independent authenticated clients share the same daily totals.
const secondClient = { "Content-Type": "application/json", "X-Math-App": "1" };
await request("login", credentials, 200, secondClient);
assert.notEqual(secondClient.Cookie, headers.Cookie);
secondClient["X-Account"] = me.id;
await request("answer", { ...answer, assisted: "false" }, 400);
await Promise.all([
  request(
    "answer",
    { ...answer, id: randomUUID(), assisted: true, ms: 1500 },
    200,
    secondClient,
  ),
  request("answer", {
    ...answer,
    id: randomUUID(),
    outcome: "timeout",
    answer: null,
    ms: 6000,
  }),
]);
const totals = await request("stats?zone=0&period=week");
assert.deepEqual(
  totals,
  await request("stats?zone=0&period=week", undefined, 200, secondClient),
);
assert.deepEqual(totals, [
  {
    category: "addition",
    correct: 2,
    wrong: 0,
    skipped: 2,
    ms: 8500,
    independent: 1,
    assisted: 1,
    manual: 1,
    timeouts: 1,
    timed: 2,
    answered_ms: 2000,
  },
]);
const overview = await request("stats?zone=0&period=all&view=dashboard");
assert.equal(overview.target, 20);
const dashboard = "stats?zone=0&period=all&view=dashboard";
await request("goal", {target:"50"}, 400);
await request("goal", {target:99}, 400);
await request("goal", {target:50, userId:me.id}, 400);
await request("goal", {target:0});
assert.equal((await request(dashboard)).target, 0);
await request("goal", {target:50});
assert.equal((await request(dashboard, undefined, 200, secondClient)).target, 50);
assert.equal(overview.history[0].mode, "series");
const historyPath =
  "answers?training=" +
  answer.training +
  "&category=&mode=series&from=2000-01-01&to=2099-12-31&offset=0";
assert.equal((await request(historyPath)).answers.length, 5);
assert.equal(
  overview.daily.reduce((n, r) => n + r.solo_wrong, 0),
  1,
);
assert.equal((await request("devices")).filter((d) => d.current).length, 1);
await request("review", {id: randomUUID(), answer:"5", userId:me.id},400);
console.log("Shared statistics passed");
assert.deepEqual(await request("mistakes"), []);
const mistake = {
  ...answer,
  expression: "?+2=7",
  answer: "1",
  time: Date.now(),
  id: randomUUID(),
};
await request("answer", mistake);
await request("answer", {
  ...mistake,
  id: randomUUID(),
  time: mistake.time - 1,
});
const retry = { id: mistake.id, answer: "5" };
const beforeReview = await request("stats?zone=0&period=all");
assert.deepEqual(await request("review", { ...retry, answer: "2" }), {
  correct: false,
});
assert.deepEqual(await request("mistakes"), [
  { id: mistake.id, expression: mistake.expression },
]);
assert.deepEqual(await request("review", retry), { correct: true });
assert.deepEqual(await request("mistakes", undefined, 200, secondClient), []);
assert.deepEqual(await request("stats?zone=0&period=all"), beforeReview);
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
const ownerPassword = credentials.password;
assert.ok(firstSession);
const owner = await request("me");
delete headers.Cookie;
credentials.email = randomUUID() + "@example.test";
credentials.password = randomUUID();
await request("register", { ...credentials, rules: "terms-v1" });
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
assert.equal((await request(dashboard)).target, 20);
await request("review", retry, 404);
for (let i=0;i<59;i++) await request("mistakes");
await request("mistakes", undefined, 429);
assert.deepEqual((await request(historyPath)).answers, []);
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
assert.equal((await request(dashboard)).target, 50);
assert.equal((await request("me")).state.settings.seriesEnabled, true);
await request("delete-account", { password: "" }, 400);
await request("delete-account", { password: randomUUID() }, 400);
await request("delete-account", { password: ownerPassword });
assert.equal(await request("me"), null);
console.log(
  "Accounts, statistics, reset consumption, isolation and session revocation OK",
);
