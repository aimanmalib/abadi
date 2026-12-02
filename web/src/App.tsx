import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, type FundState, type PublicConfig } from "./api";
import { useI18n } from "./i18n";
import { AttackView } from "./views/Attack";
import { FundView } from "./views/Fund";
import { GiveView } from "./views/Give";
import { LedgerView } from "./views/Ledger";
import { TrusteesView } from "./views/Trustees";
import { InstallButton } from "./views/Install";
import { PosterView } from "./views/Poster";

export const ROUTES = ["/", "/give", "/trustees", "/try", "/ledger", "/poster"] as const;
export type Route = (typeof ROUTES)[number];
const NAV: [Route, string][] = [["/", "nav.fund"], ["/give", "nav.give"], ["/trustees", "nav.trustees"], ["/try", "nav.attack"], ["/ledger", "nav.ledger"]];

function current(): Route {
  const p = location.pathname.replace(/\/+$/, "") || "/";
  return (ROUTES as readonly string[]).includes(p) ? (p as Route) : "/";
}

export interface Shared {
  config?: PublicConfig;
  state?: FundState;
  stateError: boolean;
  refresh: () => void;
  go: (r: Route) => void;
}

export function App() {
  const { t, lang, setLang } = useI18n();
  const [route, setRoute] = useState<Route>(current);
  const [config, setConfig] = useState<PublicConfig>();
  const [state, setState] = useState<FundState>();
  const [stateError, setStateError] = useState(false);

  const go = useCallback((r: Route) => {
    history.pushState(null, "", r + location.search);
    setRoute(r);
    window.scrollTo({ top: 0 });
    document.getElementById("main")?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const on = () => setRoute(current());
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);

  const refresh = useCallback(() => {
    api.state().then((s) => { setState(s); setStateError(false); }, () => setStateError(true));
  }, []);
  useEffect(() => {
    api.config().then(setConfig, () => setStateError(true));
    refresh();
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [refresh]);

  const shared: Shared = { config, state, stateError, refresh, go };
  const views: Record<Route, ReactNode> = {
    "/": <FundView {...shared} />,
    "/give": <GiveView {...shared} />,
    "/trustees": <TrusteesView {...shared} />,
    "/try": <AttackView {...shared} />,
    "/ledger": <LedgerView {...shared} />,
    "/poster": <PosterView {...shared} />,
  };

  return (
    <div className="shell">
      <p className="testnet no-print">{t("testnet.banner")}</p>
      <header className="top no-print">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); go("/"); }}>
          <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="4" y="17" width="24" height="11" rx="1.5" className="mark-stone" />
            <path d="M4 13.5c4-2.4 8 2.4 12 0s8-2.4 12 0" className="mark-water" />
            <path d="M4 8.5c4-2.4 8 2.4 12 0s8-2.4 12 0" className="mark-water" />
          </svg>
          <span>{t("brand.name")}</span>
        </a>
        <nav className="nav-desktop" aria-label="Main">
          {NAV.map(([r, k]) => (
            <a key={r} href={r} aria-current={route === r ? "page" : undefined} onClick={(e) => { e.preventDefault(); go(r); }}>{t(k)}</a>
          ))}
        </nav>
        <div className="top-actions">
          <button type="button" className="lang" onClick={() => setLang(lang === "en" ? "ms" : "en")} lang={lang === "en" ? "ms" : "en"}>
            {t("nav.lang")}
          </button>
          <ConnectButton accountStatus="avatar" chainStatus="none" showBalance={false} label="QoreX" />
        </div>
      </header>
      {state?.demo.paused && <p className="notice" role="status">{t("state.paused")}</p>}
      <main id="main" tabIndex={-1}>{views[route]}</main>
      <footer className="foot no-print">
        <InstallButton />
        <p>{t("footer.built")} <a href="https://github.com/aimanmalib/abadi">{t("footer.source")}</a></p>
        <p className="foot-waqf">{t("fund.waqf")}</p>
      </footer>
      <nav className="nav-mobile no-print" aria-label="Main">
        {NAV.map(([r, k]) => (
          <a key={r} href={r} aria-current={route === r ? "page" : undefined} onClick={(e) => { e.preventDefault(); go(r); }}>{t(k)}</a>
        ))}
      </nav>
    </div>
  );
}
