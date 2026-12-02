// The demo server's API (src/server/app.ts) and the shapes it returns.
export interface Party { native: string; evm: `0x${string}`; holder?: "demo" | "qorex" }
export interface PublicConfig {
  nativeChainId: string; evmChainId: number; explorerTx: string; explorerSuffix: string;
  fund: { address: `0x${string}`; deployTx: string; deployBlock: number };
  trustees: Party[]; school: Party; donor: Party; relay: Party;
  settings: { rateBps: number; epochSeconds: number };
  limits: { giftQor: number[]; releaseMaxQor: number; purposes: string[] };
}
export interface FundState {
  principal: string; income: string; pending: string; balance: string; totalGiven: string; totalReleased: string;
  nonce: number; donationCount: number; allowance: string; epochSeconds: number; rateBps: number; epochEndsAt: number; readAt: number;
  demo: { paused: boolean; relayQor: number | null; donorQor: number | null };
}
export interface GiftRow { id: number; donor: string; amount: string; note: string; principal: boolean; block: number; time: number; tx?: string }
export interface PayoutRow { id: number; to: string; amount: string; purposeHash: string; signers: [string, string]; block: number; time: number; purpose: string; tx?: string }
export interface Refusal { errorName: string; args: string[] }
export interface ReleaseOut {
  tx?: string; refused?: Refusal; nonce: string; data: string;
  signatures: { signer: string; bytes: number; sha256: string }[];
}
export interface AttackOut { kind: string; refused?: Refusal; accepted?: boolean; detail: Record<string, string> }

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("network", "network", 0);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error ?? `HTTP ${r.status}`, j.code ?? "server", r.status);
  return j as T;
}

export const api = {
  config: () => call<PublicConfig>("/api/config"),
  state: () => call<FundState>("/api/state"),
  ledger: () => call<{ gifts: GiftRow[]; payouts: PayoutRow[] }>("/api/ledger"),
  donate: (kind: "endow" | "give", qor: number, note: string) => call<{ tx: string; kind: string }>("/api/donate", { kind, qor, note }),
  preview: (qor: number, purpose: string) => call<{ nonce: string; data: string; messageText: string; to: string; amount: string }>("/api/release/preview", { qor, purpose }),
  release: (qor: number, purpose: string) => call<ReleaseOut>("/api/release", { qor, purpose }),
  cosign: (qor: number, purpose: string, nonce: string, signature: string) => call<ReleaseOut>("/api/release/cosign", { qor, purpose, nonce, signature }),
  attack: (kind: string) => call<AttackOut>("/api/attack", { kind }),
};
