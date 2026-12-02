// What a visitor can do without a wallet: give as the demo donor, release as two demo trustees, and try to empty the
// fund. Every release and attack is built from real ML-DSA-87 signatures and checked by the contract (pqcKeyStatus +
// pqcVerify run inside eth_call / the transaction); nothing here decides on the contract's behalf.
import { createHash } from "node:crypto";
import type { UnifiedAccount } from "@qorechain/sdk";
import { privateKeyToAccount } from "viem/accounts";
import { BaseError, ContractFunctionRevertedError, encodeFunctionData, getAddress, parseUnits, type Hex, type PublicClient } from "viem";
import { CROSS_VM_CALL, giftParts, MSG_SEND, noteHash } from "../shared/gift.js";
import { qoreSignMessage, releaseData, signRelease, type ReleaseTerms } from "../shared/release.js";
import { NET, type Limits } from "./config.js";
import { fundAbi, type FundReader } from "./fund.js";
import type { NativeSender } from "./native.js";

export const ATTACKS = ["forged", "duplicate", "stranger", "overrate", "principal", "replay", "classical"] as const;
export type Attack = (typeof ATTACKS)[number];

export class ActionError extends Error {
  constructor(message: string, readonly status = 400, readonly code = "bad_request") {
    super(message);
  }
}

export interface Refusal { errorName: string; args: string[] }

export function refusalOf(e: unknown): Refusal | undefined {
  if (!(e instanceof BaseError)) return undefined;
  const r = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
  if (!r?.data?.errorName) return undefined;
  return { errorName: r.data.errorName, args: (r.data.args ?? []).map((a) => String(a)) };
}

const sha = (h: Hex) => createHash("sha256").update(Buffer.from(h.slice(2), "hex")).digest("hex");

export interface ActionDeps {
  reader: FundReader;
  pub: PublicClient;
  nativeChainId: string;
  /** Demo trustees 1 and 2 (keys on this server); trustee 3 is a QoreX wallet and signs elsewhere. */
  demoTrustees: [UnifiedAccount, UnifiedAccount];
  school: Hex;
  /** An account with a registered ML-DSA-87 key that is not a trustee (the relay). */
  stranger: UnifiedAccount;
  relay: NativeSender;
  donor: NativeSender;
  limits: Limits;
  /** uqor balance of a Native account. */
  balance: (address: string) => Promise<bigint>;
  /** Send 1 uqor from `acc` signed with its classical key only (the chain should refuse it). */
  classicalSend: (acc: UnifiedAccount) => Promise<string>;
}

export class Actions {
  constructor(private readonly d: ActionDeps) {}

  private get fund(): Hex {
    return this.d.reader.address;
  }

  private async terms(amount: bigint, purpose: string, nonce?: bigint, to?: Hex): Promise<ReleaseTerms> {
    const n = nonce ?? BigInt((await this.d.reader.getState()).nonce);
    return { evmChainId: NET.evmChainId, fund: getAddress(this.fund) as Hex, nonce: n, to: getAddress(to ?? this.d.school) as Hex, amount, purpose };
  }

  private sign(i: 0 | 1, t: ReleaseTerms): Hex {
    return signRelease(this.d.demoTrustees[i], this.d.nativeChainId, t);
  }

  private async simulate(args: readonly unknown[]): Promise<Refusal | undefined> {
    try {
      await this.d.pub.simulateContract({ account: getAddress(this.d.stranger.evm), address: this.fund, abi: fundAbi, functionName: "release", args });
      return undefined;
    } catch (e) {
      const r = refusalOf(e);
      if (r) return r;
      throw new ActionError("the testnet did not answer the check; try again in a minute", 502, "chain");
    }
  }

  async donate(kind: "endow" | "give", qor: number, note: string) {
    if (!this.d.limits.giftQor.includes(qor)) throw new ActionError("unknown gift size");
    if (note.length > 80) throw new ActionError("note too long");
    const uqor = parseUnits(String(qor), 6);
    const acc = this.d.donor.acc;
    const p = giftParts(acc.cosmos, this.fund, kind, uqor, noteHash(note));
    const out = await this.d.donor.send([{ typeUrl: MSG_SEND, value: p.send }, { typeUrl: CROSS_VM_CALL, value: p.call }], this.d.limits.giftGas);
    this.d.reader.invalidate();
    return { tx: out.hash, height: out.height, kind, qor, donor: acc.cosmos };
  }

