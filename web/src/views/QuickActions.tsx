import { useState } from "react";
import { api, ApiError, type AttackOut, type ReleaseOut } from "../api";
import { txUrl } from "../format";
import { useI18n } from "../i18n";
import { useRefusalText } from "./common";

const KINDS = ["forged", "duplicate", "stranger", "overrate", "principal", "replay"] as const;

/** The three things a judge wants first, on the first screen: try to empty it, release with two trustees, give. */
export function QuickActions({ purpose, refresh }: { purpose?: string; refresh: () => void }) {
  const { t } = useI18n();
  const refusal = useRefusalText();
  const [attacks, setAttacks] = useState<AttackOut[] | "busy">();
  const [release, setRelease] = useState<ReleaseOut | "busy">();
  const [gift, setGift] = useState<{ tx: string } | "busy">();
  const [error, setError] = useState<Record<string, string>>({});
  const fail = (k: string, e: unknown) =>
    setError((x) => ({ ...x, [k]: e instanceof ApiError && e.code === "network" ? t("err.network") : (e as Error).message }));

  async function runAttacks() {
    setAttacks("busy"); setError((x) => ({ ...x, attacks: "" }));
    try { setAttacks(await Promise.all(KINDS.map((k) => api.attack(k)))); } catch (e) { setAttacks(undefined); fail("attacks", e); }
  }
  async function runRelease() {
    if (!purpose) return;
    setRelease("busy"); setError((x) => ({ ...x, release: "" }));
    try { setRelease(await api.release(0.001, purpose)); refresh(); } catch (e) { setRelease(undefined); fail("release", e); }
  }
  async function runGift() {
    setGift("busy"); setError((x) => ({ ...x, gift: "" }));
    try { setGift(await api.donate("give", 0.01, "")); refresh(); } catch (e) { setGift(undefined); fail("gift", e); }
  }

  return (
    <section className="quick" aria-labelledby="quick-h">
      <h2 id="quick-h">{t("quick.title")}</h2>
      <div className="quick-grid">
        <div className="quick-item quick-attack">
          <button type="button" className="btn btn-primary" disabled={attacks === "busy"} onClick={runAttacks}>{t("quick.attack")}</button>
          {attacks === "busy" && <p className="status" role="status">{t("attack.running")}</p>}
          {Array.isArray(attacks) && (
            <ul className="quick-list" aria-live="polite">
              {attacks.map((a) => (
                <li key={a.kind} className={a.refused ? "refused" : "accepted"}>
                  <span>{t(`attack.${a.kind}.title`)}</span>
                  {a.refused ? <code title={refusal(a.refused)}>{a.refused.errorName}</code> : <strong>{t("attack.accepted")}</strong>}
                </li>
              ))}
            </ul>
          )}
          {error.attacks && <p className="status bad" role="alert">{error.attacks}</p>}
        </div>
        <div className="quick-item">
          <button type="button" className="btn btn-primary" disabled={release === "busy" || !purpose} onClick={runRelease}>{t("quick.release")}</button>
          {release === "busy" && <p className="status" role="status">{t("trustees.release.sending")}</p>}
          {release && release !== "busy" && release.tx && (
            <div role="status">
              {release.signatures.map((s, i) => <p key={s.signer} className="seal">{t("quick.seal", { n: i + 1 })}</p>)}
              <p className="status ok small">0.001 QOR → {t("who.school")} · <a href={txUrl(release.tx)} target="_blank" rel="noopener">{t("give.viewTx")}</a></p>
            </div>
          )}
          {release && release !== "busy" && release.refused && <p className="status bad">{t("trustees.release.refused", { reason: refusal(release.refused) })}</p>}
          {error.release && <p className="status bad" role="alert">{error.release}</p>}
        </div>
        <div className="quick-item">
          <button type="button" className="btn btn-primary" disabled={gift === "busy"} onClick={runGift}>{t("quick.give")}</button>
          {gift === "busy" && <p className="status" role="status">{t("give.sending")}</p>}
          {gift && gift !== "busy" && (
            <p className="status ok" role="status">{t("give.done", { kind: t("ledger.income") })} <a href={txUrl(gift.tx)} target="_blank" rel="noopener">{t("give.viewTx")}</a></p>
          )}
          {error.gift && <p className="status bad" role="alert">{error.gift}</p>}
        </div>
      </div>
    </section>
  );
}
