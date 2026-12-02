// HTTP routes: static files of the PWA, the public config, reads of the fund, and the demo's writes.
// Pattern from Tirai's app.ts (Apache-2.0, same author).
import { createReadStream, existsSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";
import { ActionError, ATTACKS, type Actions, type Attack } from "./actions.js";
import { NET } from "./config.js";
import type { FundReader } from "./fund.js";
import type { RateLimiter } from "./limits.js";

export interface AppDeps {
  reader: Pick<FundReader, "getState" | "getLedger">;
  actions: Pick<Actions, "donate" | "release" | "preview" | "attack" | "cosign" | "trusteesReady">;
  trustees: `0x${string}`[];
  writes: Pick<RateLimiter, "take">;
  checks: Pick<RateLimiter, "take">;
  /** The demo accounts' balances: below the floors, writes pause with a clear reason. */
  funds: () => Promise<{ paused: boolean; relayQor: number | null; donorQor: number | null }>;
  publicConfig: Record<string, unknown>;
  staticDir: string;
  log?: (line: string) => void;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4", ".webmanifest": "application/manifest+json",
};

export const SECURITY: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
    "connect-src 'self' https://api-testnet.qore.host https://evm-testnet.qore.host https://rpc-testnet.qore.host; " +
    "media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

function ipOf(req: IncomingMessage): string {
  const cf = req.headers["cf-connecting-ip"];
  const xf = req.headers["x-forwarded-for"];
  const v = (Array.isArray(cf) ? cf[0] : cf) ?? (typeof xf === "string" ? xf.split(",")[0]!.trim() : undefined);
  return v ?? req.socket.remoteAddress ?? "?";
}

function json(res: ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? String(v) : v));
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SECURITY });
  res.end(data);
}

async function readBody(req: IncomingMessage, max = 16 * 1024): Promise<any> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new ActionError("request too large", 413);
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new ActionError("body must be JSON");
  }
}

export function createApp(d: AppDeps) {
  let ready: Record<string, boolean> | undefined;
  function serveStatic(req: IncomingMessage, res: ServerResponse, path: string) {
    const rel = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, "");
    let file = join(d.staticDir, rel);
    if (!file.startsWith(d.staticDir)) return json(res, 400, { error: "bad path" });
    if (!existsSync(file) || statSync(file).isDirectory()) {
      // The app routes on the client: unknown paths without an extension get the page.
      if (extname(rel)) return json(res, 404, { error: "not found" });
      file = join(d.staticDir, "index.html");
    }
    const ext = extname(file);
    const name = file.slice(d.staticDir.length);
    // sw.js and the page must never be held by a cache (Cloudflare holds .js for 4 hours otherwise).
    const cache = name === "/sw.js" || ext === ".html" || ext === ".webmanifest"
      ? "no-store, no-transform"
      : name.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=3600";
    const size = statSync(file).size;
    const headers: Record<string, string | number> = { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": cache, ...SECURITY };
    if (name === "/sw.js") headers["service-worker-allowed"] = "/";
    const range = ext === ".mp4" ? /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? "")) : null;
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, { ...headers, "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
      if (req.method === "HEAD") return res.end();
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, "content-length": size, ...(ext === ".mp4" ? { "accept-ranges": "bytes" } : {}) });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  }

  async function guardWrite(req: IncomingMessage) {
    const f = await d.funds();
    if (f.paused) throw new ActionError("The demo accounts are low on test QOR, so sending is paused. Reading and the attack checks still work.", 503, "paused");
    const why = d.writes.take(ipOf(req));
    if (why === "daily") throw new ActionError("The demo has used today's transactions. It resets at 00:00 UTC.", 429, "daily");
    if (why === "visitor") throw new ActionError("That is enough transactions from one visitor for now. Try again in half an hour.", 429, "visitor");
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    const post = req.method === "POST";
    if (path === "/api/config" && !post) return json(res, 200, d.publicConfig);
    if (path === "/api/state" && !post) {
      const [state, funds] = await Promise.all([d.reader.getState(), d.funds()]);
      return json(res, 200, { ...state, demo: funds });
    }
    if (path === "/api/ledger" && !post) return json(res, 200, await d.reader.getLedger());
    if (path === "/api/trustees" && !post) {
      ready ??= await d.actions.trusteesReady(d.trustees);
      return json(res, 200, { ready });
    }
    if (!post) return json(res, 405, { error: "method not allowed" });
    const body = await readBody(req);
    if (path === "/api/attack") {
      if (!ATTACKS.includes(body.kind)) throw new ActionError("unknown attack");
      if (d.checks.take(ipOf(req))) throw new ActionError("Too many checks from one visitor; wait a few minutes.", 429, "visitor");
      return json(res, 200, await d.actions.attack(body.kind as Attack));
    }
    if (path === "/api/release/preview") return json(res, 200, await d.actions.preview(Number(body.qor), String(body.purpose ?? "")));
    if (path === "/api/release") {
      await guardWrite(req);
      const out = await d.actions.release(Number(body.qor), String(body.purpose ?? ""));
      d.log?.(`release ${"tx" in out ? out.tx : `refused ${out.refused?.errorName}`}`);
      return json(res, 200, out);
    }
    if (path === "/api/release/cosign") {
      await guardWrite(req);
      const out = await d.actions.cosign(Number(body.qor), String(body.purpose ?? ""), String(body.nonce ?? ""), String(body.signature ?? ""), d.trustees[2]!);
      d.log?.(`cosign ${"tx" in out ? out.tx : `refused ${out.refused?.errorName}`}`);
      return json(res, 200, out);
    }
    if (path === "/api/donate") {
      const kind = body.kind === "endow" ? "endow" : body.kind === "give" ? "give" : null;
      if (!kind) throw new ActionError("kind must be endow or give");
      await guardWrite(req);
      const out = await d.actions.donate(kind, Number(body.qor), String(body.note ?? ""));
      d.log?.(`donate ${kind} ${out.qor} ${out.tx}`);
      return json(res, 200, out);
    }
    return json(res, 404, { error: "not found" });
  }

  return async function handle(req: IncomingMessage, res: ServerResponse) {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    try {
      if (path === "/healthz") return json(res, 200, { ok: true });
      const go = /^\/go\/tx\/([0-9A-Fa-f]{64})$/.exec(path);
      if (go) {
        res.writeHead(302, { location: `${NET.explorerTx}${go[1]!.toUpperCase()}${NET.explorerSuffix}`, "cache-control": "public, max-age=86400" });
        return res.end();
      }
      if (path.startsWith("/api/")) return await api(req, res, path);
      if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "method not allowed" });
      return serveStatic(req, res, path);
    } catch (e) {
      const ae = e instanceof ActionError ? e : undefined;
      const status = ae?.status ?? 500;
      d.log?.(`${req.method} ${path} ${status}: ${(e as Error).message.slice(0, 300)}`);
      return json(res, status, { error: status === 500 ? "The server could not finish this. Try again in a minute." : (e as Error).message, code: ae?.code ?? "server" });
    }
  };
}
