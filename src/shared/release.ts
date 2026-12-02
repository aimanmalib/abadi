// The release message every trustee signs, built off chain exactly as AbadiFund builds it on chain
// (QoreSign message-signing-v1 over "0x" + keccak256(releasePayload)). Shared by the scripts and the demo server.
import { pqcSign, type UnifiedAccount } from "@qorechain/sdk";
import { bytesToHex, encodePacked, keccak256, stringToBytes, toBytes, type Hex } from "viem";

export const DOMAIN = "Abadi:release:v1";
export const MESSAGE_PREFIX = "qorechain-msg-v1|";

export type ReleaseTerms = { evmChainId: number; fund: Hex; nonce: bigint; to: Hex; amount: bigint; purpose: string };

export function purposeHash(purpose: string): Hex {
  return keccak256(stringToBytes(purpose));
}

export function releasePayload(t: ReleaseTerms): Hex {
  return encodePacked(
    ["string", "uint256", "address", "uint256", "address", "uint256", "bytes32"],
    [DOMAIN, BigInt(t.evmChainId), t.fund, t.nonce, t.to, t.amount, purposeHash(t.purpose)],
  );
}

/** What a trustee's wallet is asked to sign (`data` of QoreX `signArbitrary`). */
export function releaseData(t: ReleaseTerms): string {
  return keccak256(releasePayload(t));
}

/** QoreSign message-signing-v1: the bytes ML-DSA-87 actually signs. */
export function qoreSignMessage(nativeChainId: string, data: string | Uint8Array): Uint8Array {
  if (!/^[A-Za-z0-9._-]+$/.test(nativeChainId)) throw new Error(`invalid chain id ${JSON.stringify(nativeChainId)}`);
  const head = stringToBytes(`${MESSAGE_PREFIX}${nativeChainId}|`);
  const body = typeof data === "string" ? stringToBytes(data) : data;
  const out = new Uint8Array(head.length + body.length);
  out.set(head);
  out.set(body, head.length);
  return out;
}

/** A trustee's ML-DSA-87 signature of the release, as QoreX signArbitrary would make it. */
export function signRelease(trustee: UnifiedAccount, nativeChainId: string, t: ReleaseTerms): Hex {
  return bytesToHex(pqcSign(trustee.pqc.secretKey, qoreSignMessage(nativeChainId, releaseData(t))));
}

export { toBytes };
