import PracticeHelpDialog from "../components/practice-help-dialog";
import type { ComponentProps, ReactNode } from "react";
import { operationSymbols, operationNames, type getSeriesProgress } from "./settings";
import "../practice-session.css";

export default function TrainingScreen({
  isSeries,
  seriesProgress,
  questionNumber,
  help,
  children,
}: {
  isSeries: boolean;
  seriesProgress: ReturnType<typeof getSeriesProgress>;
  questionNumber: number;
  help: ComponentProps<typeof PracticeHelpDialog>;
  children: ReactNode;
}) {
  return (
    <section className="active-practice-page quiet-practice" data-testid="panel-exercise" aria-label="Решение примеров">
      <div className="quiet-shell">
        <div className={`quiet-heading${isSeries ? " quiet-heading-series" : ""}`}>
          <div>
            <h1>Тренировка</h1>
          </div>
          {seriesProgress ? (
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
          )}
        </div>

        {children}
        {!isSeries && <PracticeHelpDialog {...help} />}
      </div>
    </section>
  );
}
