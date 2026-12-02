// English and Malay text from locales/*.json. The choice is remembered per browser when storage is available.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "./locales/en.json";
import ms from "./locales/ms.json";

export type Lang = "en" | "ms";
const TABLES: Record<Lang, Record<string, string>> = { en, ms };
type T = (key: string, vars?: Record<string, string | number>) => string;
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: T }>({ lang: "en", setLang: () => {}, t: (k) => k });

export function format(text: string, vars?: Record<string, string | number>) {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;
}

function initial(): Lang {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "ms") return q;
    const s = localStorage.getItem("abadi.lang");
    if (s === "en" || s === "ms") return s;
  } catch {}
  return navigator.language?.toLowerCase().startsWith("ms") ? "ms" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("abadi.lang", l); } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TABLES[lang]["meta.title"]!;
  }, [lang]);
  const t = useCallback<T>((key, vars) => format(TABLES[lang][key] ?? TABLES.en[key] ?? key, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
