import { type SettingsState, operationNames, operations } from "./settings";
import { mastery } from "../lib/multiplication-memory";
import { FixedDifficulty, TrainingProgress, type ChangeNotice } from "../components/training-progress";
import type { Operation, Problem } from "../lib/arithmetic-generator";
import { adaptivePlan, adaptiveRanges, adaptiveRangeLabel, newAdaptiveProgress } from "../lib/adaptive-practice";
import type { AdaptiveExercise, AdaptiveProfiles } from "../lib/adaptive-practice";
export function DifficultyDisplay({
  problem,
  savedSettings,
  isDarkTheme,
  activeAdaptivePlan,
  activeAdaptive,
  profiles,
  factProgress,
  changeNotice,
  slowAnswerKey,
  difficultyNotice,
}: {
  slowAnswerKey?: string;
  problem: Problem;
  savedSettings: SettingsState;
  isDarkTheme: boolean;
  activeAdaptivePlan: ReturnType<typeof adaptivePlan>;
  activeAdaptive: AdaptiveExercise | undefined;
  profiles: AdaptiveProfiles;
  factProgress: ReturnType<typeof mastery> | null;
  changeNotice: ChangeNotice | null;
  difficultyNotice: { operation: Operation; text: string } | null;
}) {
  const activeLevel =
    activeAdaptive && activeAdaptivePlan?.key === activeAdaptive.key
      ? activeAdaptivePlan.levels[activeAdaptive.base]
      : undefined;
  const showDifficulty =
    isDarkTheme && operations.some((op) => savedSettings.enabled[op] && savedSettings.adaptive[op].enabled);
  const activeOptions = savedSettings.adaptive[problem.operation];
  const activeRanges = adaptiveRanges.slice(
    adaptiveRanges.indexOf(activeOptions.start),
    adaptiveRanges.indexOf(activeOptions.ceiling) + 1,
  );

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
          <FixedDifficulty
            key={problem.operation}
            problem={problem}
            operation={operationNames[problem.operation]}
          />
        ))}
      {!isDarkTheme && activeLevel && (
        <div className="adaptive-practice-meter" data-testid="adaptive-practice-meter">
          <div className="adaptive-meter-heading">
            <strong>
              Сложность · {adaptiveRangeLabel(activeLevel.range)}
              {activeLevel.label && ` · ${activeLevel.label}`}
            </strong>
            <span role="status">
              {difficultyNotice?.operation === problem.operation ? difficultyNotice.text : ""}
            </span>
          </div>
          <div
            className="adaptive-meter-track"
            role="meter"
            aria-label="Текущая сложность"
            aria-valuemin={1}
            aria-valuemax={activeRanges.length}
            aria-valuenow={activeRanges.indexOf(activeLevel.range) + 1}
            aria-valuetext={adaptiveRangeLabel(activeLevel.range)}
          >
            <span
              style={{
                width: `${(100 * (activeRanges.indexOf(activeLevel.range) + 1)) / activeRanges.length}%`,
              }}
            />
          </div>
          <div className="adaptive-meter-ranges" aria-hidden="true">
            {activeRanges.map((range) => (
              <span key={range} data-active={range === activeLevel.range}>
                {adaptiveRangeLabel(range)}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
