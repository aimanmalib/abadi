// The capture for the demo film: presses the demo path once on the live site at 1920x1080 and writes one screenshot per
// scene to video/assets/ plus log.json (what each press returned). The two QoreX scenes reuse the screenshots of the
// real QoreX 0.4.6 run in evidence/qorex/. Run from web/: node ../video/tangkap/tangkap.mjs
import { copyFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../web/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const base = process.argv[2] ?? "https://abadi.sasateguh.com";
const A = new URL("../assets/", import.meta.url).pathname;
const E = new URL("../../evidence/qorex/", import.meta.url).pathname;
const log = { base, at: new Date().toISOString(), scenes: {} };
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const shot = async (name, extra = {}) => {
  await p.waitForTimeout(800);
  await p.screenshot({ path: A + name + ".png" });
  log.scenes[name] = { url: p.url(), ...extra };
  console.log("shot", name, JSON.stringify(extra).slice(0, 160));
};
await p.goto(base + "/?lang=en", { waitUntil: "networkidle" });
await p.locator(".fig-principal .num").waitFor();
await shot("hero", { principal: await p.locator(".fig-principal .num").innerText(), income: await p.locator(".fig-income .num").innerText() });
await p.locator(".rules").scrollIntoViewIfNeeded();
await shot("rules");
await p.goto(base + "/trustees?lang=en", { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Sign as trustees 1 and 2 and release" }).click();
await p.locator(".released").waitFor({ timeout: 120000 });
await p.locator(".released").scrollIntoViewIfNeeded();
await shot("release", { tx: await p.locator(".released a").getAttribute("href"), seals: await p.locator(".sig").allInnerTexts() });
await p.goto(base + "/try?lang=en", { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Try all seven" }).click();
await p.waitForFunction(() => document.querySelectorAll(".attack-row.is-refused").length === 7, null, { timeout: 120000 });
await p.evaluate(() => window.scrollTo(0, 300));
await shot("attack", { refused: await p.locator(".attack-row .verdict code").allInnerTexts() });
await p.goto(base + "/ledger?lang=en", { waitUntil: "networkidle" });
await p.locator(".row").first().waitFor();
await shot("ledger", { releases: await p.locator(".row-release").count(), gifts: await p.locator(".row-principal, .row-income").count() });
await p.goto(base + "/?lang=ms", { waitUntil: "networkidle" });
await p.locator(".fig-principal .num").waitFor();
await shot("hero-ms");
await b.close();
for (const [from, to] of [["4-qorex-gift-popup", "give-popup"], ["5-gift-booked", "give-booked"], ["6-qorex-signarbitrary-popup", "qorex-popup"], ["7-release-trustee1-and-qorex", "qorex-released"]]) {
  copyFileSync(E + from + ".png", A + to + ".png");
  log.scenes[to] = { from: `evidence/qorex/${from}.png`, run: "evidence/qorex-real.json" };
}
writeFileSync(new URL("./log.json", import.meta.url), JSON.stringify(log, null, 1) + "\n");
