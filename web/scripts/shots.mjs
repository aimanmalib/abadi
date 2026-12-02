// Screenshots of each view, desktop Chromium and iPhone 13 WebKit (node scripts/shots.mjs <base> <outdir>).
import { chromium, webkit, devices } from "@playwright/test";
const [base = "http://127.0.0.1:8797", out = "shots"] = process.argv.slice(2);
const routes = ["/", "/give", "/trustees", "/try", "/ledger"];
for (const [name, type, opts] of [["desk", chromium, { viewport: { width: 1280, height: 900 } }], ["ios", webkit, devices["iPhone 13"]]]) {
  const b = await type.launch();
  const page = await b.newPage(opts);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const r of routes) {
    await page.goto(base + r, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${name}${r.replace(/\//g, "_") || "_"}.png`, fullPage: true });
  }
  const sw = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log(name, "horizontal overflow:", sw, "errors:", errors.slice(0, 3));
  await b.close();
}
