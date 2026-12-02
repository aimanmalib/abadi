// Spike (decision 0001), second try: a bank MsgSend to the contract's address, then read its EVM balance.
import { bech32 } from "@scure/base";
import { hexToBytes } from "viem";
import { account } from "./lib-accounts.js";
import { broadcastUnified } from "./lib-chain.js";
import { clients } from "./lib-evm.js";
import { chainCfg } from "./lib-fund.js";

const relay = await account("relay");
const { pub } = clients(relay);
const fund = chainCfg().fund.address;
const fundQor = bech32.encode("qor", bech32.toWords(hexToBytes(fund)));
console.log("contract as qor1:", fundQor, "before", await pub.getBalance({ address: fund }));
const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: relay.cosmos, toAddress: fundQor, amount: [{ denom: "uqor", amount: "100000" }] } };
console.log("tx", await broadcastUnified(relay, "hybrid", [msg]));
await new Promise((r) => setTimeout(r, 8000));
console.log("after", await pub.getBalance({ address: fund }));
