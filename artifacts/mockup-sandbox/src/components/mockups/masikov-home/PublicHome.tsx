import { useState } from "react";
import { ArrowRight, Brain, Clock3, Grid2X2, Sparkles } from "lucide-react";
import "./_group.css";

type MathMode = "Сложение" | "Вычитание" | "Умножение" | "Деление";

const mathModes: MathMode[] = ["Сложение", "Вычитание", "Умножение", "Деление"];
const examples: Record<MathMode, { expression: string; range: string }> = {
  Сложение: { expression: "48 + 11", range: "числа от 1 до 99" },
  Вычитание: { expression: "48 − 11", range: "числа от 1 до 99" },
  Умножение: { expression: "48 × 11", range: "двузначное число × 11" },
  Деление: { expression: "48 ÷ 6", range: "деление без остатка" },
};

export function PublicHome() {
  const [mode, setMode] = useState<MathMode>("Умножение");
  const [status, setStatus] = useState("");
  const current = examples[mode];

  const showSignInNote = () => {
    setStatus("В этом макете вход не подключён. После входа открывается каталог направлений.");
  };

  return (
    <main className="masikov-home">
      <header className="mh-header">
        <div className="mh-shell mh-header-inner">
          <a className="mh-brand" href="#top" aria-label="Masikov — главная">Masikov</a>
          <nav className="mh-nav" aria-label="Навигация">
            <a href="#directions">Направления</a>
            <a href="#how-it-works">Как это устроено</a>
          </nav>
          <button className="mh-header-action" type="button" onClick={showSignInNote}>Войти</button>
        </div>
      </header>

      <div id="top" className="mh-shell">
        <section className="mh-public-hero" aria-labelledby="public-title">
          <div className="mh-hero-grid">
            <div className="mh-hero-copy">
              <span className="mh-eyebrow">Практика по направлениям</span>
              <h1 id="public-title">Найдите свой ритм <span>в обучении.</span></h1>
              <p>Masikov — место для короткой, регулярной практики. Выберите направление, настройте занятие и сосредоточьтесь на одном шаге за раз.</p>
              <div className="mh-actions">
                <button className="mh-primary" type="button" onClick={showSignInNote}>
                  Войти и начать <ArrowRight size={16} />
                </button>
                <span className="mh-secondary-note">Сначала — выбор направления</span>
              </div>
              <div className="mh-inline-status" role="status" aria-live="polite">{status}</div>
            </div>

            <article className="mh-math-preview" aria-label="Пример категории Математика">
              <div className="mh-preview-top">
                <div>
                  <span className="mh-preview-kicker">Пример категории</span>
                  <h2 className="mh-preview-title">Математика</h2>
                </div>
                <span className="mh-preview-tag">Внутри направления</span>
              </div>
              <div className="mh-preview-tabs" role="tablist" aria-label="Режимы математики">
                {mathModes.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={mode === item}
                    className={`mh-preview-tab${mode === item ? " is-active" : ""}`}
                    onClick={() => setMode(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="mh-example-panel">
                <div>
                  <span className="mh-example-label">Пример задания</span>
                  <div className="mh-equation">{current.expression} <span className="mh-answer-mark">= ?</span></div>
                </div>
                <Grid2X2 size={28} strokeWidth={1.5} color="#9ab8d2" aria-hidden="true" />
              </div>
              <div className="mh-settings-hints">
                <span className="mh-setting-chip"><Grid2X2 size={13} /> {current.range}</span>
                <span className="mh-setting-chip"><Clock3 size={13} /> таймер ответа — по выбору</span>
              </div>
            </article>
          </div>
        </section>

        <section id="directions" className="mh-section" aria-labelledby="directions-title">
          <div className="mh-section-heading">
            <h2 id="directions-title">Практика начинается с направления</h2>
            <p>Главная знакомит с возможностями Masikov. После входа откроется каталог, а каждое направление ведёт в отдельную рабочую область.</p>
          </div>
          <div className="mh-category-strip">
            <article className="mh-category-card math">
              <h3>Математика</h3>
              <p>Устный счёт, разные операции и параметры примеров — в отдельном пространстве тренировки.</p>
              <span className="mh-category-symbol" aria-hidden="true">× ÷</span>
            </article>
            <article className="mh-category-card memory">
              <h3>Память</h3>
              <p>Возможный формат будущей практики на внимание и запоминание.</p>
              <span className="mh-coming">Пример · скоро</span>
              <span className="mh-category-symbol" aria-hidden="true"><Brain size={39} strokeWidth={1.3} /></span>
            </article>
            <article className="mh-category-card logic">
              <h3>Логика</h3>
              <p>Ещё один пример направления, которое может появиться в Masikov.</p>
              <span className="mh-coming">Пример · скоро</span>
              <span className="mh-category-symbol" aria-hidden="true"><Sparkles size={39} strokeWidth={1.3} /></span>
            </article>
          </div>
        </section>

        <section id="how-it-works" className="mh-path" aria-label="Путь пользователя">
          <div className="mh-path-head">Понятный путь от входа до занятия</div>
          <div className="mh-path-steps">
            <div className="mh-path-step"><span className="mh-step-num">1</span><span>Войти в Masikov</span></div>
            <div className="mh-path-step"><span className="mh-step-num">2</span><span>Выбрать направление в каталоге</span></div>
            <div className="mh-path-step"><span className="mh-step-num">3</span><span>Настроить занятие и начать</span></div>
          </div>
        </section>
      </div>

      <footer className="mh-footer">
        <div className="mh-shell">Masikov <span aria-hidden="true">·</span> Практика начинается с одного шага</div>
      </footer>
    </main>
  );
}
