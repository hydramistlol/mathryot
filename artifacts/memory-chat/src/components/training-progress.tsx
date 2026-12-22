import { usePhone } from "./phone";
import { additionHasCarry, operands, subtractionBorrowPlaces, type Problem } from "../lib/arithmetic-generator";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, Flag, RotateCcw, Sparkles, X } from "lucide-react";
import { creditWindow, levelTitle, type AdaptiveExercise, type AdaptiveProgress, type adaptivePlan } from "../lib/adaptive-practice";

export type ChangeNotice = { key: string; kind: "up" | "down" | "stay"; checks: boolean[] };

type CardProps = {
  plan: NonNullable<ReturnType<typeof adaptivePlan>>;
  exercise?: AdaptiveExercise;
  progress: AdaptiveProgress;
  slow: boolean;
  notice: ChangeNotice | null;
  operation: string;
};

export function TrainingProgress({ plan, exercise, progress, notice, slow, operation }: CardProps) {
  const [expanded, setExpanded] = useState(false);
  const base = exercise?.base ?? Math.min(progress.index, plan.levels.length - 1);
  const probe = exercise?.probe ?? progress.probes.length > 0;
  const review = exercise?.review;
  const level = plan.levels[base];
  const next = plan.levels[base + 1];
  const change = exercise && notice?.key === plan.key ? notice : null;
  const credit = creditWindow(progress);
  const badge = change?.kind === "up" ? <><Sparkles size={15}/> Новая ступень</>
    : change?.kind === "down" ? "Сложность снижена"
    : change ? null : review ? <><RotateCcw size={14}/> Повторение</>
    : probe ? "Проверка следующей ступени" : !next ? "Максимальная ступень"
    : base === 0 ? "Минимальная ступень" : null;
  const state = change?.kind ?? (probe ? "probe" : review ? "review" : !next ? "max" : base === 0 ? "min" : "normal");
  return (
    <section className="training-progress" data-expanded={expanded} data-state={state} aria-label="Адаптивная сложность">
      <div className="training-progress-head">
        <div>
          <div>Текущая сложность · {operation}</div>
          <strong>{level.range.replace("-", " – ")}</strong>
          {level.label && <span>{level.label}</span>}
        </div>
        <button type="button" className="phone-progress-toggle" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>{expanded ? "Свернуть" : "Подробнее"}</button>
        {badge && <span className="training-badge">{badge}</span>}
      </div>
      <div className="training-progress-body" key={state} aria-live="polite">
        {change ? <>
          <strong>{change.kind === "up" ? "Отлично! Ты на новой ступени." :
            change.kind === "down" ? "Закрепим предыдущую ступень." : "Продолжаем на текущей сложности."}</strong>
          {change.checks.length > 0 && <div className="training-checks">Результаты проверки
            {change.checks.map((ok, i) => <span key={i} data-pass={ok} role="img" aria-label={ok ? "Зачтено" : "Не зачтено"}>
              {ok ? <Check size={16}/> : <X size={16}/>}
            </span>)}
          </div>}
        </> : review ? <span>Повторяем ступень {levelTitle(plan.levels[exercise.index])}</span>
          : !next ? <>Продолжаем на этой сложности.<div className="training-full"/></>
          : <>
            <div className="training-progress-info">
              {probe ? <span className="training-probes">Отвечено {progress.probes.length} из 3
                {[0,1,2].map(i => <i key={i} data-done={i < progress.probes.length}/>)}</span>
                : <span>{credit.label}</span>}
              <span className="training-next"><ArrowRight size={15}/> Следующая: {levelTitle(next)}</span>
            </div>
            {!probe && <>
              <div className="training-segments" aria-hidden="true">
                {Array.from({length: 8}, (_, i) => <i key={i} data-mark={i < credit.count ? "hit" : undefined}/>)}
              </div>
              {slow && <span className="training-slow"><span className="phone-only">Верно, но медленно · без зачёта</span><span className="slow-note">Предыдущий ответ верный, но медленнее обычного · без зачёта для повышения</span></span>}
            </>}
          </>}
      </div>
    </section>
  );
}

