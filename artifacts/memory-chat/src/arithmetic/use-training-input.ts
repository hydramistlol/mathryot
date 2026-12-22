import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Problem } from "../lib/arithmetic-generator";
import { touchAnswerKeypadMediaQuery, type SettingsState } from "./settings";
export function useTrainingInput({
  started,
  paused,
  settingsOpen,
  practiceHelpOpen,
  settings,
  problem,
  setPaused,
}: {
  started: boolean;
  paused: boolean;
  settingsOpen: boolean;
  practiceHelpOpen: boolean;
  settings: SettingsState;
  problem: Problem;
  setPaused: (value: boolean) => void;
}) {
  const [wide, setWide] = useState(() => window.innerWidth > 600);
  const [hasTouchKeypad, setHasTouchKeypad] = useState(
    () => window.matchMedia(touchAnswerKeypadMediaQuery).matches,
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const hasUserFocusedAnswerRef = useRef(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 601px)");
    const touchMedia = window.matchMedia(touchAnswerKeypadMediaQuery);
    const updateKeypadLayout = () => {
      setWide(desktop.matches);
      setHasTouchKeypad(touchMedia.matches);
    };
    updateKeypadLayout();
    desktop.addEventListener("change", updateKeypadLayout);
    touchMedia.addEventListener("change", updateKeypadLayout);
    return () => {
      desktop.removeEventListener("change", updateKeypadLayout);
      touchMedia.removeEventListener("change", updateKeypadLayout);
    };
  }, []);

  // Возвращает фокус в поле ответа только тогда, когда это уместно для текущего устройства.
  useLayoutEffect(() => {
    if (!started || paused || settingsOpen) return;
    if (hasTouchKeypad && !hasUserFocusedAnswerRef.current) return;
    inputRef.current?.focus();
  }, [started, paused, settingsOpen, settings, problem, hasTouchKeypad]);

  // Переключает паузу пробелом, не перехватывая ввод в полях и действия элементов управления.
  useEffect(() => {
    if (!started || settingsOpen || practiceHelpOpen) return;

    const togglePauseWithSpace = (event: KeyboardEvent) => {
      if (
        (event.code !== "Space" && event.key !== " ") ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement) {
        const isAnswerInput = target.matches('[data-testid="input-answer"]');
        const isInteractiveControl =
          target.closest("button, a, select, textarea, [role='button'], [role='link']") ||
          target.isContentEditable;
        if (isInteractiveControl || (target instanceof HTMLInputElement && !isAnswerInput)) return;
      }

      event.preventDefault();
      if (paused) {
        setPaused(false);
      } else {
        setPaused(true);
      }
    };

    window.addEventListener("keydown", togglePauseWithSpace);
    return () => window.removeEventListener("keydown", togglePauseWithSpace);
  }, [started, settingsOpen, practiceHelpOpen, paused]);

  return { showShortcuts: wide && !hasTouchKeypad, hasTouchKeypad, inputRef, hasUserFocusedAnswerRef };
}
