import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as Popover from "@radix-ui/react-popover";
import { Info } from "lucide-react";
import { Sheet, usePhone } from "./phone";
import "./settings-info.css";

export function SettingsInfo({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const phone = usePhone();
  const [mode, setMode] = useState<"closed" | "hover" | "pinned">("closed");
  const timer = useRef<number | undefined>(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = () => window.clearTimeout(timer.current);
  function close() {
    cancel();
    setMode("closed");
  }
  useEffect(() => {
    setMode("closed");
    return cancel;
  }, [phone]);
  function leave() {
    cancel();
    timer.current = window.setTimeout(
      () => setMode((prev) => (prev === "hover" ? "closed" : prev)),
      160,
    );
  }
  const content = (
    <div
      className="settings-info-copy"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a")) close();
      }}
    >
      {children}
    </div>
  );
  const button = (
    <button
      type="button"
      ref={trigger}
      className="settings-info-trigger"
      aria-label={`Подробнее: ${title}`}
      aria-haspopup="dialog"
      aria-expanded={mode !== "closed"}
      onPointerEnter={(e) => {
        cancel();
        if (!phone && e.pointerType === "mouse" && mode === "closed")
          timer.current = window.setTimeout(() => setMode("hover"), 300);
      }}
      onPointerLeave={leave}
      onClick={(e) => {
        e.preventDefault();
        cancel();
        setMode(mode === "pinned" ? "closed" : "pinned");
      }}
    >
      <Info size={16} aria-hidden="true" />
    </button>
  );
  if (phone)
    return (
      <>
        {button}
        {mode === "pinned" &&
          createPortal(
            <Sheet title={title} close={close}>
              {content}
            </Sheet>,
            trigger.current?.closest("main") ?? document.body,
          )}
      </>
    );
  return (
    <Popover.Root
      open={mode !== "closed"}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Popover.Trigger asChild>{button}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="settings-info-popover"
          aria-label={title}
          sideOffset={6}
          collisionBoundary={trigger.current?.closest(".arithmetic-settings-layout") ?? null}
          hideWhenDetached
          collisionPadding={16}
          onOpenAutoFocus={(e) => {
            if (mode === "hover") e.preventDefault();
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={() =>
            trigger.current?.focus({ preventScroll: true })
          }
          onPointerEnter={cancel}
          onPointerLeave={leave}
        >
          <strong>{title}</strong>
          {content}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
