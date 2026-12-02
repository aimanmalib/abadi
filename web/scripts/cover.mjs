// Cover image (1920x1080) and link preview (1200x630) from the live fund page screenshot
// (node scripts/cover.mjs after scripts/readme-shots.mjs).
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const img = (p) => "data:image/png;base64," + readFileSync(new URL(p, import.meta.url)).toString("base64");
const shot = img("../../docs/images/screenshot-desktop.png");
const phone = img("../../docs/images/screenshot-mobile-ms.png");
const icon = img("../public/icon-512.png");
const fonts = ["spectral/files/spectral-latin-700-normal.woff2", "public-sans/files/public-sans-latin-400-normal.woff2", "public-sans/files/public-sans-latin-600-normal.woff2"]
  .map((f) => "data:font/woff2;base64," + readFileSync(new URL(`../node_modules/@fontsource/${f}`, import.meta.url)).toString("base64"));
const html = (w, h) => `<!doctype html><style>
@font-face{font-family:S;src:url(${fonts[0]})}@font-face{font-family:P;src:url(${fonts[1]})}@font-face{font-family:P;font-weight:600;src:url(${fonts[2]})}
*{box-sizing:border-box}body{margin:0;width:${w}px;height:${h}px;background:#e7ece9;color:#16302a;font-family:P;overflow:hidden;position:relative}
.l{position:absolute;left:${w * 0.05}px;top:${h * 0.1}px;width:${w * 0.38}px}
.b{display:flex;align-items:center;gap:${w * 0.012}px;font:700 ${h * 0.06}px S}.b img{width:${h * 0.085}px}
h1{font:700 ${h * 0.058}px/1.12 S;margin:${h * 0.05}px 0 ${h * 0.03}px}
p{font-size:${h * 0.03}px;line-height:1.45;color:#4c625c;margin:0 0 ${h * 0.02}px}
.f{display:flex;gap:${w * 0.01}px;flex-wrap:wrap;margin-top:${h * 0.04}px}.f span{font:600 ${h * 0.022}px P;padding:${h * 0.01}px ${h * 0.016}px;border:2px solid #3f5b54;border-radius:999px}
.s{position:absolute;right:${-w * 0.03}px;top:${h * 0.1}px;width:${w * 0.52}px;border-radius:14px;box-shadow:0 30px 60px rgba(22,48,42,.25);border:1px solid #c6d1cc}
.m{position:absolute;right:${w * 0.33}px;bottom:${-h * 0.05}px;width:${w * 0.13}px;border-radius:22px;border:6px solid #16302a;box-shadow:0 20px 40px rgba(22,48,42,.3)}
.t{position:absolute;left:0;right:0;bottom:0;height:${h * 0.055}px;background:#2b453f;color:#e9f1ee;font:600 ${h * 0.022}px/${h * 0.055}px P;padding-left:${w * 0.05}px}
</style><div class="l"><div class="b"><img src="${icon}">Abadi</div>
<h1>An endowment that lasts forever needs keys that outlast Q‑Day.</h1>
<p>The principal never leaves. Income leaves only with two of three trustees' ML-DSA-87 signatures, checked on chain with pqcVerify, and never faster than a fixed rate.</p>
<div class="f"><span>2 of 3 ML-DSA-87</span><span>QoreX</span><span>English · Bahasa Melayu</span></div></div>
<img class="s" src="${shot}"><img class="m" src="${phone}">
<div class="t">QoreChain testnet · Build Before Q-Day · Quantum Pass</div>`;
const b = await chromium.launch();
for (const [w, h, out] of [[1920, 1080, "../../docs/images/abadi-cover.png"], [1200, 630, "../public/og.png"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html(w, h));
  await p.waitForTimeout(500);
  await p.screenshot({ path: new URL(out, import.meta.url).pathname });
  await p.close();
}
await b.close();
console.log("cover written");
