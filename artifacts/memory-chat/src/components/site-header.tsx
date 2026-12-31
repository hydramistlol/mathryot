import {account} from "../lib/account";
import AccountButton from "./account-button";
import { Link } from "wouter";
import { PhoneMenu, usePhone } from "./phone";
import ThemeToggle from "./theme-toggle";
import "./site-header.css";

export default function SiteHeader({ home = false }: { home?: boolean }) {
  const phone = usePhone();
  const brand = <>
    <span className="site-mark" aria-hidden="true">M</span>
    <span data-testid={home ? "text-site-name" : undefined}>Masikov</span>
  </>;
  return (
    <header className={phone ? "site-header site-header-phone" : "site-header"}>
      {home ? <div className="home-entry-brand">{brand}</div> :
        <Link className="brand" href={account ? "/math" : "/"} aria-label={account ? "Masikov — Математика" : "Masikov — на главную"} data-testid="text-brand">{brand}</Link>}
      {!home && !phone && <nav className="nav-links" aria-label="Главное меню">
        <Link className="nav-item active" href="/math" data-testid="text-nav-math">Математика</Link>
        <span className="nav-item" data-testid="text-nav-help">Справка</span>
        <span className="nav-item" data-testid="text-nav-subscription">Подписка</span>
      </nav>}
      <div className="header-account">
        <ThemeToggle />
        <AccountButton home={home} />
        {!home && phone && <PhoneMenu signedIn={Boolean(account)} />}
      </div>
    </header>
  );
}
