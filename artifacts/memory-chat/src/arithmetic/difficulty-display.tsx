import "../components/settings-info.css";
import { type SettingsState, operationNames, operations } from "./settings";
import { Info, CircleCheck, Layers, RotateCcw, Sparkles } from "lucide-react";
import { Sheet } from "../components/phone";
import type { mastery } from "../lib/multiplication-memory";
import {
  FixedDifficulty,
  TrainingProgress,
  type ChangeNotice,
} from "../components/training-progress";
import type { Problem } from "../lib/arithmetic-generator";
import { adaptivePlan, newAdaptiveProgress } from "../lib/adaptive-practice";
import type {
  AdaptiveExercise,
  AdaptiveProfiles,
} from "../lib/adaptive-practice";
const tableStatuses = [
  {
    key: "mastered",
    label: "Освоено",
    icon: CircleCheck,
    detail:
      "Пять правильных ответов подряд на один пример. Верный ответ с подсказкой и ответ после автопаузы не меняют прогресс.",
  },
  {
    key: "learning",
    label: "На закреплении",
    icon: Layers,
    detail: "Остальные начатые примеры.",
  },
  {
    key: "weak",
    label: "Повторить",
    icon: RotateCcw,
    detail:
      "Последний ответ неверный или верных меньше половины. Такие примеры появятся снова.",
  },
  {
    key: "new",
    label: "Новых",
    icon: Sparkles,
    detail: "Те, для которых ещё нет учтённых ответов.",
  },
] as const;

export function DifficultyDisplay({
  problem,
  savedSettings,
  activeAdaptivePlan,
  activeAdaptive,
  profiles,
  factProgress,
  tableInfoOpen,
  setTableInfoOpen,
  changeNotice,
  slowAnswerKey,
}: {
  slowAnswerKey?: string;
  problem: Problem;
  savedSettings: SettingsState;
  activeAdaptivePlan: ReturnType<typeof adaptivePlan>;
  activeAdaptive: AdaptiveExercise | undefined;
  profiles: AdaptiveProfiles;
  tableInfoOpen: boolean;
  setTableInfoOpen: (open: boolean) => void;
  factProgress: ReturnType<typeof mastery> | null;
  changeNotice: ChangeNotice | null;
}) {
  const activeLevel =
    activeAdaptive && activeAdaptivePlan?.key === activeAdaptive.key
      ? activeAdaptivePlan.levels[activeAdaptive.base]
      : undefined;
  const showDifficulty = operations.some(
    (op) => savedSettings.enabled[op] && savedSettings.adaptive[op].enabled,
  );
  const fixed = problem.poolKey?.startsWith("multiplication:fixed:");
  const { tables, methods } = savedSettings.multiplication;
  if (!factProgress && !showDifficulty && !(fixed && (tables.length || methods.length))) return null;
  const title = fixed ? "Фиксированный множитель" : operationNames[problem.operation];
  if (factProgress?.counts && factProgress.total) {
    const { counts, percent } = factProgress;
    return (
      <section
        className="training-progress table-progress"
        aria-label="Таблица умножения"
      >
        <div className="table-progress-title">
          {factProgress.title}
          <button
            type="button"
            className="settings-info-trigger"
            aria-label="Как считается прогресс"
            aria-haspopup="dialog"
            aria-expanded={tableInfoOpen}
            onClick={() => setTableInfoOpen(true)}
          >
            <Info size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="table-progress-value">
          <strong>
            Прогресс обучения
          </strong>
          <span>{percent}%</span>
        </div>
        <progress
          value={percent}
          max={100}
          aria-label="Прогресс обучения"
        />
        <dl>
          {tableStatuses.map(({ key, label }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{counts[key]}</dd>
            </div>
          ))}
        </dl>
        {tableInfoOpen && (
          <Sheet
            title="Как считается прогресс"
            className="table-info"
            dismissible
            close={() => setTableInfoOpen(false)}
          >
            <div className="table-guide">
              <div className="table-guide-summary">
                <strong>Прогресс обучения</strong>
                Каждый верный ответ приближает к цели. Для каждого примера считаем до пяти верных ответов подряд. Ошибка обнуляет серию только для этого примера.
                <div>
                  Например, <b>3 × 7</b> и <b>7 × 3</b> считаются отдельно.
                </div>
              </div>
              <ul>
                {tableStatuses.map(({ key, label, icon: Icon, detail }) => (
                  <li key={key}>
                    <Icon size={18} aria-hidden="true" />
                    <div>
                      <strong>{key === "new" ? "Новые" : label}</strong>
                      {detail}
                    </div>
                  </li>
                ))}
              </ul>
              <footer>
                Прогресс сохраняется между тренировками в этом браузере.
              </footer>
            </div>
          </Sheet>
        )}
      </section>
    );
  }
  return factProgress ? (
    <section className="training-progress" aria-label="Адаптивная сложность">
      <div className="training-progress-head">
        <div>
          <div>{factProgress.title}</div>
          <strong>{factProgress.value}</strong>
        </div>
      </div>
      <div className="training-progress-body">{factProgress.detail}</div>
    </section>
  ) : activeAdaptivePlan?.levels.length ? (
    <TrainingProgress
      key={problem.operation}
      plan={activeAdaptivePlan}
      exercise={activeLevel ? activeAdaptive : undefined}
      progress={profiles[activeAdaptivePlan.key] ?? newAdaptiveProgress()}
      operation={title}
      compactTitle={fixed ? title : "Сложность"}
      slow={slowAnswerKey === activeAdaptivePlan.key}
      notice={changeNotice}
    />
  ) : (
    <FixedDifficulty
      key={problem.operation}
      problem={problem}
      operation={title}
    />
  );
}
