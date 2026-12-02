// pnpm tsx scripts/release.ts <QOR> [purpose]: trustees 1 and 2 sign a release to the demo school with their real
// ML-DSA-87 keys; the relay simulates it (eth_call runs pqcKeyStatus + pqcVerify), then sends it as one hybrid-signed
// MsgCrossVMCall from the Native lane.
import { encodeFunctionData, getAddress, type Hex } from "viem";
import { account } from "./lib-accounts.js";
import { broadcastUnified, NET } from "./lib-chain.js";
import { clients } from "./lib-evm.js";
import { chainCfg, crossVmCall, fundAbi } from "./lib-fund.js";
import { signRelease } from "../src/shared/release.js";

const amount = BigInt(Math.round(Number(process.argv[2] ?? "0.01") * 1e6)) * 10n ** 12n;
const purpose = process.argv[3] ?? "School meals for December 2026 (demo)";
const cfg = chainCfg();
const fund = getAddress(cfg.fund.address) as Hex;
const relay = await account("relay");
const [a, b] = [await account("trustee1"), await account("trustee2")];
const { pub } = clients(relay);
const nonce = (await pub.readContract({ address: fund, abi: fundAbi(), functionName: "nonce" })) as bigint;
const terms = { evmChainId: NET.evmChainId, fund, nonce, to: getAddress(cfg.school.evm) as Hex, amount, purpose };
const onChainData = await pub.readContract({ address: fund, abi: fundAbi(), functionName: "releaseData", args: [terms.to, amount, (await import("../src/shared/release.js")).purposeHash(purpose)] });
const sigs = [signRelease(a, NET.chainId, terms), signRelease(b, NET.chainId, terms)];
const args = [terms.to, amount, purpose, [getAddress(a.evm), getAddress(b.evm)], sigs] as const;
console.log("data on chain", onChainData);
await pub.simulateContract({ account: getAddress(relay.evm), address: fund, abi: fundAbi(), functionName: "release", args });
console.log("simulation passed: both ML-DSA-87 signatures verified by pqcVerify");
const data = encodeFunctionData({ abi: fundAbi(), functionName: "release", args });
const fee = { amount: [{ denom: "uqor", amount: "180000" }], gas: "1800000" };
console.log("release tx", await broadcastUnified(relay, "hybrid", [crossVmCall(relay.cosmos, fund, data)], fee));
