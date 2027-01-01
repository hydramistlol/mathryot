import { clearGuestSession } from "./lib/guest-session";
import { scoped, saveState, saveAnswer, account } from "./lib/account";
import { CheckMark } from "./components/check-mark";
import { usePageTitle } from "./use-page-title";
import PageSkeleton from "./components/page-skeleton";
import { useTrainingInput } from "./arithmetic/use-training-input";
import { usePracticeClock } from "./arithmetic/use-practice-clock";
import { DifficultyDisplay } from "./arithmetic/difficulty-display";
import { SettingsScreen } from "./arithmetic/settings-screen";
import { AnswerForm } from "./arithmetic/answer-form";
import { useProgress } from "./arithmetic/use-progress";
import "./settings-redesign.css";
import "./addition-settings-refined.css";
import "./addition-workbench.css";
import "./training-settings.css";
import { useStoredSession } from "./arithmetic/use-stored-session";
import type { ResultStore } from "./arithmetic/result-store";
import {
  clearStoredPracticeSession,
  pauseStoredSession,
  practiceSessionStorageKey,
  type AutoPauseReason,
  type StoredPracticeSession,
} from "./arithmetic/session";
import {
  type SeriesStage,
  type SettingsState,
  settingsNoticeText,
  type SettingsNotice,
  countResultsByOperation,
  getSeriesProgress,
  makeSeriesPlan,
  restrictToOperation,
  operationNames,
  operationSymbols,
  operations,
  initialSettings,
  readSettings,
  problemSettingsKey,
  formatClock,
} from "./arithmetic/settings";
import { formatMathNumber, getProblemExpression } from "./arithmetic/preview";
import { emptyMemory, mastery, memoryKey, memoryTask, recordFact } from "./lib/multiplication-memory";
import { PauseActions, type ChangeNotice } from "./components/training-progress";
import { comfortable, continuousExercise, levelTitle, progressStatus } from "./lib/adaptive-practice";
import { SheetDialog, usePhone } from "./components/phone";
import SiteHeader from "./components/site-header";

import { lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CircleHelp, CircleStop, Pause, Play, Settings, TimerOff, TriangleAlert } from "lucide-react";
import { SessionResults, type ExerciseResult } from "./components/session-results";
import {
  createGeneratorHistory,
  nextProblem as makeNextExercise,
  rememberGeneratedProblem,
  restoreGenerator,
  snapshotGenerator,
} from "./lib/arithmetic-generator";
import type { GeneratorHistory, Operation, Problem, ProductTask } from "./lib/arithmetic-generator";
import { fixedFactorsUnavailable, adaptivePlan, newAdaptiveProgress, recordAdaptiveAnswer } from "./lib/adaptive-practice";

const TrainingScreen = lazy(() => import("./arithmetic/training-screen"));

const settingsPanelQueryKey = "panel";

/** Восстанавливает открытое состояние панели настроек после перезагрузки страницы. */
function hasSettingsPanelQuery() {
  return new URLSearchParams(window.location.search).get(settingsPanelQueryKey) === "settings";
}

