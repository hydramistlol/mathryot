import { ArrowRight, Calculator, LockKeyhole, Puzzle } from "lucide-react";
import { Link } from "wouter";
import SiteHeader from "../components/site-header";
import { hasTraining, comingSoonItems, descriptions } from "./catalog-data";
import "./math-categories.css";

const modes = [
  { id: "arithmetic", title: "Арифметика", href: "/math/arithmetic?panel=settings", icon: Calculator },
  { id: "tasks", title: "Задачи", href: "/math/tasks", icon: Puzzle },
] as const;

export default function MathCategoriesPage() {
  return (
    <main className="memory-page masikov-refined math-categories-page">
      <SiteHeader />
      <section className="math-categories-content" aria-labelledby="math-categories-title">
        <h1 id="math-categories-title">Математика</h1>
        {hasTraining() && (
          <Link className="phone-resume" href="/math/arithmetic">
            Продолжить тренировку <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}
        <div className="math-categories-grid">
          {modes.map(({ id, title, href, icon: Icon }) => (
            <Link key={id} className="math-category-card math-category-card-active"
              href={href} data-testid={`link-${id}`}>
              <span className="math-category-card-mark" aria-hidden="true">
                <Icon size={22} strokeWidth={1.75} />
              </span>
              <ArrowRight className="math-category-arrow" size={20} aria-hidden="true" />
              <span className="math-category-card-title">{title}</span>
              <span className="math-category-card-description">{descriptions[id]}</span>
            </Link>
          ))}
          {comingSoonItems.map(item => (
            <button key={item} className="math-category-card math-category-card-soon"
              type="button" disabled data-testid={`button-${item}`}>
              <LockKeyhole size={16} aria-hidden="true" />
              Скоро
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
