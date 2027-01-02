import test from "node:test";
import assert from "node:assert/strict";
import { connection } from "./src/timeweb.ts";

test("Timeweb transport policy", () => {
  const url = "postgresql://math_app:a%23b@192.168.0.5:5432/default_db";
  delete process.env.DB_TRANSPORT;
  assert.equal(connection(url).ssl.rejectUnauthorized, true);
  assert.equal(connection(url).password, "a#b");
  assert.throws(() => connection(url + "?sslmode=disable"));
  process.env.DB_TRANSPORT = "private-unencrypted";
  assert.equal(connection(url).ssl, false);
  for (const host of [
    "example.com",
    "172.32.0.1",
    "127.0.0.1",
    "192.168.0.5.example.com",
  ]) {
    assert.throws(() => connection(url.replace("192.168.0.5", host)));
  }
});
