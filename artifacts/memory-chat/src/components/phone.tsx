import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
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
  const [path] = useLocation();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: Event) {
      const current = menu.current;
      if (current?.open && !current.contains(event.target as Node)) current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);
  return <details ref={menu} className="phone-menu" onKeyDown={event => {
    if (event.key === "Escape") {
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label="Навигация"><Menu size={20}/><X size={20}/></summary>
    <nav aria-label="Главное меню" onClick={() => { if (menu.current) menu.current.open = false; }}>
      {[
        ["/", "Главная"], ["/math", "Математика"],
        ["/math/arithmetic?panel=settings", "Арифметика"], ["/math/tasks", "Задачи"],
      ].map(([href, label]) => <Link key={href} href={href}
        aria-current={path === href.split("?")[0] ? "page" : undefined}>{label}</Link>)}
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
