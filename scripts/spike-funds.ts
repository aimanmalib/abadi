// Spike (decision 0001): does `funds` in a MsgCrossVMCall arrive as msg.value? Endow 0.5 QOR from the relay.
import { keccak256, toBytes } from "viem";
import { account } from "./lib-accounts.js";
import { clients } from "./lib-evm.js";
import { chainCfg, fundAbi, giftNative } from "./lib-fund.js";

const relay = await account("relay");
const { pub } = clients(relay);
const fund = chainCfg().fund.address;
const read = (fn: string) => pub.readContract({ address: fund, abi: fundAbi(), functionName: fn as any });
console.log("before", { principal: await read("principal"), balance: await pub.getBalance({ address: fund }) });
const tx = await giftNative(relay, "endow", 500_000n, keccak256(toBytes("spike: funds in MsgCrossVMCall")));
console.log("tx", tx);
await new Promise((r) => setTimeout(r, 8000));
console.log("after", { principal: await read("principal"), balance: await pub.getBalance({ address: fund }) });
