import { usePageTitle } from "../use-page-title";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import SiteHeader from "../components/site-header";
import "./not-found.css";

export default function NotFound() {
  usePageTitle("Страница не найдена");
  return (
    <main className="not-found">
      <SiteHeader />
      <div className="not-found-content">
        <p className="not-found-equation">400 + 4 = <span>404</span></p>
        <h1>Страница не найдена</h1>
        <p>С примером всё верно, а вот с адресом что-то не так.</p>
        <Link href="/">
          На главную <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </main>
  );
}
