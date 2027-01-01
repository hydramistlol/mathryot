export type Row = {
  day: string;
  category: string;
  mode: string;
  correct: number;
  wrong: number;
  skipped: number;
  independent: number;
  assisted: number;
  manual: number;
  timeouts: number;
  timed: number;
  answered_ms: number;
  ms: number;
  solo_wrong: number;
};
export type HistoryRow = Row & { id: string; latest: string };
export type Dashboard = { target?: number; today: string; daily: Row[]; history: HistoryRow[] };
export const periods = {
  day: "Сегодня",
  week: "7 дней",
  month: "Месяц",
  half: "Полгода",
  year: "Год",
  all: "Всё время",
};
export type Period = keyof typeof periods;
export const names: Record<string, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};
export const modes: Record<string, string> = {
  series: "Серия",
  free: "Без ограничений",
  legacy: "Без разбивки",
};
export const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const dayMs = 86400000;
export const shift = (day: string, n: number) =>
  iso(Date.parse(day) + n * dayMs);
export function start(end: string, period: Period) {
  if (period === "all") return "";
  if (period === "week" || period === "day")
    return shift(end, period === "week" ? -6 : 0);
  const d = new Date(end);
  const month = d.getUTCMonth() - { month: 1, half: 6, year: 12 }[period];
  const y = d.getUTCFullYear();
  const max = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, month, Math.min(max, d.getUTCDate()) + 1));
}
export function performanceMetrics(
  successes: number, soloAttempts: number, completed: number, timed: number, answerMs: number,
) {
  return {
    average: timed ? answerMs / timed : null,
    accuracy: soloAttempts ? (100 * successes) / soloAttempts : null,
    independence: completed ? (100 * successes) / completed : null,
  };
}

export function summary(rows: Row[]) {
  const sum = (k: Exclude<keyof Row, "category" | "day" | "mode">) =>
    rows.reduce((n, r) => n + r[k], 0);
  const correct = sum("correct"),
    wrong = sum("wrong"),
    solved = correct + wrong,
    skipped = sum("skipped");
  const solo = sum("independent"),
    assisted = sum("assisted"),
    manual = sum("manual"),
    timeouts = sum("timeouts");
  const timed = sum("timed"),
    unclassified = correct - solo - assisted,
    unknown = skipped - manual - timeouts;
  // Older daily totals cannot identify assisted errors.
  const classified = rows.filter((r) => r.mode !== "legacy");
  const completed = classified.reduce(
    (n, r) => n + r.correct + r.wrong + r.skipped,
    0,
  );
  const successes = classified.reduce((n, r) => n + r.independent, 0);
  const answered = classified.reduce(
    (n, r) => n + r.independent + r.solo_wrong,
    0,
  );
  return {
    solved,
    wrong,
    skipped,
    manual,
    timeouts,
    solo,
    assisted,
    unclassified,
    unknown,
    timed,
    ms: sum("ms"),
    ...performanceMetrics(successes, answered, completed, timed, sum("answered_ms")),
  };
}
export type Summary = ReturnType<typeof summary>;
export const num = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
export function duration(ms: number) {
  const s = Math.round(ms / 1000);
  return [
    s >= 3600 ? Math.floor(s / 3600) + " ч" : "",
    s >= 60 ? (Math.floor(s / 60) % 60) + " мин" : "",
    s % 60 || s < 60 ? (s % 60) + " с" : "",
  ]
    .filter(Boolean)
    .join(" ");
}
export const percent = (n: number | null) =>
  n === null ? "—" : num(Math.round(n * 10) / 10) + " %";
export const seconds = (n: number | null) =>
  n === null ? "—" : num(n / 1000) + " с";
export const dateLabel = (day: string) =>
  new Date(day).toLocaleDateString("ru-RU", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function trainingProgress(rows: Row[], today: string) {
  const active = new Set(rows.filter(r => r.day <= today && r.independent > 0).map(r => r.day));
  let run = 0, best = 0;
  let previous = "";
  for (const day of [...active].sort()) {
    run = previous && shift(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  const current = previous >= shift(today, -1) ? run : 0;
  const week = Array.from({length:7}, (_, i) => {
    const day = shift(today, i - 6);
    return { day, trained: active.has(day) };
  });
  const since = shift(today, -29);
  const recent = rows.filter(r => r.day >= since && r.day <= today && r.mode !== "legacy");
  const categories = Object.keys(names).map(key => {
    const items = recent.filter(r => r.category === key);
    const {solo, accuracy, assisted, skipped} = summary(items);
    const attempts = items.reduce((total, r) => total + r.independent + r.solo_wrong, 0);
    return {key, attempts, solo, accuracy, assisted, skipped};
  });
  const ranked = categories.filter(c => c.attempts >= 10)
    .sort((a,b) => a.accuracy! - b.accuracy! || b.attempts - a.attempts);
  const weak = ranked.filter(c => c.accuracy! < 80);
  const learning = categories.filter(c => c.attempts < 10)
    .sort((a,b) => b.attempts - a.attempts || b.assisted + b.skipped - a.assisted - a.skipped);
  return {current, best, week, trained:active.has(today), weak, learning, ranked};
}
