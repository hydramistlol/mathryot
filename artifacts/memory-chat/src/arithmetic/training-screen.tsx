import type { ReactNode } from "react";
import { operationSymbols, operationNames, type getSeriesProgress } from "./settings";
import "../practice-session.css";

export default function TrainingScreen({
  isSeries,
  isDarkTheme,
  seriesProgress,
  questionNumber,
  children,
}: {
  isSeries: boolean;
  isDarkTheme: boolean;
  seriesProgress: ReturnType<typeof getSeriesProgress>;
  questionNumber: number;
  children: ReactNode;
}) {
  return (
    <section
      className="active-practice-page quiet-practice"
      data-testid="panel-exercise"
      aria-label="Решение примеров"
    >
      <div className="quiet-shell">
        <div className={`quiet-heading${isSeries ? " quiet-heading-series" : ""}`}>
          <div>
            <h1>Тренировка</h1>
          </div>
          {isDarkTheme ? (
            seriesProgress ? (
              <div className="quiet-series-progress" aria-label="Ход серии">
                <div className="quiet-series-current">
                  <span className="quiet-series-category" key={seriesProgress.stage.operation}>
                    <span className="quiet-series-icon" aria-hidden="true">
                      {operationSymbols[seriesProgress.stage.operation]}
                    </span>
                    {operationNames[seriesProgress.stage.operation]}
                  </span>
                  <span>
                    {seriesProgress.completed + 1} из {seriesProgress.stage.length}
                  </span>
                </div>
                {seriesProgress.next && (
                  <div className="quiet-series-next">
                    <span className="quiet-series-category" key={seriesProgress.next.operation}>
                      <span className="quiet-series-icon" aria-hidden="true">
                        {operationSymbols[seriesProgress.next.operation]}
                      </span>
                      Далее: {operationNames[seriesProgress.next.operation].toLowerCase()}
                    </span>
                    <span>· {seriesProgress.next.length} примеров</span>
                  </div>
                )}
              </div>
            ) : (
              <span className="quiet-task">Задание {questionNumber}</span>
            )
          ) : seriesProgress ? (
            <div className="quiet-series-progress" aria-label="Ход серии">
              <div className="quiet-series-stage">
                <span className="quiet-series-symbol" aria-hidden="true">
                  {operationSymbols[seriesProgress.stage.operation]}
                </span>
                <div className="quiet-series-stage-main">
                  <span className="quiet-series-stage-name">{operationNames[seriesProgress.stage.operation]}</span>
                  <progress
                    aria-label="Пройдено в текущей категории"
                    value={seriesProgress.completed}
                    max={seriesProgress.stage.length}
                  />
                </div>
                <strong className="quiet-series-count">
                  {String(seriesProgress.completed + 1).padStart(2, "0")}
                  <small> / {seriesProgress.stage.length}</small>
                </strong>
              </div>
              {seriesProgress.next && (
                <div className="quiet-series-stage quiet-series-stage-next">
                  <span className="quiet-series-symbol" aria-hidden="true">
                    {operationSymbols[seriesProgress.next.operation]}
                  </span>
                  <span className="quiet-series-stage-name">
                    Далее · {operationNames[seriesProgress.next.operation]}
                  </span>
                  <span className="quiet-series-next-count">{seriesProgress.next.length} примеров</span>
                </div>
              )}
            </div>
          ) : (
            <div className="quiet-task">
              <span>Задание</span>
              <strong>{String(questionNumber).padStart(2, "0")}</strong>
            </div>
          )}
        </div>

        {children}
      </div>
    </section>
  );
}
