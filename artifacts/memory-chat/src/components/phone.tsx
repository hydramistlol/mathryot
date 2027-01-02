import { useLayoutEffect, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X } from "lucide-react";

const phone = window.matchMedia("(max-width: 680px), (orientation: landscape) and (max-height: 500px) and (any-pointer: coarse)");
function subscribe(listener: () => void) {
  phone.addEventListener("change", listener);
  // WebKit can delay the media query change event after a viewport resize.
  window.addEventListener("resize", listener);
  return () => {
    window.removeEventListener("resize", listener);
    phone.removeEventListener("change", listener);
  };
}
export function usePhone() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(phone.media).matches);
}

type SheetProps = {
  title: string;
  close: () => void;
  children: ReactNode;
  testId?: string;
};

export function SheetDialog({ title, close, children, testId, dialogRef, className = "", titleId, dismissible = false }: SheetProps & {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  className?: string;
  titleId?: string;
  dismissible?: boolean;
}) {
  const mobile = usePhone();
  const start = useRef<number | null>(null);
  return (
    <dialog
      ref={dialogRef}
      className={mobile ? `phone-sheet ${className}` : className}
      aria-label={titleId ? undefined : title}
      aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        close();
      }}
      onClick={event => {
        if ((!mobile && !dismissible) || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) close();
      }}
      onKeyDown={event => event.stopPropagation()}
    >
      {mobile ? (
        <div className="phone-sheet-frame">
          <header
            onPointerDown={event => {
              if (!event.isPrimary || (event.target as Element).closest("button")) return;
              start.current = event.clientY;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerCancel={() => { start.current = null; }}
            onPointerUp={event => {
              if (!event.isPrimary || start.current === null) return;
              const distance = event.clientY - start.current;
              start.current = null;
              if (distance >= 48) close();
            }}
          >
            <strong id={titleId}>{title}</strong>
            <button type="button" onClick={close} data-testid={testId} aria-label="Закрыть">
              <X size={20} />
            </button>
          </header>
          <div className="phone-sheet-body">{children}</div>
        </div>
      ) : (
        <>
          {dismissible && (
            <button type="button" className="dialog-close" onClick={close} aria-label="Закрыть">
              <X size={20} />
            </button>
          )}
          <h2 id={titleId}>{title}</h2>
          {children}
        </>
      )}
    </dialog>
  );
}

export function Sheet(props: SheetProps & { className?: string; dismissible?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <SheetDialog {...props} dialogRef={ref} />;
}

export function PhoneMenu({ signedIn }: { signedIn: boolean }) {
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
    <summary aria-label="Навигация"><Menu/><X/></summary>
    <nav aria-label="Главное меню" onClick={() => { if (menu.current) menu.current.open = false; }}>
      {[
        ["/", "Главная"], ["/math", "Математика"],
        ["/math/arithmetic?panel=settings", "Арифметика"], ["/math/tasks", "Задачи"],
      ].filter(([href]) => !signedIn || href !== "/").map(([href, label]) => <Link key={href} href={href}
        aria-current={path === href.split("?")[0] ? "page" : undefined}>{label}</Link>)}
    </nav>
  </details>;
}
