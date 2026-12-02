import { useState } from "react";
import type { Shared } from "../App";
import { api, ApiError, type AttackOut } from "../api";
import { useI18n } from "../i18n";
import { useRefusalText } from "./common";

const KINDS = ["forged", "duplicate", "stranger", "overrate", "principal", "replay", "classical"] as const;
type Row = { state: "idle" | "busy" | "done" | "error"; out?: AttackOut; error?: string };

export function AttackView(_: Shared) {
  const { t } = useI18n();
  const refusal = useRefusalText();
  const [rows, setRows] = useState<Record<string, Row>>({});

  async function run(k: string) {
    setRows((r) => ({ ...r, [k]: { state: "busy" } }));
    try {
      const out = await api.attack(k);
      setRows((r) => ({ ...r, [k]: { state: "done", out } }));
    } catch (e) {
      const text = e instanceof ApiError && e.code === "network" ? t("err.network") : (e as Error).message;
      setRows((r) => ({ ...r, [k]: { state: "error", error: text } }));
    }
  }

  return (
    <div className="page attack">
      <h1>{t("attack.title")}</h1>
      <p className="lede">{t("attack.lede")}</p>
      <button type="button" className="btn btn-primary" onClick={() => KINDS.forEach((k, i) => setTimeout(() => run(k), i * 150))}>
        {t("attack.runAll")}
      </button>
      <ul className="attacks">
        {KINDS.map((k) => {
          const r = rows[k] ?? { state: "idle" };
          return (
            <li key={k} className={`attack-row is-${r.state}${r.out?.refused ? " is-refused" : ""}${r.out?.accepted ? " is-accepted" : ""}`} data-kind={k}>
              <div className="attack-text">
                <h2>{t(`attack.${k}.title`)}</h2>
                <p>{t(`attack.${k}.body`)}</p>
              </div>
              <button type="button" className="btn btn-small" disabled={r.state === "busy"} onClick={() => run(k)}>
                {r.state === "busy" ? t("attack.running") : t("attack.run")}
              </button>
              <div className="attack-result" aria-live="polite">
                {r.out?.refused && (
                  <p className="verdict">
                    <strong>{t("attack.refused")}</strong>{" "}
                    <code>{r.out.refused.errorName}</code>
                    <span className="verdict-why">{refusal(r.out.refused)}</span>
                  </p>
                )}
                {r.out?.accepted && <p className="verdict bad">{t("attack.accepted")}</p>}
                {k === "classical" && r.out?.detail.chain && (
                  <div className="classical">
                    <p>{t("attack.classical.ecdsa", { bytes: r.out.detail.ecdsaBytes ?? "?" })}</p>
                    <p><strong>{t("attack.classical.chain", { reason: "" })}</strong> <code className="wrap">{r.out.detail.chain}</code></p>
                    <p>{t("attack.classical.balance", { before: r.out.detail.balanceBefore ?? "?", after: r.out.detail.balanceAfter ?? "?" })}</p>
                  </div>
                )}
                {r.state === "error" && <p className="status bad">{r.error}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
