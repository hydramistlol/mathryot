import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Problem } from "../lib/arithmetic-generator";
import { touchAnswerKeypadMediaQuery, compactTouchLandscapeMediaQuery, type SettingsState } from "./settings";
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
  const [isCompactTouchLandscape, setIsCompactTouchLandscape] = useState(
    () => window.matchMedia(compactTouchLandscapeMediaQuery).matches,
  );

  const inputRef = useRef<HTMLInputElement>(null);

  const hasUserFocusedAnswerRef = useRef(false);
  const wasCompactTouchLandscapeRef = useRef(false);
  const landscapeRestoreScrollRef = useRef<number | null>(null);

  // Определяет сенсорный экран и компактную альбомную ориентацию для клавиатуры ответа.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 601px)");
    const touchMedia = window.matchMedia(touchAnswerKeypadMediaQuery);
    const landscapeMedia = window.matchMedia(compactTouchLandscapeMediaQuery);
    const updateKeypadLayout = () => {
      setWide(desktop.matches);
      setHasTouchKeypad(touchMedia.matches);
      setIsCompactTouchLandscape(landscapeMedia.matches);
    };
    updateKeypadLayout();
    desktop.addEventListener("change", updateKeypadLayout);
    touchMedia.addEventListener("change", updateKeypadLayout);
    landscapeMedia.addEventListener("change", updateKeypadLayout);
    return () => {
      desktop.removeEventListener("change", updateKeypadLayout);
      touchMedia.removeEventListener("change", updateKeypadLayout);
      landscapeMedia.removeEventListener("change", updateKeypadLayout);
    };
  }, []);

  // При повороте сенсорного устройства удерживает поле ответа в видимой области.
  useEffect(() => {
    if (!started || !hasTouchKeypad) {
      wasCompactTouchLandscapeRef.current = false;
      landscapeRestoreScrollRef.current = null;
      return;
    }

    if (isCompactTouchLandscape) {
      if (!wasCompactTouchLandscapeRef.current) {
        landscapeRestoreScrollRef.current = window.scrollY;
      }
      wasCompactTouchLandscapeRef.current = true;
      if (settingsOpen) return;

      const frame = window.requestAnimationFrame(() => {
        inputRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (wasCompactTouchLandscapeRef.current) {
      wasCompactTouchLandscapeRef.current = false;
      const restoreScroll = landscapeRestoreScrollRef.current;
      landscapeRestoreScrollRef.current = null;
      if (restoreScroll !== null) window.scrollTo({ top: restoreScroll, behavior: "auto" });
    }
    return undefined;
  }, [started, hasTouchKeypad, isCompactTouchLandscape, settingsOpen]);

  // Возвращает фокус в поле ответа только тогда, когда это уместно для текущего устройства.
  useLayoutEffect(() => {
    if (!started || paused || settingsOpen) return;
    const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
    if (isTouchDevice && !hasUserFocusedAnswerRef.current) return;
    inputRef.current?.focus();
  }, [started, paused, settingsOpen, settings, problem]);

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