/** Обновляет адрес панели без добавления лишней записи в историю браузера. */
function syncSettingsPanelQuery(open: boolean) {
  const url = new URL(window.location.href);
  if (open) {
    url.searchParams.set(settingsPanelQueryKey, "settings");
  } else {
    url.searchParams.delete(settingsPanelQueryKey);
  }
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Управляет настройками и ходом арифметической тренировки.
 * Принимает данные через браузерное хранилище и действия пользователя;
 * возвращает экран подготовки, настроек или решения примеров.
 */
export default function ArithmeticPage() {
  const { store, session, failed, discard } = useStoredSession();
  if (failed)
    return (
      <div role="alert" className="p-6">
        Не удалось загрузить сохранённые результаты. Обновите страницу для повторной попытки.
        <button className="block mt-4" onClick={discard}>
          Начать заново без этой тренировки
        </button>
      </div>
    );
  if (session === undefined) return <PageSkeleton />;
  return <ArithmeticSession store={store} restoredPracticeSession={session} />;
}

function ArithmeticSession({
  store,
  restoredPracticeSession,
}: {
  store: ResultStore;
  restoredPracticeSession: StoredPracticeSession | null;
}) {
  const [saveFailed, setSaveFailed] = useState(false);

  const phone = usePhone();

  // Состояние экрана, пользовательских настроек, примеров и результатов занятия.

  const shouldRestoreSettingsOpen =
    !restoredPracticeSession?.completed && !restoredPracticeSession?.leftPage && hasSettingsPanelQuery();
  const [savedSettings, setSavedSettings] = useState<SettingsState>(
    () => restoredPracticeSession?.settings ?? readSettings(),
  );
  const [draftSettings, setDraftSettings] = useState<SettingsState | null>(null);
  const settings = draftSettings ?? savedSettings;
  const settingsRef = useRef(savedSettings);
  const { memory, adaptiveProfiles, refreshProfiles, saveProfiles, saveFacts, progressSaveFailed } = useProgress();
  const assisted = useRef(restoredPracticeSession?.assisted === true);
  const adaptiveExercise = useRef(restoredPracticeSession?.adaptiveExercise);
  const [changeNotice, setChangeNotice] = useState<ChangeNotice | null>(null);
  useEffect(() => {
    if (!changeNotice) return;
    const timeout = window.setTimeout(() => setChangeNotice(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [changeNotice]);
  const [slowAnswerKey, setSlowAnswerKey] = useState<string>();

  const [settingsSaveError, setSettingsSaveError] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<SettingsNotice>("");
  const isResetNotice = settingsNotice === "resetApplied";
  useEffect(() => {
    if (!settingsNotice) return;
    const timeout = window.setTimeout(() => setSettingsNotice(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [settingsNotice]);

  const [settingsOpen, setSettingsOpen] = useState(shouldRestoreSettingsOpen || !restoredPracticeSession);
  const [tableInfoOpen, setTableInfoOpen] = useState(false);
  const [practiceHelpOpen, setPracticeHelpOpen] = useState(false);
  const resumeAfterPracticeHelpRef = useRef(false);
  const [selectedTab, setSelectedTab] = useState<Operation>(() =>
    restoredPracticeSession?.problem.operation ?? operations.find(op => savedSettings.enabled[op]) ?? "addition"
  );

  const [productPreviewTask, setProductPreviewTask] = useState<ProductTask>("result");

  const selectedAdaptive = settings.adaptive[selectedTab];

  const [started, setStarted] = useState(() =>
    Boolean(restoredPracticeSession && !restoredPracticeSession.completed),
  );
  const [paused, setPauseState] = useState(() => restoredPracticeSession?.paused ?? false);
  const [autoPauseReason, setAutoPauseReason] = useState(restoredPracticeSession?.autoPauseReason);
  const interrupted = useRef(restoredPracticeSession?.interrupted === true || Boolean(autoPauseReason));
  function setPaused(value: boolean) {
    if (!value) setAutoPauseReason(undefined);
    setPauseState(value);
  }
  const [sessionComplete, setSessionComplete] = useState(restoredPracticeSession?.completed ?? false);
  usePageTitle(
    settingsOpen ? "Настройки тренировки" :
    sessionComplete ? "Результаты тренировки" :
    paused ? "Тренировка на паузе" : "Тренировка",
  );
  useEffect(() => {
    if (sessionComplete) window.scrollTo({ top: 0, behavior: "instant" });
  }, [sessionComplete]);
  const [seriesPlan, setSeriesPlan] = useState<SeriesStage[]>(() => restoredPracticeSession?.seriesPlan ?? []);
  const trainingId = useRef(restoredPracticeSession?.trainingId ?? "");
  const [results, setResults] = useState<ExerciseResult[]>(() => restoredPracticeSession?.results ?? []);
  const [seriesStartIndex, setSeriesStartIndex] = useState(restoredPracticeSession?.seriesStartIndex ?? 0);
  const seriesResults = useMemo(
    () => (seriesStartIndex ? results.slice(seriesStartIndex) : results),
    [results, seriesStartIndex],
  );
  const completedByOperation = useMemo(() => countResultsByOperation(seriesResults), [seriesResults]);
  const [correct, setCorrect] = useState(() => restoredPracticeSession?.correct ?? 0);
  const [incorrect, setIncorrect] = useState(() => restoredPracticeSession?.incorrect ?? 0);
  const problemHistoryRef = useRef<GeneratorHistory | null>(null);
  if (!problemHistoryRef.current || !(problemHistoryRef.current.pools instanceof Map)) {
    problemHistoryRef.current = restoreGenerator(restoredPracticeSession?.generatorHistory);
  }
  const restoredProblemSeededRef = useRef(false);
  if (restoredPracticeSession && !restoredProblemSeededRef.current) {
    if (!restoredPracticeSession.generatorHistory) {
      rememberGeneratedProblem(restoredPracticeSession.problem, problemHistoryRef.current);
    }
    restoredProblemSeededRef.current = true;
  }
  const [problem, setProblem] = useState<Problem>(
    () => restoredPracticeSession?.problem ?? makeNextExercise(initialSettings, createGeneratorHistory()),
  );
  const [currentAnswerTime, setCurrentAnswerTime] = useState(() =>
    restoredPracticeSession?.answerLimit !== undefined
      ? restoredPracticeSession.answerLimit : savedSettings.answerTimes[problem.operation]
  );
  const [planChanged, setPlanChanged] = useState(restoredPracticeSession?.planChanged ?? false);
  const [finishRequested, setFinishRequested] = useState(false);
  const [prompt, setPrompt] = useState<"mode" | "shorten" | "conflict" | null>(null);
  const promptRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (prompt) promptRef.current?.showModal(); }, [prompt]);
  const generatorHistorySnapshot = useMemo(() => snapshotGenerator(problemHistoryRef.current!), [problem]);
  const [answer, setAnswer] = useState(() => restoredPracticeSession?.answer ?? "");
  const resumeAfterSettingsRef = useRef(
    shouldRestoreSettingsOpen ? (restoredPracticeSession?.resumeAfterSettings ?? false) : false,
  );

  // Reconcile a restored exercise only once, before the first interactive frame.
  const restoredChecked = useRef(false);
  useLayoutEffect(() => {
    if (restoredChecked.current || !restoredPracticeSession || sessionComplete) return;
    restoredChecked.current = true;
    if (restoredPracticeSession.leftPage && hasSettingsPanelQuery()) syncSettingsPanelQuery(false);
    const plan = makeSeriesPlan(savedSettings);
    const samePlan = JSON.stringify(plan) === JSON.stringify(seriesPlan);
    const operation = restoredPracticeSession.problem.operation;
    const expected = adaptivePlan(savedSettings, operation, savedSettings.adaptive[operation]);
    const sameGeneration =
      restoredPracticeSession.generation !== undefined
        ? restoredPracticeSession.generation === problemSettingsKey(restrictToOperation(savedSettings, operation))
        : restoredPracticeSession.adaptiveExercise?.key === expected?.key;
    if (samePlan && sameGeneration && savedSettings.enabled[operation]) return;
    if (!samePlan) setSeriesPlan(plan);
    const stage = getSeriesProgress(plan, completedByOperation)?.stage;
    if (plan.length && !stage) {
      endSeries();
      return;
    }
    problemHistoryRef.current!.pendingOperations = undefined;
    advanceToNextProblem(stage?.operation, savedSettings);
  }, [restoredPracticeSession, sessionComplete, savedSettings, seriesPlan, completedByOperation]);

  // Синхронизирует актуальные настройки для отложенных обработчиков.
  useLayoutEffect(() => {
    settingsRef.current = savedSettings;
  }, [savedSettings]);

  const { showShortcuts, hasTouchKeypad, inputRef, hasUserFocusedAnswerRef } = useTrainingInput({
    started,
    paused,
    settingsOpen,
    practiceHelpOpen: practiceHelpOpen || tableInfoOpen,
    settings,
    problem,
    setPaused,
  });
  const {
    elapsed,
    remaining,
    resetProblemClock,
    resetSessionClock,
    setAnswerTimeRemaining,
    sessionMs,
    problemMs,
    deadlineMs,
    shouldPauseOnTimeout,
  } = usePracticeClock(restoredPracticeSession, currentAnswerTime, problem, started && !paused && !settingsOpen && !tableInfoOpen, () =>
    completeCurrentProblem(false, null, "timeout"),
    (reason) => {
      interrupted.current = true;
      setAutoPauseReason(reason);
      setPaused(true);
    },
  );

  // Сохраняет прогресс текущей тренировки, чтобы восстановить его после обновления страницы.
  useEffect(() => {
    if (!started && !sessionComplete) {
      clearStoredPracticeSession();
      try {
        store.clear();
      } catch {
        /* Storage is disabled. */
      }
      if (saveFailed) setSaveFailed(false);
      return;
    }

    const activeMs = sessionMs();
    const snapshot: StoredPracticeSession = {
      version: 1,
      trainingId: trainingId.current || undefined,
      started: true,
      completed: sessionComplete,
      autoPauseReason,
      interrupted: interrupted.current,
      paused: paused && !resumeAfterPracticeHelpRef.current,
      resumeAfterSettings: settingsOpen && resumeAfterSettingsRef.current,
      problem,
      answer,
      elapsed: activeMs / 1000,
      remaining: Math.max(0, deadlineMs() - activeMs) / 1000,
      answerLimit: currentAnswerTime,
      planChanged,
      generation: problemSettingsKey(restrictToOperation(savedSettings, problem.operation)),
      assisted: assisted.current,
      correct,
      incorrect,

      seriesPlan: seriesPlan.length ? seriesPlan : undefined,
      seriesStartIndex,
      problemMilliseconds: problemMs(),
      adaptiveExercise: adaptiveExercise.current,
    };
    try {
      store.save(results, generatorHistorySnapshot, savedSettings, (history) => {
        sessionStorage.setItem(practiceSessionStorageKey, JSON.stringify({ ...snapshot, history }));
      });
      if (saveFailed) setSaveFailed(false);
    } catch {
      if (!saveFailed) setSaveFailed(true);
    }
  }, [
    started,
    sessionComplete,
    autoPauseReason,
    paused,
    settingsOpen,
    practiceHelpOpen,
    savedSettings,
    problem,
    answer,
    elapsed,
    remaining,
    currentAnswerTime,
    planChanged,
    correct,
    incorrect,
    seriesPlan,
    results,
    seriesStartIndex,
    generatorHistorySnapshot,
  ]);

  useEffect(() => pauseStoredSession, []);
  // SPA navigation discards the guest recap. A reload in this tab can still restore it.
  useEffect(() => {
    return sessionComplete && !account ? clearGuestSession : undefined;
  }, [sessionComplete]);

  // Вычисляет подписи, прогресс и признаки, зависящие от текущих настроек и примера.

  const seriesProgress = getSeriesProgress(seriesPlan, completedByOperation);
  const isSeries = seriesPlan.length > 0;
  const answerDuration = currentAnswerTime ?? 30;
  const progress = currentAnswerTime === null ? 1 : Math.max(0, Math.min(1, remaining / answerDuration));
  const enabledOperationCount = operations.filter((operation) => settings.enabled[operation]).length;
  const hasEnabledOperation = enabledOperationCount > 0;

  function openSettings() {
    setSelectedTab(started && savedSettings.enabled[problem.operation] ? problem.operation :
      operations.find(op => savedSettings.enabled[op]) ?? "addition");
    setSettingsNotice("");
    resumeAfterSettingsRef.current = started && !paused;
    if (started && !paused) setPaused(true);
    syncSettingsPanelQuery(true);
    setSettingsOpen(true);
  }

  function closeSettings(resume = true, keepOpen = false) {
    setDraftSettings(null);
    setSettingsSaveError(false);

    syncSettingsPanelQuery(keepOpen);
    setSettingsOpen(keepOpen);
    if (resume && resumeAfterSettingsRef.current) setPaused(false);
    resumeAfterSettingsRef.current = false;
  }

  const unavailableAdaptiveOperation = useMemo(
    () =>
      operations.find(
        (operation) =>
          settings.enabled[operation] &&
          adaptivePlan(settings, operation, settings.adaptive[operation])?.levels.length === 0,
      ),
    [settings],
  );

  // Активное занятие сохраняет свои параметры, даже если в другой вкладке изменили общие.
  const baseline = useRef(JSON.stringify(savedSettings));
  useEffect(() => {
    if (started || sessionComplete || draftSettings) return;
    function sync() {
      const latest = readSettings();
      baseline.current = JSON.stringify(latest);
      setSavedSettings(latest);
      setSelectedTab(tab => latest.enabled[tab] ? tab : operations.find(op => latest.enabled[op]) ?? tab);
    }
    function onStorage(e: StorageEvent) {
      if (!e.key || e.key === scoped("masikov-settings")) sync();
    }
    sync();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [started, sessionComplete, draftSettings]);

  const pendingSave = useRef<(() => void) | null>(null);
  const acknowledged = useRef<string | null>(null);
  function persistSettings(retry: () => void) {
    const latest = JSON.stringify(readSettings());
    if (draftSettings && latest !== baseline.current && latest !== acknowledged.current) {
      pendingSave.current = retry;
      acknowledged.current = latest;
      setPrompt("conflict");
      return false;
    }
    acknowledged.current = null;
    if (!draftSettings) return true;
    if (unavailableAdaptiveOperation) return false;
    try {
      saveState("settings", settings);
    } catch {
      setSettingsSaveError(true);
      return false;
    }

    const resetOperations = operations.filter(
      (operation) => settings.adaptive[operation].reset !== savedSettings.adaptive[operation].reset,
    );
    if (resetOperations.length) {
      refreshProfiles();
      if (resetOperations.includes("multiplication")) {
        memory.current = emptyMemory();
        saveFacts();
      }
      adaptiveProfiles.current = Object.fromEntries(
        Object.entries(adaptiveProfiles.current).filter(
          ([key]) => !resetOperations.some((operation) => key.startsWith(`${operation}:`)),
        ),
      );
      saveProfiles();
    }
    baseline.current = JSON.stringify(readSettings());
    setSavedSettings(settings);
    setSettingsNotice(resetOperations.length ? "resetApplied" : "saved");
    return true;
  }

  function saveSettings() {
    if (draftSettings && seriesResults.length) {
      if (settings.seriesEnabled !== isSeries) return setPrompt("mode");
      if (isSeries && !getSeriesProgress(makeSeriesPlan(settings), completedByOperation))
        return setPrompt("shorten");
    }
    applySettings();
  }

  function applySettings() {
    if (!persistSettings(applySettings)) return;
    setPaused(false);
    if (!draftSettings) {
      closeSettings();
      return;
    }
    if (isSeries !== settings.seriesEnabled) {
      closeSettings(false);
      beginSession();
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    if (operations.some((op) => settings.enabled[op] !== savedSettings.enabled[op])) {
      problemHistoryRef.current!.pendingOperations = undefined;
    }
    const nextPlan = makeSeriesPlan(settings);
    const nextStage = getSeriesProgress(nextPlan, completedByOperation)?.stage;
    if (seriesResults.length && JSON.stringify(nextPlan) !== JSON.stringify(seriesPlan)) setPlanChanged(true);
    setSeriesPlan(nextPlan);
    if (nextPlan.length && !nextStage) {
      endSeries();
      closeSettings(false);
      return;
    }

    const operation = problem.operation;
    const canKeepProblem =
      settings.enabled[operation] &&
      (!nextStage || nextStage.operation === operation) &&
      problemSettingsKey(restrictToOperation(settings, operation)) ===
        problemSettingsKey(restrictToOperation(savedSettings, operation));
    if (!canKeepProblem) {
      advanceToNextProblem(nextStage?.operation, settings);
    }
    closeSettings();
  }

  /** Открывает подсказку на паузе и при закрытии восстанавливает прежнее состояние занятия. */
  function setPracticeHelpDialogOpen(open: boolean) {
    if (open === practiceHelpOpen) return;
    if (open) {
      assisted.current = true;
      resumeAfterPracticeHelpRef.current = started && !paused;
      if (resumeAfterPracticeHelpRef.current) setPaused(true);
      setPracticeHelpOpen(true);
      return;
    }

    setPracticeHelpOpen(false);
    if (resumeAfterPracticeHelpRef.current) setPaused(false);
    resumeAfterPracticeHelpRef.current = false;
  }

  /** Начинает занятие или снимает паузу, если сессия уже создана. */
  function startSession() {
    if (started) {
      setPaused(false);
      return;
    }
    beginSession();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function generatePracticeProblem(config: SettingsState) {
    interrupted.current = false;
    assisted.current = false;
    refreshProfiles();
    adaptiveExercise.current = undefined;
    return makeNextExercise(config, problemHistoryRef.current!, (operation) => {
      if (operation === "multiplication" && (config.multiplication.tables.length || config.multiplication.methods.length)) {
        const eligible = fixedFactorsUnavailable(config, config.adaptive.multiplication)
          ? { ...config, multiplication: { ...config.multiplication, multipliers: [] } }
          : config;
        const task = memoryTask(eligible, problemHistoryRef.current!, memory.current);
        if (task) return task;
        if (!config.adaptive.multiplication.enabled) {
          return { ...config, multiplication: { ...config.multiplication, tables: [], methods: [] } };
        }
      }
      const plan = adaptivePlan(config, operation, config.adaptive[operation]);
      if (!plan?.levels.length) return undefined;
      const stored = adaptiveProfiles.current[plan.key];
      const progress = stored && stored.index < plan.levels.length ? stored : newAdaptiveProgress();
      const exercise = continuousExercise(plan.levels, plan.key, progress);
      if (progress.shown !== exercise.base) {

        adaptiveProfiles.current = {
          ...adaptiveProfiles.current,
          [plan.key]: { ...progress, shown: exercise.base },
        };
        saveProfiles();
      }
      adaptiveExercise.current = exercise;
      return plan.levels[exercise.index].settings;
    });
  }

  function beginSession() {
    if (!hasEnabledOperation || unavailableAdaptiveOperation) return;
    if (!account) clearGuestSession();
    trainingId.current = "";
    problemHistoryRef.current = createGeneratorHistory();
    const plan = makeSeriesPlan(settings);
    const firstSettings = plan[0] ? restrictToOperation(settings, plan[0].operation) : settings;
    setSlowAnswerKey(undefined);
    setChangeNotice(null);

    const firstProblem = generatePracticeProblem(firstSettings);
    resetProblemClock();
    setSeriesPlan(plan);
    setPlanChanged(false);
    setResults([]);
    setSeriesStartIndex(0);
    setProblem(firstProblem);
    setCorrect(0);
    setIncorrect(0);
    resetSessionClock();
    setSessionComplete(false);
    setCurrentAnswerTime(settings.answerTimes[firstProblem.operation]);
    setAnswerTimeRemaining(settings.answerTimes[firstProblem.operation] ?? 30);
    setAnswer("");
    setStarted(true);
    setPaused(false);
  }

  function startFromSettings() {
    if (!hasEnabledOperation || (draftSettings && !persistSettings(startFromSettings))) return;
    closeSettings(false);
    startSession();
  }

  function restartSeriesFromSettings() {
    if (!settings.seriesEnabled || !hasEnabledOperation) return;
    if (draftSettings && !persistSettings(restartSeriesFromSettings)) return;
    closeSettings(false);
    beginSession();
    setSettingsNotice((notice) => (notice === "resetApplied" ? notice : "restarted"));
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function finishSeries() {
    setSessionComplete(false);
    setSeriesPlan([]);
    setResults([]);
    setSeriesStartIndex(0);
    resetSessionClock();
    openSettings();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /** Генерирует следующий пример по последним настройкам и обновляет таймер ответа. */
  function advanceToNextProblem(operation?: Operation, currentSettings = settingsRef.current) {
    const nextProblem = generatePracticeProblem(
      operation ? restrictToOperation(currentSettings, operation) : currentSettings,
    );
    resetProblemClock();
    setProblem(nextProblem);
    setAnswer("");
    setCurrentAnswerTime(currentSettings.answerTimes[nextProblem.operation]);
    setAnswerTimeRemaining(currentSettings.answerTimes[nextProblem.operation] ?? 30);
  }

  useLayoutEffect(() => {
    if (!started || !paused || settingsOpen || practiceHelpOpen || showShortcuts) return;
    document.querySelector(".quiet-pause-panel")?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [started, paused, settingsOpen, practiceHelpOpen, showShortcuts]);

  function finishFromPause() {
    if (seriesResults.length) {
      endSeries();
    } else {
      setStarted(false);
      setPaused(false);
      setAnswer("");
      finishSeries();
    }
  }

  function endSeries() {
    setAnswer("");
    setStarted(false);
    setPaused(false);
    setSessionComplete(true);
  }

  function completeCurrentProblem(
    isCorrect: boolean,
    submittedAnswer: string | null,
    unanswered?: ExerciseResult["unanswered"],
  ) {
    if (currentAnswerTime !== null && sessionMs() >= deadlineMs()) {
      isCorrect = false;
      submittedAnswer = null;
      unanswered = "timeout";
    }
    if (unanswered === "timeout" && shouldPauseOnTimeout()) return;
    const milliseconds = problemMs();
    let adaptive: ExerciseResult["adaptive"];
    const exercise = adaptiveExercise.current;
    setSlowAnswerKey(undefined);
    setChangeNotice(null);
    if (!interrupted.current && factKey) {
      refreshProfiles();
      memory.current = recordFact(memory.current, factKey, isCorrect, assisted.current);
      saveFacts();
      const summary = mastery(memory.current, savedSettings.multiplication.tables, factKey);
      adaptive = {
        key: factKey.includes("method:") ? factKey : "multiplication:tables",
        before: 0,
        after: 0,
        from: summary.title,
        to: summary.title,
        status: summary.value,
      };
    } else if (!interrupted.current && exercise?.key.startsWith(`${problem.operation}:`)) {
      refreshProfiles();
      const previous = adaptiveProfiles.current[exercise.key];
      const sample = {
        correct: isCorrect,
        ms: milliseconds,
        format: `${exercise.index}:${problem.poolKey ?? ""}:${problem.missingAddendIndex ?? "result"}`,
      };
      const current = recordAdaptiveAnswer(previous, exercise, sample, assisted.current);
      if (
        activeAdaptivePlan?.key === exercise.key &&
        activeAdaptivePlan.levels[exercise.base] &&
        activeAdaptivePlan.levels[current.index]
      ) {
        const { levels } = activeAdaptivePlan;
        adaptive = {
          key: exercise.key,
          before: exercise.base,
          after: current.index,
          from: levelTitle(levels[exercise.base]),
          to: levelTitle(levels[current.index]),
          status: progressStatus(levels, current),
        };
        if (
          previous &&
          current !== previous &&
          (current.index !== previous.index || (exercise.probe && previous.probes.length === 2))
        ) {
          setChangeNotice({
            key: exercise.key,
            kind: current.index > previous.index ? "up" : current.index < previous.index ? "down" : "stay",
            checks: exercise.probe
              ? [...previous.probes, sample].map((item) => comfortable(item, previous.pace))
              : [],
          });
        }
      }
      if (current !== previous && !exercise.probe && !exercise.review && isCorrect && !assisted.current &&
          current.recent.at(-1)?.credited === false) {
        setSlowAnswerKey(exercise.key);
      }
      if (current !== previous) {
        adaptiveProfiles.current = { ...adaptiveProfiles.current, [exercise.key]: current };
        saveProfiles();
      }
    }
    if (isCorrect) setCorrect((value) => value + 1);
    else setIncorrect((value) => value + 1);

    if (account) {
      trainingId.current ||= crypto.randomUUID();
      saveAnswer({
        training: trainingId.current,
        mode: seriesPlan.length ? "series" : "free",
        assisted: assisted.current,
        categories: seriesPlan.length ? seriesPlan.map(stage => stage.operation) : operations.filter(op => savedSettings.enabled[op] || op === problem.operation),
        category: problem.operation, expression: getProblemExpression(problem),
        answer: submittedAnswer, outcome: unanswered ?? (isCorrect ? "correct" : "wrong"),
        ms: Math.round(milliseconds),
      });
    }
    setResults([
      ...results,
      {
        problem,
        answer: submittedAnswer,
        correct: isCorrect,
        assisted: assisted.current,
        milliseconds,
        unanswered,
        adaptive,
      },
    ]);
    if (seriesPlan.length) {
      const counts = { ...completedByOperation, [problem.operation]: completedByOperation[problem.operation] + 1 };
      const next = getSeriesProgress(seriesPlan, counts);
      if (!next) {
        endSeries();
        return;
      }
      advanceToNextProblem(next.stage.operation);
      return;
    }
    advanceToNextProblem();
  }

  const savedAdaptiveReset = savedSettings.adaptive[selectedTab].reset;
  const adaptiveResetPending = selectedAdaptive.reset !== savedAdaptiveReset;
  const hasAdaptiveProgress = Object.entries(adaptiveProfiles.current).some(
    ([key, progress]) =>
      key.startsWith(`${selectedTab}:`) &&
      (progress.index > 0 ||
        progress.recent.length > 0 ||
        progress.probes.length > 0 ||
        Object.values(progress.pace).some((times) => times.length > 0)),
  );
  const savedPlan = useMemo(
    () => settingsOpen ? adaptivePlan(savedSettings, selectedTab, savedSettings.adaptive[selectedTab]) : null,
    [settingsOpen, savedSettings, selectedTab],
  );
  const savedProfile = savedPlan && adaptiveProfiles.current[savedPlan.key];
  const savedLevel = savedProfile && savedPlan.levels[savedProfile.index];

  function stageReset(pending: boolean) {
    const next = {
      ...settings,
      adaptive: {
        ...settings.adaptive,
        [selectedTab]: { ...selectedAdaptive, reset: savedAdaptiveReset + Number(pending) },
      },
    };
    setDraftSettings(!pending && JSON.stringify(next) === JSON.stringify(savedSettings) ? null : next);
  }

  const factKey = memoryKey(problem);
  const factProgress = factKey ? mastery(memory.current, savedSettings.multiplication.tables, factKey) : null;
  const activeAdaptivePlan = useMemo(
    () => adaptivePlan(savedSettings, problem.operation, savedSettings.adaptive[problem.operation]),
    [savedSettings, problem.operation],
  );

  // Разметка меняется между настройками, активной тренировкой и итогами.
  return (
    <main
      className={`memory-page masikov-refined focus-experience ${settingsOpen ? "masikov-addition-refined" : ""} ${settingsOpen || started || sessionComplete ? "arithmetic-settings-page" : ""} ${started && !settingsOpen ? "is-practicing" : ""}`}
    >
      <SiteHeader />

      <div role="status" className="settings-save-status">
        {settingsNotice && (
          <span className={`settings-save-confirmation${isResetNotice ? " is-warning" : ""}`}>
            {isResetNotice ? (
              <TriangleAlert size={17} aria-hidden="true" />
            ) : (
              <CheckMark />
            )}
            {settingsNoticeText[settingsNotice]}
          </span>
        )}
      </div>

      {progressSaveFailed && (
        <p role="alert" className="text-warning">
          Не удалось сохранить прогресс сложности. Можно продолжать тренировку. Повторим сохранение автоматически.
        </p>
      )}
      {started && !paused && !sessionComplete && seriesResults.length >= 3 &&
        seriesResults.slice(-3).every(result => result.unanswered === "skip") && (
          <p role="status" className="text-warning">
            Несколько пропусков подряд. Можно сделать паузу или снизить сложность в настройках.
          </p>
        )}
      {saveFailed && (
        <p role="alert" className="text-warning">
          Не удалось сохранить тренировку. После обновления страницы часть результатов может потеряться.
        </p>
      )}
      {prompt && (
        <SheetDialog dialogRef={promptRef} className="settings-decision" titleId="decision-title"
          close={() => { acknowledged.current = null; setPrompt(null); }}
          title={prompt === "mode" ? "Сменить режим?" :
            prompt === "shorten" ? "Завершить серию?" : "Настройки изменились в другой вкладке"}>
          <p>{prompt === "mode" ? "При новом старте текущие результаты станут недоступны. Можно сначала посмотреть итоги без сохранения изменений." :
            prompt === "shorten" ? "Новый план уже выполнен. После сохранения откроются результаты всех выполненных заданий." :
            "Сохранение заменит более свежие настройки этой версией. Чтобы сохранить изменения другой вкладки, отмените действие."}</p>
          <div>
            <button type="button" onClick={() => { acknowledged.current = null; setPrompt(null); }}>Отмена</button>
            {prompt === "mode" && <button type="button" onClick={() => {
              setPrompt(null); closeSettings(false); endSeries();
            }}>Завершить и посмотреть результаты</button>}
            <button type="button" className="arithmetic-primary-action" onClick={() => {
              setPrompt(null);
              if (prompt === "conflict") pendingSave.current?.();
              else applySettings();
            }}>{prompt === "mode" ? "Начать новую тренировку" :
              prompt === "shorten" ? "Сохранить и завершить" : "Заменить настройки"}</button>
          </div>
        </SheetDialog>
      )}
      {settingsOpen ? (
        <SettingsScreen
          settings={settings}
          setDraftSettings={setDraftSettings}
          selectedTab={selectedTab}
          setSelectedTab={setSelectedTab}
          productPreviewTask={productPreviewTask}
          setProductPreviewTask={setProductPreviewTask}
          started={started}
          isSeries={isSeries}
          hasResults={results.length > 0}
          completedByOperation={completedByOperation}
          seriesProgress={seriesProgress}
          resetProgress={{
            available: hasAdaptiveProgress || (selectedTab === "multiplication" && memory.current.turn > 0),
            memory: memory.current,
            pending: adaptiveResetPending,
            current: savedLevel ? levelTitle(savedLevel) : undefined,
            stage: stageReset,
          }}
          settingsSaveError={settingsSaveError}
          hasDraft={Boolean(draftSettings)}
          unavailableAdaptiveOperation={unavailableAdaptiveOperation}
          closeSettings={closeSettings}
          endSeries={endSeries}
          restartSeriesFromSettings={restartSeriesFromSettings}
          startFromSettings={startFromSettings}
          saveSettings={saveSettings}
        />
      ) : sessionComplete ? (
          <SessionResults
            results={seriesResults}
            elapsedSeconds={elapsed}
            unlimited={!isSeries}
            planChanged={planChanged}
            operationNames={operationNames}
            getExpression={getProblemExpression}
            formatNumber={formatMathNumber}
            formatClock={formatClock}
            onRestart={startSession}
            onFinish={finishSeries}
          />
      ) : started ? (
        /* Активная сессия: текущий пример, ввод ответа, счёт и пауза. */
        <TrainingScreen
          isSeries={isSeries}
          seriesProgress={seriesProgress}
          questionNumber={correct + incorrect + 1}
          help={{
            ...problem,
            open: practiceHelpOpen,
            onOpenChange: setPracticeHelpDialogOpen,
            onCloseAutoFocus: (event) => {
              if (!inputRef.current || paused || hasTouchKeypad) return;
              event.preventDefault();
              inputRef.current.focus({ preventScroll: true });
            },
          }}
        >
          <DifficultyDisplay
            problem={problem}
            savedSettings={savedSettings}
            activeAdaptivePlan={activeAdaptivePlan}
            activeAdaptive={adaptiveExercise.current}
            profiles={adaptiveProfiles.current}
            factProgress={factProgress}
            tableInfoOpen={tableInfoOpen}
            setTableInfoOpen={setTableInfoOpen}
            changeNotice={changeNotice}
            slowAnswerKey={slowAnswerKey}

          />
          <div className="quiet-main">
            <div className="quiet-context">
              <button
                className="quiet-tool quiet-touch-pause"
                type="button"
                disabled={!hasEnabledOperation}
                onClick={() => setPaused(!paused)}
                aria-label={paused ? "Продолжить" : "Пауза"}
                aria-keyshortcuts="Space"
                data-testid={phone && paused ? undefined : "button-session-toggle"}
              >
                {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
                <span>{paused ? "Продолжить" : "Пауза"}</span>
              </button>
              {!seriesProgress && <span className="quiet-mobile-count">
                {operationSymbols[problem.operation]} · Задание {correct + incorrect + 1}
              </span>}
              {seriesProgress && (
                <span className="quiet-mobile-count">
                  <span className="phone-operation">{operationNames[seriesProgress.stage.operation]}</span>
                  <span aria-hidden="true">{operationSymbols[seriesProgress.stage.operation]}</span>
                  {seriesProgress.completed + 1} из {seriesProgress.stage.length}
                </span>
              )}

              <div className="quiet-tools">
                {!paused && <button type="button" className="quiet-tool" aria-label="Завершить тренировку"
                  data-testid="finish-active" onClick={() => { setFinishRequested(true); setPaused(true); }}>
                  <CircleStop size={17} aria-hidden="true" /> <span>Завершить</span>
                </button>}
                <button
                  className="quiet-tool"
                  type="button"
                  aria-label="Настройки"
                  onClick={() => {
                    setPracticeHelpDialogOpen(false);
                    openSettings();
                  }}
                  data-testid="button-settings"
                >
                  <Settings size={17} aria-hidden="true" /> <span>Настройки</span>
                </button>
                {!isSeries && (
                  <div className="quiet-tool-wrap">
                    <button
                      className={`quiet-tool ${practiceHelpOpen ? "is-open" : ""}`}
                      type="button"
                      aria-label="Подсказка по ответу"
                      aria-expanded={practiceHelpOpen}
                      aria-controls="active-practice-help"
                      onClick={() => setPracticeHelpDialogOpen(true)}
                      data-testid="button-practice-help"
                    >
                      <CircleHelp size={17} aria-hidden="true" /> <span data-testid="text-hint">Подсказка</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <section
              className={`quiet-exercise${isSeries ? " quiet-exercise-series" : ""}${paused ? " is-paused" : ""}`}
              aria-label="Текущий пример"
              tabIndex={-1}
            >
              {currentAnswerTime !== null && (
                <div
                  className="quiet-countdown"
                  data-testid="answer-countdown"
                  aria-label="Оставшееся время на ответ"
                >
                  <div className="quiet-countdown-copy">
                    <span>На этот пример</span>
                    <strong data-testid="text-answer-time-left">
                      {remaining}
                      <small>с</small>
                    </strong>
                  </div>
                  <div
                    className="quiet-countdown-track"
                    role="progressbar"
                    aria-label="Оставшееся время на ответ"
                    aria-valuemin={0}
                    aria-valuemax={answerDuration}
                    aria-valuenow={remaining}
                  >
                    <span style={{ transform: `scaleX(${progress})` }} data-testid="progress-answer-time" />
                  </div>
                </div>
              )}

              <AnswerForm
                problem={problem}
                answer={answer}
                setAnswer={setAnswer}
                paused={paused}
                hasTouchKeypad={hasTouchKeypad}
                inputRef={inputRef}
                hasUserFocusedAnswerRef={hasUserFocusedAnswerRef}
                completeCurrentProblem={completeCurrentProblem}
              />
              {paused && (
                <div className="quiet-pause-panel" tabIndex={-1}>
                  <h2>{autoPauseReason && <TimerOff size={20} aria-hidden="true" />}На паузе</h2>
                  {autoPauseReason && (
                    <p className="auto-pause-message" role="status">
                      {autoPauseReason === "hidden"
                        ? "Вы покинули вкладку. Тренировка автоматически приостановлена."
                        : autoPauseReason === "timeouts"
                          ? "Время вышло дважды без действий. Текущий пример сохранён, таймер начнётся заново."
                          : "Минуту не было действий. Тренировка приостановлена, время бездействия исключено."}
                    </p>
                  )}
                  <PauseActions
                    automatic={Boolean(autoPauseReason)}
                    openImmediately={finishRequested}
                    onOpened={() => setFinishRequested(false)}
                    total={seriesResults.length}
                    time={formatClock(elapsed)}
                    resume={() => setPaused(false)}
                    finish={finishFromPause}
                  />
                </div>
              )}
            </section>

            <section className="quiet-dock" aria-label="Ход занятия">
              <div className="quiet-dock-session">
                <span className="quiet-dock-label">Время занятия</span>
                <div className="quiet-elapsed">
                  <strong data-testid="text-session-time">{formatClock(elapsed)}</strong>
                </div>
              </div>
              {!isSeries && (
                <div className="quiet-dock-session">
                  <span className="quiet-dock-label">Выполнено</span>
                  <div className="quiet-elapsed">
                    <strong>{results.length}</strong>
                  </div>
                </div>
              )}
              {showShortcuts && <div className="quiet-dock-note">
                {!paused && (
                  <span className="quiet-enter-hint">
                    <kbd>Enter</kbd> — ответ
                  </span>
                )}
                {!isSeries ? (
                  <button className="training-space" type="button" onClick={() => setPaused(!paused)}>
                    <kbd>Пробел</kbd> — {paused ? "продолжить" : "пауза"}
                  </button>
                ) : (
                  <>
                    <kbd>Пробел</kbd>
                    <span> — {paused ? "продолжить" : "пауза"}</span>
                  </>
                )}
              </div>}
            </section>
          </div>
        </TrainingScreen>
      ) : null}
    </main>
  );
}
