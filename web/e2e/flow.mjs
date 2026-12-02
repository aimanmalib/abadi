// The judge's path, clicked on a running site (node e2e/flow.mjs <base> [chromium|webkit] [--write]).
// Without --write it presses only the read-only checks (the six attacks and the ledger); with --write it also
// gives as the demo donor and releases as trustees 1 and 2 (two real testnet transactions).
import { chromium, webkit, devices } from "@playwright/test";

const [base = "https://abadi.sasateguh.com", which = "webkit"] = process.argv.slice(2);
const write = process.argv.includes("--write");
const type = which === "chromium" ? chromium : webkit;
const opts = which === "chromium" ? { viewport: { width: 1280, height: 900 } } : devices["iPhone 13"];
const steps = [];
const ok = (name, pass, detail = "") => { steps.push({ name, pass, detail }); console.log(`${pass ? "ok  " : "FAIL"} ${name} ${detail}`); };

const browser = await type.launch();
const page = await browser.newPage(opts);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const nav = async (label) => {
  const sel = which === "chromium" ? `nav.nav-desktop >> text=${label}` : `nav.nav-mobile >> text=${label}`;
  await page.locator(sel).click();
};

await page.goto(base + "/", { waitUntil: "networkidle" });
await page.locator(".fig-principal .num").waitFor({ timeout: 30_000 });
ok("fund page shows the principal", true, `${await page.locator(".fig-principal .num").innerText()} QOR`);
ok("no horizontal scroll", !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
const manifest = await page.evaluate(async () => (await fetch("/manifest.webmanifest")).json());
ok("manifest has 192 and 512 icons", manifest.icons.some((i) => i.sizes === "192x192") && manifest.icons.some((i) => i.sizes === "512x512"));

// The first screen: six attacks without changing tabs.
await page.getByRole("button", { name: "Try to empty it (6 attacks)" }).click();
await page.waitForFunction(() => document.querySelectorAll(".quick-list li.refused").length === 6, null, { timeout: 120_000 }).catch(() => {});
ok("first screen: six refusals", (await page.locator(".quick-list li.refused").count()) === 6);
if (write) {
  const before = await page.locator(".fig-income .num").innerText();
  await page.getByRole("button", { name: "Give 0.01 QOR (no wallet)" }).click();
  await page.locator(".quick-item .status.ok, .quick-item .status.bad").first().waitFor({ timeout: 120_000 });
  await page.waitForTimeout(2500);
  ok("first screen: gift raises the income", (await page.locator(".fig-income .num").innerText()) !== before, `${before} -> ${await page.locator(".fig-income .num").innerText()}`);
}

await nav("Try to empty it");
await page.getByRole("button", { name: "Try all seven" }).click();
await page.waitForFunction(() => document.querySelectorAll(".attack-row.is-refused").length === 7, null, { timeout: 120_000 }).catch(() => {});
const names = await page.locator(".attack-row .verdict code").allInnerTexts();
ok("seven refusals from the contract and the chain", names.length === 7, names.join(","));

if (write) {
  await nav("Trustees");
  await page.getByRole("button", { name: "Sign as trustees 1 and 2 and release" }).click();
  await page.locator(".released, .status.bad").first().waitFor({ timeout: 120_000 });
  const seals = await page.locator(".sig .seal").count();
  ok("release with two ML-DSA-87 signatures", seals === 2, (await page.locator(".released a").getAttribute("href")) ?? "");
  await nav("Give");
  await page.getByRole("button", { name: /as the demo donor/ }).click();
  await page.locator(".way .status.ok, .way .status.bad").first().waitFor({ timeout: 120_000 });
  ok("gift as the demo donor", (await page.locator(".way .status.ok").count()) === 1, (await page.locator(".way .status a").first().getAttribute("href")) ?? "");
}

await nav("Ledger");
await page.locator(".row").first().waitFor({ timeout: 60_000 });
ok("ledger lists gifts and releases", (await page.locator(".row-release").count()) > 0 && (await page.locator(".row-principal, .row-income").count()) > 0);
await page.locator("button.lang").click();
ok("Malay switch", (await page.locator("h1").innerText()) === "Lejar");
ok("no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));
await browser.close();
console.log(JSON.stringify({ base, browser: which, write, at: new Date().toISOString(), steps }));
process.exit(steps.every((s) => s.pass) ? 0 : 1);
