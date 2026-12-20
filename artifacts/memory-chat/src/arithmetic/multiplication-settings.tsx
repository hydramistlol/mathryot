import type { MouseEventHandler } from "react";
import type { MultiplicationMethodId } from "../lib/arithmetic-generator";
import {
  multiplicationTableOptions,
  multiplicationMethodOptions,
  fixedMultiplierOptions,
  type SettingsState,
} from "./settings";

export function MultiplicationSettingsPanel({
  settings,
  setDraftSettings,
  hideDigits,
  navigateToSettingsCard,
}: {
  settings: SettingsState;
  setDraftSettings: (next: SettingsState) => void;
  hideDigits: boolean;
  navigateToSettingsCard: MouseEventHandler<HTMLAnchorElement>;
}) {
  const allMultiplicationTablesSelected = multiplicationTableOptions.every((value) =>
    settings.multiplication.tables.includes(value),
  );
  /** Добавляет или убирает специальный приём умножения в настройках. */
  function toggleMultiplicationMethod(method: MultiplicationMethodId) {
    const selected = settings.multiplication.methods.includes(method);
    const methods = selected
      ? settings.multiplication.methods.filter((item) => item !== method)
      : [...settings.multiplication.methods, method];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, methods } });
  }

  /** Добавляет или убирает множитель из набора специальных примеров. */
  function toggleFixedMultiplier(multiplier: number) {
    const selected = settings.multiplication.multipliers.includes(multiplier);
    const multipliers = selected
      ? settings.multiplication.multipliers.filter((item) => item !== multiplier)
      : [...settings.multiplication.multipliers, multiplier];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, multipliers } });
  }

  /** Включает или выключает отдельную таблицу умножения. */
  function toggleMultiplicationTable(multiplier: number) {
    const selected = settings.multiplication.tables.includes(multiplier);
    const tables = selected
      ? settings.multiplication.tables.filter((item) => item !== multiplier)
      : [...settings.multiplication.tables, multiplier];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, tables } });
  }

  /** Выбирает все таблицы умножения либо снимает выбор со всех сразу. */
  function toggleAllMultiplicationTables() {
    const tables = allMultiplicationTablesSelected ? [] : [...multiplicationTableOptions];
    setDraftSettings({ ...settings, multiplication: { ...settings.multiplication, tables } });
  }

  return (
    <div className="multiplication-panels" data-testid="multiplication-practice">
      <section className="addition-panel" aria-labelledby="practice-methods-title">
        <div className="practice-section-heading">
          <div>
            <h2 id="practice-methods-title">Приёмы умножения</h2>
            <p className="addition-panel-hint">Выбранные приёмы и множители будут чередоваться</p>
          </div>
        </div>
        <h3 className="practice-group-label">Особые случаи</h3>
        <div className="addition-format-options multiplication-methods">
          {multiplicationMethodOptions.map((option) => (
            <label className="addition-format-option" key={option.id} data-testid={`practice-card-${option.id}`}>
              <input
                type="checkbox"
                checked={settings.multiplication.methods.includes(option.id)}
                onChange={() => toggleMultiplicationMethod(option.id)}
                data-testid={`practice-method-${option.id}`}
              />
              <span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="multiplication-fixed-heading">
          <h3 className="practice-group-label">Фиксированные множители</h3>
          <p className="practice-group-note">
            Выберите, на какие числа умножать.
            {!hideDigits && (
              <>
                {" "}
                Длину первого множителя задайте в{" "}
                <a
                  className="practice-settings-link"
                  href="#number-digit-settings"
                  onClick={navigateToSettingsCard}
                  data-testid="link-multiplication-number-settings"
                >
                  настройках разрядности
                </a>
                .
              </>
            )}
          </p>
        </div>
        <div className="addition-choice-row multiplication-options">
          {fixedMultiplierOptions.map((option) => {
            const selected = settings.multiplication.multipliers.includes(option.value);
            return (
              <button
                type="button"
                key={option.value}
                aria-pressed={selected}
                onClick={() => toggleFixedMultiplier(option.value)}
                data-testid={`practice-multiplier-${option.testId}`}
              >
                × {option.label}
              </button>
            );
          })}
        </div>
      </section>
      <section className="addition-panel" aria-labelledby="multiplication-table-title">
        <div className="multiplication-table-heading">
          <div>
            <h2 id="multiplication-table-title">Таблица умножения</h2>
          </div>
          <button
            className="multiplication-select-all"
            type="button"
            aria-pressed={allMultiplicationTablesSelected}
            aria-label={allMultiplicationTablesSelected ? "Снять выбор со всех таблиц" : "Выбрать все таблицы"}
            onClick={toggleAllMultiplicationTables}
            data-testid="practice-tables-all"
          >
            {allMultiplicationTablesSelected ? "Снять все" : "Выбрать все"}
          </button>
        </div>
        <p className="addition-panel-hint multiplication-table-note">
          Выберите, какие столбцы таблицы тренировать. Например, ×2 — это примеры от 2 × 2 до 9 × 2
        </p>
        <div className="addition-choice-row multiplication-options">
          {multiplicationTableOptions.map((multiplier) => {
            const selected = settings.multiplication.tables.includes(multiplier);
            return (
              <button
                type="button"
                key={multiplier}
                aria-pressed={selected}
                aria-label={`Таблица умножения на ${multiplier}`}
                onClick={() => toggleMultiplicationTable(multiplier)}
                data-testid={`practice-table-${multiplier}`}
              >
                × {multiplier}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
