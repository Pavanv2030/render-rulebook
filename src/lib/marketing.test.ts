import { describe, expect, it } from "vitest";
import { buildAudience, capAllows, inHoldout, inQuietHours, vipsFor, restockMessage } from "../../supabase/functions/_shared/marketing";

const now = Date.parse("2026-12-07T06:00:00Z");
const d = (days: number) => new Date(now - days * 86_400_000).toISOString();
const order = (id: string, days: number, amount = 100, country = "US", type = "regular") => ({ customer_id: id, country, account_type: type, amount, status: "delivered", delivered_at: d(days) });

describe("restock audience", () => {
  it("each customer gets at most one alert, and blocked or paused customers get none", () => {
    const m = buildAudience({ subscribers: ["1", "2"], viewers: ["2", "3", "4"], vips: new Set(["3", "5"]), excluded: new Set(["4"]) });
    expect([...m.entries()]).toEqual([["1", "subscriber"], ["2", "subscriber"], ["3", "vip"], ["5", "vip"]]);
  });
  it("web visitors are never messaged by the bot", () => {
    expect(buildAudience({ subscribers: ["web_x"], viewers: [], vips: new Set(), excluded: new Set() }).size).toBe(0);
  });
});

describe("VIP rule", () => {
  it("5+ delivered orders and bought in last 30 days counts as VIP for products they buy", () => {
    const orders = [1, 2, 3, 4, 5].map(i => order("A", i * 5));
    expect(vipsFor(orders, "US", "regular", now).has("A")).toBe(true);
    expect(vipsFor(orders, "IN", "regular", now).has("A")).toBe(false);
  });
  it("a VIP who has not bought in 30 days is not VIP", () => {
    const orders = [31, 40, 50, 60, 70].map(x => order("B", x));
    expect(vipsFor(orders, "US", "regular", now).has("B")).toBe(false);
  });
  it("refunded or undelivered orders do not count", () => {
    const orders = [1, 2, 3, 4].map(i => order("C", i)).concat([{ ...order("C", 1), status: "rejected", delivered_at: null }]);
    orders.push(...Array.from({ length: 20 }, (_, i) => order(`x${i}`, 2, 500)));
    expect(vipsFor(orders, "US", "regular", now).has("C")).toBe(false);
  });
});

describe("limits", () => {
  it("2 per day and 6 per week", () => {
    const h = 3_600_000;
    expect(capAllows([now - h], now, { daily_cap: 2, weekly_cap: 6 })).toBe(true);
    expect(capAllows([now - h, now - 2 * h], now, { daily_cap: 2, weekly_cap: 6 })).toBe(false);
    const week = [1, 2, 3, 4, 5, 6].map(x => now - x * 86_400_000 - h);
    expect(capAllows(week, now, { daily_cap: 2, weekly_cap: 6 })).toBe(false);
  });
  it("quiet hours are 10 PM to 8 AM India time", () => {
    expect(inQuietHours(new Date("2026-12-07T17:00:00Z"), 22, 8)).toBe(true); // 22:30 IST
    expect(inQuietHours(new Date("2026-12-07T06:00:00Z"), 22, 8)).toBe(false); // 11:30 IST
  });
  it("holdout is stable and close to the chosen percent", () => {
    expect(inHoldout("123", 10)).toBe(inHoldout("123", 10));
    const n = Array.from({ length: 2000 }, (_, i) => inHoldout(String(i), 10)).filter(Boolean).length;
    expect(n).toBeGreaterThan(140); expect(n).toBeLessThan(260);
  });
});

it("messages use English letters only", () => {
  const t = restockMessage("subscriber", { flag: "🇺🇸", country: "USA", type: "Regular", qty: 40, price: "₹50", ago: "2 min" });
  expect(t).toContain("40 accounts"); expect(/[\u0900-\u097F]/.test(t)).toBe(false);
});
