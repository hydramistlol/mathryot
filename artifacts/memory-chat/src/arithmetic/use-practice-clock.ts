import { useLayoutEffect, useRef, useState } from "react";
import type { StoredPracticeSession } from "./session";
import type { Problem } from "../lib/arithmetic-generator";
import type { SettingsState } from "./settings";

function readProblemMilliseconds(clock: { ms: number; since: number | null }) {
  return clock.ms + (clock.since === null ? 0 : performance.now() - clock.since);
}

export function usePracticeClock(
  restoredPracticeSession: StoredPracticeSession | null,
  savedSettings: SettingsState,
  problem: Problem,
  running: boolean,
  onTimeout: () => void,
) {
  const timeout = useRef(onTimeout);
  useLayoutEffect(() => {
    timeout.current = onTimeout;
  }, [onTimeout]);

  const problemClock = useRef({
    ms: restoredPracticeSession?.problemMilliseconds ?? 0,
    since: null as number | null,
  });
  const [elapsed, setElapsed] = useState(() => Math.floor(restoredPracticeSession?.elapsed ?? 0));
  const [initialRemaining] = useState(() => {
    if (!restoredPracticeSession) return 30;
    const { problem, remaining, answerLimit } = restoredPracticeSession;
    const limit = savedSettings.answerTimes[problem.operation];
    if (limit === null) return 30;
    return answerLimit !== undefined && limit !== answerLimit ? limit : Math.min(limit, remaining);
  });
  const [remaining, setRemaining] = useState(() => Math.ceil(initialRemaining));
  const sessionClock = useRef({
    ms: (restoredPracticeSession?.elapsed ?? 0) * 1000,
    since: null as number | null,
  });
  const deadline = useRef(sessionClock.current.ms + initialRemaining * 1000);

  useLayoutEffect(() => {
    if (!running) return;
    const clock = problemClock.current;
    clock.since = performance.now();
    return () => {
      clock.ms = readProblemMilliseconds(clock);
      clock.since = null;
    };
  }, [running, problem]);

  // Оба счётчика используют одно активное время, включая доли секунды между паузами.
  useLayoutEffect(() => {
    if (!running) return;
    const clock = sessionClock.current;
    clock.since = performance.now();
    const timed = savedSettings.answerTimes[problem.operation] !== null;
    let timer: number;
    function tick() {
      const ms = readProblemMilliseconds(clock);
      setElapsed(Math.floor(ms / 1000));
      const left = deadline.current - ms;
      if (timed && left <= 0) {
        timeout.current();
        return;
      }
      if (timed) setRemaining(Math.ceil(left / 1000));
      const nextSecond = 1000 - (ms % 1000);
      const delay = timed ? Math.min(nextSecond, left % 1000 || 1000) : nextSecond;
      timer = window.setTimeout(tick, Math.ceil(delay));
    }
    timer = window.setTimeout(tick, 0);
    return () => {
      window.clearTimeout(timer);
      clock.ms = readProblemMilliseconds(clock);
      clock.since = null;
    };
  }, [running, savedSettings, problem]);

  /** Обновляет остаток времени синхронно в состоянии и ссылке таймера. */
  function setAnswerTimeRemaining(seconds: number) {
    deadline.current = readProblemMilliseconds(sessionClock.current) + seconds * 1000;
    setRemaining(seconds);
  }

  function resetProblemClock() {
    problemClock.current = { ms: 0, since: null };
  }
  function resetSessionClock() {
    sessionClock.current = { ms: 0, since: null };
    setElapsed(0);
  }
  return {
    elapsed,
    remaining,
    resetProblemClock,
    resetSessionClock,
    setAnswerTimeRemaining,
    sessionMs: () => readProblemMilliseconds(sessionClock.current),
    problemMs: () => readProblemMilliseconds(problemClock.current),
    deadlineMs: () => deadline.current,
  };
}
