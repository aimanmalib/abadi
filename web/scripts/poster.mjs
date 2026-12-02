// The donation-box poster as a PDF (A4) and a PNG, printed from the live /poster page
// (node scripts/poster.mjs [base]) -> docs/images/abadi-poster.pdf and .png.
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "https://abadi.sasateguh.com";
const out = new URL("../../docs/images/", import.meta.url).pathname;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 900, height: 1300 }, deviceScaleFactor: 2 });
await p.goto(base + "/poster", { waitUntil: "networkidle" });
await p.locator(".poster-qr svg").waitFor();
await p.locator(".poster").screenshot({ path: out + "abadi-poster.png" });
await p.emulateMedia({ media: "print" });
await p.pdf({ path: out + "abadi-poster.pdf", format: "A4", printBackground: true, margin: { top: "0", bottom: "0", left: "0", right: "0" } });
await b.close();
console.log("poster written");
