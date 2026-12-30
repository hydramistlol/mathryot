import { scoped, saveState } from "../lib/account.ts";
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
  let credits = 0;
  for (const fact of selected) {
    const entry = memory.entries[fact.key];
    counts[status(entry)]++;
    if (entry) credits += entry.answers.length - entry.answers.lastIndexOf(false) - 1;
  }
  const target = selected.length * 5;
  const percent = target ? Math.min(credits === target ? 100 : 99, Math.round(100 * credits / target)) : 0;
  return { title: "Таблица умножения", value: `Освоено ${counts.mastered} из ${selected.length}`,
    counts, percent, total: selected.length };
}

// Один перемешанный цикл при наличии всех трёх групп — 12 / 5 / 3.
// Пустые группы не входят в цикл, поэтому их доли распределяются пропорционально.
const practiceSlots = [
  ...Array<string>(12).fill("new"),
  ...Array<string>(5).fill("learning"),
  ...Array<string>(3).fill("weak"),
];
const reviewSlots = ["review", ...Array<string>(19).fill("practice")];

function pickFact(tables: number[], memory: Memory, history: GeneratorHistory) {
  type Fact = ReturnType<typeof facts>[number];
  const groups = new Map<string, Fact[]>();
  const available = facts(tables);
  const last = history.lastChoices.get("table-fact") ??
    available.find(fact => memory.entries[fact.key]?.last === memory.turn)?.key;
  for (const fact of available) {
    const entry = memory.entries[fact.key];
    // После автопаузы или подсказки история показа и история ответов могут различаться.
    if (fact.key === last) continue;
    const group = status(entry);
    const pool = groups.get(group) ?? [];
    pool.push(fact);
    groups.set(group, pool);
  }

  const slots = practiceSlots.filter(group => groups.has(group));
  const review = !slots.length || (groups.has("mastered") &&
    choice(history, "table-review", reviewSlots, false) === "review");
  const group = review ? "mastered" : choice(history, "table-practice", slots, false);
  const pool = groups.get(group)!;
  // Внутри группы раньше возвращаем давно не встречавшиеся пары.
  const oldest = Math.min(...pool.map(fact => memory.entries[fact.key]?.last ?? 0));
  const candidates = pool.filter(fact => (memory.entries[fact.key]?.last ?? 0) === oldest);
  const picked = candidates[Math.floor(history.random() * candidates.length)];
  history.lastChoices.set("table-fact", picked.key);
  return picked;
}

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
  const picked = pickFact(tables, memory, history);
  return { ...config, tableLeft: picked.left, ranges: { ...config.ranges, multiplication: "1-9" },
    multiplication: { methods: [], tables: [picked.right], multipliers: [] } };
}

const storage = scoped("masikov-multiplication-memory");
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
  try { saveState("memory", memory); return true; } catch { return false; }
}
