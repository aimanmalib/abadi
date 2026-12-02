// QoreX from the page: a gift as one Native transaction (MsgSend + MsgCrossVMCall, decision 0001), and a trustee's
// QoreSign signature with signArbitrary. Encoding follows Sisir (web/src/anchor, Apache-2.0, same author); field
// numbers: MsgSend from 1, to 2, amount 3 (Coin denom 1, amount 2); MsgCrossVMCall sender 1, source_vm 2,
// target_vm 3, target_contract 4, payload 5.
import { getQorexNative, hasCapability, qorexSignAndBroadcast, type QorexNativeProvider } from "@qorechain/qorex-types";
import { giftParts, evmOfQor } from "../../src/shared/gift";
import { bytesField, stringField, type EncodedMessage } from "./proto";

export function qorexNative(): QorexNativeProvider | null {
  const n = getQorexNative();
  return n && hasCapability(n, "signAndBroadcast") ? n : null;
}

/** The link that opens a page inside the QoreX mobile app's browser. */
export function qorexAppLink(url: string): string {
  return `https://link.qore.network/browse?url=${encodeURIComponent(url)}`;
}

export function encodeSend(v: { fromAddress: string; toAddress: string; amount: { denom: string; amount: string }[] }): EncodedMessage {
  const out: number[] = [];
  stringField(out, 1, v.fromAddress);
  stringField(out, 2, v.toAddress);
  for (const c of v.amount) {
    const coin: number[] = [];
    stringField(coin, 1, c.denom);
    stringField(coin, 2, c.amount);
    bytesField(out, 3, Uint8Array.from(coin));
  }
  return { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: Uint8Array.from(out) };
}

export function encodeCrossVmCall(v: { sender: string; sourceVm: string; targetVm: string; targetContract: string; payload: Uint8Array }): EncodedMessage {
  const out: number[] = [];
  stringField(out, 1, v.sender);
  stringField(out, 2, v.sourceVm);
  stringField(out, 3, v.targetVm);
  stringField(out, 4, v.targetContract);
  bytesField(out, 5, v.payload);
  return { typeUrl: "/qorechain.crossvm.v1.MsgCrossVMCall", value: Uint8Array.from(out) };
}

export async function qorexAccount(native: QorexNativeProvider, chainId: string) {
  await native.enable(chainId);
  const { bech32Address } = await native.getKey(chainId);
  return { native: bech32Address, evm: evmOfQor(bech32Address) };
}

export async function giftWithQorex(
  native: QorexNativeProvider,
  o: { chainId: string; fund: `0x${string}`; kind: "endow" | "give"; uqor: bigint; note: `0x${string}`; gas: number },
) {
  const { native: sender } = await qorexAccount(native, o.chainId);
  const p = giftParts(sender, o.fund, o.kind, o.uqor, o.note);
  return qorexSignAndBroadcast(
    { chainId: o.chainId, messages: [encodeSend(p.send), encodeCrossVmCall(p.call)], gasLimit: o.gas },
    { native },
  );
}

type ArbitrarySigner = {
  signArbitrary(chainId: string, signer: string, data: string): Promise<{ pq?: { algorithmId: number; signature: string } }>;
};

/** QoreX's ML-DSA-87 signature of `data` (QoreSign message-signing-v1), as 0x hex. */
export async function signWithQorex(native: QorexNativeProvider, chainId: string, signer: string, data: string): Promise<`0x${string}`> {
  const s = native as unknown as ArbitrarySigner;
  if (typeof s.signArbitrary !== "function") throw new Error("this QoreX build has no signArbitrary");
  const out = await s.signArbitrary(chainId, signer, data);
  if (!out.pq?.signature) throw new Error("QoreX answered without an ML-DSA-87 signature");
  const bin = atob(out.pq.signature);
  const hex = Array.from(bin, (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  if (hex.length !== 4627 * 2) throw new Error(`the ML-DSA-87 signature is ${hex.length / 2} bytes, not 4627`);
  return `0x${hex}`;
}
