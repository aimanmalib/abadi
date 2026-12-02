import { readFileSync } from "node:fs";
import { deriveUnifiedAccount, pqcVerify } from "@qorechain/sdk";
import { bytesToHex, hexToBytes, keccak256, encodePacked, stringToBytes } from "viem";
import { describe, expect, it } from "vitest";
import { qoreSignMessage, releaseData, releasePayload, signRelease, type ReleaseTerms } from "../src/shared/release.js";

const vectors = JSON.parse(readFileSync(new URL("./vectors/qoresign-v1-message.json", import.meta.url), "utf8"));
const terms: ReleaseTerms = {
  evmChainId: 9800,
  fund: "0xb7CdE6ff51fAA72841495Ee10c16E5f730b0B7fD",
  nonce: 3n,
  to: "0x497562E7a2e693cf804a013C59797cc3E94A93e2",
  amount: 5_000_000_000_000_000n,
  purpose: "School meals for December 2026 (demo)",
};

describe("QoreSign message-signing-v1", () => {
  it("builds exactly the official vectors' sign bytes", () => {
    for (const c of vectors.message.cases) {
      expect(bytesToHex(qoreSignMessage(vectors.chainId, hexToBytes(`0x${c.data}`)))).toBe(`0x${c.pqSignBytes}`);
    }
  });

  it("refuses a chain id that could move the prefix", () => {
    expect(() => qoreSignMessage("qorechain|diana", "x")).toThrow(/invalid chain id/);
  });
});

describe("release message", () => {
  it("packs the same payload as AbadiFund.releasePayload", () => {
    expect(releasePayload(terms)).toBe(
      encodePacked(
        ["string", "uint256", "address", "uint256", "address", "uint256", "bytes32"],
        ["Abadi:release:v1", 9800n, terms.fund, 3n, terms.to, terms.amount, keccak256(stringToBytes(terms.purpose))],
      ),
    );
    expect(releaseData(terms)).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("signs with ML-DSA-87 over the QoreSign message, and only that message", async () => {
    const acc = await deriveUnifiedAccount("abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about", 0);
    const sig = hexToBytes(signRelease(acc, "qorechain-diana", terms));
    expect(sig.length).toBe(4627);
    expect(pqcVerify(acc.pqc.publicKey, qoreSignMessage("qorechain-diana", releaseData(terms)), sig)).toBe(true);
    expect(pqcVerify(acc.pqc.publicKey, stringToBytes(releaseData(terms)), sig)).toBe(false);
    expect(pqcVerify(acc.pqc.publicKey, qoreSignMessage("qorechain-diana", releaseData({ ...terms, nonce: 4n })), sig)).toBe(false);
    expect(pqcVerify(acc.pqc.publicKey, qoreSignMessage("qorechain-diana", releaseData({ ...terms, amount: terms.amount + 1n })), sig)).toBe(false);
  });
});
