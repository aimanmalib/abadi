import type { Shared } from "../App";
import { qor, short } from "../format";
import { useI18n } from "../i18n";
import { useCountdown, rateText } from "./common";
import { QuickActions } from "./QuickActions";
import { InstallButton } from "./Install";

/** The fund drawn as layers: bedrock principal, a band of income above it, this hour's allowance marked in the income. */
function Strata({ principal, income, allowance }: { principal: bigint; income: bigint; allowance: bigint }) {
  const { t } = useI18n();
  const total = principal + income;
  const incomeShare = total > 0n ? Math.max(0.12, Math.min(0.5, Number((income * 1000n) / total) / 1000)) : 0.12;
  const allowShare = income > 0n ? Math.min(1, Number(((allowance < income ? allowance : income) * 1000n) / income) / 1000) : 0;
  return (
    <figure className="strata" aria-label={t("fund.column.aria")}>
      <div className="strata-col">
        <div className="strata-income" style={{ flexGrow: incomeShare }}>
          <div className="strata-allow" style={{ height: `${Math.max(allowShare * 100, allowance > 0n ? 6 : 0)}%` }} />
        </div>
        <div className="strata-principal" style={{ flexGrow: 1 - incomeShare }}>
          <svg className="strata-lock" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="11" width="14" height="10" rx="1.5" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        </div>
      </div>
    </figure>
  );
}

export function FundView({ config, state, stateError, go, refresh }: Shared) {
  const { t } = useI18n();
  const left = useCountdown(state?.epochEndsAt, state?.readAt);
  const rate = config ? rateText(config.settings.rateBps) : "1%";
  const epoch = t("unit.hour");
  return (
    <div className="fund">
      <section className="fund-hero">
        <div className="fund-copy">
          <h1>{t("fund.title")}</h1>
          <p className="lede">{t("fund.lede", { rate, epoch })}</p>
        </div>
        {state ? (
          <div className="fund-figures">
            <Strata principal={BigInt(state.principal)} income={BigInt(state.income)} allowance={BigInt(state.allowance)} />
            <dl className="figures">
              <div className="fig fig-income">
                <dt>{t("fund.income")}</dt>
                <dd><span className="num">{qor(state.income)}</span> QOR</dd>
                <dd className="fig-note">{t("fund.incomeNote")}</dd>
              </div>
              <div className="fig fig-allow">
                <dt>{t("fund.allowance")}</dt>
                <dd><span className="num">{qor(state.allowance)}</span> QOR</dd>
                <dd className="fig-note">{t("fund.allowanceNote", { rate, epoch, left })}</dd>
              </div>
              <div className="fig fig-principal">
                <dt>{t("fund.principal")}</dt>
                <dd><span className="num">{qor(state.principal)}</span> QOR</dd>
                <dd className="fig-note">{t("fund.principalNote")}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="loading" role="status">{stateError ? t("fund.readError") : t("fund.reading")}</p>
        )}
        <div className="cta-row">
          <a className="btn btn-primary" href="/give" onClick={(e) => { e.preventDefault(); go("/give"); }}>{t("fund.give")}</a>
          <a className="btn" href="/try" onClick={(e) => { e.preventDefault(); go("/try"); }}>{t("fund.try")}</a>
          <InstallButton />
        </div>
        {state && config && (
          <p className="fund-meta">
            {t("fund.released")}: {qor(state.totalReleased)} QOR · {t("fund.gifts", { n: state.donationCount })} · {t("fund.releases", { n: state.nonce })}
            {BigInt(state.pending) > 0n && <> · {t("fund.pending")}: {qor(state.pending)} QOR</>}
            <br />
            {t("fund.contract")}: <code title={config.fund.address}>{short(config.fund.address, 8, 6)}</code>
          </p>
        )}
      </section>
      <QuickActions purpose={config?.limits.purposes[0]} refresh={refresh} />
      <section className="rules" aria-labelledby="rules-h">
        <h2 id="rules-h">{t("fund.rules.title")}</h2>
        <ul>
          {[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`fund.rules.${n}`, { rate, epoch })}</li>)}
        </ul>
      </section>
      <section className="why" aria-labelledby="why-h">
        <h2 id="why-h">{t("fund.why.title")}</h2>
        <p>{t("fund.why.body")}</p>
      </section>
    </div>
  );
}
