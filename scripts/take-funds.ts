// One-off: move Abadi's share of test QOR from the coordinator's testnet funding account to the relay.
// Adapted from Tirai (scripts/take-funds.ts, Apache-2.0, same author). The funding phrase is read from a file outside
// this repository and is never printed. The funding account already has a registered ML-DSA-87 key, so it sends hybrid.
import { readFileSync } from "node:fs";
import { deriveUnifiedAccount } from "@qorechain/sdk";
import { broadcastUnified, balanceUqor } from "./lib-chain.js";
import { account } from "./lib-accounts.js";

const path = process.argv[2];
const qor = BigInt(process.argv[3] ?? "40");
if (!path) throw new Error("usage: take-funds <funding accounts file> [QOR]");
const fund = await deriveUnifiedAccount(JSON.parse(readFileSync(path, "utf8")).mnemonic, 0);
const relay = await account("relay");
const amount = [{ denom: "uqor", amount: String(qor * 1_000_000n) }];
const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: fund.cosmos, toAddress: relay.cosmos, amount } };
const tx = await broadcastUnified(fund, "hybrid", [msg]);
console.log(`sent ${qor} QOR ${fund.cosmos} -> ${relay.cosmos}: ${tx}`);
await new Promise((r) => setTimeout(r, 8000));
console.log(`relay balance ${(await balanceUqor(relay.cosmos)) / 1_000_000n} QOR`);
