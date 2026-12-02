import { decodeFunctionData } from "viem";
import { describe, expect, it } from "vitest";
import abi from "../src/shared/fund-abi.json" with { type: "json" };
import { evmOfQor, giftParts, noteHash, qorOfEvm } from "../src/shared/gift.js";

const fund = "0xb7CdE6ff51fAA72841495Ee10c16E5f730b0B7fD" as const;

describe("gift messages (decision 0001)", () => {
  it("sends to the fund's own qor1 address and books the same kind", () => {
    const p = giftParts("qor19tdlhvem7cfrtx3xm2eslzqsvg0mjufd9ks46u", fund, "endow", 10_000n, noteHash("hello"));
    expect(evmOfQor(p.send.toAddress).toLowerCase()).toBe(fund.toLowerCase());
    expect(p.send.amount).toEqual([{ denom: "uqor", amount: "10000" }]);
    const call = decodeFunctionData({ abi: abi as any, data: `0x${Buffer.from(p.call.payload).toString("hex")}` });
    expect(call.functionName).toBe("endowPending");
    expect(call.args).toEqual([noteHash("hello")]);
    expect(p.call.sourceVm).not.toBe(p.call.targetVm);
    expect(p.call.funds).toEqual([]);
    const g = giftParts("qor19tdlhvem7cfrtx3xm2eslzqsvg0mjufd9ks46u", fund, "give", 1n, noteHash(""));
    expect(decodeFunctionData({ abi: abi as any, data: `0x${Buffer.from(g.call.payload).toString("hex")}` }).functionName).toBe("givePending");
  });

  it("refuses an empty gift and keeps an empty note as zero", () => {
    expect(() => giftParts("qor1x", fund, "give", 0n, noteHash(""))).toThrow();
    expect(noteHash("  ")).toBe(`0x${"0".repeat(64)}`);
    expect(qorOfEvm(evmOfQor("qor19tdlhvem7cfrtx3xm2eslzqsvg0mjufd9ks46u"))).toBe("qor19tdlhvem7cfrtx3xm2eslzqsvg0mjufd9ks46u");
  });
});
