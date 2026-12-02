import { useEffect, useState } from "react";
import type { Shared } from "../App";
import { api, ApiError, type ReleaseOut } from "../api";
import { short, txUrl } from "../format";
import { useI18n } from "../i18n";
import { qorexAccount, qorexNative, signWithQorex } from "../qorex";
import { useRefusalText } from "./common";

const AMOUNTS = [0.001, 0.002, 0.005];

export function TrusteesView({ config, refresh }: Shared) {
  const { t } = useI18n();
  const refusal = useRefusalText();
  const purposes = config?.limits.purposes ?? [];
  const [purpose, setPurpose] = useState<string>("");
  const [amount, setAmount] = useState(AMOUNTS[0]!);
  const [preview, setPreview] = useState<{ nonce: string; data: string; messageText: string }>();
  const [busy, setBusy] = useState<"" | "demo" | "qorex">("");
  const [out, setOut] = useState<ReleaseOut>();
  const [error, setError] = useState<{ from: "demo" | "qorex"; text: string }>();
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const native = qorexNative();

  useEffect(() => { if (!purpose && purposes[0]) setPurpose(purposes[0]); }, [purposes, purpose]);
  useEffect(() => { fetch("/api/trustees").then((r) => r.json()).then((j) => setReady(j.ready ?? {}), () => {}); }, []);
  useEffect(() => {
    if (!purpose) return;
    let live = true;
    api.preview(amount, purpose).then((p) => live && setPreview(p), () => live && setPreview(undefined));
    return () => { live = false; };
  }, [amount, purpose, out]);

  const fail = (from: "demo" | "qorex", e: unknown) => setError({ from, text: e instanceof ApiError && e.code === "network" ? t("err.network") : (e as Error).message });

  async function release() {
    setBusy("demo"); setOut(undefined); setError(undefined);
    try { setOut(await api.release(amount, purpose)); refresh(); } catch (e) { fail("demo", e); } finally { setBusy(""); }
  }

  async function releaseWithQorex() {
    if (!native || !config) return;
    setBusy("qorex"); setOut(undefined); setError(undefined);
    try {
      const acc = await qorexAccount(native, config.nativeChainId);
      const t3 = config.trustees[2]!;
      if (acc.evm.toLowerCase() !== t3.evm.toLowerCase()) throw new Error(t("release.qorex.notTrustee", { account: acc.native }));
      const p = await api.preview(amount, purpose);
      const sig = await signWithQorex(native, config.nativeChainId, acc.native, p.data);
      setOut(await api.cosign(amount, purpose, p.nonce, sig));
      refresh();
    } catch (e) { fail("qorex", e); } finally { setBusy(""); }
  }

  const name = (evm: string) => {
    const i = config?.trustees.findIndex((x) => x.evm.toLowerCase() === evm.toLowerCase()) ?? -1;
    return i >= 0 ? t("who.trustee", { n: i + 1 }) : short(evm);
  };

  return (
    <div className="page trustees">
      <h1>{t("trustees.title")}</h1>
      <p className="lede">{t("trustees.lede")}</p>
      <ol className="trustee-list">
        {config?.trustees.map((tr, i) => (
          <li key={tr.evm} className={`trustee trustee-${tr.holder}`}>
            <span className="trustee-name">{t("who.trustee", { n: i + 1 })}</span>
            <code title={tr.native}>{short(tr.native, 10, 6)}</code>
            <span className="trustee-holder">{t(`trustees.holder.${tr.holder ?? "demo"}`)}</span>
            {ready[tr.evm.toLowerCase()] && <span className="seal">{t("trustees.ready")}</span>}
          </li>
        ))}
      </ol>

      <section className="release" aria-labelledby="rel-h">
        <h2 id="rel-h">{t("trustees.release.title")}</h2>
        <label className="field">
          <span className="field-label">{t("trustees.release.purpose")}</span>
          <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            {purposes.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <div className="field">
          <span className="field-label" id="rel-amount">{t("trustees.release.amount")}</span>
          <div className="seg" role="radiogroup" aria-labelledby="rel-amount">
            {AMOUNTS.map((a) => <button key={a} type="button" role="radio" aria-checked={amount === a} onClick={() => setAmount(a)}>{a} QOR</button>)}
          </div>
        </div>
        <p className="muted small">{t("trustees.release.to")}: <code>{config ? short(config.school.native, 10, 6) : "…"}</code></p>
        {preview && (
          <details className="signbytes">
            <summary>{t("trustees.release.preview")} · {t("trustees.release.nonce")} {preview.nonce}</summary>
            <code className="wrap">{preview.messageText}</code>
          </details>
        )}
        <button type="button" className="btn btn-primary" disabled={!!busy || !purpose} onClick={release}>{t("trustees.release.button")}</button>
        {busy === "demo" && <p className="status" role="status">{t("trustees.release.sending")}</p>}
        {error?.from === "demo" && <p className="status bad" role="alert">{error.text}</p>}
        {out?.refused && <p className="status bad" role="alert">{t("trustees.release.refused", { reason: refusal(out.refused) })}</p>}
        {out?.tx && (
          <div className="released" role="status">
            <p className="status ok">{t("trustees.release.done")} <a href={txUrl(out.tx)} target="_blank" rel="noopener">{t("give.viewTx")}</a></p>
            <ul className="sigs">
              {out.signatures.map((s) => (
                <li key={s.signer} className="sig">
                  <span className="seal">{t("trustees.release.checked")}</span>
                  <span>{name(s.signer)}</span>
                  <span className="muted small">{t("trustees.release.bytes", { bytes: s.bytes.toLocaleString("en") })} · sha256 <code>{s.sha256.slice(0, 16)}…</code></span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="release qorex-trustee" aria-labelledby="q-h">
        <h2 id="q-h">{t("release.qorex.title")}</h2>
        <p>{t("release.qorex.body")}</p>
        {native ? (
          <button type="button" className="btn btn-qorex" disabled={!!busy || !purpose} onClick={releaseWithQorex}>{t("release.qorex.button")}</button>
        ) : (
          <p className="muted">{t("give.qorex.none")}</p>
        )}
        {busy === "qorex" && <p className="status" role="status">{t("trustees.release.sending")}</p>}
        {error?.from === "qorex" && <p className="status bad" role="alert">{error.text}</p>}
      </section>
    </div>
  );
}