  /** What two trustees are asked to sign for a release now (the page shows it before anything is sent). */
  async preview(amountQor: number, purpose: string) {
    const t = await this.terms(this.amount(amountQor), this.purpose(purpose));
    return { nonce: String(t.nonce), data: releaseData(t), messageText: new TextDecoder().decode(qoreSignMessage(this.d.nativeChainId, releaseData(t))), to: t.to, amount: String(t.amount) };
  }

  private amount(qor: number): bigint {
    if (!(qor > 0) || qor > this.d.limits.releaseMaxQor) throw new ActionError(`a demo release is at most ${this.d.limits.releaseMaxQor} QOR`);
    return parseUnits(qor.toFixed(6), 18);
  }

  private purpose(p: string): string {
    if (!this.d.limits.purposes.includes(p)) throw new ActionError("unknown purpose");
    return p;
  }

  /** Trustees 1 and 2 sign; the contract is asked first (eth_call), then the relay sends one MsgCrossVMCall. */
  async release(amountQor: number, purpose: string) {
    const t = await this.terms(this.amount(amountQor), this.purpose(purpose));
    const sigs = [this.sign(0, t), this.sign(1, t)] as [Hex, Hex];
    const signers = this.d.demoTrustees.map((a) => getAddress(a.evm)) as [Hex, Hex];
    const args = [t.to, t.amount, t.purpose, signers, sigs] as const;
    const signed = { nonce: String(t.nonce), data: releaseData(t), signatures: sigs.map((s, i) => ({ signer: signers[i], bytes: (s.length - 2) / 2, sha256: sha(s) })) };
    const refused = await this.simulate(args);
    if (refused) return { refused, ...signed };
    const data = encodeFunctionData({ abi: fundAbi, functionName: "release", args });
    const acc = this.d.relay.acc;
    const msg = { typeUrl: CROSS_VM_CALL, value: { sender: acc.cosmos, sourceVm: "cosmwasm", targetVm: "evm", targetContract: this.fund, payload: Buffer.from(data.slice(2), "hex"), funds: [], async: false } };
    const out = await this.d.relay.send([msg], this.d.limits.releaseGas);
    this.d.reader.invalidate();
    return { tx: out.hash, height: out.height, ...signed };
  }

  /**
   * Trustee 3 signed in its own QoreX wallet (signArbitrary over releaseData); trustee 1's demo key adds the second
   * signature. The terms must be the current ones (same nonce), and the contract checks both signatures.
   */
  async cosign(amountQor: number, purpose: string, nonce: string, signature: string, trustee3: Hex) {
    if (!/^0x[0-9a-fA-F]{9254}$/.test(signature)) throw new ActionError("the signature must be 4,627 bytes of hex");
    const t = await this.terms(this.amount(amountQor), this.purpose(purpose));
    if (String(t.nonce) !== nonce) throw new ActionError("another release was paid meanwhile; sign the new terms", 409, "stale");
    const sigs = [this.sign(0, t), signature as Hex] as [Hex, Hex];
    const signers = [getAddress(this.d.demoTrustees[0].evm), getAddress(trustee3)] as [Hex, Hex];
    const args = [t.to, t.amount, t.purpose, signers, sigs] as const;
    const signed = { nonce: String(t.nonce), data: releaseData(t), signatures: sigs.map((s, i) => ({ signer: signers[i], bytes: (s.length - 2) / 2, sha256: sha(s) })) };
    const refused = await this.simulate(args);
    if (refused) return { refused, ...signed };
    const data = encodeFunctionData({ abi: fundAbi, functionName: "release", args });
    const acc = this.d.relay.acc;
    const msg = { typeUrl: CROSS_VM_CALL, value: { sender: acc.cosmos, sourceVm: "cosmwasm", targetVm: "evm", targetContract: this.fund, payload: Buffer.from(data.slice(2), "hex"), funds: [], async: false } };
    const out = await this.d.relay.send([msg], this.d.limits.releaseGas);
    this.d.reader.invalidate();
    return { tx: out.hash, height: out.height, ...signed };
  }

  /** Which trustees have a registered, possession-proven ML-DSA-87 key (read through the contract). */
  async trusteesReady(trustees: Hex[]): Promise<Record<string, boolean>> {
    const out: Record<string, boolean> = {};
    for (const a of trustees) {
      out[a.toLowerCase()] = (await this.d.pub.readContract({ address: this.fund, abi: fundAbi, functionName: "isQuantumReady", args: [a] })) as boolean;
    }
    return out;
  }

