// Reads of AbadiFund for the page: the fund's state, its ledger (gift(i) and payout(i) from storage), and the
// Cosmos transaction behind each record, found through the REST index of cross-VM calls into the fund.
import { createPublicClient, defineChain, getAddress, http, type Hex, type PublicClient } from "viem";
import abi from "../shared/fund-abi.json" with { type: "json" };
import { NET } from "./config.js";

export const chain = defineChain({
  id: NET.evmChainId,
  name: NET.chainId,
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [NET.evmRpc] } },
});
export const fundAbi = abi as any;

export const SELECTORS: Record<string, "endow" | "give" | "release"> = {
  "0xf74bd68b": "endow", // endowPending(bytes32)
  "0xc17ba58f": "give", // givePending(bytes32)
  "0x1220f211": "release", // release(address,uint256,string,address[2],bytes[2])
  "0x28333ce4": "endow", // endow(bytes32), payable, EVM lane
  "0xfa3592d5": "give", // give(bytes32), payable, EVM lane
};

export interface FundState {
  principal: string; income: string; pending: string; balance: string; totalGiven: string; totalReleased: string;
  nonce: number; donationCount: number; allowance: string; epochSeconds: number; rateBps: number;
  epochEndsAt: number; readAt: number;
}
export interface GiftRow { id: number; donor: Hex; amount: string; note: Hex; principal: boolean; block: number; time: number; tx?: string }
export interface PayoutRow {
  id: number; to: Hex; amount: string; purposeHash: Hex; signers: [Hex, Hex]; block: number; time: number; purpose: string; tx?: string;
}
type TxRef = { hash: string; height: number; kind: string; sender: string };

export function publicClient(): PublicClient {
  return createPublicClient({ chain, transport: http(NET.evmRpc, { timeout: 20_000, retryCount: 2 }) }) as PublicClient;
}

export class FundReader {
  private stateAt = 0;
  private state?: FundState;
  private gifts: GiftRow[] = [];
  private payouts: PayoutRow[] = [];
  private txs: TxRef[] = [];
  private txsAt = 0;

  constructor(
    readonly address: Hex,
    private readonly pub: PublicClient,
    private readonly cacheSeconds: number,
    private readonly fetchJson: (url: string) => Promise<any> = async (u) => (await fetch(u)).json(),
  ) {}

  private read<T>(functionName: string, args: unknown[] = []): Promise<T> {
    return this.pub.readContract({ address: this.address, abi: fundAbi, functionName, args }) as Promise<T>;
  }

  invalidate() {
    this.stateAt = 0;
    this.txsAt = 0;
  }

  async getState(): Promise<FundState> {
    if (this.state && Date.now() - this.stateAt < this.cacheSeconds * 1000) return this.state;
    const [principal, income, pending, totalGiven, totalReleased, nonce, donationCount, releasable, epochLength, rateBps, balance, block] =
      await Promise.all([
        this.read<bigint>("principal"), this.read<bigint>("income"), this.read<bigint>("pending"),
        this.read<bigint>("totalGiven"), this.read<bigint>("totalReleased"), this.read<bigint>("nonce"),
        this.read<bigint>("donationCount"), this.read<[bigint, bigint]>("releasableNow"), this.read<bigint>("epochLength"),
        this.read<bigint>("rateBps"), this.pub.getBalance({ address: this.address }), this.pub.getBlock(),
      ]);
    const now = Number(block.timestamp);
    const ep = Number(epochLength);
    this.state = {
      principal: String(principal), income: String(income), pending: String(pending), balance: String(balance),
      totalGiven: String(totalGiven), totalReleased: String(totalReleased), nonce: Number(nonce),
      donationCount: Number(donationCount), allowance: String(releasable[0]), epochSeconds: ep, rateBps: Number(rateBps),
      epochEndsAt: (Math.floor(now / ep) + 1) * ep, readAt: now,
    };
    this.stateAt = Date.now();
    return this.state;
  }

  /** The newest records first, each with the Cosmos transaction that made it when the REST index has it. */
  async getLedger(): Promise<{ gifts: GiftRow[]; payouts: PayoutRow[] }> {
    const st = await this.getState();
    for (let i = this.gifts.length; i < st.donationCount; i++) {
      const g = await this.read<any>("gift", [BigInt(i)]);
      this.gifts.push({ id: i, donor: g.donor, amount: String(g.amount), note: g.note, principal: g.principal, block: Number(g.blockNumber), time: Number(g.timestamp) });
    }
    for (let i = this.payouts.length; i < st.nonce; i++) {
      const p = await this.read<any>("payout", [BigInt(i)]);
      this.payouts.push({
        id: i, to: p.to, amount: String(p.amount), purposeHash: p.purposeHash, signers: [p.signerA, p.signerB],
        block: Number(p.blockNumber), time: Number(p.timestamp), purpose: p.purpose,
      });
    }
    if ([...this.gifts, ...this.payouts].some((r) => !r.tx)) await this.attachTxs();
    return { gifts: [...this.gifts].reverse(), payouts: [...this.payouts].reverse() };
  }

  /** Match each record to a successful transaction at the same height calling the matching function. */
  private async attachTxs() {
    if (Date.now() - this.txsAt > 5_000) {
      this.txs = await this.indexTxs();
      this.txsAt = Date.now();
    }
    const used = new Set<string>([...this.gifts, ...this.payouts].map((r) => r.tx).filter(Boolean) as string[]);
    const pick = (height: number, kinds: string[]) => {
      const t = this.txs.find((x) => x.height === height && kinds.includes(x.kind) && !used.has(x.hash));
      if (t) used.add(t.hash);
      return t?.hash;
    };
    for (const g of this.gifts) if (!g.tx) g.tx = pick(g.block, [g.principal ? "endow" : "give"]);
    for (const p of this.payouts) if (!p.tx) p.tx = pick(p.block, ["release"]);
  }

  private async indexTxs(): Promise<TxRef[]> {
    const out = new Map<string, TxRef>();
    // The event keeps the address as the sender wrote it, so both spellings are searched.
    for (const form of new Set([this.address.toLowerCase(), getAddress(this.address)])) {
      for (let page = 1; page <= 10; page++) {
        const q = encodeURIComponent(`crossvm_request.target_contract='${form}'`);
        const body = await this.fetchJson(`${NET.rest}/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_ASC&limit=100&page=${page}`).catch(() => null);
        const list: any[] = body?.tx_responses ?? [];
        for (const t of list) {
          if (t.code !== 0) continue;
          for (const m of t.tx?.body?.messages ?? []) {
            if (!String(m["@type"]).endsWith("MsgCrossVMCall")) continue;
            const sel = "0x" + Buffer.from(String(m.payload ?? ""), "base64").subarray(0, 4).toString("hex");
            const kind = SELECTORS[sel];
            if (kind) out.set(`${t.txhash}:${kind}`, { hash: t.txhash, height: Number(t.height), kind, sender: m.sender });
          }
        }
        if (list.length < 100) break;
      }
    }
    return [...out.values()].sort((a, b) => a.height - b.height);
  }
}
