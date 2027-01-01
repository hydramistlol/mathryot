import { guestSessionKey } from "../lib/guest-session.ts";
import { scoped } from "../lib/account.ts";
import { normalizeAdaptiveKey, type AdaptiveExercise, adaptivePlan } from "../lib/adaptive-practice";
import type { Operation, Problem, StoredGeneratorHistory } from "../lib/arithmetic-generator";
import type { ExerciseResult } from "../components/session-results";
import {
  operations,
  readSettings,
  normalizeAnswerTime,
  type SettingsState,
  validSeriesLengths,
  getSeriesProgress,
  countResultsByOperation,
  type SeriesStage,
} from "./settings";
import type { HistoryPointer, ResultStore } from "./result-store";

export type AutoPauseReason = "idle" | "timeouts" | "hidden";

/** Снимок сессии в sessionStorage, позволяющий продолжить тренировку после обновления вкладки. */
export type StoredPracticeSession = {
  version: 1;
  trainingId?: string;
  started: true;
  completed?: boolean;
  planChanged?: boolean;
  paused: boolean;
  autoPauseReason?: AutoPauseReason;
  interrupted?: boolean;
  resumeAfterSettings?: boolean;
  problem: Problem;
  answer: string;
  elapsed: number;
  remaining: number;
  answerLimit?: number | null;
  generation?: string;
  assisted?: boolean;
  correct: number;
  incorrect: number;
  generatorHistory?: StoredGeneratorHistory;
  seriesPlan?: SeriesStage[];
  seriesStartIndex?: number;
  results?: ExerciseResult[];
  problemMilliseconds?: number;
  adaptiveExercise?: AdaptiveExercise;
  settings?: SettingsState;
  leftPage?: boolean;
};

// Ключ отделяет текущую сессию от других данных в sessionStorage.
export const practiceSessionStorageKey = scoped(guestSessionKey);
/**
 * Проверяет обязательные числовые поля сохранённого примера.
 * Принимает неизвестное значение; возвращает type guard для Problem.
 */
export function isStoredProblem(value: unknown): value is Problem {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Problem>;
  return (
    operations.includes(candidate.operation as Operation) &&
    Number.isFinite(candidate.left) &&
    Number.isFinite(candidate.right) &&
    Number.isFinite(candidate.answer)
  );
}