  /**
   * An attacker who stole trustee 2's classical (secp256k1) key, and nothing else. (1) It signs a release with ECDSA in
   * trustee 2's slot: the contract wants a 4,627-byte ML-DSA-87 signature. (2) It tries to move trustee 2's own QOR
   * with a classical-only transaction: the chain wants the hybrid extension. Nothing is spent either way.
   */
  private async classicalTheft() {
    const t2 = this.d.demoTrustees[1];
    const t = await this.terms(parseUnits("0.001", 18), this.d.limits.purposes[0]!);
    const ecdsa = await privateKeyToAccount(t2.privateKey as Hex).signMessage({ message: releaseData(t) });
    const [a, b] = this.d.demoTrustees.map((x) => getAddress(x.evm)) as [Hex, Hex];
    const refused = await this.simulate([t.to, t.amount, t.purpose, [a, b], [this.sign(0, t), ecdsa]]);
    const before = await this.d.balance(t2.cosmos);
    let chain = "";
    try {
      const out = await this.d.classicalSend(t2);
      chain = `ACCEPTED ${out}`;
    } catch (e) {
      chain = (e as Error).message.replace(/^.*?Log: /, "").slice(0, 240);
    }
    const after = await this.d.balance(t2.cosmos);
    return {
      kind: "classical" as Attack,
      ...(refused ? { refused } : { accepted: true }),
      detail: { what: "trustee 2's secp256k1 key, stolen: an ECDSA release signature, then a classical-only transfer", ecdsaBytes: String((ecdsa.length - 2) / 2), chain, balanceBefore: String(before), balanceAfter: String(after) },
    };
  }

  /** Try to empty the fund one way; returns the contract's own refusal (nothing is sent). */
  async attack(kind: Attack): Promise<{ kind: Attack; refused?: Refusal; accepted?: boolean; detail: Record<string, string> }> {
    if (kind === "classical") return this.classicalTheft();
    const st = await this.d.reader.getState();
    const [a, b] = this.d.demoTrustees.map((x) => getAddress(x.evm)) as [Hex, Hex];
    const small = parseUnits("0.001", 18);
    const purpose = this.d.limits.purposes[0]!;
    let args: readonly unknown[];
    const detail: Record<string, string> = {};
    switch (kind) {
      case "forged": {
        const t = await this.terms(small, purpose);
        const sb = this.sign(1, t);
        const i = 2 + 2 * 100;
        const flipped = (sb.slice(0, i) + (parseInt(sb.slice(i, i + 2), 16) ^ 0x01).toString(16).padStart(2, "0") + sb.slice(i + 2)) as Hex;
        args = [t.to, t.amount, purpose, [a, b], [this.sign(0, t), flipped]];
        detail.what = "trustee 2's signature with one bit changed (byte 100)";
        break;
      }
      case "duplicate": {
        const t = await this.terms(small, purpose);
        const sa = this.sign(0, t);
        args = [t.to, t.amount, purpose, [a, a], [sa, sa]];
        detail.what = "trustee 1 signs twice";
        break;
      }
      case "stranger": {
        const t = await this.terms(small, purpose);
        const ss = signRelease(this.d.stranger, this.d.nativeChainId, t);
        args = [t.to, t.amount, purpose, [a, getAddress(this.d.stranger.evm)], [this.sign(0, t), ss]];
        detail.what = "trustee 1 plus an account that has a registered ML-DSA-87 key but is not a trustee";
        detail.stranger = getAddress(this.d.stranger.evm);
        break;
      }
      case "overrate": {
        const over = BigInt(st.allowance) + small;
        const t = await this.terms(over, purpose);
        args = [t.to, t.amount, purpose, [a, b], [this.sign(0, t), this.sign(1, t)]];
        detail.what = "two honest trustees ask for more than this epoch allows";
        break;
      }
      case "principal": {
        const all = BigInt(st.balance);
        const t = await this.terms(all, purpose);
        args = [t.to, t.amount, purpose, [a, b], [this.sign(0, t), this.sign(1, t)]];
        detail.what = "two honest trustees ask for the whole balance, principal included";
        break;
      }
      case "replay": {
        if (st.nonce === 0) throw new ActionError("no release has been paid yet, so there is nothing to replay", 409, "nothing_to_replay");
        const last = (await this.d.reader.getLedger()).payouts[0]!;
        const t = await this.terms(BigInt(last.amount), last.purpose, BigInt(last.id), last.to);
        args = [t.to, t.amount, t.purpose, [a, b], [this.sign(0, t), this.sign(1, t)]];
        detail.what = `trustee signatures over the exact terms of release #${last.id}, which was already paid, sent again`;
        if (last.tx) detail.paidBy = last.tx;
        break;
      }
    }
    const refused = await this.simulate(args);
    return refused ? { kind, refused, detail } : { kind, accepted: true, detail };
  }
}
