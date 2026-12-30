import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import {
  CircleUserRound,
  ChevronDown,
  LogOut,
  User,
  ChartColumn,
} from "lucide-react";
import { account, api, switchUser } from "../lib/account";
import { usePhone } from "./phone";
export default function UserMenu() {
  const phone = usePhone();
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [name, setName] = useState(account?.nickname);
  useEffect(() => {
    function update() {
      setName(account?.nickname);
    }
    window.addEventListener("nickname", update);
    return () => window.removeEventListener("nickname", update);
  }, []);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div ref={menu} className="user-menu">
      <button
        type="button"
        aria-expanded={open}
        aria-label={name || "Юзер"}
        onClick={() => setOpen(!open)}
      >
        <CircleUserRound className="noavatar" size={26} strokeWidth={1.6} />
        {!phone && (
          <>
            <span>{name || "Юзер"}</span>
            <ChevronDown size={16} />
          </>
        )}
      </button>
      <div className="user-dropdown" inert={!open}>
        <Link href="/profile" onClick={() => setOpen(false)}>
          <User size={17} />
          Мой профиль
        </Link>
        <Link href="/statistics" onClick={() => setOpen(false)}>
          <ChartColumn size={17} />
          Статистика
        </Link>
        <hr />
        <button
          type="button"
          onClick={async () => {
            try {
              await api("logout", {});
              switchUser("");
            } catch {
              setError(true);
            }
          }}
        >
          <LogOut size={17} />
          Выйти
        </button>
        {error && <small role="alert">Не удалось выйти</small>}
      </div>
    </div>
  );
}
