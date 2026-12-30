import { grade } from "./grade";
import type { Request, Response } from "express";
import { pool } from "@workspace/db";
const operations = ["addition", "subtraction", "multiplication", "division"];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function record(req: Request, res: Response) {
  const {
    id,
    training,
    categories,
    category,
    expression,
    answer,
    outcome: claimed,
    ms,
    time,
    zone,
  } = req.body;
  const user = res.locals.user.id;
  if (
    typeof id !== "string" ||
    typeof training !== "string" ||
    !uuid.test(id) ||
    !uuid.test(training) ||
    !Array.isArray(categories) ||
    new Set(categories).size !== categories.length ||
    categories.length > 4 ||
    !categories.includes(category) ||
    !categories.every((x) => operations.includes(x)) ||
    typeof expression !== "string" ||
    expression.length > 256 ||
    !(
      answer === null ||
      (typeof answer === "string" && answer.length <= 128)
    ) ||
    !["correct", "wrong", "skip", "timeout"].includes(claimed) ||
    !Number.isInteger(ms) ||
    ms < 0 ||
    ms > 2147483647 ||
    !Number.isInteger(time) ||
    time < Date.now() - 90 * 86400000 ||
    time > Date.now() + 300000 ||
    !Number.isInteger(zone) ||
    Math.abs(zone) > 840
  )
    return res.sendStatus(400);
  const outcome = grade(category, expression, answer, claimed);
  if (!outcome) return res.sendStatus(400);
  const day = new Date(time - zone * 60000).toISOString().slice(0, 10);
  await pool.query(
    `WITH training AS (
 INSERT INTO training_sessions(user_id,id,categories) VALUES($1,$3,$4) ON CONFLICT DO NOTHING
 ), inserted AS (
 INSERT INTO training_answers VALUES($1,$2,$3,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING outcome
 )
 INSERT INTO daily_statistics AS d
 SELECT $1,$11,$5,(outcome='correct')::int,(outcome='wrong')::int,(outcome IN ('skip','timeout'))::int,$9::int FROM inserted
 ON CONFLICT(user_id,day,category) DO UPDATE SET correct=d.correct+excluded.correct,
 wrong=d.wrong+excluded.wrong,skipped=d.skipped+excluded.skipped,duration_ms=d.duration_ms+excluded.duration_ms`,
    [
      user,
      id,
      training,
      categories,
      category,
      expression,
      answer,
      outcome,
      ms,
      new Date(time),
      day,
    ],
  );
  return res.json({});
}
export async function statistics(req: Request, res: Response) {
  const periods = new Map([
    ["day", "0 days"],
    ["week", "6 days"],
    ["month", "1 month -1 day"],
    ["half", "6 months -1 day"],
    ["year", "1 year -1 day"],
    ["all", null],
  ]);
  if (
    typeof req.query.period !== "string" ||
    typeof req.query.zone !== "string" ||
    !/^-?\d{1,3}$/.test(req.query.zone)
  )
    return res.sendStatus(400);
  const period = String(req.query.period),
    zone = Number(req.query.zone);
  if (!periods.has(period) || !Number.isInteger(zone) || Math.abs(zone) > 840)
    return res.sendStatus(400);
  const today = new Date(Date.now() - zone * 60000).toISOString().slice(0, 10);
  const { rows } = await pool.query(
    `SELECT category,sum(correct)::int correct,sum(wrong)::int wrong,sum(skipped)::int skipped,sum(duration_ms)::float8 ms FROM daily_statistics
 WHERE user_id=$1 AND ($2::interval IS NULL OR day >= $3::date-$2::interval) AND day <= $3::date GROUP BY category`,
    [res.locals.user.id, periods.get(period), today],
  );
  return res.json(rows);
}
export async function cleanup() {
  try {
    await pool.query(`DELETE FROM training_answers WHERE answered_at<now()-interval '90 days';
 DELETE FROM training_sessions t WHERE started_at<now()-interval '90 days' AND NOT EXISTS
 (SELECT 1 FROM training_answers a WHERE a.user_id=t.user_id AND a.training_id=t.id);
 DELETE FROM auth_verifications WHERE expires_at<now(); DELETE FROM auth_sessions WHERE expires_at<now()`);
  } catch {
    console.error("Account maintenance failed");
  }
}
