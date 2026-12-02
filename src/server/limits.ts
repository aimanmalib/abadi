// Write limits for the public demo: per visitor address and per day for the whole site, so the test QOR lasts
// through judging. Values come from config/limits.json. Adapted from Tirai (src/server/limits.ts, same author).
export interface WriteLimits { perIpWrites: number; perIpWindowMinutes: number; dailyWrites: number }

export class RateLimiter {
  private hits = new Map<string, number[]>();
  private day = "";
  private dayCount = 0;
  constructor(private readonly l: WriteLimits, private readonly now = () => Date.now()) {}

  /** Undefined when allowed (and counted), otherwise the reason (a key for the page's text). */
  take(ip: string): "daily" | "visitor" | undefined {
    const t = this.now();
    const today = new Date(t).toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.dayCount = 0;
    }
    if (this.dayCount >= this.l.dailyWrites) return "daily";
    const since = t - this.l.perIpWindowMinutes * 60_000;
    const mine = (this.hits.get(ip) ?? []).filter((x) => x > since);
    if (mine.length >= this.l.perIpWrites) return "visitor";
    mine.push(t);
    this.hits.set(ip, mine);
    this.dayCount++;
    return undefined;
  }
}
