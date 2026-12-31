import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { AutoPauseReason, StoredPracticeSession } from "./session";
import type { Problem } from "../lib/arithmetic-generator";


import {pauseOptions} from "../lib/pause-options";

function readProblemMilliseconds(clock: { ms: number; since: number | null }) {
  return clock.ms + (clock.since === null ? 0 : performance.now() - clock.since);
}

export function usePracticeClock(
  restoredPracticeSession: StoredPracticeSession | null,
  limit: number | null,
  problem: Problem,
  running: boolean,
  onTimeout: () => void,
  onAutoPause: (reason: AutoPauseReason) => void,
) {
  const timeout = useRef(onTimeout);
  const autoPause = useRef(onAutoPause);
  const previousTimeout = useRef(false);
  const interacted = useRef(false);
  const lastActivity = useRef(0);
  useLayoutEffect(() => {
    timeout.current = onTimeout;
    autoPause.current = onAutoPause;
  }, [onTimeout, onAutoPause]);

  const problemClock = useRef({
    ms: restoredPracticeSession?.problemMilliseconds ?? 0,
    since: null as number | null,
  });
  const [elapsed, setElapsed] = useState(() => Math.floor(restoredPracticeSession?.elapsed ?? 0));
  const [initialRemaining] = useState(() => {
    if (!restoredPracticeSession) return 30;
    const { remaining } = restoredPracticeSession;
    if (limit === null) return 30;
    return Math.min(limit, remaining);
  });
  const [remaining, setRemaining] = useState(() => Math.ceil(initialRemaining));
  const sessionClock = useRef({
    ms: (restoredPracticeSession?.elapsed ?? 0) * 1000,
    since: null as number | null,
  });
  const deadline = useRef(sessionClock.current.ms + initialRemaining * 1000);

  // Останавливаем оба счётчика синхронно, до сохранения снимка при уходе со страницы.
  function pauseAutomatically(reason: AutoPauseReason) {
    const clock = sessionClock.current;
    if (clock.since === null) return;
    const active = readProblemMilliseconds(clock);
    const discard = reason === "hidden" ? 0 : Math.max(0, active - lastActivity.current);
    const current = problemClock.current;
    current.ms = Math.max(0, readProblemMilliseconds(current) - discard);
    current.since = null;
    clock.ms = active - discard;
    clock.since = null;
    setElapsed(Math.floor(clock.ms / 1000));
    if (limit !== null) {
      if (reason === "timeouts") deadline.current = clock.ms + limit * 1000;
      setRemaining(Math.max(0, Math.ceil((deadline.current - clock.ms) / 1000)));
    }
    autoPause.current(reason);
  }

  // Проверка общая для тика таймера и отправки ответа на границе лимита.
  function shouldPauseOnTimeout() {
    if (previousTimeout.current && !interacted.current) {
      pauseAutomatically("timeouts");
      return true;
    }
    previousTimeout.current = !interacted.current;
    return false;
  }

  useLayoutEffect(() => {
    if (!running) {
      previousTimeout.current = false;
      return;
    }
    const clock = sessionClock.current;
    const current = problemClock.current;
    clock.since = current.since = performance.now();
    lastActivity.current = clock.ms;
    interacted.current = false;
    const options = pauseOptions();
    const idleLimit = options.idle ? options.idle * 1000 : Infinity;
    const timed = limit !== null;
    let timer: number;

    function activity(event: Event) {
      if (event.type === "click" && !(event.target instanceof Element && event.target.closest("button, a"))) return;
      lastActivity.current = readProblemMilliseconds(clock);
      interacted.current = true;
      previousTimeout.current = false;
    }

    function hide() {
      // Браузер может заморозить вкладку сразу после события.
      flushSync(() => pauseAutomatically("hidden"));
    }
    function visibility() {
      if (options.hidden && document.hidden) hide();
    }
    function tick() {
      if (clock.since === null) return;
      if (options.hidden && document.hidden) return hide();
      const ms = readProblemMilliseconds(clock);
      const left = timed ? deadline.current - ms : lastActivity.current + idleLimit - ms;
      if (left <= 0) {
        if (timed) timeout.current();
        else pauseAutomatically("idle");
        return;
      }
      setElapsed(Math.floor(ms / 1000));
      if (timed) setRemaining(Math.ceil(left / 1000));
      const nextSecond = 1000 - (ms % 1000);
      const delay = Math.min(nextSecond, timed ? left % 1000 || 1000 : left);
      timer = window.setTimeout(tick, Math.ceil(delay));
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    document.addEventListener("click", activity, true);
    document.addEventListener("input", activity, true);
    timer = window.setTimeout(tick, 0);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("click", activity, true);
      document.removeEventListener("input", activity, true);
      current.ms = readProblemMilliseconds(current);
      current.since = null;
      clock.ms = readProblemMilliseconds(clock);
      clock.since = null;
    };
  }, [running, limit, problem]);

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
    shouldPauseOnTimeout,
    resetProblemClock,
    resetSessionClock,
    setAnswerTimeRemaining,
    sessionMs: () => readProblemMilliseconds(sessionClock.current),
    problemMs: () => readProblemMilliseconds(problemClock.current),
    deadlineMs: () => deadline.current,
  };
}
