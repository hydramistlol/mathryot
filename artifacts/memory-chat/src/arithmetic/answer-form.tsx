import { MobileKeypad } from "./mobile-keypad";
import { maxAnswerDigits, completeAnswerPattern } from "./settings";
import { getProblemExpression, OperandEquation } from "./preview";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import FittedEquation from "../components/fitted-equation";
import type { ExerciseResult } from "../components/session-results";
import type { Problem } from "../lib/arithmetic-generator";

export function AnswerForm({
  problem,
  answer,
  setAnswer,
  paused,
  isDarkTheme,
  hasTouchKeypad,
  inputRef,
  hasUserFocusedAnswerRef,
  completeCurrentProblem,
}: {
  problem: Problem;
  answer: string;
  setAnswer: (value: string) => void;
  paused: boolean;
  isDarkTheme: boolean;
  hasTouchKeypad: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  hasUserFocusedAnswerRef: React.RefObject<boolean>;
  completeCurrentProblem: (
    correct: boolean,
    answer: string | null,
    unanswered?: ExerciseResult["unanswered"],
  ) => void;
}) {
  const enterKeyHeldRef = useRef(false);

  // Сбрасывает защёлку Enter даже если поле ответа потеряло фокус во время пропуска.
  useEffect(() => {
    const releaseEnter = (event: KeyboardEvent) => {
      if (event.key === "Enter") enterKeyHeldRef.current = false;
    };
    const releaseAllKeys = () => {
      enterKeyHeldRef.current = false;
    };
    window.addEventListener("keyup", releaseEnter);
    window.addEventListener("blur", releaseAllKeys);
    return () => {
      window.removeEventListener("keyup", releaseEnter);
      window.removeEventListener("blur", releaseAllKeys);
    };
  }, []);

  const activeProblemExpression = getProblemExpression(problem);

  const hasLongEquation = activeProblemExpression.length > 10 || String(Math.abs(problem.answer)).length > 4;

  const [inputWarning, setInputWarning] = useState(false);
  useEffect(() => {
    if (!inputWarning) return;
    const timer = window.setTimeout(() => setInputWarning(false), 1800);
    return () => window.clearTimeout(timer);
  }, [inputWarning]);
  useEffect(() => {
    if (inputWarning) setInputWarning(false);
  }, [problem]);
  function updateAnswer(rawAnswer: string) {
    const nextAnswer = rawAnswer.replace(/−/g, "-");
    if (!/^-?\d*(?:[.,]\d*)?$/.test(nextAnswer) || nextAnswer.replace(/[.,-]/g, "").length > maxAnswerDigits) {
      setInputWarning(true);
      return;
    }
    setAnswer(nextAnswer);
  }

  /** Обрабатывает нажатия виртуальной цифровой клавиатуры на сенсорных устройствах. */
  function pressMobileAnswerKey(key: string) {
    if (paused) return;
    const input = inputRef.current;
    const start = input?.selectionStart ?? answer.length;
    const end = input?.selectionEnd ?? start;
    const left = key === "backspace" && start === end ? Math.max(0, start - 1) : start;
    const remaining = answer.slice(0, left) + answer.slice(end);
    if (key === "decimal" && /[.,]/.test(remaining)) return;
    const text = key === "backspace" ? "" : key === "decimal" ? (left === 0 ? "0," : ",") : key;
    const nextAnswer = remaining.slice(0, left) + text + remaining.slice(left);
    input?.focus({ preventScroll: true });
    updateAnswer(nextAnswer);
    window.requestAnimationFrame(() => {
      if (input === inputRef.current && input?.value === nextAnswer && !input.disabled) {
        input.setSelectionRange(left + text.length, left + text.length);
      }
    });
  }

  const lastSkip = useRef(-Infinity);
  function skipProblem() {
    if (paused) return;
    const now = performance.now();
    if (now - lastSkip.current < 250) return;
    lastSkip.current = now;
    completeCurrentProblem(false, null, "skip");
  }

  function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (paused) return;
    const trimmedAnswer = answer.trim();
    if (!completeAnswerPattern.test(trimmedAnswer)) return;
    const isCorrect = Number(trimmedAnswer.replace(",", ".")) === problem.answer;
    completeCurrentProblem(isCorrect, trimmedAnswer);
  }

  const submitButton = (
    <button className="quiet-series-submit" type="submit" disabled={!completeAnswerPattern.test(answer) || paused}>
      Ответить
    </button>
  );

  const answerActions = (
    <div className="quiet-series-actions">
      <button
        className="quiet-series-skip"
        type="button"
        onClick={skipProblem}
        disabled={paused}
        data-testid={hasTouchKeypad ? "keypad-skip" : "series-skip"}
      >
        Пропустить <ArrowRight size={15} aria-hidden="true" />
      </button>
      {submitButton}
    </div>
  );

  const answerInput = (
    <span
      className="quiet-answer-field"
      style={{ "--practice-answer-length": Math.max(1, answer.length) } as CSSProperties}
    >
      <input
        ref={inputRef}
        className="quiet-answer"
        type="text"
        inputMode={hasTouchKeypad ? "none" : "decimal"}
        onFocus={() => {
          hasUserFocusedAnswerRef.current = true;
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          if (event.repeat || enterKeyHeldRef.current) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          enterKeyHeldRef.current = true;
        }}
        value={answer}
        onPaste={(event) => event.preventDefault()}
        onContextMenu={(event) => event.preventDefault()}
        onChange={(event) => updateAnswer(event.currentTarget.value)}
        placeholder="?"
        aria-label="Ответ"
        autoComplete="off"
        disabled={paused}
        data-testid="input-answer"
      />
    </span>
  );

  const practiceEquation = (
    <div
      className={`quiet-equation ${hasLongEquation ? "is-long" : ""} ${problem.operation === "addition" || problem.operation === "subtraction" ? "is-addition-equation" : ""}`}
      data-testid="text-problem"
    >
      <OperandEquation problem={problem} answerField={answerInput} />
    </div>
  );

  return (
    <form className="quiet-answer-form" onSubmit={submitAnswer} inert={paused}>
      {isDarkTheme && !hasTouchKeypad ? practiceEquation : <FittedEquation>{practiceEquation}</FittedEquation>}
      {inputWarning && (
        <span className="text-sm text-warning" role="status">
          Символ не введён. Проверьте ответ.
        </span>
      )}
      {!hasTouchKeypad && answerActions}
      {hasTouchKeypad && (
        <MobileKeypad paused={paused} pressMobileAnswerKey={pressMobileAnswerKey}>
          {answerActions}
        </MobileKeypad>
      )}
    </form>
  );
}
