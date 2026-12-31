import { DigitOptions } from "./digit-options";
import { PreviewContext } from "./preview-card";
import { ArrowRight, LayoutGrid } from "lucide-react";
import { usePhone } from "../components/phone";
import { TimerSettings } from "./timer-settings";
import { SeriesSettings } from "./series-settings";
import { AdaptiveSettings, type ResetProgress } from "./adaptive-settings";
import { MultiplicationSettingsPanel } from "./multiplication-settings";
import {
  type SeriesLength,
  type SettingsState,
  getSeriesProgress,
  operationNames,
  operationSymbols,
  operations,
  tabs,
  rangeOptions,
  normalizeSubtraction,
  subtractionLengths,
  additionPlaces,
  normalizeDigitModes,
  singleDigitOnly,
  formatRange,
} from "./settings";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { additionCarryPlaceOptions } from "../lib/arithmetic-generator";
import type {
  AdditionSettings,
  OperandLengths,
  OperandOperation,
  Operation,
  ProductTask,
  RangeKey,
} from "../lib/arithmetic-generator";
import { fixedFactorsUnavailable, adaptivePlan, levelTitle, readAdaptiveOptions, type AdaptiveOptions } from "../lib/adaptive-practice";
import { AdditionControls } from "./addition-settings";
import { SubtractionControls } from "./subtraction-settings";
import { ProductControls } from "./product-settings";
export function SettingsScreen({
  settings,
  setDraftSettings: commitDraft,
  selectedTab,
  setSelectedTab,
  productPreviewTask,
  setProductPreviewTask,
  started,
  isSeries,
  hasResults,
  completedByOperation,
  seriesProgress,
  resetProgress,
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
  hasResults: boolean;
  completedByOperation: Record<Operation, number>;
  seriesProgress: ReturnType<typeof getSeriesProgress>;
  resetProgress: ResetProgress;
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

  const [previewCollapsed, setPreviewCollapsed] = useState(true);
  function setDraftSettings(next: SettingsState) {
    const seriesEnabled = operations.some(op => next.enabled[op] && next.seriesLengths[op] != null);
    commitDraft(normalizeDigitModes({ ...next, seriesEnabled }));
  }

  const locked = !settings.enabled[selectedTab];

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

  const tabsRef = useRef<HTMLDivElement>(null);
  const settingsActionsRef = useRef<HTMLDivElement>(null);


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

  const currentRange = settings.ranges[selectedTab];
  const currentOperandLengths = selectedTab === "addition" ? null : settings.operandLengths[selectedTab];

  const enabledOperations = operations.filter((operation) => settings.enabled[operation]);
  const hasEnabledOperation = enabledOperations.length > 0;
  const isLastEnabledOperation = (operation: Operation) =>
    settings.enabled[operation] && enabledOperations.length === 1;
  const hasMemoryModes =
    selectedTab === "multiplication" &&
    Boolean(settings.multiplication.tables.length || settings.multiplication.methods.length);
  const hideDigits = hasMemoryModes && !settings.multiplication.multipliers.length;

  function setSeriesLength(length: SeriesLength | null) {
    setDraftSettings({
      ...settings,
      seriesLengths: { ...settings.seriesLengths, [selectedTab]: length },
    });
  }

  /** Переключает арифметическое действие, не позволяя выключить последнее активное. */
  function toggleOperation(operation: Operation) {
    if (isLastEnabledOperation(operation)) return;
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
      hideDigits={hideDigits}
      hasMemoryModes={hasMemoryModes}
      operation={selectedTab}
      startTitle={firstLevel && previewPlan?.key !== "multiplication:memory" ? levelTitle(firstLevel) : undefined}
      resetProgress={resetProgress}
      changeAdaptive={changeAdaptive}
    />
  );

  const rangeChoices = !selectedAdaptive.enabled && (
    <div
      className="addition-choice-row addition-range-options"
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
      className="addition-panel addition-digits-panel operation-numbers"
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
            disabled={mode === "different" && singleDigitOnly(settings, selectedTab)}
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
        <DigitOptions operation={selectedTab} lengths={currentOperandLengths.lengths}
          onChange={lengths => updateOperandLengths(selectedTab, { ...currentOperandLengths, lengths })} />
      )}
    </section>
  );

  const phone = usePhone();
  const [previewHost, setPreviewHost] = useState<HTMLDivElement | null>(null);
  return (
    <section
      className="settings-stage arithmetic-settings-layout arithmetic-settings-themed"
      id="panel-settings"
      data-testid="panel-settings"
    >
      <h1>Настройки тренировки</h1>
      <div className="tabs" ref={tabsRef} role="group" aria-label="Операции">
        {tabs.map(({ id, label }) => (
          <button key={id}
            type="button"
            aria-label={`Настройки: ${label}`}
            aria-pressed={selectedTab === id}
            aria-controls="operation-settings"
            className={`tab ${selectedTab === id ? "selected" : ""}`}
            onClick={() => {
              setSelectedTab(id);
              setProductPreviewTask("result");
            }}
            data-testid={`tab-${id}`}
          >
            <span className="phone-symbol" aria-hidden="true">{operationSymbols[id]}</span>
            <span className="phone-tab-title">{label}</span>
          </button>
        ))}
        <span
          className="tab-indicator"
          aria-hidden="true"
          style={{ width: tabIndicator.width, transform: `translateX(${tabIndicator.left}px)` }}
        />
      </div>
      <section
        id="operation-settings"
        className={selectedTab === "addition" ? "addition-workbench" : "addition-workbench operation-workbench"}
        aria-label={`Настройки: ${operationNames[selectedTab]}`}
        data-testid={`${selectedTab}-practice-settings`}
      >
        <PreviewContext.Provider value={{ previewHost, locked, collapsed: previewCollapsed, setCollapsed: setPreviewCollapsed }}>
          <div className="settings-side">
            <div className="preview-host" ref={setPreviewHost} />
            <section className="operation-list">
              <h2><LayoutGrid size={16} /> Действия в тренировке
                <small>{enabledOperations.length} из {tabs.length}</small>
              </h2>
              <div>
                {tabs.map(({ id, label }) => (
                  <button key={id} type="button" role="switch" aria-checked={settings.enabled[id]}
                    aria-label={`${label} в тренировке`} data-testid={`switch-${id}`}
                    disabled={isLastEnabledOperation(id)} onClick={() => toggleOperation(id)}
                    title={isLastEnabledOperation(id) ? "Оставьте хотя бы одну операцию" : undefined}>
                    <span aria-hidden="true">{operationSymbols[id]}</span>{label}
                    <i aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          </div>
          <div className="addition-workbench-controls" inert={locked} key={selectedTab}>
            {selectedTab === "addition" ? (
              <AdditionControls
                settings={settings}
                previewSettings={previewSettings}
                adaptiveSettings={adaptiveSettings}
                rangeChoices={rangeChoices}
                additionCarryPlaceNotice={additionCarryPlaceNotice}
                updateAdditionSettings={updateAdditionSettings}
              />
            ) : selectedTab === "subtraction" ? (
              <SubtractionControls
                settings={settings}
                setDraftSettings={setDraftSettings}
                previewSettings={previewSettings}
                adaptiveSettings={adaptiveSettings}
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
                  />
                )}
                {selectedTab === "multiplication" && fixedFactorsUnavailable(settings, selectedAdaptive) && (
                  <p className="addition-panel-hint" role="status">
                    Фиксированные множители недоступны в этих границах сложности. В тренировке останутся
                    {" "}{settings.multiplication.tables.length && settings.multiplication.methods.length
                      ? "таблица и особые случаи" : settings.multiplication.tables.length ? "только задания из таблицы" : "только особые случаи"}.
                  </p>
                )}
                {adaptiveSettings}
                {!hideDigits && rangeSettings}
              </>
            )}
            <div className="addition-panel session-conditions">
              {seriesSettings}
              {timerSettings}
            </div>
          </div>
        </PreviewContext.Provider>
      </section>
      <div
        className={`close-row settings-actions${started ? "" : " settings-actions-start"}`}
        ref={settingsActionsRef}
      >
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
            {hasDraft ? "Сохранить и начать" : "Начать тренировку"} <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
