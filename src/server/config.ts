// Everything the server reads from config/: the deployment (chain.json), the fund's settings (fund.json) and the
// demo's write limits (limits.json). Code reads these; it does not hold its own copies.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Hex } from "viem";

export interface Party { native: string; evm: Hex; holder?: "demo" | "qorex" }
export interface ChainConfig {
  fund: { address: Hex; deployTx: string; deployBlock: number };
  trustees: Party[];
  school: Party;
  relay: Party;
  donor: Party;
}
export interface Limits {
  perIpWrites: number;
  perIpWindowMinutes: number;
  dailyWrites: number;
  relayFloorQor: number;
  donorFloorQor: number;
  fundsCheckSeconds: number;
  giftQor: number[];
  releaseMaxQor: number;
  releaseGas: number;
  giftGas: number;
  gasPriceUqor: number;
  stateCacheSeconds: number;
  purposes: string[];
}
export interface FundSettings { nativeChainId: string; rateBps: number; epochSeconds: number }

export const NET = {
  chainId: process.env.QORE_CHAIN_ID ?? "qorechain-diana",
  evmChainId: Number(process.env.QORE_EVM_CHAIN_ID ?? 9800),
  rest: process.env.QORE_REST_URL ?? "https://api-testnet.qore.host",
  rpc: process.env.QORE_RPC_URL ?? "https://rpc-testnet.qore.host",
  evmRpc: process.env.QORE_EVM_RPC ?? "https://evm-testnet.qore.host",
  explorerTx: "https://explore.qore.network/tx/",
  explorerSuffix: "?network=testnet",
};

export function loadConfig(root: string) {
  const read = (p: string) => JSON.parse(readFileSync(resolve(root, p), "utf8"));
  return {
    chain: read("config/chain.json") as ChainConfig,
    fund: read("config/fund.json") as FundSettings,
    limits: read("config/limits.json") as Limits,
  };
}
