import { mastery, type Memory } from "../lib/multiplication-memory";
import { SettingsInfo } from "../components/settings-info";
import { ArrowRight, ChevronDown, RotateCcw } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Sheet, SheetDialog, usePhone } from "../components/phone";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import {
  adaptiveRanges,
  adaptiveRangeLabel,
  type AdaptiveOptions,
  type AdaptiveRange,
} from "../lib/adaptive-practice";
import { operationNames, type SettingsState } from "./settings";
import type { Operation } from "../lib/arithmetic-generator";
import "./adaptive-reset.css";

export type ResetProgress = {
  memory: Memory;
  available: boolean;
  pending: boolean;
  current?: string;
  stage: (pending: boolean) => void;
};

function ResetDialog({ operation, current, start, close, confirm }: {
  operation: Operation;
  current?: string;
  start?: string;
  close: () => void;
  confirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    cancel.current?.focus({ preventScroll: true });
    return () => element.close();
  }, []);
  return (
    <SheetDialog dialogRef={dialog} className="adaptive-reset-dialog" dismissible
      title="Сбросить прогресс сложности?" titleId="reset-title" close={close}>
      <div className="reset-details">
        <div className="reset-copy">
          <strong><RotateCcw size={16} aria-hidden="true" />{operationNames[operation]}</strong>
          {current && start && current !== start ? (
            <div className="reset-levels">
              <div>Текущая ступень<b>{current}</b></div>
              <ArrowRight size={16} aria-hidden="true" />
              <div>Стартовая ступень<b>{start}</b></div>
            </div>
          ) : start && <p>Стартовая ступень после сброса — {start}.</p>}
          <p>Во всех форматах этой категории сбросятся уровень сложности и прогресс до повышения. Данные о скорости и точности ответов будут удалены.</p>
          {operation === "multiplication" && (
            <p>Также сбросится прогресс по таблице умножения и особым приёмам, включая данные для повторения сложных примеров.</p>
          )}
          <p>Настройки тренировки и прогресс других категорий сохранятся.</p>
          <p>Сброс вступит в силу после сохранения настроек.</p>
        </div>
        <div className="reset-actions">
          <button type="button" ref={cancel} onClick={close}>Отмена</button>
          <button type="button" className="reset-confirm" onClick={confirm}>Сбросить прогресс</button>
        </div>
      </div>
    </SheetDialog>
  );
}

