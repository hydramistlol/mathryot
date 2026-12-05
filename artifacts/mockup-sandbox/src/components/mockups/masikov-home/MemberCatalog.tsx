import { useState } from "react";
import { ArrowRight, Brain, Check, Clock3, Grid2X2, MoveRight, Sparkles } from "lucide-react";
import "./_group.css";

type MathMode = "Сложение" | "Вычитание" | "Умножение" | "Деление";

const mathModes: MathMode[] = ["Сложение", "Вычитание", "Умножение", "Деление"];
const examples: Record<MathMode, { expression: string; detail: string }> = {
  Сложение: { expression: "48 + 11", detail: "числа от 1 до 99" },
  Вычитание: { expression: "48 − 11", detail: "числа от 1 до 99" },
  Умножение: { expression: "48 × 11", detail: "двузначное число × 11" },
  Деление: { expression: "48 ÷ 6", detail: "деление без остатка" },
};

export function MemberCatalog() {
  const [mode, setMode] = useState<MathMode>("Умножение");
  const [notice, setNotice] = useState("");
  const selected = examples[mode];

  return (
    <main className="masikov-home">
      <header className="mh-header">
        <div className="mh-shell mh-header-inner">
          <a className="mh-brand" href="#catalog-top" aria-label="Masikov — каталог">Masikov</a>
          <nav className="mh-nav" aria-label="Навигация">
            <a href="#catalog-top" aria-current="page">Направления</a>
            <a href="#more-directions">О Masikov</a>
          </nav>
          <span className="mh-user-context"><Check size={13} /> Вы в каталоге направлений</span>
        </div>
      </header>

      <div id="catalog-top" className="mh-shell">
        <section className="mh-catalog-hero" aria-labelledby="catalog-heading">
          <div className="mh-breadcrumb">Masikov <span>/</span> Каталог</div>
          <div className="mh-catalog-title-row">
            <div>
              <h1 id="catalog-heading">Выберите направление</h1>
              <p>Каждое направление открывается в своём рабочем пространстве.</p>
            </div>
            <div className="mh-user-context"><Grid2X2 size={14} /> Каталог практики</div>
          </div>
        </section>

        <section className="mh-featured-category" aria-labelledby="math-heading">
          <div className="mh-featured-copy">
            <span className="mh-available">Доступно</span>
            <h2 id="math-heading">Математика</h2>
            <p>Выберите режим счёта, диапазон чисел и время на ответ. Эти параметры настраиваются уже внутри математического пространства.</p>
            <button
              className="mh-primary"
              type="button"
              onClick={() => setNotice("В этом визуальном макете переход не подключён. Математика откроется отдельной страницей настройки занятия.")}
            >
              Открыть математику <ArrowRight size={16} />
            </button>
            <div className="mh-handoff-note" role="status" aria-live="polite">
              <MoveRight size={14} aria-hidden="true" />
              <span>{notice || "Далее — отдельная страница настройки и тренировки"}</span>
            </div>
          </div>

          <div className="mh-featured-preview" aria-label="Краткий пример математического пространства">
            <div className="mh-preview-top">
              <div>
                <span className="mh-preview-kicker">Предпросмотр внутри направления</span>
                <h3 className="mh-preview-title">Режимы и параметры</h3>
              </div>
              <span className="mh-preview-tag">Пример</span>
            </div>
            <div className="mh-preview-tabs" role="tablist" aria-label="Примеры математических режимов">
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
                <span className="mh-example-label">Задача для примера</span>
                <div className="mh-equation">{selected.expression} <span className="mh-answer-mark">= ?</span></div>
              </div>
              <Grid2X2 size={24} strokeWidth={1.5} color="#9ab8d2" aria-hidden="true" />
            </div>
            <div className="mh-settings-hints">
              <span className="mh-setting-chip"><Grid2X2 size={12} /> {selected.detail}</span>
              <span className="mh-setting-chip"><Clock3 size={12} /> таймер ответа</span>
            </div>
            <p className="mh-small-note">Параметры показаны как иллюстрация; они не сохраняются.</p>
          </div>
        </section>

        <section id="more-directions" className="mh-catalog-lower" aria-labelledby="other-heading">
          <div className="mh-section-heading">
            <div>
              <h2 id="other-heading">Другие примеры направлений</h2>
              <p>Иллюстративные идеи — пока не активные разделы продукта.</p>
            </div>
          </div>
          <div className="mh-category-strip catalog">
            <article className="mh-category-card memory">
              <h3>Память</h3>
              <p>Возможные упражнения на последовательности и запоминание.</p>
              <span className="mh-coming">Пример · скоро</span>
              <span className="mh-category-symbol" aria-hidden="true"><Brain size={36} strokeWidth={1.3} /></span>
            </article>
            <article className="mh-category-card logic">
              <h3>Логика</h3>
              <p>Возможные задания на закономерности и рассуждение.</p>
              <span className="mh-coming">Пример · скоро</span>
              <span className="mh-category-symbol" aria-hidden="true"><Sparkles size={37} strokeWidth={1.3} /></span>
            </article>
          </div>
          <div className="mh-catalog-path" aria-label="Следующий шаг">
            <span>Каталог</span><MoveRight size={15} /><b>Математика</b><MoveRight size={15} /><span>Отдельная страница настройки занятия</span>
          </div>
        </section>
      </div>
      <footer className="mh-footer"><div className="mh-shell">Masikov <span aria-hidden="true">·</span> Каталог направлений</div></footer>
    </main>
  );
}
