import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { Shared } from "../App";
import { useI18n } from "../i18n";
import { qorexAppLink } from "../qorex";

/** An A4 poster for a donation box: a QR code that opens the Give page inside the QoreX app on a phone. */
export function PosterView({ config }: Shared) {
  const { t } = useI18n();
  const target = qorexAppLink(`${location.origin}/give`);
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(target, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#16302a", light: "#ffffff" } }).then(setSvg, () => setSvg(""));
  }, [target]);
  return (
    <div className="page poster-page">
      <div className="no-print">
        <h1>{t("poster.title")}</h1>
        <p className="lede">{t("poster.lede")}</p>
        <button type="button" className="btn btn-primary" onClick={() => print()}>{t("poster.print")}</button>
      </div>
      <article className="poster" aria-label={t("poster.title")}>
        <header className="poster-head">
          <svg className="poster-mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="4" y="17" width="24" height="11" rx="1.5" className="mark-stone" />
            <path d="M4 13.5c4-2.4 8 2.4 12 0s8-2.4 12 0" className="mark-water" />
            <path d="M4 8.5c4-2.4 8 2.4 12 0s8-2.4 12 0" className="mark-water" />
          </svg>
          <span>Abadi</span>
        </header>
        <h2 className="poster-title" lang="en">Give to the school's endowment</h2>
        <h2 className="poster-title alt" lang="ms">Beri kepada tabung wakaf sekolah</h2>
        <div className="poster-qr" role="img" aria-label={target} dangerouslySetInnerHTML={{ __html: svg }} />
        <ol className="poster-steps">
          <li lang="en">Scan with your phone's camera. The page opens in the QoreX app. <span lang="ms">Imbas dengan kamera telefon. Laman dibuka dalam apl QoreX.</span></li>
          <li lang="en">Choose principal (kept for good) or income. <span lang="ms">Pilih prinsipal (kekal selama-lamanya) atau pendapatan.</span></li>
          <li lang="en">Approve in QoreX. Your gift is signed with ML-DSA-87 and appears on the ledger. <span lang="ms">Luluskan dalam QoreX. Pemberian anda ditandatangani ML-DSA-87 dan tersenarai dalam lejar.</span></li>
        </ol>
        <p className="poster-fine">
          {config ? `${config.fund.address} · ` : ""}QoreChain testnet (diana) · {location.host}/ledger
        </p>
      </article>
    </div>
  );
}
