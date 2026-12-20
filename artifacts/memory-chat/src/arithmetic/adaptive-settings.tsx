import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import {
  adaptiveRanges,
  adaptiveRangeLabel,
  type AdaptiveOptions,
  type AdaptiveRange,
} from "../lib/adaptive-practice";
import type { SettingsState } from "./settings";

export function AdaptiveSettings({
  settings,
  selectedAdaptive,
  highlightedSettingsId,
  hideDigits,
  hasMemoryModes,
  firstAdaptiveRange,
  canResetAdaptiveProgress,
  changeAdaptive,
}: {
  settings: SettingsState;
  selectedAdaptive: AdaptiveOptions;
  highlightedSettingsId: string | null;
  hideDigits: boolean;
  hasMemoryModes: boolean;
  firstAdaptiveRange?: AdaptiveRange;
  canResetAdaptiveProgress: boolean;
  changeAdaptive: (next: Partial<AdaptiveOptions>) => void;
}) {
  return (
    <section
      id="adaptive-difficulty-settings"
      className={`addition-panel adaptive-settings${highlightedSettingsId === "adaptive-difficulty-settings" ? " is-highlighted" : ""}`}
      data-enabled={selectedAdaptive.enabled}
      aria-label="Адаптивная сложность"
    >
      <div className="adaptive-settings-heading">
        <h2 id="adaptive-settings-title" tabIndex={-1}>
          Адаптивная сложность
        </h2>
        <button
          type="button"
          className={selectedAdaptive.enabled ? "switch on" : "switch"}
          role="switch"
          aria-label="Адаптивная сложность"
          aria-checked={selectedAdaptive.enabled}
          onClick={() => changeAdaptive({ enabled: !selectedAdaptive.enabled })}
        />
      </div>
      {selectedAdaptive.enabled && (
        <>
          {!hideDigits && (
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
                      <Select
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
                      </Select>
                    </div>
                  );
                })}
              </div>
              <p className="addition-panel-hint">
                {hasMemoryModes
                  ? "Границы задают длину первого множителя для фиксированных множителей."
                  : "Разрядность меняется в этих границах. Форматы и приёмы берутся из выбранных настроек."}
              </p>
              {firstAdaptiveRange && firstAdaptiveRange !== selectedAdaptive.start && (
                <p className="addition-panel-hint">
                  Первый доступный диапазон для выбранных форматов — {adaptiveRangeLabel(firstAdaptiveRange)}.
                </p>
              )}
            </>
          )}
          {hasMemoryModes && settings.multiplication.tables.length > 0 && (
            <p className="addition-panel-hint">
              Каждый пример таблицы учитывается отдельно. Для освоения решите его верно пять раз подряд
              самостоятельно. Сложные примеры будут встречаться чаще.
            </p>
          )}
          {hasMemoryModes && settings.multiplication.methods.length > 0 && (
            <p className="addition-panel-hint">
              Каждый особый приём тренируется отдельно на двузначных числах. Для освоения нужно 7 верных ответов из
              8.
            </p>
          )}
          <div className="addition-choice-row">
            <button
              type="button"
              className="adaptive-reset-button"
              disabled={!canResetAdaptiveProgress}
              onClick={() => changeAdaptive({ reset: selectedAdaptive.reset + 1 })}
            >
              Сбросить прогресс сложности
            </button>
          </div>
        </>
      )}
    </section>
  );
}
