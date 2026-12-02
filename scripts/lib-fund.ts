// AbadiFund calls from the Native lane: hybrid-signed transactions with a MsgCrossVMCall into the fund.
// The message shape follows Sisir's anchorCall.ts (Apache-2.0, same author). The chain refuses `funds` on a call into
// the EVM lane, so a gift is a bank MsgSend plus a booking call in one transaction (decision 0001).
import { readFileSync } from "node:fs";
import { bech32 } from "@scure/base";
import { encodeFunctionData, hexToBytes, type Hex } from "viem";
import type { UnifiedAccount } from "@qorechain/sdk";
import { broadcastUnified } from "./lib-chain.js";
import { artifact } from "./lib-evm.js";

export const CROSS_VM_CALL = "/qorechain.crossvm.v1.MsgCrossVMCall";
export const chainCfg = () => JSON.parse(readFileSync(new URL("../config/chain.json", import.meta.url), "utf8"));
export const fundAbi = () => artifact("AbadiFund").abi;

export function crossVmCall(sender: string, contract: string, data: Hex) {
  return {
    typeUrl: CROSS_VM_CALL,
    value: {
      sender,
      sourceVm: "cosmwasm", // ignored by the chain, but must differ from targetVm (Sisir sends the same)
      targetVm: "evm",
      targetContract: contract,
      payload: hexToBytes(data),
      funds: [],
      async: false,
    },
  };
}

export function contractQor(evm: string) {
  return bech32.encode("qor", bech32.toWords(hexToBytes(evm as Hex)));
}

/** The two messages of a Native gift (decision 0001): bank-send the QOR, then book it in the same transaction. */
export function giftMessages(sender: string, fund: string, kind: "endow" | "give", uqor: bigint, note: Hex) {
  const send = {
    typeUrl: "/cosmos.bank.v1beta1.MsgSend",
    value: { fromAddress: sender, toAddress: contractQor(fund), amount: [{ denom: "uqor", amount: String(uqor) }] },
  };
  const data = encodeFunctionData({ abi: fundAbi(), functionName: kind === "endow" ? "endowPending" : "givePending", args: [note] });
  return [send, crossVmCall(sender, fund, data)];
}

export async function giftNative(acc: UnifiedAccount, kind: "endow" | "give", uqor: bigint, note: Hex) {
  const fee = { amount: [{ denom: "uqor", amount: "150000" }], gas: "1000000" };
  return broadcastUnified(acc, "hybrid", giftMessages(acc.cosmos, chainCfg().fund.address, kind, uqor, note), fee);
}
