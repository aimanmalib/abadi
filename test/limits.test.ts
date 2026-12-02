import { describe, expect, it } from "vitest";
import { RateLimiter } from "../src/server/limits.js";

describe("RateLimiter", () => {
  it("limits one visitor per window and the site per day", () => {
    let t = Date.UTC(2026, 11, 2, 15, 0, 0);
    const l = new RateLimiter({ perIpWrites: 2, perIpWindowMinutes: 30, dailyWrites: 3 }, () => t);
    expect(l.take("a")).toBeUndefined();
    expect(l.take("a")).toBeUndefined();
    expect(l.take("a")).toBe("visitor");
    expect(l.take("b")).toBeUndefined();
    expect(l.take("c")).toBe("daily");
    t += 24 * 3600_000;
    expect(l.take("c")).toBeUndefined();
  });
});
