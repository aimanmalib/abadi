import { useEffect, useState } from "react";
import type { Refusal } from "../api";
import { qor, short } from "../format";
import { useI18n } from "../i18n";

export function rateText(bps: number): string {
  return `${(bps / 100).toLocaleString("en", { maximumFractionDigits: 2 })}%`;
}

/** Time left in the epoch, counted down from the chain's own clock reading. */
export function useCountdown(endsAt?: number, readAt?: number): string {
  const [now, setNow] = useState(() => Date.now());
  const [base] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!endsAt || !readAt) return "…";
  const left = Math.max(0, endsAt - readAt - Math.floor((now - base) / 1000));
  const m = Math.floor(left / 60);
  const s = left % 60;
  return m > 0 ? `${m} min ${String(s).padStart(2, "0")} s` : `${s} s`;
}

const AMOUNT_ARGS: Record<string, number[]> = { OverRate: [0, 1], PrincipalLocked: [0, 1] };

/** A contract refusal in the visitor's language: error name plus its arguments (amounts in QOR, addresses short). */
export function useRefusalText() {
  const { t } = useI18n();
  return (r: Refusal) => {
    const amounts = AMOUNT_ARGS[r.errorName] ?? [];
    const vars: Record<string, string> = {};
    r.args.forEach((a, i) => { vars[String(i)] = amounts.includes(i) ? qor(a, 6) : a.startsWith("0x") ? short(a) : a; });
    const key = `err.${r.errorName}`;
    const text = t(key, vars);
    return text === key ? r.errorName : text;
  };
}
