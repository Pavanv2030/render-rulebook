import { describe, expect, it } from "vitest";
import { buildCampaignReport, campaignPrompt } from "../../supabase/functions/_shared/campaign-insights";

const uploaded = "2026-12-01T00:00:00.000Z";
const now = Date.parse("2026-12-03T00:00:00.000Z");
const campaign = { id: "campaign-1", country: "IN", account_type: "regular", qty_added: 20, uploaded_at: uploaded, processed_at: uploaded };
const message = (id: string, chatId: string, audience = "viewed", arm = "treatment", status = "sent") => ({ id, chat_id: chatId, audience, arm, status, suppression_reason: null, created_at: uploaded, sent_at: status === "sent" ? uploaded : null });
const order = (customer: string, delivered: string, amount = 100, currency = "INR") => ({ customer_id: customer, delivered_at: delivered, amount, currency, status: "delivered" });

describe("restock campaign insights", () => {
  it("counts unique sent-message tap engagement and button actions", () => {
    const messages = [message("m1", "1"), message("m2", "2"), message("m3", "3", "viewed", "treatment", "failed")];
    const clicks = [{ message_id: "m1", action: "buy", clicked_at: uploaded }, { message_id: "m1", action: "buy", clicked_at: uploaded }, { message_id: "m2", action: "stop", clicked_at: uploaded }, { message_id: "m3", action: "buy", clicked_at: uploaded }];
    const report = buildCampaignReport(campaign, messages, clicks, [], now);
    expect(report.engagement.sent).toBe(2);
    expect(report.engagement.tapped).toBe(2);
    expect(report.engagement.tap_rate).toBe(1);
    expect(report.engagement.buy_clicks).toBe(1);
    expect(report.engagement.stop_clicks).toBe(1);
  });

  it("attributes only delivered orders inside each recipient's 24-hour window and separates currencies", () => {
    const messages = [message("m1", "1")];
    const orders = [order("1", "2026-12-01T23:59:59.000Z", 100), order("1", "2026-12-02T00:00:01.000Z", 200), order("1", "2026-12-01T02:00:00.000Z", 3, "USDT")];
    const report = buildCampaignReport(campaign, messages, [], orders, now);
    expect(report.comparison.treatment.buyers).toBe(1);
    expect(report.comparison.treatment.orders).toBe(2);
    expect(report.comparison.treatment.revenue).toEqual({ INR: 100, USDT: 3 });
  });

  it("excludes explicit subscribers from randomized treatment and holdout metrics", () => {
    const messages = [message("t1", "1"), message("t2", "2"), message("h1", "3", "vip", "holdout", "holdout"), message("s1", "4", "subscriber")];
    const orders = [order("1", "2026-12-01T01:00:00.000Z"), order("4", "2026-12-01T01:00:00.000Z", 500)];
    const report = buildCampaignReport(campaign, messages, [], orders, now);
    expect(report.comparison.treatment.customers).toBe(2);
    expect(report.comparison.holdout.customers).toBe(1);
    expect(report.comparison.treatment.buyer_rate).toBe(0.5);
    expect(report.comparison.conversion_difference_pp).toBe(50);
    expect(report.comparison.relative_lift).toBeNull();
    expect(report.engagement.by_audience.subscriber.buyers_24h).toBe(1);
    expect(report.comparison.treatment.revenue.INR).toBe(100);
  });

  it("returns no lift or causal assessment when the holdout group is empty", () => {
    const report = buildCampaignReport(campaign, [message("s1", "1", "subscriber")], [], [], now);
    expect(report.comparison.assessment).toBe("no_comparison");
    expect(report.comparison.conversion_difference_pp).toBeNull();
    expect(report.comparison.relative_lift).toBeNull();
    expect(report.comparison.notes.join(" ")).toContain("no randomized holdout");
  });

  it("marks small groups and open attribution windows as preliminary", () => {
    const report = buildCampaignReport(campaign, [message("t1", "1"), message("h1", "2", "viewed", "holdout", "holdout")], [], [], Date.parse("2026-12-01T02:00:00.000Z"));
    expect(report.window.complete).toBe(false);
    expect(report.window.hours_observed).toBe(2);
    expect(report.comparison.assessment).toBe("insufficient_data");
    expect(report.comparison.notes.join(" ")).toContain("fewer than 30");
  });

  it("keeps customer identifiers out of the AI prompt", () => {
    const report = buildCampaignReport(campaign, [message("m1", "private-customer-123")], [], [order("private-customer-123", "2026-12-01T01:00:00.000Z")], now);
    const prompt = campaignPrompt(report);
    expect(prompt).not.toContain("private-customer-123");
    expect(prompt).toContain('"buyers":1');
  });
});

 it("uses the seven-day lifecycle window and single-message order attribution",()=>{const c={...campaign,attribution_hours:168,title:"Reorder"};const ms=[{...message("old","1"),attribution_hours:168},{...message("new","1"),created_at:"2026-12-02T00:00:00Z",sent_at:"2026-12-02T00:00:00Z",attribution_hours:168}];const os=[{...order("1","2026-12-06T00:00:00Z",250),attributed_message_id:"new"}];const r=buildCampaignReport(c,ms,[],os,Date.parse("2026-12-10T00:00:00Z"));expect(r.engagement.revenue.INR).toBe(250);expect(r.engagement.buyers_24h).toBe(1);expect(r.window.hours).toBe(168);});
