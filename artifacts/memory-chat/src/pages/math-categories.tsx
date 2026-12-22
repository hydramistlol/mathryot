import { PhoneMenu } from "../components/phone";
import ThemeToggle from "../components/theme-toggle";
import { ArrowRight, Puzzle } from "lucide-react";
import { Link } from "wouter";
import "./math-categories.css";

function hasTraining() {
  try {
    const active = JSON.parse(sessionStorage.getItem("masikov-active-practice") ?? "null");
    return active?.started && !active.completed;
  } catch { return false; }
}

const comingSoonItems = ["soon-two", "soon-three"];

/**
 * Показывает каталог математических категорий.
 * Аргументы не нужны; возвращает доступную арифметику и карточки будущих разделов.
 */
export default function MathCategoriesPage() {
  return (
    <main className="memory-page masikov-refined math-categories-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="Masikov — на главную" data-testid="text-brand">
          Masikov
        </Link>
        <nav className="nav-links" aria-label="Главное меню">
          <Link className="nav-item active" href="/math" data-testid="text-nav-math">
            Математика
          </Link>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <div className="header-account">
          <ThemeToggle />
          <PhoneMenu />
          <span className="login-label" data-testid="text-login">Войти</span>
        </div>
      </header>

      <section className="math-categories-content" aria-labelledby="math-categories-title">
        <h1 id="math-categories-title">Математика</h1>
        {hasTraining() && <Link className="phone-resume" href="/math/arithmetic">
          Продолжить тренировку <ArrowRight size={18} />
        </Link>}
        <div className="math-categories-grid">
          <Link
            className="math-category-card math-category-card-active"
            href="/math/arithmetic?panel=settings"
            data-testid="link-arithmetic"
          >
            <span className="math-category-card-mark" aria-hidden="true">+ − × ÷</span>
            <span className="math-category-card-title">Арифметика</span>
            <span className="math-category-card-description">
              Сложение, вычитание, умножение и деление
            </span>
            <span className="math-category-card-arrow-badge" aria-hidden="true">
              <ArrowRight size={17} strokeWidth={1.9} />
            </span>
          </Link>

          <Link className="math-category-card math-category-card-active" href="/math/tasks">
            <span className="math-category-card-mark" aria-hidden="true"><Puzzle size={17} /></span>
            <span className="math-category-card-title">Задачи</span>
            <span className="math-category-card-description">Нестандартные и олимпиадные задачи</span>
            <span className="math-category-card-arrow-badge" aria-hidden="true"><ArrowRight size={17} strokeWidth={1.9} /></span>
          </Link>

          {comingSoonItems.map((item) => (
            <button
              key={item}
              className="math-category-card math-category-card-soon"
              type="button"
              disabled
              aria-disabled="true"
              data-testid={`button-${item}`}
            >
              <span className="math-category-card-title">Скоро</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
