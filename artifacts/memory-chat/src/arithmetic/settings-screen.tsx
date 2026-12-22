import { operationSymbols } from "./settings";
import { usePhone } from "../components/phone";
import { TimerSettings } from "./timer-settings";
import { SeriesSettings } from "./series-settings";
import { AdaptiveSettings } from "./adaptive-settings";
import { MultiplicationSettingsPanel } from "./multiplication-settings";
import {
  type SeriesLength,
  type SettingsState,
  getSeriesProgress,
  operationNames,
  operations,
  tabs,
  rangeOptions,
  normalizeSubtraction,
  subtractionLengths,
  additionPlaces,
  needsSecondLength,
  formatRange,
  observeChoiceIndicator,
} from "./settings";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { additionCarryPlaceOptions } from "../lib/arithmetic-generator";
import type {
  AdditionSettings,
  OperandLengths,
  OperandOperation,
  Operation,
  ProductTask,
  RangeKey,
} from "../lib/arithmetic-generator";
import { fixedFactorsUnavailable, adaptivePlan, readAdaptiveOptions, type AdaptiveOptions } from "../lib/adaptive-practice";
import { AdditionControls } from "./addition-settings";
import { SubtractionControls } from "./subtraction-settings";
import { ProductControls } from "./product-settings";
export function SettingsScreen({
  settings,
  setDraftSettings,
  selectedTab,
  setSelectedTab,
  productPreviewTask,
  setProductPreviewTask,
  started,
  isSeries,
  isDarkTheme,
  hasResults,
  completedByOperation,
  seriesProgress,
  canResetAdaptiveProgress,
  settingsSaveError,
  hasDraft,
  unavailableAdaptiveOperation,
  closeSettings,
  endSeries,
  restartSeriesFromSettings,
  startFromSettings,
  saveSettings,
}: {
  settings: SettingsState;
  setDraftSettings: (next: SettingsState) => void;
  selectedTab: Operation;
  setSelectedTab: (tab: Operation) => void;
  productPreviewTask: ProductTask;
  setProductPreviewTask: (task: ProductTask) => void;
  started: boolean;
  isSeries: boolean;
  isDarkTheme: boolean;
  hasResults: boolean;
  completedByOperation: Record<Operation, number>;
  seriesProgress: ReturnType<typeof getSeriesProgress>;
  canResetAdaptiveProgress: boolean;
  settingsSaveError: boolean;
  hasDraft: boolean;
  unavailableAdaptiveOperation: Operation | undefined;
  closeSettings: (resume?: boolean, keepOpen?: boolean) => void;
  endSeries: () => void;
  restartSeriesFromSettings: () => void;
  startFromSettings: () => void;
  saveSettings: () => void;
}) {
  const [additionCarryPlaceNotice, setAdditionCarryPlaceNotice] = useState("");

  const usesOperationWorkbench = selectedTab !== "addition";

  const selectedAdaptive = settings.adaptive[selectedTab];
  const previewPlan = useMemo(
    () => adaptivePlan(settings, selectedTab, selectedAdaptive),
    [settings, selectedTab, selectedAdaptive],
  );
  const firstLevel = previewPlan?.levels[0];
  const previewSettings = useMemo(() => {
    if (!previewPlan) return settings;
    if (!firstLevel) return null;
    const level = firstLevel.settings;
    return {
      ...settings,
      ranges: level.ranges,
      adaptiveDigits: level.adaptiveDigits,
      multiplication: level.multiplication,
      operandLengths: { ...settings.operandLengths, ...level.operandLengths },
      addition: { ...settings.addition, digitLengths: level.addition.digitLengths },
    };
  }, [settings, firstLevel, previewPlan]);

  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });
  const [highlightedSettingsId, setHighlightedSettingsId] = useState<string | null>(null);

  const tabsRef = useRef<HTMLDivElement>(null);
  const settingsActionsRef = useRef<HTMLDivElement>(null);

  const settingsHighlightTimerRef = useRef<number | undefined>(undefined);
  const settingsScrollObserverRef = useRef<IntersectionObserver | null>(null);

  // Выравнивает индикатор активной вкладки после изменения ширины вкладок или окна.
  useLayoutEffect(() => {
    const tabsElement = tabsRef.current;
    if (!tabsElement) return;

    const updateIndicator = () => {
      const selectedButton = tabsElement.querySelector<HTMLButtonElement>(".tab.selected");
      if (!selectedButton) return;
      setTabIndicator({ left: selectedButton.offsetLeft, width: selectedButton.offsetWidth });
    };

    updateIndicator();
    const observer = new ResizeObserver(updateIndicator);
    observer.observe(tabsElement);
    const selectedButton = tabsElement.querySelector<HTMLButtonElement>(".tab.selected");
    if (selectedButton) observer.observe(selectedButton);
    window.addEventListener("resize", updateIndicator);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateIndicator);
    };
  }, [selectedTab]);

  // Удаляет отложенные таймеры при размонтировании, чтобы не обновлять закрытый экран.
  useEffect(
    () => () => {
      if (settingsHighlightTimerRef.current !== undefined) window.clearTimeout(settingsHighlightTimerRef.current);
      settingsScrollObserverRef.current?.disconnect();
    },
    [],
  );

  const currentRange = settings.ranges[selectedTab];
  const currentOperandLengths = selectedTab === "addition" ? null : settings.operandLengths[selectedTab];

  const enabledOperationCount = operations.filter((operation) => settings.enabled[operation]).length;
  const hasEnabledOperation = enabledOperationCount > 0;
  const isLastEnabledOperation = (operation: Operation) =>
    settings.enabled[operation] && enabledOperationCount === 1;
  const hasMemoryModes =
    selectedTab === "multiplication" &&
    Boolean(settings.multiplication.tables.length || settings.multiplication.methods.length);
  const hideDigits = hasMemoryModes && !settings.multiplication.multipliers.length;
  const multiplicationRangeHint =
    settings.multiplication.multipliers.length > 0 ||
    settings.multiplication.methods.length > 0 ||
    settings.multiplication.tables.length > 0
      ? "Эта настройка задаёт длину первого множителя только в примерах с фиксированным множителем"
      : "Диапазон обоих чисел";

  function setSeriesLength(length: SeriesLength | null) {
    setDraftSettings({
      ...settings,
      seriesEnabled: length !== null,
      seriesLengths:
        length === null ? settings.seriesLengths : { ...settings.seriesLengths, [selectedTab]: length },
    });
  }

  /** Переключает арифметическое действие, не позволяя выключить последнее активное. */
  function toggleOperation(operation: Operation) {
    const enabledCount = operations.filter((item) => settings.enabled[item]).length;
    if (settings.enabled[operation] && enabledCount === 1) return;
    const enabled = { ...settings.enabled, [operation]: !settings.enabled[operation] };
    setDraftSettings({ ...settings, enabled });
  }

  /** Keeps a targeted carry only while the selected number lengths can still produce it. */
  function reconcileAdditionCarryPlace(addition: AdditionSettings, draft: SettingsState) {
    if (addition.mode === "mixed" || addition.carry !== "yes" || addition.carryPlace === "any") {
      setAdditionCarryPlaceNotice("");
      return addition;
    }
    if (additionPlaces(draft, addition).includes(addition.carryPlace)) {
      setAdditionCarryPlaceNotice("");
      return addition;
    }
    const label = additionCarryPlaceOptions.find((option) => option.value === addition.carryPlace)?.label;
    setAdditionCarryPlaceNotice(
      `С новыми настройками выбранный разряд переноса (${label?.toLowerCase()}) недоступен. Теперь перенос возможен из любого доступного разряда.`,
    );
    return { ...addition, carryPlace: "any" as const };
  }

  /** Объединяет новые параметры сложения с текущим черновиком. */
  function updateAdditionSettings(addition: Partial<AdditionSettings>) {
    const nextAddition = reconcileAdditionCarryPlace(
      { ...settings.addition, ...addition },
      settings,
    );
    setDraftSettings({ ...settings, addition: nextAddition });
  }

  /** Добавляет или убирает допустимую разрядность, сохраняя минимум две для смешанного примера. */

  function clearSettingsHighlight() {
    settingsScrollObserverRef.current?.disconnect();
    settingsScrollObserverRef.current = null;
    window.clearTimeout(settingsHighlightTimerRef.current);
    settingsHighlightTimerRef.current = undefined;
    setHighlightedSettingsId(null);
  }

  function navigateToSettingsCard(event: ReactMouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const card = document.getElementById(event.currentTarget.hash.slice(1));
    const heading = card?.querySelector("h2");
    if (!card || !heading) return;

    event.preventDefault();
    clearSettingsHighlight();

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || entry.intersectionRatio < 1) return;
        observer.disconnect();
        settingsScrollObserverRef.current = null;
        heading.focus({ preventScroll: true });
        setHighlightedSettingsId(card.id);
        settingsHighlightTimerRef.current = window.setTimeout(() => {
          setHighlightedSettingsId(null);
          settingsHighlightTimerRef.current = undefined;
        }, 1200);
      },
      { threshold: 1 },
    );

    settingsScrollObserverRef.current = observer;
    observer.observe(heading);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  }

  function updateOperandLengths(operation: OperandOperation, choice: OperandLengths) {
    setDraftSettings({
      ...settings,
      operandLengths: { ...settings.operandLengths, [operation]: choice },
      subtraction:
        operation === "subtraction"
          ? normalizeSubtraction(settings.subtraction, formatRange(settings, "subtraction"), subtractionLengths(choice, settings.adaptive.subtraction))
          : settings.subtraction,
    });
  }

  function selectRange(range: RangeKey) {
    const nextAddition =
      selectedTab === "addition" ? reconcileAdditionCarryPlace(settings.addition, { ...settings, ranges: { ...settings.ranges, addition: range } }) : settings.addition;
    setDraftSettings({
      ...settings,
      ranges: { ...settings.ranges, [selectedTab]: range },
      addition: nextAddition,
      subtraction:
        selectedTab === "subtraction"
          ? normalizeSubtraction(settings.subtraction, range, settings.operandLengths.subtraction)
          : settings.subtraction,
    });
  }

  function changeAdaptive(update: Partial<AdaptiveOptions>) {
    const next = {
      ...settings,
      adaptive: { ...settings.adaptive, [selectedTab]: readAdaptiveOptions({ ...selectedAdaptive, ...update }) },
    };
    if (selectedTab === "addition") {
      next.addition = reconcileAdditionCarryPlace(next.addition, next);
    } else if (selectedTab === "subtraction") {
      next.subtraction = normalizeSubtraction(
        next.subtraction,
        formatRange(next, "subtraction"),
        subtractionLengths(next.operandLengths.subtraction, next.adaptive.subtraction),
      );
    }
    setDraftSettings(next);
  }

  const timerSettings = (
    <TimerSettings
      key={selectedTab}
      settings={settings}
      selectedTab={selectedTab}
      settingsActionsRef={settingsActionsRef}
      setDraftSettings={setDraftSettings}
    />
  );
  const seriesSettings = (
    <SeriesSettings
      settings={settings}
      selectedTab={selectedTab}
      started={started}
      isSeries={isSeries}
      completedByOperation={completedByOperation}
      seriesProgress={seriesProgress}
      isDarkTheme={isDarkTheme}
      hasResults={hasResults}
      finish={() => {
        closeSettings(false);
        endSeries();
      }}
      setSeriesLength={setSeriesLength}
      restartSeriesFromSettings={restartSeriesFromSettings}
    />
  );
  const adaptiveSettings = (
    <AdaptiveSettings
      settings={settings}
      selectedAdaptive={selectedAdaptive}
      highlightedSettingsId={highlightedSettingsId}
      hideDigits={hideDigits}
      hasMemoryModes={hasMemoryModes}
      firstAdaptiveRange={firstLevel?.range}
      canResetAdaptiveProgress={canResetAdaptiveProgress}
      changeAdaptive={changeAdaptive}
    />
  );

  const adaptiveRangeHint = (
    <p className="addition-panel-hint">
      Задайте диапазон в{" "}
      <a className="practice-settings-link" href="#adaptive-difficulty-settings" onClick={navigateToSettingsCard}>
        настройках адаптивной сложности
      </a>
      .
    </p>
  );
  const rangeChoicesRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(
    () => observeChoiceIndicator(rangeChoicesRef.current),
    [
      currentRange,
      currentOperandLengths?.mode,
      selectedAdaptive.enabled,
      selectedTab,
      settings.addition.digitLengthMode,
    ],
  );

  const rangeChoices = selectedAdaptive.enabled ? (
    adaptiveRangeHint
  ) : (
    <div
      ref={rangeChoicesRef}
      className="addition-choice-row addition-range-options sliding-choice-row"
      role="group"
      aria-label="Диапазон чисел"
    >
      {rangeOptions.map(({ id, display }) => (
        <button
          key={id}
          type="button"
          aria-pressed={currentRange === id}
          onClick={() => selectRange(id)}
          data-testid={`option-range-${id}`}
        >
          {display}
        </button>
      ))}
    </div>
  );

  const rangeSettings = selectedTab !== "addition" && currentOperandLengths && (
    <section
      id={selectedTab === "multiplication" ? "number-digit-settings" : undefined}
      className={`addition-panel addition-digits-panel operation-numbers${highlightedSettingsId === "number-digit-settings" ? " is-highlighted" : ""}`}
      aria-labelledby="operation-numbers-title"
    >
      <h2 id="operation-numbers-title" tabIndex={selectedTab === "multiplication" ? -1 : undefined}>
        Разрядность чисел
      </h2>
      <div className="addition-choice-row addition-choice-length" role="group" aria-label="Длина чисел в примере">
        {(
          [
            ["same", "Одинаковая длина"],
            ["different", "Разная длина"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={currentOperandLengths.mode === mode}
            onClick={() => updateOperandLengths(selectedTab, { ...currentOperandLengths, mode })}
            data-testid={`${selectedTab}-digit-length-${mode}`}
          >
            {label}
          </button>
        ))}
      </div>
      {currentOperandLengths.mode === "same" ? (
        rangeChoices
      ) : (
        <>
          <div className="addition-number-tiles" role="group" aria-label="Допустимые разрядности">
            {rangeOptions.slice(0, 4).map(({ display }, index) => {
              const length = index + 1;
              const selected = currentOperandLengths.lengths.includes(length);
              return (
                <button
                  key={length}
                  type="button"
                  aria-pressed={selected}
                  disabled={selected && currentOperandLengths.lengths.length <= 2}
                  onClick={() =>
                    updateOperandLengths(selectedTab, {
                      ...currentOperandLengths,
                      lengths: selected
                        ? currentOperandLengths.lengths.filter((item) => item !== length)
                        : [...currentOperandLengths.lengths, length].sort((a, b) => a - b),
                    })
                  }
                  data-testid={`${selectedTab}-digit-length-${length}`}
                  aria-label={`${length} ${length === 1 ? "разряд" : "разряда"}`}
                >
                  <strong>{length}</strong>
                  <small>{display}</small>
                </button>
              );
            })}
          </div>
          <p className="addition-panel-hint">Выберите минимум две разрядности.</p>
        </>
      )}
      {selectedTab === "multiplication" && <p className="addition-panel-hint">{multiplicationRangeHint}</p>}
      {selectedTab === "division" && <p className="addition-panel-hint">Деление без остатка.</p>}
    </section>
  );

  const phone = usePhone();
  return (
    <section
      className="settings-stage arithmetic-settings-layout arithmetic-settings-themed"
      id="panel-settings"
      data-testid="panel-settings"
    >
      <div className="tabs" ref={tabsRef} role="tablist" aria-label="Операции">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab" aria-label={tab.label}
            aria-selected={selectedTab === tab.id}
            className={`tab ${selectedTab === tab.id ? "selected" : ""}`}
            onClick={() => {
              clearSettingsHighlight();
              setSelectedTab(tab.id);
              setProductPreviewTask("result");
            }}
            data-testid={`tab-${tab.id}`}
          >
            <span className="phone-symbol" aria-hidden="true">{operationSymbols[tab.id]}</span>
            <span className="phone-tab-title">{tab.label}</span>
          </button>
        ))}
        <span
          className="tab-indicator"
          aria-hidden="true"
          style={{ width: tabIndicator.width, transform: `translateX(${tabIndicator.left}px)` }}
        />
      </div>
      <div className="setting-row addition-enable-row">
        <span>
          {operationNames[selectedTab]} {settings.enabled[selectedTab] ? "включено" : "выключено"}
        </span>
        <button
          type="button"
          className={`switch ${settings.enabled[selectedTab] ? "on" : ""}`}
          role="switch"
          aria-checked={settings.enabled[selectedTab]}
          aria-label={`${settings.enabled[selectedTab] ? "Выключить" : "Включить"} режим: ${operationNames[selectedTab]}`}
          disabled={isLastEnabledOperation(selectedTab)}
          data-testid={`switch-${selectedTab}`}
          onClick={() => toggleOperation(selectedTab)}
        />
      </div>
      {selectedTab === "addition" && (
        <section
          className="addition-workbench"
          aria-label="Настройки сложения"
          data-testid="addition-practice-settings"
        >
          <div className="addition-workbench-controls">
            <AdditionControls
              settings={settings}
              previewSettings={previewSettings}
              rangeChoices={rangeChoices}
              additionCarryPlaceNotice={additionCarryPlaceNotice}
              updateAdditionSettings={updateAdditionSettings}
            />
            {timerSettings}
            {seriesSettings}
            {adaptiveSettings}
          </div>
        </section>
      )}
      {usesOperationWorkbench ? (
        <section
          className="addition-workbench operation-workbench"
          aria-label={`Настройки: ${operationNames[selectedTab]}`}
        >
          <div className="addition-workbench-controls">
            {selectedTab === "subtraction" ? (
              <SubtractionControls
                settings={settings}
                setDraftSettings={setDraftSettings}
                previewSettings={previewSettings}
                rangeSettings={rangeSettings}
              />
            ) : (
              <>
                <ProductControls
                  settings={settings}
                  setDraftSettings={setDraftSettings}
                  selectedTab={selectedTab}
                  previewSettings={previewSettings}
                  productPreviewTask={productPreviewTask}
                  setProductPreviewTask={setProductPreviewTask}
                />
                {selectedTab === "multiplication" && (
                  <MultiplicationSettingsPanel
                    settings={settings}
                    setDraftSettings={setDraftSettings}
                    hideDigits={hideDigits}
                    navigateToSettingsCard={navigateToSettingsCard}
                  />
                )}
                {selectedTab === "multiplication" && fixedFactorsUnavailable(settings, selectedAdaptive) && (
                  <p className="addition-panel-hint" role="status">
                    Фиксированные множители недоступны в этих границах сложности. В тренировке останутся
                    {" "}{settings.multiplication.tables.length && settings.multiplication.methods.length
                      ? "таблица и особые случаи" : settings.multiplication.tables.length ? "только задания из таблицы" : "только особые случаи"}.
                  </p>
                )}
                {!hideDigits && rangeSettings}
              </>
            )}
            {timerSettings}
            {seriesSettings}
            {adaptiveSettings}
          </div>
        </section>
      ) : null}
      <div
        className={`close-row settings-actions${started ? "" : " settings-actions-start"}`}
        ref={settingsActionsRef}
      >
        {unavailableAdaptiveOperation && (
          <span className="settings-save-error" role="alert">
            {operationNames[unavailableAdaptiveOperation]}.{" "}
            {needsSecondLength(settings, unavailableAdaptiveOperation)
              ? "Для примеров разной длины выберите минимум две разрядности в пределах верхней границы сложности."
              : "Для выбранных форматов нет примеров в границах сложности."}
          </span>
        )}
        {settingsSaveError && (
          <span className="settings-save-error" role="alert">
            Не удалось сохранить настройки. Попробуйте ещё раз.
          </span>
        )}
        {(started || hasDraft) && <button
          type="button"
          className="settings-cancel-button"
          onClick={() => closeSettings(true, !started)}
          data-testid="button-cancel-settings"
        >
          {started || phone ? "Отмена" : "Отменить изменения"}
        </button>}
        {started ? (
          <button
            type="button"
            className="primary-button close-button arithmetic-primary-action"
            onClick={saveSettings}
            disabled={Boolean(unavailableAdaptiveOperation)}
            data-testid="button-save-settings"
          >
            Сохранить и применить
          </button>
        ) : (
          <button
            type="button"
            className="primary-button close-button settings-start-button arithmetic-primary-action"
            onClick={startFromSettings}
            disabled={!hasEnabledOperation || Boolean(unavailableAdaptiveOperation)}
            data-testid="button-start"
          >
            {hasDraft ? "Сохранить и начать" : "Начать тренировку"}
          </button>
        )}
      </div>
    </section>
  );
}
