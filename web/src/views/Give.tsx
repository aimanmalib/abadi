import { useState } from "react";
import type { Shared } from "../App";
import { api, ApiError } from "../api";
import { txUrl } from "../format";
import { useI18n } from "../i18n";
import { giftWithQorex, qorexAccount, qorexAppLink, qorexNative } from "../qorex";
import { noteHash } from "../../../src/shared/gift";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "done"; tx: string; as: "endow" | "give" } | { kind: "error"; text: string };

export function GiveView({ config, refresh }: Shared) {
  const { t } = useI18n();
  const sizes = config?.limits.giftQor ?? [0.01, 0.02, 0.05];
  const [kind, setKind] = useState<"endow" | "give">("endow");
  const [amount, setAmount] = useState<number>(sizes[0]!);
  const [note, setNote] = useState("");
  const [demo, setDemo] = useState<Status>({ kind: "idle" });
  const [wallet, setWallet] = useState<Status>({ kind: "idle" });
  const [account, setAccount] = useState<string>();
  const native = typeof window !== "undefined" ? qorexNative() : null;

  const errText = (e: unknown) =>
    e instanceof ApiError ? (e.code === "network" ? t("err.network") : e.message) : t("err.generic", { message: (e as Error).message ?? String(e) });

  async function giveDemo() {
    setDemo({ kind: "busy" });
    try {
      const out = await api.donate(kind, amount, note);
      setDemo({ kind: "done", tx: out.tx, as: kind });
      refresh();
    } catch (e) {
      setDemo({ kind: "error", text: errText(e) });
    }
  }

  async function giveQorex() {
    if (!native || !config) return;
    setWallet({ kind: "busy" });
    try {
      const acc = await qorexAccount(native, config.nativeChainId);
      setAccount(acc.native);
      const out = await giftWithQorex(native, {
        chainId: config.nativeChainId, fund: config.fund.address, kind, uqor: BigInt(Math.round(amount * 1e6)), note: noteHash(note), gas: 700_000,
      });
      if (out.code !== 0) throw new Error(`code ${out.code}`);
      setWallet({ kind: "done", tx: out.txHash, as: kind });
      refresh();
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      setWallet({ kind: "error", text: /execution reverted|crossvm 14/.test(msg) ? t("give.qorex.noKey") : errText(e) });
    }
  }

  const result = (s: Status) =>
    s.kind === "busy" ? <p className="status" role="status">{t("give.sending")}</p>
    : s.kind === "done" ? (
      <p className="status ok" role="status">
        {t("give.done", { kind: t(s.as === "endow" ? "ledger.principal" : "ledger.income") })}{" "}
        <a href={txUrl(s.tx)} target="_blank" rel="noopener">{t("give.viewTx")}</a>
      </p>
    ) : s.kind === "error" ? <p className="status bad" role="alert">{s.text}</p> : null;

  return (
    <div className="page give">
      <h1>{t("give.title")}</h1>
      <p className="lede">{t("give.lede")}</p>
      <fieldset className="choice">
        <legend className="sr-only">{t("give.title")}</legend>
        {(["endow", "give"] as const).map((k) => (
          <label key={k} className={`choice-card choice-${k}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            <span className="choice-title">{t(`give.kind.${k}`)}</span>
            <span className="choice-note">{t(`give.kind.${k}Note`)}</span>
          </label>
        ))}
      </fieldset>
      <div className="field">
        <span className="field-label" id="amount-l">{t("give.amount")}</span>
        <div className="seg" role="radiogroup" aria-labelledby="amount-l">
          {sizes.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={amount === s} onClick={() => setAmount(s)}>{s} QOR</button>
          ))}
        </div>
      </div>
      <label className="field">
        <span className="field-label">{t("give.note")}</span>
        <input type="text" maxLength={80} value={note} placeholder={t("give.notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="ways">
        <section className="way">
          <h2>{t("give.demo.title")}</h2>
          <p>{t("give.demo.body")}</p>
          <button type="button" className="btn btn-primary" disabled={demo.kind === "busy"} onClick={giveDemo}>
            {t("give.demo.button", { amount })}
          </button>
          {result(demo)}
        </section>
        <section className="way">
          <h2>{t("give.qorex.title")}</h2>
          <p>{t("give.qorex.body")}</p>
          {native ? (
            <button type="button" className="btn btn-qorex" disabled={wallet.kind === "busy" || !config} onClick={giveQorex}>
              {t("give.qorex.button", { amount })}
            </button>
          ) : (
            <>
              <p className="muted">{t("give.qorex.none")}</p>
              <a className="btn" href={qorexAppLink(location.href)}>{t("give.qorex.openApp")}</a>
            </>
          )}
          <p className="small"><a href="/poster" onClick={(e) => { e.preventDefault(); history.pushState(null, "", "/poster"); dispatchEvent(new PopStateEvent("popstate")); }}>{t("poster.link")}</a></p>
          {account && <p className="muted small">{t("give.qorex.account", { account })}</p>}
          {result(wallet)}
        </section>
      </div>
    </div>
  );
}
