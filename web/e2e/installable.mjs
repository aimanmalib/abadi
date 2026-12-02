// Chrome's own installability check for the live site (node e2e/installable.mjs [base]): no errors = installable PWA.
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "https://abadi.sasateguh.com";
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(base + "/", { waitUntil: "networkidle" });
await p.waitForFunction(() => navigator.serviceWorker?.controller !== undefined, null, { timeout: 15000 }).catch(() => {});
await p.reload({ waitUntil: "networkidle" });
const cdp = await p.context().newCDPSession(p);
const r = await cdp.send("Page.getInstallabilityErrors");
const sw = await p.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL ?? null);
console.log(JSON.stringify({ base, at: new Date().toISOString(), installabilityErrors: r.installabilityErrors, serviceWorker: sw }));
await b.close();
process.exit(r.installabilityErrors.length ? 1 : 0);