export function AdaptiveSettings({
  settings,
  selectedAdaptive,
  highlightedSettingsId,
  hideDigits,
  hasMemoryModes,
  firstAdaptiveRange,
  operation,
  startTitle,
  resetProgress,
  changeAdaptive,
}: {
  settings: SettingsState;
  selectedAdaptive: AdaptiveOptions;
  highlightedSettingsId: string | null;
  hideDigits: boolean;
  hasMemoryModes: boolean;
  firstAdaptiveRange?: AdaptiveRange;
  operation: Operation;
  startTitle?: string;
  resetProgress: ResetProgress;
  changeAdaptive: (next: Partial<AdaptiveOptions>) => void;
}) {
  const title = hideDigits ? "Прогресс обучения" : "Адаптивная сложность";
  const table = hasMemoryModes && settings.multiplication.tables.length
    ? mastery(resetProgress.memory, settings.multiplication.tables, "multiplication:tables")
    : undefined;
  const phone = usePhone();
  const [panel, setPanel] = useState<"start" | "ceiling" | "reset" | null>(null);
  const close = () => setPanel(null);
  const resetAction = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (restoreFocus.current) {
      resetAction.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [resetProgress.pending]);
  function stage(pending: boolean) {
    restoreFocus.current = true;
    resetProgress.stage(pending);
    close();
  }
  return (
    <section
      id="adaptive-difficulty-settings"
      className={`addition-panel adaptive-settings${highlightedSettingsId === "adaptive-difficulty-settings" ? " is-highlighted" : ""}`}
      data-enabled={hasMemoryModes || selectedAdaptive.enabled}
      aria-label={title}
    >
      <div className="adaptive-settings-heading">
        <h2 id="adaptive-settings-title" tabIndex={-1}>
          {title}
          <SettingsInfo title={title}>
            {!hideDigits && <>
              <p>Начните со стартовой ступени. Сложность меняется в заданных границах отдельно для каждой операции.</p>
              {hasMemoryModes && <p>Границы влияют только на длину первого числа в примерах с фиксированным множителем.</p>}
              <p>После 7 зачётов из последних 8 заданий начинается проверка следующей ступени. Для перехода нужны 2 зачёта из 3.</p>
              <p>Медленный ответ может быть верным, но не пойти в зачёт. Иногда появляются задания предыдущей ступени для повторения.</p>
              <p>При трёх ошибках в последних шести заданиях сложность снижается, если доступна ступень ниже.</p>
            </>}
            {hasMemoryModes && settings.multiplication.tables.length > 0 && <p>Таблица всегда подстраивается под ваши ответы. Каждый пример отслеживается отдельно. Для освоения решите его верно пять раз подряд без подсказки. Процент учитывает и неполные серии верных ответов. Ошибка обнуляет серию только для этого примера.</p>}
            {hasMemoryModes && settings.multiplication.methods.length > 0 && <p>Особые приёмы тренируются отдельно на двузначных числах. Для освоения нужны 7 верных ответов из 8.</p>}
            <p>Прогресс сохраняется между тренировками. Сброс вступает в силу после сохранения настроек.</p>
          </SettingsInfo>
        </h2>
        {!hideDigits && <button
          type="button"
          className={selectedAdaptive.enabled ? "switch on" : "switch"}
          role="switch"
          aria-label={hasMemoryModes ? "Адаптивная сложность фиксированных множителей" : title}
          aria-checked={selectedAdaptive.enabled}
          onClick={() => changeAdaptive({ enabled: !selectedAdaptive.enabled })}
        />}
      </div>
      {selectedAdaptive.enabled && !hideDigits && (
        <>
          <div className="adaptive-settings-ranges">
            {(
              [
                ["start", "Стартовая ступень"],
                ["ceiling", "Верхняя граница"],
              ] as const
            ).map(([field, label]) => {
              const id = `adaptive-range-${field}`;
              const options =
                field === "start"
                  ? adaptiveRanges
                  : adaptiveRanges.slice(adaptiveRanges.indexOf(selectedAdaptive.start));
              return (
                <div className="adaptive-range-field" key={field}>
                  <label htmlFor={id}>{label}</label>
                  {phone ? <>
                    <button className="adaptive-range-trigger" type="button" id={id} aria-haspopup="dialog"
                      onClick={() => setPanel(field)}>{selectedAdaptive[field].replace("-", " – ")} <ChevronDown size={16} aria-hidden="true" /></button>
                    {panel === field && <Sheet title={label} close={close}>
                      {options.map(range => <button key={range} type="button" aria-pressed={selectedAdaptive[field] === range}
                        onClick={() => { changeAdaptive({ [field]: range }); close(); }}>{range.replace("-", " – ")}</button>)}
                    </Sheet>}
                  </> : <Select
                    value={selectedAdaptive[field]}
                    onValueChange={(range) => changeAdaptive({ [field]: range as AdaptiveRange })}
                  >
                    <SelectTrigger id={id} className="adaptive-range-trigger">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      className="adaptive-range-menu arithmetic-settings-range-menu"
                      align="start"
                      collisionPadding={12}
                      sideOffset={4}
                    >
                      {options.map((range) => (
                        <SelectItem className="adaptive-range-option" key={range} value={range}>
                          {range.replace("-", " – ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>}
                </div>
              );
            })}
          </div>
          {firstAdaptiveRange && firstAdaptiveRange !== selectedAdaptive.start && (
            <p className="addition-panel-hint">
              Первый доступный диапазон для выбранных форматов — {adaptiveRangeLabel(firstAdaptiveRange)}.
            </p>
          )}
        </>
      )}
      {hasMemoryModes && (
        <div className="learning-summary">
          {!hideDigits && <h3>Прогресс обучения</h3>}
          {table?.counts && (
            <div>
              <span>{table.title}</span>
              <strong>{table.value} · {table.percent}%</strong>
            </div>
          )}
          {settings.multiplication.methods.map(method => {
            const result = mastery(resetProgress.memory, [], "multiplication:method:" + method);
            return <div key={method}><span>{result.title}</span><strong>{result.value}</strong></div>;
          })}
        </div>
      )}
      {resetProgress.pending ? (
        <div className="reset-pending">
          <RotateCcw size={16} aria-hidden="true" />
          <span role="status">Прогресс будет сброшен после сохранения.</span>
          <button ref={resetAction} type="button" onClick={() => stage(false)}>Отменить</button>
        </div>
      ) : (hasMemoryModes || selectedAdaptive.enabled) && (
        <div className="addition-choice-row">
          <button type="button" ref={resetAction} className="adaptive-reset-button"
            disabled={!resetProgress.available} aria-haspopup="dialog" onClick={() => setPanel("reset")}>
            {hideDigits ? "Сбросить прогресс" : "Сбросить прогресс сложности"}
          </button>
        </div>
      )}
      {panel === "reset" && (
        <ResetDialog operation={operation} current={resetProgress.current} start={startTitle}
          close={close} confirm={() => stage(true)} />
      )}
    </section>
  );
}
