import { type SettingsState } from "./settings";
import { AdditionPreviewEquation, PracticeFormatIcon, createStaticPreviewProblem } from "./preview";
import { useMemo } from "react";
import type { ProductOperation, ProductTask } from "../lib/arithmetic-generator";

export function ProductControls({
  settings,
  setDraftSettings,
  selectedTab,
  previewSettings,
  productPreviewTask,
  setProductPreviewTask,
}: {
  settings: SettingsState;
  setDraftSettings: (next: SettingsState) => void;
  selectedTab: ProductOperation;
  previewSettings: SettingsState | null;
  productPreviewTask: ProductTask;
  setProductPreviewTask: (task: ProductTask) => void;
}) {
  const previewProblem = useMemo(() => {
    if (!previewSettings) return null;
    if (previewSettings.productTasks[selectedTab] !== "mixed")
      return createStaticPreviewProblem(previewSettings, selectedTab);
    return createStaticPreviewProblem(
      {
        ...previewSettings,
        productTasks: { ...previewSettings.productTasks, [selectedTab]: productPreviewTask },
      },
      selectedTab,
    );
  }, [selectedTab, previewSettings, productPreviewTask]);

  const productOperation = selectedTab;
  const productTask = settings.productTasks[productOperation];
  const productChoices =
    productOperation === "division"
      ? ([
          ["result", "Частное"],
          ["missing-left", "Делимое"],
          ["missing-right", "Делитель"],
        ] as const)
      : ([
          ["result", "Произведение"],
          ["missing", "Пропущенный множитель"],
        ] as const);
  function updateProductTask(operation: ProductOperation, task: ProductTask) {
    setDraftSettings({ ...settings, productTasks: { ...settings.productTasks, [operation]: task } });
  }

  const productFormat = (
    <section className="addition-panel addition-format-panel" aria-labelledby="product-format-title">
      <h2 id="product-format-title">Формат примеров</h2>
      <div className="addition-format-options" role="radiogroup" aria-label="Тип примеров">
        <label className="addition-format-option">
          <input
            type="radio"
            name="product-format"
            checked={productTask === "mixed"}
            onChange={() => updateProductTask(productOperation, "mixed")}
          />
          <PracticeFormatIcon selected={productTask === "mixed"} />
          <span>
            <strong>Смешанные</strong>
            <small>
              {productOperation === "multiplication"
                ? "В одних примерах нужно найти произведение, в других — пропущенный множитель"
                : "Найдите частное или пропущенное число."}
            </small>
          </span>
        </label>
        <label className="addition-format-option">
          <input
            type="radio"
            name="product-format"
            checked={productTask !== "mixed"}
            onChange={() => updateProductTask(productOperation, "result")}
          />
          <PracticeFormatIcon selected={productTask !== "mixed"} />
          <span>
            <strong>Свои настройки</strong>
            <small>
              {productOperation === "multiplication"
                ? "Выберите, что искать в каждом примере"
                : "Выберите, что нужно найти."}
            </small>
          </span>
        </label>
      </div>
      {productTask !== "mixed" && (
        <div className="product-task-settings">
          <h3>Что найти</h3>
          <div className="addition-choice-row task-variant-tabs" role="group" aria-label="Что найти в примере">
            {productChoices.map(([task, label]) => (
              <button
                key={task}
                type="button"
                aria-pressed={productTask === task}
                onClick={() => updateProductTask(productOperation, task)}
                data-testid={`product-task-${task}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
  const operationPreview = previewProblem && (
    <aside className="addition-live-preview" aria-label="Образец задания">
      <div className="addition-preview-heading">
        <h2>Как выглядит задание</h2>
      </div>
      {productTask === "mixed" && (
        <div
          className="addition-preview-variants addition-choice-row task-variant-tabs"
          role="group"
          aria-label="Вариант образца"
        >
          {productChoices.map(([task, label]) => (
            <button
              type="button"
              key={task}
              aria-pressed={productPreviewTask === task}
              onClick={() => setProductPreviewTask(task)}
            >
              {productOperation === "multiplication" && task === "missing" ? "Множитель" : label}
            </button>
          ))}
        </div>
      )}
      <AdditionPreviewEquation
        key={JSON.stringify(previewProblem)}
        problem={previewProblem}
        task={
          previewProblem.missingAddendIndex === undefined
            ? productOperation === "division"
              ? "Найдите частное"
              : "Найдите произведение"
            : productOperation === "division"
              ? previewProblem.missingAddendIndex === 0
                ? "Найдите делимое"
                : "Найдите делитель"
              : "Найдите пропущенный множитель"
        }
      />
    </aside>
  );

  return (
    <>
      {productFormat}
      {operationPreview}
    </>
  );
}
