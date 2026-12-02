// README screenshots from the live site: desktop English fund page, iPhone 13 (WebKit) Malay fund page, and the
// attack page after "Try all seven" (node scripts/readme-shots.mjs [base]).
import { chromium, webkit, devices } from "@playwright/test";
const base = process.argv[2] ?? "https://abadi.sasateguh.com";
const out = new URL("../../docs/images/", import.meta.url).pathname;
const c = await chromium.launch();
const d = await c.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
await d.goto(base + "/?lang=en", { waitUntil: "networkidle" });
await d.locator(".fig-principal .num").waitFor();
await d.waitForTimeout(1500);
await d.screenshot({ path: out + "screenshot-desktop.png" });
await d.goto(base + "/try?lang=en", { waitUntil: "networkidle" });
await d.getByRole("button", { name: "Try all seven" }).click();
await d.waitForFunction(() => document.querySelectorAll(".attack-row.is-refused").length === 7, null, { timeout: 120000 });
await d.setViewportSize({ width: 1280, height: 1180 });
await d.screenshot({ path: out + "screenshot-attacks.png" });
await c.close();
const w = await webkit.launch();
const m = await w.newPage({ ...devices["iPhone 13"] });
await m.goto(base + "/?lang=ms", { waitUntil: "networkidle" });
await m.locator(".fig-principal .num").waitFor();
await m.waitForTimeout(1500);
await m.screenshot({ path: out + "screenshot-mobile-ms.png" });
await w.close();
console.log("written to", out);
