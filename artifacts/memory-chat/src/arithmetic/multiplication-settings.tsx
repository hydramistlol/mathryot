import { X } from "lucide-react";
import { CheckMark } from "../components/check-mark";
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
}: {
  settings: SettingsState;
  setDraftSettings: (next: SettingsState) => void;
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
            <h2 id="practice-methods-title">
              Приёмы умножения <span>Можно включить несколько</span>
            </h2>
          </div>
        </div>
        <h3 className="practice-group-label">Особые случаи <small>{settings.multiplication.methods.length} из {multiplicationMethodOptions.length}</small></h3>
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
          <h3 className="practice-group-label">
            Фиксированные множители <small>{settings.multiplication.multipliers.length} из {fixedMultiplierOptions.length}</small>
          </h3>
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
                <X size={13} strokeWidth={3} aria-hidden="true" />
                <span><span className="sr-only">× </span>{option.label}</span>
                <CheckMark compact />
              </button>
            );
          })}
        </div>
      </section>
      <section className="addition-panel" aria-labelledby="multiplication-table-title">
        <div className="multiplication-table-heading">
          <div>
            <h2 id="multiplication-table-title">
              Таблица умножения <small>{settings.multiplication.tables.length} из {multiplicationTableOptions.length}</small>
            </h2>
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
                <X size={13} strokeWidth={3} aria-hidden="true" />
                <span><span className="sr-only">× </span>{multiplier}</span>
                <CheckMark compact />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
