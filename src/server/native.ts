// Native-lane sends for the demo accounts: hybrid-signed (secp256k1 + ML-DSA-87) with the SDK's EthNativeSigner.
// One queue per account so sequences never clash. Pattern from Tirai's lib-chain.ts (Apache-2.0, same author).
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, type UnifiedAccount } from "@qorechain/sdk";
import { NET } from "./config.js";

export type Msg = { typeUrl: string; value: unknown };

export class NativeSender {
  private queue: Promise<unknown> = Promise.resolve();
  constructor(readonly acc: UnifiedAccount, private readonly gasPriceUqor: number) {}

  send(messages: Msg[], gas: number): Promise<{ hash: string; height: number }> {
    const run = async () => {
      const r = await fetch(`${NET.rest}/cosmos/auth/v1beta1/accounts/${this.acc.cosmos}`);
      const body: any = await r.json();
      const a = body.account?.base_account ?? body.account ?? {};
      const signer = new EthNativeSigner(this.acc, { signMode: "hybrid", rest: NET.rest });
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
