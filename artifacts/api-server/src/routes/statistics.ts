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
    (req.body.assisted !== undefined &&
      typeof req.body.assisted !== "boolean") ||
    (req.body.mode !== undefined &&
      !["series", "free"].includes(req.body.mode)) ||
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
 INSERT INTO training_answers(user_id,id,training_id,category,expression,answer,outcome,duration_ms,answered_at,assisted,mode,local_day)
 VALUES($1,$2,$3,$5,$6,$7,$8,$9,$10,$12,$13,$11) ON CONFLICT DO NOTHING RETURNING outcome,assisted
 )
 INSERT INTO daily_statistics AS d(user_id,day,category,correct,wrong,skipped,duration_ms,independent,assisted,manual,timeouts,timed,answered_ms,mode,solo_wrong)
 SELECT $1,$11,$5,(outcome='correct')::int,(outcome='wrong')::int,(outcome IN ('skip','timeout'))::int,$9::int,
 (outcome='correct' AND assisted IS FALSE)::int,
 (outcome='correct' AND assisted IS TRUE)::int,
 (outcome='skip')::int,
 (outcome='timeout')::int,
 (outcome IN ('correct','wrong'))::int,
 (CASE WHEN outcome IN ('correct','wrong') THEN $9::int ELSE 0 END)::int,$13,(outcome='wrong' AND assisted IS FALSE)::int FROM inserted
 ON CONFLICT(user_id,day,category,mode) DO UPDATE SET solo_wrong=d.solo_wrong+excluded.solo_wrong, correct=d.correct+excluded.correct,
 wrong=d.wrong+excluded.wrong,skipped=d.skipped+excluded.skipped,duration_ms=d.duration_ms+excluded.duration_ms,
 independent=d.independent+excluded.independent,
 assisted=d.assisted+excluded.assisted,
 manual=d.manual+excluded.manual,
 timeouts=d.timeouts+excluded.timeouts,
 timed=d.timed+excluded.timed,
 answered_ms=d.answered_ms+excluded.answered_ms`,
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
      req.body.assisted ?? null,
      req.body.mode ?? "legacy",
    ],
  );
  return res.json({});
}
export async function answers(req: Request, res: Response) {
  const { training, category, mode, from, to, offset } = req.query;
  if (
    typeof training !== "string" ||
    !uuid.test(training) ||
    typeof category !== "string" ||
    (category !== "" && !operations.includes(category)) ||
    typeof mode !== "string" ||
    !["", "series", "free"].includes(mode) ||
    typeof offset !== "string" ||
    !/^\d{1,7}$/.test(offset) ||
    ![from, to].every(
      (d) =>
        typeof d === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        Number.isFinite(Date.parse(d)) &&
        new Date(d).toISOString().slice(0, 10) === d,
    )
  )
    return res.sendStatus(400);
  const { rows } = await pool.query(
    `SELECT expression,answer,outcome,assisted,duration_ms AS ms FROM training_answers
     WHERE user_id=$1 AND training_id=$2 AND local_day BETWEEN $3 AND $4
     AND ($5='' OR category=$5) AND ($6='' OR mode=$6)
     AND answered_at>=now()-interval '90 days'
     ORDER BY answered_at,id LIMIT 21 OFFSET $7`,
    [res.locals.user.id, training, from, to, category, mode, Number(offset)],
  );
  return res.json({ answers: rows.slice(0, 20), more: rows.length > 20 });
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
  if (req.query.view === "dashboard") {
    const user = res.locals.user.id;
    const daily = await pool.query(
      `SELECT day::text,category,mode,correct,wrong,skipped,independent,assisted,manual,timeouts,timed,
       solo_wrong,answered_ms::float8,duration_ms::float8 ms FROM daily_statistics
       WHERE user_id=$1 AND day <= $2 ORDER BY day`,
      [user, today],
    );
    const history = await pool.query(
      `SELECT training_id AS id,local_day::text AS day,category,mode,max(answered_at) AS latest,
        count(*) FILTER(WHERE outcome='correct')::int correct,
        count(*) FILTER(WHERE outcome='wrong')::int wrong,
        count(*) FILTER(WHERE outcome='wrong' AND assisted IS FALSE)::int solo_wrong,
        count(*) FILTER(WHERE outcome='correct' AND assisted IS FALSE)::int independent,
        count(*) FILTER(WHERE outcome='correct' AND assisted)::int assisted,
        count(*) FILTER(WHERE outcome='skip')::int manual,
        count(*) FILTER(WHERE outcome='timeout')::int timeouts,
        count(*) FILTER(WHERE answer IS NULL)::int skipped,
        count(answer)::int timed,coalesce(sum(duration_ms) FILTER(WHERE answer IS NOT NULL),0)::float8 answered_ms,
        sum(duration_ms)::float8 ms
       FROM training_answers WHERE user_id=$1 AND local_day IS NOT NULL
       AND answered_at>=now()-interval '90 days'
       GROUP BY training_id,local_day,category,mode ORDER BY latest DESC`,
      [user],
    );
    const goal = await pool.query("SELECT daily_goal FROM users WHERE id=$1", [user]);
    return res.json({ today, daily: daily.rows, history: history.rows, target: goal.rows[0].daily_goal });
  }
  const { rows } = await pool.query(
    `SELECT category,sum(correct)::int correct,sum(wrong)::int wrong,sum(skipped)::int skipped,sum(duration_ms)::float8 ms,
 sum(independent)::float8 independent, sum(assisted)::float8 assisted, sum(manual)::float8 manual, sum(timeouts)::float8 timeouts, sum(timed)::float8 timed, sum(answered_ms)::float8 answered_ms FROM daily_statistics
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

// Only a later independent success or completed review retires an error.
export async function mistakes(_req: Request, res: Response) {
  const { rows } = await pool.query(
    `SELECT id, expression FROM (
       SELECT DISTINCT ON (category, expression)
         id, expression, outcome, reviewed, answered_at
       FROM training_answers
       WHERE user_id=$1 AND answered_at>=now()-interval '90 days'
         AND (outcome='wrong' OR (outcome='correct' AND assisted IS FALSE))
       ORDER BY category, expression, answered_at DESC, id DESC
     ) latest WHERE outcome='wrong' AND NOT reviewed
     ORDER BY answered_at DESC, id DESC LIMIT 10`,
    [res.locals.user.id],
  );
  return res.json(rows);
}

export async function review(req: Request, res: Response) {
  const { id, answer } = req.body;
  if (
    typeof id !== "string" ||
    !uuid.test(id) ||
    typeof answer !== "string" ||
    answer.length > 16
  )
    return res.sendStatus(400);
  const keys = [res.locals.user.id, id];
  const {
    rows: [item],
  } = await pool.query(
    `SELECT category, expression FROM training_answers
     WHERE user_id=$1 AND id=$2 AND outcome='wrong'
       AND answered_at>=now()-interval '90 days'`,
    keys,
  );
  if (!item) return res.sendStatus(404);
  const result = grade(item.category, item.expression, answer, "correct");
  if (!result) return res.sendStatus(400);
  if (result === "correct")
    await pool.query(
      "UPDATE training_answers SET reviewed=true WHERE user_id=$1 AND id=$2",
      keys,
    );
  return res.json({ correct: result === "correct" });
}
