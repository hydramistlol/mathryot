import { type SettingsState, operationNames, operations } from "./settings";
import { mastery } from "../lib/multiplication-memory";
import { FixedDifficulty, TrainingProgress, type ChangeNotice } from "../components/training-progress";
import type { Problem } from "../lib/arithmetic-generator";
import { adaptivePlan, newAdaptiveProgress } from "../lib/adaptive-practice";
import type { AdaptiveExercise, AdaptiveProfiles } from "../lib/adaptive-practice";
export function DifficultyDisplay({
  problem,
  savedSettings,
  activeAdaptivePlan,
  activeAdaptive,
  profiles,
  factProgress,
  changeNotice,
  slowAnswerKey,
}: {
  slowAnswerKey?: string;
  problem: Problem;
  savedSettings: SettingsState;
  activeAdaptivePlan: ReturnType<typeof adaptivePlan>;
  activeAdaptive: AdaptiveExercise | undefined;
  profiles: AdaptiveProfiles;
  factProgress: ReturnType<typeof mastery> | null;
  changeNotice: ChangeNotice | null;
}) {
  const activeLevel =
    activeAdaptive && activeAdaptivePlan?.key === activeAdaptive.key
      ? activeAdaptivePlan.levels[activeAdaptive.base]
      : undefined;
  const showDifficulty = operations.some((op) => savedSettings.enabled[op] && savedSettings.adaptive[op].enabled);
  return (
    <>
      {showDifficulty &&
        (factProgress ? (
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
            operation={operationNames[problem.operation]}
            slow={slowAnswerKey === activeAdaptivePlan.key}
            notice={changeNotice}
          />
        ) : (
          <FixedDifficulty key={problem.operation} problem={problem} operation={operationNames[problem.operation]} />
        ))}
    </>
  );
}
