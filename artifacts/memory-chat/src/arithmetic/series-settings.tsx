import { Sheet, usePhone } from "../components/phone";
import { useState, useRef, useLayoutEffect } from "react";
import type { Operation } from "../lib/arithmetic-generator";
import {
  operationNames,
  operations,
  makeSeriesPlan,
  getSeriesProgress,
  observeChoiceIndicator,
  type SeriesLength,
  type SettingsState,
} from "./settings";

export function SeriesSettings({
  settings,
  selectedTab,
  started,
  isSeries,
  completedByOperation,
  seriesProgress,
  isDarkTheme,
  hasResults,
  finish,
  setSeriesLength,
  restartSeriesFromSettings,
}: {
  settings: SettingsState;
  selectedTab: Operation;
  started: boolean;
  isSeries: boolean;
  completedByOperation: Record<Operation, number>;
  seriesProgress: ReturnType<typeof getSeriesProgress>;
  isDarkTheme: boolean;
  hasResults: boolean;
  finish: () => void;
  setSeriesLength: (length: SeriesLength | null) => void;
  restartSeriesFromSettings: () => void;
}) {
  const [confirmSeriesRestart, setConfirmSeriesRestart] = useState(false);
  const seriesChoicesRef = useRef<HTMLDivElement>(null);
  const selectedSeriesLength = settings.seriesEnabled ? settings.seriesLengths[selectedTab] : null;
  useLayoutEffect(() => observeChoiceIndicator(seriesChoicesRef.current), [selectedSeriesLength, selectedTab]);

  const phone = usePhone();
  const draftPlan = makeSeriesPlan(settings);
  const savingEndsSeries =
    started && isSeries && draftPlan.length > 0 && !getSeriesProgress(draftPlan, completedByOperation);
  const keepsEarlierAnswers =
    started &&
    isSeries &&
    settings.seriesEnabled &&
    operations.some((op) => completedByOperation[op] > (settings.enabled[op] ? settings.seriesLengths[op] : 0));
  const confirmation = (
    <div className="session-restart-confirmation" id="series-restart-confirmation">
      <p className="addition-panel-hint" role="status">
        Прогресс текущей серии будет сброшен.
      </p>
      <div className="addition-choice-row">
        <button type="button" onClick={() => setConfirmSeriesRestart(false)}>
          Отменить перезапуск
        </button>
        <button
          type="button"
          onClick={restartSeriesFromSettings}
          data-testid="button-confirm-series-restart"
        >
          Подтвердить перезапуск
        </button>
      </div>
    </div>
  );
  return (
    <>
      <section
        className="session-series-settings addition-panel"
        aria-labelledby="session-series-title"
        data-testid="session-series-settings"
      >
        <div className="session-series-heading">
          <div>
            <h2 id="session-series-title">Серия</h2>
            <p>
              {selectedTab === "multiplication"
                ? "Сколько примеров на умножение будет в серии"
                : `${operationNames[selectedTab]} · длина серии для этой категории`}
            </p>
            <p className="session-series-hint arithmetic-setting-description">
              {started && isSeries && !settings.seriesEnabled
                ? "После сохранения тренировка без лимита начнётся с первого задания."
                : "Режим без лимита применяется ко всем категориям. В серии включённые категории идут по очереди."}
            </p>
          </div>
        </div>
        {settings.seriesEnabled && <p className="addition-panel-hint">Подсказки доступны только в режиме без лимита.</p>}
        {started && !isSeries && settings.seriesEnabled && hasResults && (
          <div className="session-series-resume">
            <p className="addition-panel-hint" role="status">
              После сохранения начнётся новая серия. Выполненные задания в неё не войдут.
            </p>
            <button type="button" className="adaptive-reset-button" onClick={finish}>
              Завершить тренировку и посмотреть результаты
            </button>
          </div>
        )}
        {(savingEndsSeries || keepsEarlierAnswers) && (
          <p role="status" className="addition-panel-hint">
            {savingEndsSeries
              ? "После сохранения серия завершится. Все выполненные задания останутся в результатах."
              : "В результатах останутся все выполненные задания, включая задания вне нового плана."}
          </p>
        )}
        <div
          ref={seriesChoicesRef}
          className="addition-choice-row session-series-options sliding-choice-row"
          role="group"
          aria-label="Количество примеров в серии"
        >
          {(
            [
              [null, "Без лимита"],
              [10, "10 примеров"],
              [20, "20 примеров"],
              [30, "30 примеров"],
            ] as const
          ).map(([length, label]) => (
            <button
              type="button"
              key={length ?? "unlimited"}
              aria-pressed={selectedSeriesLength === length}
              onClick={() => setSeriesLength(length)}
              data-testid={`session-length-${length ?? "unlimited"}`}
            >
              <span data-indicator-label>{label}</span>
            </button>
          ))}
        </div>
        {settings.seriesEnabled && (
          <div className="session-series-plan">
            <h3>Порядок категорий</h3>
            <ol className="session-launch-modes" aria-label="Включённые категории серии">
              {draftPlan.map(({ operation, length }) => (
                <li key={operation} data-testid={`series-category-${operation}`}>
                  <span>{operationNames[operation]}</span>
                  <span aria-hidden="true">·</span>
                  <strong>{length} примеров</strong>
                </li>
              ))}
            </ol>
            {phone && draftPlan.length > 1 && <p>Всего примеров — {draftPlan.reduce((sum, item) => sum + item.length, 0)}</p>}
            {started && seriesProgress && (
              <div className="session-series-resume">
                {isDarkTheme ? (
                  <div className="session-series-stage-copy">
                    <span>Текущий этап</span>
                    <strong>
                      {operationNames[seriesProgress.stage.operation]} · {seriesProgress.completed} из{" "}
                      {seriesProgress.stage.length} выполнено
                    </strong>
                  </div>
                ) : (
                  <p className="addition-panel-hint">
                    Текущий этап: {operationNames[seriesProgress.stage.operation]} · {seriesProgress.completed} из{" "}
                    {seriesProgress.stage.length} пройдено
                  </p>
                )}
                <div className="addition-choice-row">
                  <button
                    type="button"
                    onClick={() => setConfirmSeriesRestart((open) => !open)}
                    aria-expanded={confirmSeriesRestart}
                    aria-controls={confirmSeriesRestart ? "series-restart-confirmation" : undefined}
                    data-testid="button-restart-active-series"
                  >
                    Начать серию заново
                  </button>
                </div>
                {confirmSeriesRestart && (
                  phone ? <Sheet title="Начать серию заново?" close={() => setConfirmSeriesRestart(false)}>
                    {confirmation}
                  </Sheet> : confirmation
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
