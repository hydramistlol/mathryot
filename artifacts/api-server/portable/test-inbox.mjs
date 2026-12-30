import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { installInbox } from "./inbox.mjs";

test("the test inbox is bound to the launcher browser", async (t) => {
  const app = express();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const launch = new URL(
    installInbox(app, origin, (_, res) => res.send("test mail")),
  );
  const claim = () =>
    fetch(origin + "/inbox/session", {
      method: "POST",
      headers: { Origin: origin, "X-Inbox-Proof": launch.hash.slice(1) },
    });
  assert.equal((await fetch(origin + "/inbox")).status, 403);
  const accepted = await claim();
  assert.equal(accepted.status, 204);
  const cookie = accepted.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal((await claim()).status, 403);
  const read = () =>
    fetch(origin + "/inbox", { headers: { cookie: cookie.split(";")[0] } });
  assert.equal(await (await read()).text(), "test mail");
  assert.equal(await (await read()).text(), "test mail");
  assert.equal((await fetch(origin + "/inbox")).status, 403);
});
