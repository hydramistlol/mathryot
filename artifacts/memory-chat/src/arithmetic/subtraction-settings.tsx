import { SettingsInfo } from "../components/settings-info";
import { type SettingsState, normalizeSubtraction, subtractionLengths, formatRange } from "./settings";
import { PracticeFormatIcon, SubtractionPreview } from "./preview";
import { additionCarryPlaceOptions, getAvailableSubtractionBorrowPlaces } from "../lib/arithmetic-generator";
import type { SubtractionSettings } from "../lib/arithmetic-generator";

export function SubtractionControls({
  settings,
  setDraftSettings,
  previewSettings,
  rangeSettings,
}: {
  settings: SettingsState;
  setDraftSettings: (next: SettingsState) => void;
  previewSettings: SettingsState | null;
  rangeSettings: React.ReactNode;
}) {
  const subtraction = settings.subtraction;
  const lengths = subtractionLengths(settings.operandLengths.subtraction, settings.adaptive.subtraction);
  const borrowPlaces = getAvailableSubtractionBorrowPlaces(
    formatRange(settings, "subtraction"),
    lengths,
    subtraction.operands,
  );
  function updateSubtraction(choice: Partial<SubtractionSettings>) {
    setDraftSettings({
      ...settings,
      subtraction: normalizeSubtraction(
        { ...subtraction, ...choice },
        formatRange(settings, "subtraction"),
        lengths,
      ),
    });
  }

  const subtractionFormat = (
    <section className="addition-panel addition-format-panel" aria-labelledby="subtraction-format-title">
      <h2 id="subtraction-format-title">
        Формат примеров
      </h2>
      <div className="addition-format-options" role="radiogroup" aria-label="Тип примеров">
        {(
          [
            ["mixed", "Смешанные"],
            ["custom", "Свои настройки"],
          ] as const
        ).map(([mode, label]) => (
          <label key={mode} className="addition-format-option">
            <input
              type="radio"
              name="subtraction-format"
              checked={subtraction.mode === mode}
              onChange={() => updateSubtraction({ mode })}
              data-testid={`subtraction-format-${mode}`}
            />
            <PracticeFormatIcon selected={subtraction.mode === mode} />
            <span>
              <strong>{label}</strong>
            </span>
          </label>
        ))}
      </div>
      {subtraction.mode === "custom" && (
        <div className="addition-custom-fields">
          <div>
            <h3>Что найти</h3>
            <div className="addition-choice-row task-variant-tabs" role="group" aria-label="Что найти в примере">
              {(
                [
                  ["difference", "Разность"],
                  ["missing", "Пропущенное число"],
                ] as const
              ).map(([taskKind, label]) => (
                <button
                  key={taskKind}
                  type="button"
                  aria-pressed={subtraction.taskKind === taskKind}
                  onClick={() => updateSubtraction({ taskKind })}
                  data-testid={`subtraction-task-${taskKind}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3>Чисел в примере</h3>
            <div
              className="addition-choice-row arithmetic-operand-tabs"
              role="group"
              aria-label="Количество чисел"
            >
              {([2, 3] as const).map((operands) => (
                <button
                  key={operands}
                  type="button"
                  aria-pressed={subtraction.operands === operands}
                  onClick={() => updateSubtraction({ operands })}
                  data-testid={`subtraction-operands-${operands}`}
                >
                  {operands}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );

  const subtractionBorrow = subtraction.mode === "custom" && (
    <section className="addition-panel arithmetic-regrouping-panel" aria-labelledby="subtraction-borrow-title">
      <h2 id="subtraction-borrow-title">
        Заимствование между разрядами
        <SettingsInfo title="Заимствование между разрядами">
          <p>Без заимствования — 46 − 12 = 34.</p>
          <p>
            С заимствованием — 42 − 15 = 27. Чтобы вычесть 5 из 2 единиц, разменяйте десяток на
            10 единиц.
          </p>
        </SettingsInfo>
      </h2>
      <div
        className="addition-choice-row addition-choice-cards"
        role="group"
        aria-label="Заимствование между разрядами"
      >
        {(
          [
            ["any", "Любое"],
            ["no", "Без заимствования"],
            ["yes", "С заимствованием"],
          ] as const
        ).map(([borrow, label]) => (
          <button
            key={borrow}
            type="button"
            aria-pressed={subtraction.borrow === borrow}
            disabled={borrow === "yes" && !borrowPlaces.length}
            onClick={() => updateSubtraction({ borrow })}
            data-testid={`subtraction-borrow-${borrow}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!borrowPlaces.length && (
        <p className="addition-panel-hint">Для этих разрядностей заимствование недоступно.</p>
      )}
      {subtraction.borrow === "yes" && (
        <>
          <h3>В каком разряде нужно занять</h3>
          <div className="addition-choice-row" role="group" aria-label="Разряд заимствования">
            {borrowPlaces.map((borrowPlace) => (
              <button
                key={borrowPlace}
                type="button"
                aria-pressed={subtraction.borrowPlace === borrowPlace}
                onClick={() => updateSubtraction({ borrowPlace })}
                data-testid={`subtraction-borrow-place-${borrowPlace}`}
              >
                {additionCarryPlaceOptions.find(({ value }) => value === borrowPlace)?.label ?? "В любом"}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );

  return (
    <>
      {subtractionFormat}
      {previewSettings && <SubtractionPreview settings={previewSettings} />}
      {rangeSettings}
      {subtractionBorrow}
    </>
  );
}
