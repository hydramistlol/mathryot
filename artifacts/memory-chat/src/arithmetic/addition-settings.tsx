import { type SettingsState, rangeOptions, additionPlaces, observeChoiceIndicator } from "./settings";
import { AdditionSettingsPreview, PracticeFormatIcon } from "./preview";
import { ChevronDown } from "lucide-react";
import { Sheet, usePhone } from "../components/phone";
import { useLayoutEffect, useRef, useState } from "react";
import { additionCarryPlaceOptions } from "../lib/arithmetic-generator";
import type { AdditionSettings } from "../lib/arithmetic-generator";

export function AdditionControls({
  settings,
  previewSettings,
  rangeChoices,
  additionCarryPlaceNotice,
  updateAdditionSettings,
}: {
  settings: SettingsState;
  previewSettings: (SettingsState & { adaptiveDigits?: number }) | null;
  rangeChoices: React.ReactNode;
  additionCarryPlaceNotice: string;
  updateAdditionSettings: (update: Partial<AdditionSettings>) => void;
}) {
  const currentRange = settings.ranges.addition;
  function toggleAdditionDigitLength(digits: number) {
    const selected = settings.addition.digitLengths.includes(digits);
    if (selected && settings.addition.digitLengths.length <= 2) return;
    const digitLengths = selected
      ? settings.addition.digitLengths.filter((value) => value !== digits)
      : [...settings.addition.digitLengths, digits].sort((left, right) => left - right);
    updateAdditionSettings({ digitLengths });
  }

  const phone = usePhone();
  const [choosingPlace, setChoosingPlace] = useState(false);
  const carryChoicesRef = useRef<HTMLDivElement>(null);
  const carryPlacesRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(
    () => observeChoiceIndicator(carryChoicesRef.current),
    [settings.addition.mode, settings.addition.carry],
  );
  useLayoutEffect(() => observeChoiceIndicator(carryPlacesRef.current), [currentRange, settings.addition, phone]);

  const placeLabel = (place: AdditionSettings["carryPlace"]) =>
    additionCarryPlaceOptions.find(option => option.value === place)?.label ?? "Из любого";
  const placeButtons = settings.addition.mode === "custom" && settings.addition.carry === "yes" &&
    additionPlaces(settings).map(carryPlace => (
      <button key={carryPlace} type="button"
        aria-pressed={settings.addition.carryPlace === carryPlace}
        onClick={() => {
          updateAdditionSettings({ carryPlace });
          setChoosingPlace(false);
        }}
        data-testid={`addition-carry-place-${carryPlace}`}
      >
        {placeLabel(carryPlace)}
      </button>
    ));

  return (
    <>
      <section className="addition-panel addition-format-panel" aria-labelledby="addition-practice-title">
        <h2 id="addition-practice-title">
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
                name="addition-practice-mode"
                checked={settings.addition.mode === mode}
                onChange={() => updateAdditionSettings({ mode })}
                data-testid={`radio-addition-${mode}`}
              />
              <PracticeFormatIcon selected={settings.addition.mode === mode} />
              <span>
                <strong>{label}</strong>
              </span>
            </label>
          ))}
        </div>
        {settings.addition.mode === "custom" && (
          <div className="addition-custom-fields" data-testid="addition-custom-settings">
            <div>
              <h3>Что найти</h3>
              <div
                className="addition-choice-row task-variant-tabs addition-task-tabs"
                role="group"
                aria-label="Что найти в примере"
              >
                {(
                  [
                    ["sum", "Сумму"],
                    ["missing", "Пропущенное число"],
                  ] as const
                ).map(([taskKind, label]) => (
                  <button
                    key={taskKind}
                    type="button"
                    aria-pressed={settings.addition.taskKind === taskKind}
                    onClick={() => updateAdditionSettings({ taskKind })}
                    data-testid={`addition-task-${taskKind}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h3>Число слагаемых</h3>
              <div
                className="addition-choice-row arithmetic-operand-tabs"
                role="group"
                aria-label="Число слагаемых"
              >
                {([2, 3] as const).map((addends) => (
                  <button
                    key={addends}
                    type="button"
                    aria-pressed={settings.addition.addends === addends}
                    onClick={() => updateAdditionSettings({ addends })}
                    data-testid={`addition-addends-${addends}`}
                  >
                    {addends}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {previewSettings && (
        <AdditionSettingsPreview adaptiveDigits={previewSettings.adaptiveDigits} range={previewSettings.ranges.addition} addition={previewSettings.addition} />
      )}
      <section className="addition-panel addition-digits-panel" aria-labelledby="addition-numbers-title">
        <h2 id="addition-numbers-title">Разрядность чисел</h2>
        <div
          className="addition-choice-row addition-choice-length"
          role="group"
          aria-label="Длина чисел в примере"
        >
          {(
            [
              ["same", "Одинаковая длина"],
              ["different", "Разная длина"],
            ] as const
          ).map(([digitLengthMode, label]) => (
            <button
              key={digitLengthMode}
              type="button"
              aria-pressed={settings.addition.digitLengthMode === digitLengthMode}
              onClick={() => updateAdditionSettings({ digitLengthMode })}
              data-testid={`addition-digit-length-${digitLengthMode}`}
            >
              {label}
            </button>
          ))}
        </div>
        {settings.addition.digitLengthMode === "different" ? (
          <>
            <div className="addition-number-tiles" role="group" aria-label="Допустимые разрядности">
              {rangeOptions.slice(0, 4).map((option, index) => {
                const digits = index + 1;
                const selected = settings.addition.digitLengths.includes(digits);
                return (
                  <button
                    key={digits}
                    type="button"
                    aria-pressed={selected}
                    disabled={selected && settings.addition.digitLengths.length <= 2}
                    onClick={() => toggleAdditionDigitLength(digits)}
                    data-testid={`addition-digit-length-${digits}`}
                    aria-label={`${digits} ${digits === 1 ? "разряд" : "разряда"}`}
                  >
                    <strong>{digits}</strong>
                    <small>{option.display}</small>
                  </button>
                );
              })}
            </div>
          </>
        ) : rangeChoices}
      </section>

      {settings.addition.mode === "custom" && (
        <section className="addition-panel arithmetic-regrouping-panel" aria-labelledby="addition-carry-title">
          <h2 id="addition-carry-title">
            Перенос между разрядами
          </h2>
          <div
            ref={carryChoicesRef}
            className="addition-choice-row addition-choice-cards sliding-choice-row"
            role="group"
            aria-label="Перенос между разрядами"
          >
            {(
              [
                ["any", "Любой"],
                ["no", "Без переноса"],
                ["yes", "С переносом"],
              ] as const
            ).map(([carry, label]) => (
              <button
                key={carry}
                type="button"
                aria-pressed={settings.addition.carry === carry}
                onClick={() => updateAdditionSettings({ carry })}
                data-testid={`addition-carry-${carry}`}
              >
                {label}
              </button>
            ))}
          </div>
          {settings.addition.carry === "yes" && (
            <>
              {phone ? (
                <div className="adaptive-range-field carry-place-field">
                  <label htmlFor="carry-place">Из какого разряда</label>
                  <button type="button" id="carry-place" className="adaptive-range-trigger"
                    aria-haspopup="dialog" aria-expanded={choosingPlace} onClick={() => setChoosingPlace(true)}>
                    {placeLabel(settings.addition.carryPlace)}
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                  {choosingPlace && (
                    <Sheet title="Из какого разряда" close={() => setChoosingPlace(false)}>
                      {placeButtons}
                    </Sheet>
                  )}
                </div>
              ) : (
                <>
                  <h3>Из какого разряда</h3>
                  <div ref={carryPlacesRef} className="addition-choice-row sliding-choice-row"
                    role="group" aria-label="Разряд переноса">
                    {placeButtons}
                  </div>
                </>
              )}
              {additionCarryPlaceNotice && (
                <p className="addition-panel-hint" role="status">
                  {additionCarryPlaceNotice}
                </p>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
