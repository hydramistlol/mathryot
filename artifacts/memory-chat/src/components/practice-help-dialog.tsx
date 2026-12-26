import "../practice-help.css";
import * as Dialog from "@radix-ui/react-dialog";
import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Lightbulb,
  Route,
  X,
} from "lucide-react";
import { buildHint, fmt, signs } from "../lib/practice-hints";
import type { Problem } from "../lib/arithmetic-generator";

type Props = Pick<
  Problem,
  "operation" | "left" | "right" | "answer" | "terms" | "missingAddendIndex"
> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
};
const names = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};

export default function PracticeHelpDialog(props: Props) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="practice-help-overlay" />
        <Dialog.Content
          className="practice-help-dialog"
          id="active-practice-help"
          onCloseAutoFocus={props.onCloseAutoFocus}
        >
          <Walkthrough {...props} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Walkthrough(props: Props) {
  const hint = buildHint(props);
  const [count, setCount] = useState(0);
  const complete = count === hint.steps.length;
  const next = useRef<HTMLLIElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!count) return;
    if (complete) back.current?.focus({ preventScroll: true });
    next.current?.scrollIntoView({ block: "start" });
  }, [count, complete]);

  return (
    <>
      <header className="practice-help-header">
        <span className="practice-help-icon" aria-hidden="true">
          {signs[props.operation]}
        </span>
        <div>
          <p>{names[props.operation]}</p>
          <Dialog.Title>Как решить пример</Dialog.Title>
        </div>
        <Dialog.Close
          className="practice-help-close"
          aria-label="Закрыть подсказку"
        >
          <X size={20} aria-hidden="true" />
        </Dialog.Close>
      </header>
      <div
        className="hint-body"
        tabIndex={0}
        role="region"
        aria-label="Разбор примера"
      >
        <strong className="practice-help-problem">{hint.problem}</strong>
        <h3>
          <Lightbulb aria-hidden="true" />
          {hint.method}
        </h3>
        <Dialog.Description>{hint.why}</Dialog.Description>
        <div aria-live="polite" aria-relevant="additions">
          <ol className="practice-help-steps">
            {hint.steps.slice(0, count).map((s, i) => (
              <li
                className="practice-help-step"
                key={i}
                ref={i === count - 1 ? next : null}
              >
                <span aria-hidden="true">{i + 1}</span>
                <div>
                  <h4>{s.title}</h4>
                  <strong className="practice-help-calculation">
                    {s.calculation}
                  </strong>
                  {s.explanation && <p>{s.explanation}</p>}
                </div>
              </li>
            ))}
          </ol>
          {complete && (
            <>
              <div className="practice-help-answer">
                Ответ <strong>{fmt(props.answer)}</strong>
              </div>
              <h3>
                <CheckCircle2 aria-hidden="true" />
                Проверка
              </h3>
              <strong className="practice-help-calculation">
                {hint.check}
              </strong>
              <h3>
                <BookOpen aria-hidden="true" />
                Запомните
              </h3>
              <p>{hint.tip}</p>
              {hint.alternative && (
                <details>
                  <summary>
                    <Route aria-hidden="true" />
                    Другой способ
                    <ChevronDown aria-hidden="true" />
                  </summary>
                  <p>{hint.alternative}</p>
                </details>
              )}
            </>
          )}
        </div>
        <p className="practice-help-note">
          Тренировка на паузе. Верный ответ с подсказкой не повышает точность и
          сложность.
        </p>
      </div>
      <footer className="hint-actions">
        <Dialog.Close ref={back}>Вернуться к примеру</Dialog.Close>
        {!complete && (
          <button
            type="button"
            className="hint-next"
            onClick={() => setCount((n) => Math.min(n + 1, hint.steps.length))}
          >
            {count + 1 === hint.steps.length
              ? "Показать решение"
              : "Следующий шаг"}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </footer>
    </>
  );
}
