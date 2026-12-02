// pnpm tsx scripts/deploy.ts: deploy AbadiFund with the three demo trustees, then write config/chain.json.
// Pattern from Tirai's deploy.ts (Apache-2.0, same author): the relay opens a short unscoped window (a scoped window
// refuses contract creation), deploys with an explicit gas limit and checks the receipt status.
import { readFileSync, writeFileSync } from "node:fs";
import { getAddress } from "viem";
import { account } from "./lib-accounts.js";
import { artifact, clients, openWindow } from "./lib-evm.js";

const fundCfg = JSON.parse(readFileSync(new URL("../config/fund.json", import.meta.url), "utf8"));
const relay = await account("relay");
const demo = await Promise.all((["trustee1", "trustee2"] as const).map((r) => account(r)));
// Trustee 3 lives in a QoreX wallet: only its public address is known here.
const trustees = [...demo.map((t) => ({ cosmos: t.cosmos, evm: t.evm })), { cosmos: fundCfg.qorexTrustee.native, evm: fundCfg.qorexTrustee.evm }];
const { pub, wallet } = clients(relay);
// Always a fresh unscoped window: one left over from an earlier deploy may not have enough value left.
console.log(`window: ${await openWindow(relay, { blocks: 300, maxTxs: 2, targets: [] })}`);
await new Promise((r) => setTimeout(r, 10_000));
const art = artifact("AbadiFund");
const args = [fundCfg.nativeChainId, trustees.map((t) => getAddress(t.evm)), BigInt(fundCfg.rateBps), BigInt(fundCfg.epochSeconds)];
const hash = await wallet.deployContract({ abi: art.abi, bytecode: art.bytecode, args, gas: 3_000_000n });
const rc = await pub.waitForTransactionReceipt({ hash });
if (rc.status !== "success" || !rc.contractAddress) throw new Error(`deploy failed: ${hash}`);
console.log(`AbadiFund ${rc.contractAddress} block ${rc.blockNumber} tx ${hash}`);
const path = new URL("../config/chain.json", import.meta.url);
let cfg: any = {};
try { cfg = JSON.parse(readFileSync(path, "utf8")); } catch {}
if (cfg.fund) (cfg.superseded ??= []).push(cfg.fund);
cfg.fund = { address: rc.contractAddress, deployTx: hash, deployBlock: Number(rc.blockNumber) };
cfg.trustees = trustees.map((t, i) => ({ native: t.cosmos, evm: getAddress(t.evm), holder: i === 2 ? "qorex" : "demo" }));
cfg.school = { native: (await account("school")).cosmos, evm: getAddress((await account("school")).evm) };
cfg.relay = { native: relay.cosmos, evm: getAddress(relay.evm) };
cfg.donor = { native: (await account("donor")).cosmos, evm: getAddress((await account("donor")).evm) };
writeFileSync(path, JSON.stringify(cfg, null, 2) + "\n");
