// A gift from the Native lane (decision 0001): a bank MsgSend of QOR to the fund's qor1 address, then a
// MsgCrossVMCall into endowPending or givePending, in one transaction. Used by the demo server and the page.
import { bech32 } from "@scure/base";
import { encodeFunctionData, hexToBytes, keccak256, stringToBytes, type Hex } from "viem";

export const CROSS_VM_CALL = "/qorechain.crossvm.v1.MsgCrossVMCall";
export const MSG_SEND = "/cosmos.bank.v1beta1.MsgSend";

const bookAbi = [
  { type: "function", name: "endowPending", stateMutability: "nonpayable", inputs: [{ name: "note", type: "bytes32" }], outputs: [] },
  { type: "function", name: "givePending", stateMutability: "nonpayable", inputs: [{ name: "note", type: "bytes32" }], outputs: [] },
] as const;

export function qorOfEvm(evm: string): string {
  return bech32.encode("qor", bech32.toWords(hexToBytes(evm as Hex)));
}

export function evmOfQor(qor: string): Hex {
  const bytes = bech32.fromWords(bech32.decode(qor as `${string}1${string}`).words);
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}` as Hex;
}

export function noteHash(note: string): Hex {
  return note.trim() ? keccak256(stringToBytes(note.trim())) : `0x${"0".repeat(64)}`;
}

export interface GiftParts {
  send: { fromAddress: string; toAddress: string; amount: { denom: string; amount: string }[] };
  call: { sender: string; sourceVm: string; targetVm: string; targetContract: string; payload: Uint8Array; funds: never[]; async: false };
}

/** The two message values of a gift of `uqor` micro-QOR. */
export function giftParts(sender: string, fund: Hex, kind: "endow" | "give", uqor: bigint, note: Hex): GiftParts {
  if (uqor <= 0n) throw new Error("a gift must be more than zero");
  const data = encodeFunctionData({ abi: bookAbi, functionName: kind === "endow" ? "endowPending" : "givePending", args: [note] });
  return {
    send: { fromAddress: sender, toAddress: qorOfEvm(fund), amount: [{ denom: "uqor", amount: String(uqor) }] },
    // source_vm is ignored by the chain but must differ from target_vm.
    call: { sender, sourceVm: "cosmwasm", targetVm: "evm", targetContract: fund, payload: hexToBytes(data), funds: [], async: false },
  };
}
