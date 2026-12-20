import { choice, type GeneratorHistory, type GeneratorSettings, type Problem } from "./arithmetic-generator.ts";

type Entry = { last: number; answers: boolean[] };
export type Memory = { turn: number; entries: Record<string, Entry> };
export const emptyMemory = (): Memory => ({ turn: 0, entries: {} });

function facts(columns: number[]) {
  return columns.flatMap(right => Array.from({ length: 8 }, (_, i) => ({
    left: i + 2, right, key: `${i + 2}x${right}`,
  })));
}

export function memoryKey(problem: Problem) {
  if (problem.poolKey?.startsWith("multiplication:table:")) return `${problem.left}x${problem.right}`;
  if (problem.poolKey?.startsWith("multiplication:method:")) return problem.poolKey;
  return undefined;
}

function status(entry?: Entry) {
  if (!entry?.answers.length) return "new";
  const hits = entry.answers.filter(Boolean).length;
  if (entry.answers.length === 5 && hits === 5) return "mastered";
  return !entry.answers.at(-1) || hits * 2 < entry.answers.length ? "weak" : "learning";
}

export function recordFact(memory: Memory, key: string, correct: boolean, assisted: boolean) {
  const answers = memory.entries[key]?.answers ?? [];
  const turn = memory.turn + 1;
  const next = assisted && correct ? answers : [...answers, correct].slice(key.includes("method:") ? -8 : -5);
  return { turn, entries: { ...memory.entries, [key]: { last: turn, answers: next } } };
}

export function mastery(memory: Memory, columns: number[], key: string) {
  if (key.includes("method:")) {
    const answers = memory.entries[key]?.answers ?? [];
    const hits = answers.filter(Boolean).length;
    return { title: key.endsWith("by-11") ? "Двузначное число × 11" : "Оба числа оканчиваются на 1",
      value: answers.length === 8 && hits >= 7 ? "Приём освоен" : `Верно ${hits} из 8`,
      detail: answers.length === 8 && hits >= 7 ? "Закрепляем приём" : "Для освоения нужно 7 верных ответов из 8" };
  }
  const counts = { new: 0, weak: 0, learning: 0, mastered: 0 };
  const selected = facts(columns);
  for (const fact of selected) counts[status(memory.entries[fact.key])]++;
  return { title: "Таблица умножения", value: `Освоено ${counts.mastered} из ${selected.length}`,
    detail: `На закреплении: ${counts.learning} · Повторить: ${counts.weak} · Новых: ${counts.new}` };
}

// One turn per group in a shuffled cycle. Age prevents starvation even for mastered facts.
export function memoryTask(config: GeneratorSettings, history: GeneratorHistory, memory: Memory): GeneratorSettings | undefined {
  const { tables, methods, multipliers } = config.multiplication;
  const groups = [];
  if (tables.length) groups.push("tables");
  if (methods.length) groups.push("methods");
  if (multipliers.length) groups.push("fixed");
  if (!groups.length) return;
  const group = choice(history, "adaptive-multiplication-group", groups);
  if (group === "fixed") return;
  if (group === "methods") return { ...config, ranges: { ...config.ranges, multiplication: "10-99" },
    multiplication: { methods, tables: [], multipliers: [] } };
  const weights = { new: 1, weak: 3, learning: 1, mastered: 0.35 };
  let best = -Infinity;
  const candidates = facts(tables);
  let picked = candidates[0];
  for (const fact of candidates) {
    const entry = memory.entries[fact.key];
    const age = entry ? memory.turn - entry.last : Math.min(8, memory.turn + 1);
    if (!age) continue;
    const score = (age + history.random()) * weights[status(entry)];
    if (score > best) {
      picked = fact;
      best = score;
    }
  }
  return { ...config, tableLeft: picked.left, ranges: { ...config.ranges, multiplication: "1-9" },
    multiplication: { methods: [], tables: [picked.right], multipliers: [] } };
}

const storage = "masikov-multiplication-memory";
export function readMemory(fallback = emptyMemory()): Memory {
  try {
    const raw = localStorage.getItem(storage);
    if (!raw) return emptyMemory();
    const saved: Memory = JSON.parse(raw);
    if (Number.isSafeInteger(saved.turn) && saved.turn >= 0 && Object.values(saved.entries).every(e =>
      Number.isInteger(e.last) && e.last <= saved.turn && Array.isArray(e.answers) &&
      e.answers.length <= 8 && e.answers.every(a => typeof a === "boolean"))) return saved;
  } catch { return fallback; }
  return emptyMemory();
}

export function saveMemory(memory: Memory) {
  try { localStorage.setItem(storage, JSON.stringify(memory)); return true; } catch { return false; }
}
