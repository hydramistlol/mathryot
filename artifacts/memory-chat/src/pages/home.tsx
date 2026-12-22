import ThemeToggle from "../components/theme-toggle";
import { Link } from "wouter";
import "./home.css";

/**
 * Отображает минимальную публичную главную страницу.
 * Аргументы не нужны; возвращает название сайта и ссылку перехода в каталог.
 */
export default function HomePage() {
  return (
    <main className="home-entry">
      <header className="home-entry-header">
        <div className="home-entry-brand" aria-label="Masikov">
          <span className="home-entry-logo" aria-hidden="true">M</span>
          <span className="home-entry-name" data-testid="text-site-name">Masikov</span>
        </div>
        <div className="header-account">
          <ThemeToggle />
          <Link className="home-entry-login" href="/math" data-testid="link-login">
            Войти
          </Link>
        </div>
      </header>
      <p className="home-intro">Тренируйте устный счёт и решайте математические задачи в своём темпе.</p>
    </main>
  );
}
