import SiteHeader from "../components/site-header";
import "./home.css";

/**
 * Отображает минимальную публичную главную страницу.
 * Аргументы не нужны; возвращает название сайта и ссылку перехода в каталог.
 */
export default function HomePage() {
  return (
    <main className="home-entry">
      <SiteHeader home />
      <p className="home-intro">Тренируйте устный счёт и решайте математические задачи в своём темпе.</p>
    </main>
  );
}
