import { createPortal } from "react-dom";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronUp, Eye } from "lucide-react";
import { usePhone } from "../components/phone";
import FittedEquation from "../components/fitted-equation";

const previewGap = 8;
export const PreviewContext = createContext({
  previewHost: null as HTMLDivElement | null,
  locked: false,
  collapsed: false,
  setCollapsed: (_value: boolean) => {},
});

export function PreviewCard({
  children,
  equation,
  addition,
}: {
  children: ReactNode;
  equation: string;
  addition?: boolean;
}) {
  const phone = usePhone();
  const { previewHost, locked, collapsed, setCollapsed } =
    useContext(PreviewContext);
  const anchor = useRef<HTMLDivElement>(null);
  const [pinnedHeight, setPinnedHeight] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const slot = anchor.current;
    const tabs = slot
      ?.closest("#panel-settings")
      ?.querySelector<HTMLElement>(".tabs");
    if (!slot || !tabs || locked) {
      setPinnedHeight(0);
      return;
    }
    let stuck = false;
    const update = () => {
      const rect = slot.getBoundingClientRect();
      const top = tabs.offsetHeight + previewGap;
      const next = rect.bottom <= top + Math.min(rect.height, 56);
      if (next === stuck) return;
      stuck = next;
      // Preserve the original footprint while the preview floats above the settings.
      setPinnedHeight(next ? rect.height : 0);
      setExpanded(false);
    };
    const measure = () => {
      slot.style.setProperty(
        "--preview-top",
        tabs.offsetHeight + previewGap + "px",
      );
      slot.style.setProperty("--preview-width", slot.clientWidth + "px");
      update();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    observer.observe(tabs);
    observer.observe(slot.parentElement!);
    measure();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, [phone, locked, previewHost]);

  const floating = phone && pinnedHeight > 0 && !locked;
  const mode = phone && (floating ? !expanded : collapsed) ? "compact" : "full";
  const title = "Как выглядит задание";
  const card = (
    <aside
      className="addition-live-preview"
      aria-label={title}
      data-testid={addition ? "addition-example-card" : undefined}
      data-mode={phone ? mode : undefined}
      data-pinned={floating || undefined}
    >
      {mode === "full" ? (
        <>
          <div className="addition-preview-heading">
            <h2>
              <Eye size={16} /> {title}
            </h2>
            {phone && (
              <button
                className="preview-action"
                type="button"
                aria-label="Свернуть предпросмотр"
                onClick={() =>
                  floating ? setExpanded(false) : setCollapsed(true)
                }
              >
                <ChevronUp size={18} />
              </button>
            )}
          </div>
          {children}
        </>
      ) : (
        <button
          type="button"
          className="preview-action preview-open"
          aria-label={`Подробности примера ${equation}`}
          onClick={() => (floating ? setExpanded(true) : setCollapsed(false))}
        >
          <FittedEquation>
            <span key={equation}>{equation}</span>
          </FittedEquation>
          <ChevronDown size={16} />
        </button>
      )}
    </aside>
  );
  if (!previewHost) return null;
  const content = phone ? (
    <div
      ref={anchor}
      className="phone-preview-anchor"
      style={{ height: pinnedHeight || undefined }}
    >
      {card}
    </div>
  ) : (
    card
  );
  return createPortal(content, previewHost);
}
