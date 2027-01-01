import "./legal.css";

export default function LegalLinks() {
  return <nav className="legal-links" aria-label="Документы сайта">
    <a href="/feedback">Обратная связь</a>
    <a href="/privacy">Политика обработки персональных данных</a>
    <a href="/terms">Пользовательское соглашение</a>
    <a href="/rules">Правила сайта</a>
  </nav>;
}
