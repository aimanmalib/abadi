// The Abadi server: the PWA's static files plus the no-wallet demo. Reads config/*.json; the demo accounts' secret
// words come from the file named by ABADI_ACCOUNTS (outside the image, mode 600).
import { createServer } from "node:http";
import { resolve } from "node:path";
import { getAddress, type Hex } from "viem";
import { account } from "../../scripts/lib-accounts.js";
import { Actions } from "./actions.js";
import { createApp } from "./app.js";
import { loadConfig, NET } from "./config.js";
import { FundReader, publicClient } from "./fund.js";
import { RateLimiter } from "./limits.js";
import { balanceUqor, classicalSelfSend, NativeSender } from "./native.js";

const root = resolve(process.env.ABADI_ROOT ?? ".");
const { chain, fund, limits } = loadConfig(root);
const accountsPath = process.env.ABADI_ACCOUNTS;
if (!accountsPath) throw new Error("ABADI_ACCOUNTS is not set");
const log = (l: string) => console.log(`${new Date().toISOString()} ${l}`);
const pub = publicClient();
const reader = new FundReader(getAddress(chain.fund.address) as Hex, pub, limits.stateCacheSeconds);
const [relay, donor, t1, t2] = await Promise.all((["relay", "donor", "trustee1", "trustee2"] as const).map((r) => account(r, accountsPath)));
const relaySender = new NativeSender(relay!, limits.gasPriceUqor);
const donorSender = new NativeSender(donor!, limits.gasPriceUqor);
const actions = new Actions({
  reader, pub, nativeChainId: fund.nativeChainId, demoTrustees: [t1!, t2!], school: chain.school.evm, stranger: relay!,
  relay: relaySender, donor: donorSender, limits,
  balance: balanceUqor, classicalSend: (acc) => classicalSelfSend(acc, limits.gasPriceUqor),
});

let fundsAt = 0;
let fundsCache = { paused: false, relayQor: null as number | null, donorQor: null as number | null };
async function bal(addr: string): Promise<number | null> {
  try {
    const r = await fetch(`${NET.rest}/cosmos/bank/v1beta1/balances/${addr}/by_denom?denom=uqor`);
    const b = Number(((await r.json()) as any).balance?.amount ?? NaN) / 1e6;
    return Number.isFinite(b) ? Math.round(b * 100) / 100 : null;
  } catch {
    return null;
  }
}
async function funds() {
  if (Date.now() - fundsAt < limits.fundsCheckSeconds * 1000) return fundsCache;
  fundsAt = Date.now();
  const [r, d] = await Promise.all([bal(relay!.cosmos), bal(donor!.cosmos)]);
  // A REST hiccup (null) keeps the demo running.
  fundsCache = { paused: (r !== null && r < limits.relayFloorQor) || (d !== null && d < limits.donorFloorQor), relayQor: r, donorQor: d };
  return fundsCache;
}

const app = createApp({
  reader, actions, funds, log, trustees: chain.trustees.map((x) => getAddress(x.evm) as Hex),
  writes: new RateLimiter(limits),
  checks: new RateLimiter({ perIpWrites: 40, perIpWindowMinutes: 10, dailyWrites: 5000 }),
  staticDir: resolve(root, process.env.ABADI_STATIC ?? "web/dist"),
  publicConfig: {
    nativeChainId: NET.chainId, evmChainId: NET.evmChainId, rest: NET.rest, evmRpc: NET.evmRpc,
    explorerTx: NET.explorerTx, explorerSuffix: NET.explorerSuffix,
    fund: chain.fund, trustees: chain.trustees, school: chain.school, donor: chain.donor, relay: chain.relay,
    settings: fund, limits: { giftQor: limits.giftQor, releaseMaxQor: limits.releaseMaxQor, purposes: limits.purposes },
  },
});
const port = Number(process.env.PORT ?? 8080);
createServer((req, res) => void app(req, res)).listen(port, process.env.HOST ?? "127.0.0.1", () => log(`abadi on :${port}`));
