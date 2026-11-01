import { describe, expect, it } from "vitest";
import { buildActionQueue, buildStockPlan, fulfillment } from "../../supabase/functions/_shared/admin-planning";

const now = Date.parse("2026-11-01T09:00:00Z");
const payment = { razorpay_order_id: "qr_1", razorpay_payment_id: "pay_1", telegram_id: "123", purpose: "topup", status: "paid", amount: 50, currency: "INR", created_at: "2026-10-31T00:00:00Z" };
describe("admin planning", () => {
  it("uses delivery dates and quantities, not creation dates, for seven-day demand", () => {
    const rows = buildStockPlan([], [{ country: "IN", account_type: "Regular", status: "delivered", quantity: 14, created_at: "2026-01-01", delivered_at: "2026-10-31T00:00:00Z" }, { country: "IN", account_type: "regular", status: "delivered", quantity: 100, delivered_at: "2026-10-01T00:00:00Z" }], [], [], 7, now);
    expect(rows[0].demand).toBe(14); expect(rows[0].daily_demand).toBe(2);
  });
  it("subtracts approved and payment-review backlog before estimating coverage", () => {
    const inventory = Array.from({ length: 10 }, () => ({ country: "IN", account_type: "regular", status: "available", created_at: "2026-10-30T09:00:00Z" }));
    const orders = [{ country: "IN", account_type: "Regular", status: "delivered", quantity: 14, delivered_at: "2026-10-31T00:00:00Z" }, { country: "IN", account_type: "regular", status: "approved", quantity: 3 }, { country: "IN", account_type: "regular", status: "payment_received", quantity: 1 }];
    const row = buildStockPlan(inventory, orders, [], [], 7, now)[0];
    expect(row.backlog).toBe(4); expect(row.coverage_days).toBe(3); expect(row.oldest_days).toBe(2);
  });
  it("applies country/type thresholds and marks zero stock without demand as unknown coverage", () => {
    const row = buildStockPlan([], [], [{ country_code: "IN", country_name: "India" }], [{ country: "IN", account_type: "regular", low_stock_threshold: 0 }], 30, now).find(r => r.account_type === "regular");
    expect(row.threshold).toBe(0); expect(row.low_stock).toBe(true); expect(row.coverage_days).toBeNull();
  });
  it("requires exact provider payment reference and full credit amount", () => {
    const tx = { telegram_id: "123", type: "topup", currency: "INR", reference_id: "pay_1", amount: 50 };
    expect(fulfillment(payment, [], [tx])).toBe("credited");
    expect(fulfillment(payment, [], [{ ...tx, reference_id: "qr_1" }])).toBe("credit_unconfirmed");
    expect(fulfillment(payment, [], [{ ...tx, amount: 49 }])).toBe("credit_unconfirmed");
  });
  it("labels missing historical orders unconfirmed rather than failed", () => {
    expect(fulfillment({ ...payment, purpose: "order", reference_id: "ORD1" }, [], [])).toBe("order_unconfirmed");
  });
  it("collects approved orders, pending top-ups and unmatched events oldest first without changing input", () => {
    const order = { order_id: "ORD1", customer_id: "123", country: "IN", account_type: "Regular", quantity: 4, status: "approved", created_at: "2026-10-30T00:00:00Z", amount: 200, currency: "INR" };
    const before = JSON.stringify(order);
    const rows = buildActionQueue([order], [], [], [], [{ id: "topup1", telegram_id: "123", status: "pending", created_at: "2026-10-31T00:00:00Z", amount: 50, currency: "INR" }], [{ id: "event1", outcome: "unmatched", created_at: "2026-11-01T00:00:00Z" }]);
    expect(rows.map(r => r.kind)).toEqual(["orders", "topups", "events"]); expect(rows[0].shortage).toBe(4); expect(JSON.stringify(order)).toBe(before);
  });
  it("flags captured-but-unrecorded payment without treating a failed attempt as a failed request", () => {
    const rows = buildActionQueue([], [], [{ ...payment, status: "created", provider_status: "captured" }, { ...payment, razorpay_order_id: "qr_2", status: "created", provider_status: "failed_attempt" }], [], [], []);
    expect(rows).toHaveLength(1); expect(rows[0].reason).toContain("recorded payment unconfirmed");
  });
});