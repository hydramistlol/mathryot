import { type SettingsState, rangeOptions, formatRange, observeChoiceIndicator } from "./settings";
import { AdditionSettingsPreview, PracticeFormatIcon } from "./preview";
import { useLayoutEffect, useRef } from "react";
import { additionCarryPlaceOptions, getAvailableAdditionCarryPlaces } from "../lib/arithmetic-generator";
import type { AdditionSettings } from "../lib/arithmetic-generator";

export function AdditionControls({
  settings,
  previewSettings,
  rangeChoices,
  additionCarryPlaceNotice,
  updateAdditionSettings,
}: {
  settings: SettingsState;
  previewSettings: SettingsState | null;
  rangeChoices: React.ReactNode;
  additionCarryPlaceNotice: string;
  updateAdditionSettings: (update: Partial<AdditionSettings>) => void;
}) {
  const selectedAdaptive = settings.adaptive.addition;
  const currentRange = settings.ranges.addition;
  function toggleAdditionDigitLength(digits: number) {
    const selected = settings.addition.digitLengths.includes(digits);
    if (selected && settings.addition.digitLengths.length <= 2) return;
    const digitLengths = selected
      ? settings.addition.digitLengths.filter((value) => value !== digits)
      : [...settings.addition.digitLengths, digits].sort((left, right) => left - right);
    updateAdditionSettings({ digitLengths });
  }

  const carryChoicesRef = useRef<HTMLDivElement>(null);
  const carryPlacesRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(
    () => observeChoiceIndicator(carryChoicesRef.current),
    [settings.addition.mode, settings.addition.carry],
  );
  useLayoutEffect(() => observeChoiceIndicator(carryPlacesRef.current), [currentRange, settings.addition]);

  return (
    <>
      <section className="addition-panel addition-format-panel" aria-labelledby="addition-practice-title">
        <h2 id="addition-practice-title">Формат примеров</h2>
        <div className="addition-format-options" role="radiogroup" aria-label="Тип примеров">
          {(
            [
              ["mixed", "Смешанные", "Два слагаемых. Найдите сумму или пропущенное число."],
              ["custom", "Свои настройки", "Выберите задание, число слагаемых и перенос."],
            ] as const
          ).map(([mode, label, description]) => (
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
                <small>{description}</small>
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
        <AdditionSettingsPreview range={previewSettings.ranges.addition} addition={previewSettings.addition} />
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
            <p className="addition-panel-hint">
              {settings.addition.mode === "custom" &&
              settings.addition.addends === 3 &&
              settings.addition.digitLengths.length === 2
                ? "При трёх слагаемых и двух выбранных разрядностях одна длина повторится."
                : "Выберите минимум две разрядности. Их сочетания будут меняться от задания к заданию."}
            </p>
          </>
        ) : (
          <>
            {rangeChoices}
            {!selectedAdaptive.enabled && currentRange === "off" && (
              <p className="addition-panel-hint">
                Разрядность меняется между заданиями. Внутри одного примера длина слагаемых одинаковая.
              </p>
            )}
          </>
        )}
      </section>

      {settings.addition.mode === "custom" && (
        <section className="addition-panel arithmetic-regrouping-panel" aria-labelledby="addition-carry-title">
          <h2 id="addition-carry-title">Перенос между разрядами</h2>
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
              <h3>Из какого разряда</h3>
              <div
                ref={carryPlacesRef}
                className="addition-choice-row sliding-choice-row"
                role="group"
                aria-label="Разряд переноса"
              >
                {getAvailableAdditionCarryPlaces(formatRange(settings, "addition"), settings.addition).map(
                  (carryPlace) => (
                    <button
                      key={carryPlace}
                      type="button"
                      aria-pressed={settings.addition.carryPlace === carryPlace}
                      onClick={() => updateAdditionSettings({ carryPlace })}
                      data-testid={`addition-carry-place-${carryPlace}`}
                    >
                      {additionCarryPlaceOptions.find((option) => option.value === carryPlace)?.label ??
                        "Из любого"}
                    </button>
                  ),
                )}
              </div>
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
