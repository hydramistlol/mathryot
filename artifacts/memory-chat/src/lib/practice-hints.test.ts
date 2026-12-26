import test from "node:test";
import assert from "node:assert/strict";
import { buildHint, fmt } from "./practice-hints.ts";
import type { Operation } from "./arithmetic-generator.ts";

function verify(operation: Operation, terms: number[], result: number) {
  const [left, right] = terms;
  for (const missingAddendIndex of [undefined, ...terms.keys()]) {
    const hint = buildHint({
      operation,
      left,
      right,
      terms,
      missingAddendIndex,
    });
    const expected =
      missingAddendIndex === undefined ? result : terms[missingAddendIndex];
    assert.ok(hint.steps.length && hint.why && hint.tip);
    assert.equal(hint.problem.match(/\?/g)?.length, 1);
    assert.ok(!/NaN|∞|undefined/.test(JSON.stringify(hint)));
    const last = hint.steps.at(-1)!.calculation;
    assert.ok(
      last.endsWith(" = " + fmt(expected)),
      hint.problem + " → " + last,
    );
  }
}

test("place values, complements and each missing position", () => {
  for (const t of [
    [8, 7],
    [47, 36],
    [398, 247],
    [38, 47, 62],
    [2501, 5143, 1253],
    [5, 7, 9],
  ])
    verify(
      "addition",
      t,
      t.reduce((x, y) => x + y),
    );
  for (const t of [
    [13, 8],
    [83, 39],
    [1003, 997],
    [1000, 367],
    [831, 109, 265],
  ])
    verify(
      "subtraction",
      t,
      t.reduce((x, y) => x - y),
    );
});

test("products and fractional missing factors", () => {
  for (const a of [1, 7, 21, 37, 48, 78, 99, 351, 9999]) {
    for (const b of [
      0.2, 0.25, 0.5, 2, 3, 4, 5, 6, 7, 8, 9, 11, 25, 31, 50, 75, 99, 125, 179,
    ])
      verify("multiplication", [a, b], a * b);
  }
});

test("division by groups, halving and scaling", () => {
  for (const [a, b] of [
    [56, 8],
    [156, 6],
    [345, 5],
    [1750, 25],
    [936, 24],
    [864, 8],
    [9999, 3],
    [32, 16],
  ])
    verify("division", [a, b], a / b);
});