export async function readStoredPracticeSession(store: ResultStore): Promise<StoredPracticeSession | null> {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(practiceSessionStorageKey);
  } catch {
    return null;
  }
  if (!raw) return null;
  let candidate: Partial<StoredPracticeSession> & { history?: HistoryPointer };
  try {
    candidate = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!candidate) return null;
  if (typeof candidate.trainingId !== "string" ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(candidate.trainingId)) {
    delete candidate.trainingId;
  }
  if (candidate.history) Object.assign(candidate, await store.restore(candidate.history));
  if (
    candidate.version !== 1 ||
    candidate.started !== true ||
    (candidate.completed !== undefined && typeof candidate.completed !== "boolean") ||
    (candidate.completed && candidate.seriesPlan === undefined && !candidate.results) ||
    typeof candidate.paused !== "boolean" ||
    (candidate.resumeAfterSettings !== undefined && typeof candidate.resumeAfterSettings !== "boolean") ||
    !isStoredProblem(candidate.problem) ||
    typeof candidate.answer !== "string" ||
    !Number.isFinite(candidate.elapsed) ||
    candidate.elapsed! < 0 ||
    !Number.isFinite(candidate.remaining) ||
    candidate.remaining! < 0 ||
    !Number.isFinite(candidate.correct) ||
    candidate.correct! < 0 ||
    !Number.isFinite(candidate.incorrect) ||
    candidate.incorrect! < 0 ||
    (candidate.problemMilliseconds !== undefined &&
      (!Number.isFinite(candidate.problemMilliseconds) || candidate.problemMilliseconds < 0)) ||
    (candidate.results !== undefined &&
      (!Array.isArray(candidate.results) ||
        candidate.results.length > candidate.correct! + candidate.incorrect! ||
        !candidate.results.every(isStoredResult))) ||
    (candidate.seriesStartIndex !== undefined &&
      (!Number.isInteger(candidate.seriesStartIndex) ||
        candidate.seriesStartIndex < 0 ||
        candidate.seriesStartIndex > (candidate.results?.length ?? 0))) ||
    (candidate.seriesPlan !== undefined && !isStoredSeries(candidate))
  ) {
    return null;
  }
  // При перезагрузке браузер может восстановить запись до обработки pagehide.
  if (!candidate.completed && !candidate.paused) {
    candidate.paused = true;
    candidate.autoPauseReason = "hidden";
    candidate.interrupted = true;
  } else if (!candidate.paused || !["idle", "timeouts", "hidden"].includes(candidate.autoPauseReason ?? "")) {
    delete candidate.autoPauseReason;
  }
  const settings = readSettings(candidate.settings);
  candidate.settings = settings;
  candidate.answerLimit = normalizeAnswerTime(candidate.answerLimit, settings.answerTimes[candidate.problem.operation]);
  const exercise = candidate.adaptiveExercise;
  if (exercise) {
    const operation = candidate.problem.operation;
    const plan = adaptivePlan(settings, operation, settings.adaptive[operation]);
    const key = typeof exercise.key === "string" ? normalizeAdaptiveKey(exercise.key) : null;
    // A bad level must not discard the answer or the rest of the session.
    if (
      !plan ||
      plan.key !== key ||
      !Number.isInteger(exercise.base) ||
      !plan.levels[exercise.base] ||
      !Number.isInteger(exercise.index) ||
      !plan.levels[exercise.index] ||
      typeof exercise.review !== "boolean" ||
      typeof exercise.probe !== "boolean" ||
      (exercise.review && exercise.probe) ||
      exercise.index !== exercise.base + Number(exercise.probe) - Number(exercise.review)
    ) {
      delete candidate.adaptiveExercise;
    } else {
      exercise.key = key;
    }
  }
  for (const result of candidate.results ?? []) {
    if (typeof result.adaptive?.key === "string") result.adaptive.key = normalizeAdaptiveKey(result.adaptive.key);
  }
  return candidate as StoredPracticeSession;
}
function isStoredResult(result: ExerciseResult) {
  return (
    result &&
    isStoredProblem(result.problem) &&
    (result.answer === null || typeof result.answer === "string") &&
    typeof result.correct === "boolean" &&
    Number.isFinite(result.milliseconds) &&
    result.milliseconds >= 0
  );
}

function isStoredSeries(session: Partial<StoredPracticeSession>) {
  const { seriesPlan, results, problem } = session;
  if (!Array.isArray(seriesPlan) || !Array.isArray(results) || !problem) return false;
  if (!seriesPlan.length || seriesPlan.length > operations.length) return false;
  const seen = new Set<Operation>();
  for (const stage of seriesPlan) {
    if (
      !stage ||
      !operations.includes(stage.operation) ||
      seen.has(stage.operation) ||
      !validSeriesLengths.has(stage.length)
    )
      return false;
    seen.add(stage.operation);
  }
  const attempts = results.slice(session.seriesStartIndex ?? 0);
  // A user can finish early from pause. Only an active session needs a next stage.
  if (session.completed) return attempts.length > 0;
  return getSeriesProgress(seriesPlan, countResultsByOperation(attempts))?.stage.operation === problem.operation;
}

/**
 * Удаляет сохранённую тренировку после выхода из тренировки.
 * Аргументы не нужны; при недоступном sessionStorage безопасно ничего не делает.
 */
export function clearStoredPracticeSession() {
  try {
    sessionStorage.removeItem(practiceSessionStorageKey);
  } catch {
    // Браузер может запретить хранилище в ограниченном режиме.
  }
}

// SPA navigation unmounts the page.
export function pauseStoredSession() {
  try {
    const raw = sessionStorage.getItem(practiceSessionStorageKey);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.completed) return;
    sessionStorage.setItem(
      practiceSessionStorageKey,
      JSON.stringify({
        ...saved,
        paused: true,
        resumeAfterSettings: false,
        leftPage: true,
      }),
    );
  } catch {
    // Preserve the last successful checkpoint if storage is unavailable.
  }
}
