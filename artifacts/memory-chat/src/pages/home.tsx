import { HologramEquation } from "./hologram-equation";
import { PortraitParticles } from "./portrait-particles";
import { useTheme } from "../theme/useTheme";
import { useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Check, Play, X } from "lucide-react";
import SiteHeader from "../components/site-header";
import "./home.css";

const samples = [
  { question: "27 + 15", choices: [32, 42, 52], answer: 42 },
  { question: "9 × 7", choices: [63, 56, 72], answer: 63 },
  { question: "84 − 36", choices: [58, 52, 48], answer: 48 },
  { question: "48 ÷ 6", choices: [6, 8, 9], answer: 8 },
];

function Demo() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [miss, setMiss] = useState<number>();
  const sample = samples[step];
  return <>
    <button className="home-try" onClick={() => {
      setStep(0);
      setMiss(undefined);
      dialog.current?.showModal();
    }}><Play size={15} />Попробовать</button>
    <dialog className="home-demo" ref={dialog} aria-label="Пробная тренировка"
      onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div>
        <button className="home-close" aria-label="Закрыть" onClick={() => dialog.current?.close()}><X size={19}/></button>
        <div aria-live="polite">
          {sample ? <>Пример {step + 1} из {samples.length}<strong>{sample.question} = ?</strong></>
            : <><Check /> Все четыре примера решены<strong>Отлично!</strong></>}
        </div>
        {sample ? <>
          <div className="home-answers">{sample.choices.map((value, position) =>
            <button key={position} onClick={() => {
              if (value !== sample.answer) return setMiss(value);
              setMiss(undefined);
              setStep(step + 1);
            }}>{value}</button>)}</div>
          <div className="home-feedback" role="status">{miss && `${miss} не подходит. Попробуйте ещё раз`}</div>
        </> : <StartLink />}
      </div>
    </dialog>
  </>;
}

function StartLink() {
  return <Link className="home-start" href="/math/arithmetic?panel=settings">Начать тренировку <ArrowRight size={18}/></Link>;
}

export default function HomePage() {
  const { theme } = useTheme();
  return (
    <main className="home-entry">
      <SiteHeader home />
      <section className="home-hero">
        <figure className="gauss">
          <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
            <defs>
              <filter id="gauss-ink" colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
                <feColorMatrix type="saturate" values="0" />
                <feComponentTransfer>
                  <feFuncR type="table" tableValues=".090 .157 .282 .514 .85" />
                  <feFuncG type="table" tableValues=".169 .333 .475 .663 .92" />
                  <feFuncB type="table" tableValues=".302 .561 .722 .839 .995" />
                </feComponentTransfer>
              </filter>
            </defs>
          </svg>
          <img draggable={false} className="gauss-dark" src="/gauss.webp" alt="" width="1254" height="1254"
            fetchPriority={theme === "dark" ? "high" : "low"} />
          <img draggable={false} className="gauss-light" src="/gauss-light.webp" alt="" width="1254" height="1254"
            fetchPriority={theme === "light" ? "high" : "low"} />
          <PortraitParticles />
          <div className="equations" aria-hidden="true">
            {samples.map(({ question }) => (
              <HologramEquation key={question} text={question + " = ?"} />
            ))}
          </div>
          <figcaption>Карл Фридрих Гаусс <span>1777 — 1855</span></figcaption>
        </figure>
        <div className="home-copy">
          <div className="home-kicker">Тренажёр по математике</div>
          <h1>Считайте<br/><em>в уме</em></h1>
          <p>Решайте примеры в своём темпе. Тренажёр подберёт сложность по вашим ответам.</p>
          <div className="home-actions"><StartLink /><Demo /></div>
        </div>
      </section>
    </main>
  );
}
