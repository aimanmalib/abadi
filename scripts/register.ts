// pnpm tsx scripts/register.ts: register the relay's key, fund the three demo trustees and the demo donor from the
// relay, then register each account's ML-DSA-87 key with a proof of possession (the one transaction the chain accepts classically signed).
// Pattern from Tirai's take-funds.ts (Apache-2.0, same author) and the SDK's key-registration helpers.
import { buildRegisterPqcKeyMsg, fetchPqcStatus, signProofOfPossession } from "@qorechain/sdk";
import { account } from "./lib-accounts.js";
import { balanceUqor, broadcastUnified, NET } from "./lib-chain.js";

const relay = await account("relay");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function register(role: string, a: Awaited<ReturnType<typeof account>>) {
  const st = await fetchPqcStatus({ rest: NET.rest, address: a.cosmos });
  if (st.registered) return console.log(`${role} already registered`);
  const pop = signProofOfPossession({ chainId: NET.chainId, account: a.cosmos, keypair: a.pqc });
  const tx = await broadcastUnified(a, "classical", [buildRegisterPqcKeyMsg(a.cosmos, { pqcKeypair: a.pqc, proofOfPossession: pop })]);
  console.log(`register ${role} ${a.cosmos}: ${tx}`);
  await wait(7000);
}
await register("relay", relay);
for (const role of ["trustee1", "trustee2", "trustee3", "donor"] as const) {
  const a = await account(role);
  const want = role === "donor" ? 3_000_000n : 1_500_000n;
  if ((await balanceUqor(a.cosmos)) < want / 2n) {
    const amount = [{ denom: "uqor", amount: String(want) }];
    const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: relay.cosmos, toAddress: a.cosmos, amount } };
    console.log(`fund ${role}: ${await broadcastUnified(relay, "hybrid", [msg])}`);
    await wait(7000);
  }
  await register(role, a);
}
