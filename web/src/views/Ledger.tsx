import { useEffect, useState } from "react";
import type { Shared } from "../App";
import { api, type GiftRow, type PayoutRow } from "../api";
import { qor, short, txUrl, when } from "../format";
import { useI18n } from "../i18n";

export function LedgerView({ config, state }: Shared) {
  const { t, lang } = useI18n();
  const [data, setData] = useState<{ gifts: GiftRow[]; payouts: PayoutRow[] }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.ledger().then((d) => { setData(d); setFailed(false); }, () => setFailed(true));
  }, [state?.donationCount, state?.nonce]);

  const who = (evm: string) => {
    const e = evm.toLowerCase();
    if (!config) return short(evm);
    const i = config.trustees.findIndex((x) => x.evm.toLowerCase() === e);
    if (i >= 0) return t("who.trustee", { n: i + 1 });
    if (config.school.evm.toLowerCase() === e) return t("who.school");
    if (config.donor.evm.toLowerCase() === e) return t("who.donor");
    if (config.relay.evm.toLowerCase() === e) return t("who.relay");
    return short(evm);
  };

  return (
    <div className="page ledger">
      <h1>{t("ledger.title")}</h1>
      <p className="lede">{t("ledger.lede")}</p>
      {!data && <p className="loading" role="status">{failed ? t("fund.readError") : t("fund.reading")}</p>}
      {data && (
        <div className="ledger-cols">
          <section aria-labelledby="lg-r">
            <h2 id="lg-r">{t("ledger.releases")}</h2>
            {data.payouts.length === 0 ? <p className="muted">{t("ledger.empty")}</p> : (
              <ul className="rows">
                {data.payouts.map((p) => (
                  <li key={p.id} className="row row-release">
                    <span className="row-amount">−{qor(p.amount, 6)} QOR</span>
                    <span className="row-what">{p.purpose}</span>
                    <span className="row-meta">
                      #{p.id} · {t("ledger.to", { who: who(p.to) })} · {t("ledger.signedBy", { a: who(p.signers[0]), b: who(p.signers[1]) })}
                    </span>
                    <span className="row-meta">{when(p.time, lang)} · {p.tx ? <a href={txUrl(p.tx)} target="_blank" rel="noopener">{short(p.tx, 8, 6)}</a> : t("ledger.block", { n: p.block })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="lg-g">
            <h2 id="lg-g">{t("ledger.gifts")}</h2>
            {data.gifts.length === 0 ? <p className="muted">{t("ledger.empty")}</p> : (
              <ul className="rows">
                {data.gifts.map((g) => (
                  <li key={g.id} className={`row ${g.principal ? "row-principal" : "row-income"}`}>
                    <span className="row-amount">+{qor(g.amount, 6)} QOR</span>
                    <span className="row-what">{t(g.principal ? "ledger.principal" : "ledger.income")} · {t("ledger.from", { who: who(g.donor) })}</span>
                    <span className="row-meta">{when(g.time, lang)} · {g.tx ? <a href={txUrl(g.tx)} target="_blank" rel="noopener">{short(g.tx, 8, 6)}</a> : t("ledger.block", { n: g.block })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
