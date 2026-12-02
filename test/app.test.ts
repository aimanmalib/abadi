import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ActionError } from "../src/server/actions.js";
import { createApp } from "../src/server/app.js";
import { RateLimiter } from "../src/server/limits.js";

let server: Server;
let base = "";
const dir = mkdtempSync(join(tmpdir(), "abadi-app-"));
const calls: string[] = [];
let paused = false;

beforeAll(async () => {
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>Abadi</title>");
  writeFileSync(join(dir, "sw.js"), "self.addEventListener('fetch',()=>{})");
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets", "a.js"), "1");
  const app = createApp({
    reader: { getState: async () => ({ nonce: 1 }) as any, getLedger: async () => ({ gifts: [], payouts: [] }) },
    actions: {
      donate: async (kind, qor) => { calls.push(`donate ${kind} ${qor}`); return { tx: "AB", height: 1, kind, qor, donor: "qor1" }; },
      release: async (qor) => { calls.push(`release ${qor}`); return { tx: "CD", height: 2, nonce: "1", data: "0x", signatures: [] } as any; },
      preview: async () => ({}) as any,
      cosign: async () => ({}) as any,
      trusteesReady: async () => ({ "0x1": true }),
      attack: async (kind) => { if (kind === "replay") throw new ActionError("nothing", 409, "nothing_to_replay"); return { kind, refused: { errorName: "BadSignature", args: [] }, detail: {} }; },
    },
    writes: new RateLimiter({ perIpWrites: 2, perIpWindowMinutes: 30, dailyWrites: 100 }),
    checks: new RateLimiter({ perIpWrites: 100, perIpWindowMinutes: 10, dailyWrites: 1000 }),
    funds: async () => ({ paused, relayQor: 10, donorQor: 2 }),
    publicConfig: { fund: { address: "0x1" } },
    trustees: ["0x1", "0x2", "0x3"],
    staticDir: dir,
  });
  server = createServer((q, s) => void app(q, s));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (p: string, body: unknown) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("app", () => {
  it("serves the page for app routes, never caches sw.js or the page, caches hashed assets", async () => {
    const page = await fetch(`${base}/trustees`);
    expect(page.status).toBe(200);
    expect(page.headers.get("cache-control")).toContain("no-store");
    expect(page.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    const sw = await fetch(`${base}/sw.js`);
    expect(sw.headers.get("cache-control")).toContain("no-store");
    expect(sw.headers.get("service-worker-allowed")).toBe("/");
    expect((await fetch(`${base}/assets/a.js`)).headers.get("cache-control")).toContain("immutable");
    expect((await fetch(`${base}/missing.png`)).status).toBe(404);
    expect(await (await fetch(`${base}/..%2f..%2fetc/passwd`)).text()).not.toContain("root:");
  });

  it("checks attacks and refuses unknown kinds", async () => {
    expect(await (await post("/api/attack", { kind: "forged" })).json()).toMatchObject({ refused: { errorName: "BadSignature" } });
    expect((await post("/api/attack", { kind: "drain" })).status).toBe(400);
    const r = await post("/api/attack", { kind: "replay" });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ code: "nothing_to_replay" });
  });

  it("limits writes per visitor and pauses when the demo accounts run low", async () => {
    expect((await post("/api/donate", { kind: "endow", qor: 0.01 })).status).toBe(200);
    expect((await post("/api/release", { qor: 0.001, purpose: "x" })).status).toBe(200);
    const third = await post("/api/donate", { kind: "give", qor: 0.01 });
    expect(third.status).toBe(429);
    expect(calls).toEqual(["donate endow 0.01", "release 0.001"]);
    expect((await post("/api/donate", { kind: "steal", qor: 1 })).status).toBe(400);
    paused = true;
    const p = await fetch(`${base}/api/donate`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9" }, body: JSON.stringify({ kind: "give", qor: 0.01 }) });
    expect(p.status).toBe(503);
  });

  it("redirects explorer links with the testnet flag", async () => {
    const r = await fetch(`${base}/go/tx/${"ab".repeat(32)}`, { redirect: "manual" });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`https://explore.qore.network/tx/${"AB".repeat(32)}?network=testnet`);
  });
});

describe("request size", () => {
  it("accepts a body carrying one ML-DSA-87 signature in hex (9,256 characters)", async () => {
    const r = await post("/api/release/cosign", { qor: 0.001, purpose: "x", nonce: "1", signature: `0x${"ab".repeat(4627)}` });
    expect(r.status).not.toBe(413);
  });
});
