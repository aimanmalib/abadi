// Native-lane sends for the demo accounts: hybrid-signed (secp256k1 + ML-DSA-87) with the SDK's EthNativeSigner.
// One queue per account so sequences never clash. Pattern from Tirai's lib-chain.ts (Apache-2.0, same author).
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, type UnifiedAccount } from "@qorechain/sdk";
import { NET } from "./config.js";

export type Msg = { typeUrl: string; value: unknown };

export class NativeSender {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly acc: UnifiedAccount, private readonly gasPriceUqor: number, private readonly mode: "hybrid" | "classical" = "hybrid") {}

  send(messages: Msg[], gas: number): Promise<{ hash: string; height: number }> {
    const run = async () => {
      const r = await fetch(`${NET.rest}/cosmos/auth/v1beta1/accounts/${this.acc.cosmos}`);
      const body: any = await r.json();
      const a = body.account?.base_account ?? body.account ?? {};
      const signer = new EthNativeSigner(this.acc, { signMode: this.mode, rest: NET.rest });
      const transport = await StargateClient.connect(NET.rpc);
      try {
        const fee = { amount: [{ denom: "uqor", amount: String(Math.ceil(gas * this.gasPriceUqor)) }], gas: String(gas) };
        const res: any = await signer.signAndBroadcast(transport, {
          chainId: NET.chainId, accountNumber: BigInt(a.account_number ?? 0), sequence: BigInt(a.sequence ?? 0), fee, messages: messages as any,
        });
        if (res.code !== 0) throw new Error(`refused (code ${res.code}): ${res.rawLog ?? ""}`);
        return { hash: String(res.transactionHash), height: Number(res.height ?? 0) };
      } finally {
        transport.disconnect();
      }
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }
}

export async function balanceUqor(address: string): Promise<bigint> {
  const r = await fetch(`${NET.rest}/cosmos/bank/v1beta1/balances/${address}/by_denom?denom=uqor`);
  return BigInt(((await r.json()) as any).balance?.amount ?? 0);
}

/** 1 uqor to itself, classical signature only. On QoreChain an account with a registered PQC key cannot do this. */
export async function classicalSelfSend(acc: UnifiedAccount, gasPriceUqor: number): Promise<string> {
  const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: acc.cosmos, toAddress: acc.cosmos, amount: [{ denom: "uqor", amount: "1" }] } };
  return (await new NativeSender(acc, gasPriceUqor, "classical").send([msg], 200_000)).hash;
}
