import { useLocation } from "wouter";
import "./legal.css";

export default function SiteFooter() {
  const [path] = useLocation();
  if (/^\/math\/(arithmetic|tasks)\/?$/i.test(path)) return null;

  return (
    <footer className="site-footer">
      <div>
        <span>© Masikov</span>
        <nav className="legal-links" aria-label="Обратная связь и документы">
          <a href="/feedback">Обратная связь</a>
          <a href="/rules">Правила сайта</a>
          <a href="/terms">Пользовательское соглашение</a>
          <a href="/privacy">Политика обработки персональных данных</a>
        </nav>
      </div>
    </footer>
  );
}
