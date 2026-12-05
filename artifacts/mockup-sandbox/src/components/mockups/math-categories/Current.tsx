import { ArrowRight } from "lucide-react";
import "./_group.css";

const comingSoonItems = ["soon-one", "soon-two", "soon-three"];

export function Current() {
  return (
    <main className="math-categories-preview">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="На главную">
          Masikov
        </a>
        <nav className="nav-links" aria-label="Главное меню">
          <a className="nav-item active" href="#math">Математика</a>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <span className="login-label">Войти</span>
      </header>

      <section className="math-categories-content" aria-labelledby="math-categories-title">
        <h1 id="math-categories-title">Математика</h1>
        <div className="math-categories-grid">
          <a className="math-category-card math-category-card-active" href="#arithmetic">
            <span className="math-category-card-mark" aria-hidden="true">+ − × ÷</span>
            <span className="math-category-card-title">Арифметика</span>
            <span className="math-category-card-description">
              Сложение, вычитание, умножение и деление
            </span>
            <ArrowRight className="math-category-card-arrow" size={18} aria-hidden="true" />
          </a>

          {comingSoonItems.map((item) => (
            <button
              key={item}
              className="math-category-card math-category-card-soon"
              type="button"
              disabled
              aria-disabled="true"
            >
              <span className="math-category-card-title">Скоро</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
