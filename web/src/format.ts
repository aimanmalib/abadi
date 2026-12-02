export function qor(wei: string | bigint, digits = 4): string {
  const v = typeof wei === "bigint" ? wei : BigInt(wei || "0");
  const whole = v / 10n ** 18n;
  const frac = (v % 10n ** 18n).toString().padStart(18, "0").slice(0, digits).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export function short(addr: string, head = 6, tail = 4): string {
  return addr.length > head + tail + 1 ? `${addr.slice(0, head)}…${addr.slice(-tail)}` : addr;
}

export function txUrl(hash: string): string {
  return `/go/tx/${hash}`;
}

export function when(unix: number, lang: string): string {
  return new Date(unix * 1000).toLocaleString(lang === "ms" ? "ms-MY" : "en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC";
}
