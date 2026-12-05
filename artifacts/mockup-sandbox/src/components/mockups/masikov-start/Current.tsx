import { Play, Settings } from "lucide-react";
import "./_group.css";

export function Current() {
  return (
    <main className="memory-page masikov-refined">
      <header className="topbar">
        <a className="brand" href="/" aria-label="На главную">Masikov</a>
        <nav className="nav-links" aria-label="Главное меню">
          <span className="nav-item active">Математика</span>
          <span className="nav-item">Справка</span>
          <span className="nav-item">Подписка</span>
        </nav>
        <span className="login-label">Войти</span>
      </header>

      <section className="control-strip" aria-label="Управление тренировкой">
        <button className="icon-button" type="button" aria-label="Настройки">
          <Settings size={19} strokeWidth={2.5} />
        </button>
        <div className="session-clock" aria-label="Время занятия">
          <span>0:00</span>
          <button className="play-toggle" type="button" aria-label="Запустить">
            <Play size={15} fill="currentColor" />
          </button>
        </div>
        <span className="hint-label">Подсказка</span>
      </section>

      <section className="center-stage start-stage">
        <button className="primary-button" type="button">Начать</button>
      </section>
    </main>
  );
}
