// pnpm tsx scripts/seed.ts <endow QOR> <give QOR>: the relay gives from the Native lane, the way QoreX does
// (MsgSend + MsgCrossVMCall in one hybrid-signed transaction), then reads the fund back.
import { keccak256, toBytes } from "viem";
import { account } from "./lib-accounts.js";
import { clients } from "./lib-evm.js";
import { chainCfg, fundAbi, giftNative } from "./lib-fund.js";

const [endowQor, giveQor] = [process.argv[2] ?? "0", process.argv[3] ?? "0"].map((x) => BigInt(Math.round(Number(x) * 1e6)));
const relay = await account("relay");
const { pub } = clients(relay);
const fund = chainCfg().fund.address;
const read = (fn: string) => pub.readContract({ address: fund, abi: fundAbi(), functionName: fn as any });
const wait = () => new Promise((r) => setTimeout(r, 8000));
if (endowQor > 0n) { console.log("endow", await giftNative(relay, "endow", endowQor, keccak256(toBytes("Founding endowment (demo)")))); await wait(); }
if (giveQor > 0n) { console.log("give", await giftNative(relay, "give", giveQor, keccak256(toBytes("Founding income (demo)")))); await wait(); }
console.log({ principal: await read("principal"), income: await read("income"), pending: await read("pending"), balance: await pub.getBalance({ address: fund }) });
