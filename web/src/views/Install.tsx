import { useEffect, useState } from "react";
import { useI18n } from "../i18n";

type BIP = Event & { prompt: () => Promise<void> };

/** "Install the app": the browser's own prompt where there is one; on iOS, the Add to Home Screen hint. */
export function InstallButton() {
  const { t } = useI18n();
  const [evt, setEvt] = useState<BIP | null>(null);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator as any).standalone;
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    addEventListener("beforeinstallprompt", on);
    return () => removeEventListener("beforeinstallprompt", on);
  }, []);
  if (evt) return <button type="button" className="btn btn-small" onClick={() => void evt.prompt()}>{t("install.button")}</button>;
  if (ios) return <p className="muted small">{t("install.ios")}</p>;
  return null;
}
