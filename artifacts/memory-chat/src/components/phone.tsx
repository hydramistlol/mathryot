import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link } from "wouter";
import { Menu, X, ChevronDown } from "lucide-react";

const phone = window.matchMedia("(max-width: 680px), (orientation: landscape) and (max-height: 500px) and (any-pointer: coarse)");
function subscribe(listener: () => void) {
  phone.addEventListener("change", listener);
  return () => phone.removeEventListener("change", listener);
}
export function usePhone() {
  return useSyncExternalStore(subscribe, () => phone.matches);
}

export function Sheet({ title, close, children, testId }: {
  title: string; close: () => void; children: ReactNode; testId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={ref} className="phone-sheet" aria-label={title} onCancel={close}
    onClick={event => { if (event.target === event.currentTarget) close(); }}
    onKeyDown={e => e.stopPropagation()}>
    <div>
      <header><strong>{title}</strong>
        <button type="button" onClick={close} data-testid={testId} aria-label="Закрыть"><X size={20}/></button>
      </header>
      {children}
    </div>
  </dialog>;
}

export function PhoneMenu() {
  return <details className="phone-menu" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
  }} onKeyDown={e => { if (e.key === "Escape") e.currentTarget.open = false; }}>
    <summary aria-label="Навигация"><Menu size={21}/></summary>
    <nav onClick={e => { e.currentTarget.closest("details")!.open = false; }}>
      <Link href="/">Главная</Link><Link href="/math">Математика</Link>
      <Link href="/math/arithmetic?panel=settings">Арифметика</Link><Link href="/math/tasks">Задачи</Link>
    </nav>
  </details>;
}

export function PreviewHeading({ id }: { id?: string }) {
  const [expanded, setExpanded] = useState(false);
  return <div className="addition-preview-heading">
    <h2 id={id}>Как выглядит задание</h2>
    <button className="phone-preview-toggle" aria-label="Подробности примера" aria-expanded={expanded} type="button"
      onClick={() => setExpanded(value => !value)}><ChevronDown size={18}/></button>
  </div>;
}