function fixedDetails(problem: Problem) {
  const values = operands(problem);
  const missing = problem.missingAddendIndex;
  switch (problem.operation) {
    case "addition":
      return [values.length === 2 ? "Два слагаемых" : "Три слагаемых",
        additionHasCarry(values) ? "С переносом" : "Без переноса"];
    case "subtraction":
      return [values.length === 2 ? "Два числа" : "Три числа",
        subtractionBorrowPlaces(values).length ? "С заимствованием" : "Без заимствования"];
    case "multiplication":
      return ["Два множителя", missing === undefined ? "Найти произведение" : "Найти множитель"];
    case "division":
      return ["Без остатка", missing === undefined ? "Найти частное" : missing === 0 ? "Найти делимое" : "Найти делитель"];
  }
}

export function FixedDifficulty({ problem, operation }: { problem: Problem; operation: string }) {
  // Fixed multipliers (including fractions) do not determine the operand range.
  const values = problem.fixedRight ? [problem.left] : operands(problem);
  const digits = Math.max(...values.map(value => String(value).length));
  const range = `${10 ** (digits - 1)} – ${10 ** digits - 1}`;
  return (
    <section className="training-progress" data-state="fixed" aria-label="Фиксированная сложность">
      <div className="training-progress-head">
        <div>
          <div>Текущая сложность · {operation}</div>
          <strong>{range}</strong>
          {values.some(value => String(value).length !== digits) && <span>Разная длина</span>}
        </div>
        <span className="training-badge">Фиксированная сложность</span>
      </div>
      <div className="training-progress-body">{fixedDetails(problem).join(" · ")}</div>
    </section>
  );
}

export function PauseStats({ openImmediately, onOpened, correct, assisted, incorrect, time, finish, resume }: {
  openImmediately: boolean; onOpened: () => void;
  correct: number; assisted: number; incorrect: number; time: string; finish: () => void; resume: () => void;
}) {
  const phone = usePhone();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (openImmediately) {
      dialog.current?.showModal();
      onOpened();
    }
  }, [openImmediately, onOpened]);
  const total = correct + incorrect;
  return <>
    <div className="training-stats">
      {[["Точность", total ? Math.round((correct - assisted) * 100 / total) + "%" : "—"], ["Выполнено", total],
        ["Верно", correct - assisted], ...(assisted ? [["С подсказкой", assisted]] : []), ["Ошибки и пропуски", incorrect]].map(([label, value]) =>
          <span key={label}>{label}<strong>{value}</strong></span>)}
    </div>
    {phone && <button className="phone-continue" data-testid="button-session-toggle" type="button" onClick={resume}>Продолжить тренировку</button>}
    <button className="training-finish" type="button" onClick={() => dialog.current?.showModal()}>
      <Flag size={16} aria-hidden="true"/> Завершить тренировку
    </button>
    <dialog ref={dialog} className="training-confirm" aria-labelledby="finish-title" onKeyDown={e => e.stopPropagation()}
      onCancel={event => {
        event.preventDefault();
        event.currentTarget.close();
        event.currentTarget.closest<HTMLElement>(".quiet-pause-panel")?.focus({ preventScroll: true });
      }}>
      <h2 id="finish-title">Завершить тренировку?</h2>
      <p>Выполнено заданий: {total}. Время занятия: {time}. {total ? "После завершения откроются результаты." : "После завершения откроются настройки."}</p>
      <div>
        <button type="button" className="training-finish" onClick={() => { dialog.current?.close(); resume(); }}>Продолжить</button>
        <button type="button" className="training-finish training-confirm-submit" onClick={finish}><Flag size={16} aria-hidden="true"/> Завершить</button>
      </div>
    </dialog>
  </>;
}
