import LegalLinks from "../components/legal-links";
import gaussPortrait from "../assets/gauss-portrait.webp";
import { PortraitParticles } from "./portrait-particles";
import { useCallback, useState } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import SiteHeader from "../components/site-header";
import "./home.css";

export default function HomePage() {
  const [failed, setFailed] = useState(false);
  const onFailure = useCallback(() => setFailed(true), []);
  return (
    <main className="home-entry">
      <SiteHeader home />
      <section className="home-hero">
        <figure className="gauss">
          {failed ? (
            <div className="portrait-retry">
              <span role="status">Не удалось отобразить портрет</span>
              <button type="button" onClick={() => setFailed(false)}>Повторить</button>
            </div>
          ) : (
            <>
              <img draggable={false} src={gaussPortrait} alt="" width="960" height="960" fetchPriority="high" />
              <PortraitParticles onFailure={onFailure} />
            </>
          )}
          <figcaption>Карл Фридрих Гаусс <span>1777 — 1855</span></figcaption>
        </figure>
        <div className="home-copy">
          <div className="home-kicker">Тренажёр по математике</div>
          <h1>Считайте<br/><em>в уме</em></h1>
          <p>Тренируйтесь без регистрации. Войдите в аккаунт, чтобы сохранять прогресс и смотреть статистику тренировок.</p>
          <Link className="home-start" href="/math/arithmetic?panel=settings">
            Перейти к тренировке <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <LegalLinks />
    </main>
  );
}
