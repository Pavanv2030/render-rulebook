import { pageBounds, readAllRows } from "../_shared/admin-operations.ts";
import { vipsFor } from "../_shared/marketing.ts";
import { buildActionQueue, buildStockPlan, fulfillment } from "../_shared/admin-planning.ts";
import { buildCampaignReport } from "../_shared/campaign-insights.ts";
import { campaignAiFailure, explainCampaign } from "../_shared/campaign-ai.ts";

export async function operationsAdmin(req: Request, db: any, headers: Record<string, string>) {
  const url = new URL(req.url), action = url.searchParams.get("action");
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...headers, "Content-Type": "application/json" } });
  const all = (table: string, columns = "*", filter?: (q: any) => any) => readAllRows(() => {
    const q = db.from(table).select(columns).order(table === "razorpay_payments" ? "razorpay_order_id" : table === "stock_planning_rules" ? "country" : "id");
    return filter ? filter(q) : q;
  });
  const loadCampaignReport = async (restockId: string) => {
    const { data: campaign, error } = await db.from("restock_events").select("id,country,account_type,qty_added,uploaded_at,processed_at").eq("id", restockId).maybeSingle();
    if (error) throw error;
    if (!campaign) return null;
    const messages = await all("marketing_messages", "id,chat_id,audience,arm,status,suppression_reason,created_at,sent_at", q => q.eq("restock_id", restockId));
    const messageIds = messages.map((message: any) => message.id);
    const customerIds = [...new Set(messages.map((message: any) => message.chat_id))];
    const earliest = messages.reduce((value: string, message: any) => message.created_at < value ? message.created_at : value, campaign.uploaded_at);
    const [clicks, orders] = await Promise.all([
      messageIds.length ? all("marketing_clicks", "message_id,action,clicked_at", q => q.in("message_id", messageIds)) : [],
      customerIds.length ? all("orders", "customer_id,amount,currency,status,delivered_at", q => q.in("customer_id", customerIds).eq("status", "delivered").gte("delivered_at", earliest)) : [],
    ]);
    return buildCampaignReport(campaign, messages, clicks, orders);
  };
  if (req.method === "POST" && action === "marketing_campaign_explain") {
    const body = await req.json().catch(() => ({}));
    if (typeof body.restock_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.restock_id)) return json({ error: "Choose a valid restock campaign" }, 400);
    const report = await loadCampaignReport(body.restock_id);
    if (!report) return json({ error: "Restock campaign not found" }, 404);
    try {
      const explanation = await explainCampaign(report);
      return json({ explanation, generated_at: new Date().toISOString(), model: "openai/gpt-6-astra" });
    } catch (error) {
      const failure = campaignAiFailure(error);
      return json({ error: failure.error }, failure.status);
    }
  }
  if (req.method === "POST" && ["stock_rule", "customer_note"].includes(action || "")) {
    const body = await req.json();
    if (action === "stock_rule") {
      if (!/^[A-Z]{2,3}$/.test(body.country || "") || !["regular", "aged"].includes(body.account_type) || !Number.isInteger(body.threshold) || body.threshold < 0 || body.threshold > 100000) return json({ error: "Enter a valid country, type and threshold (0–100000)" }, 400);
      const { error } = await db.from("stock_planning_rules").upsert({ country: body.country, account_type: body.account_type, low_stock_threshold: body.threshold, updated_at: new Date().toISOString() });
      if (error) throw error;
    } else {
      if (typeof body.customer_id !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(body.customer_id) || typeof body.note !== "string" || !body.note.trim() || body.note.trim().length > 2000) return json({ error: "A customer and note of 1–2000 characters are required" }, 400);
      const { error } = await db.from("customer_admin_notes").insert({ customer_id: body.customer_id, note: body.note.trim() });
      if (error) throw error;
    }
    return json({ success: true });
  }
  if (req.method === "POST" && action === "marketing_settings") {
    const b = await req.json(), int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const k of ["restock_alerts_enabled", "daily_broadcast_enabled"]) if (k in b) { if (typeof b[k] !== "boolean") return json({ error: `${k} must be on or off` }, 400); patch[k] = b[k]; }
    const ranges: Record<string, [number, number]> = { daily_cap: [0, 20], weekly_cap: [0, 100], holdout_percent: [0, 50], vip_lead_seconds: [0, 120], viewed_window_hours: [1, 168], quiet_start_hour: [0, 23], quiet_end_hour: [0, 23] };
    for (const [k, [lo, hi]] of Object.entries(ranges)) if (k in b) { if (!int(b[k], lo, hi)) return json({ error: `${k} must be ${lo}–${hi}` }, 400); patch[k] = b[k]; }
    const { error } = await db.from("marketing_settings").update(patch).eq("id", 1);
    if (error) throw error;
    return json({ success: true });
  }
  if (req.method !== "GET") return null;
  if (action === "marketing_campaigns") {
    const { data, error } = await db.from("restock_events").select("id,country,account_type,qty_added,uploaded_at,processed_at").order("uploaded_at", { ascending: false }).limit(100);
    if (error) throw error;
    return json({ campaigns: data || [] });
  }
  if (action === "marketing_campaign") {
    const restockId = url.searchParams.get("restock_id") || "";
    if (!/^[0-9a-f-]{36}$/i.test(restockId)) return json({ error: "Choose a valid restock campaign" }, 400);
    const report = await loadCampaignReport(restockId);
    if (!report) return json({ error: "Restock campaign not found" }, 404);
    return json({ report });
  }
  if (action === "marketing_overview") {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [{ data: settings }, { data: events }, messages, clicks, orders, { count: subscribers }, { count: paused }] = await Promise.all([
      db.from("marketing_settings").select("*").eq("id", 1).single(),
      db.from("restock_events").select("*").order("uploaded_at", { ascending: false }).limit(20),
      all("marketing_messages", "id,chat_id,audience,arm,status,suppression_reason,created_at,sent_at,restock_id", q => q.gte("created_at", since)),
      all("marketing_clicks", "message_id,action", q => q.gte("clicked_at", since)),
      all("orders", "customer_id,country,account_type,amount,status,delivered_at,created_at", q => q.eq("status", "delivered").gte("delivered_at", new Date(Date.now() - 90 * 86_400_000).toISOString())),
      db.from("stock_alerts").select("id", { count: "exact", head: true }).eq("notified", false),
      db.from("marketing_preferences").select("chat_id", { count: "exact", head: true }).eq("paused", true),
    ]);
    const clickSet = new Set(clicks.map((c: any) => c.message_id));
    const buyers = (arm: string) => { const ms = messages.filter((m: any) => m.arm === arm && (arm === "holdout" || m.status === "sent")); let n = 0, rev = 0; for (const m of ms) { const t = Date.parse(m.created_at); const hit = orders.filter((o: any) => o.customer_id === m.chat_id && Date.parse(o.delivered_at) >= t && Date.parse(o.delivered_at) - t < 86_400_000); if (hit.length) { n++; rev += hit.reduce((s: number, o: any) => s + Number(o.amount || 0), 0); } } return { customers: ms.length, buyers: n, revenue: rev }; };
    const byStatus: Record<string, number> = {}; for (const m of messages) { const k = m.suppression_reason || m.status; byStatus[k] = (byStatus[k] || 0) + 1; }
    const byAudience: Record<string, number> = {}; for (const m of messages) if (m.status === "sent") byAudience[m.audience] = (byAudience[m.audience] || 0) + 1;
    const vipIds = new Set<string>(); const pairs = new Set(orders.map((o: any) => `${o.country}|${o.account_type || "regular"}`));
    for (const p of pairs) { const [c, t] = (p as string).split("|"); vipsFor(orders, c, t, Date.now()).forEach(id => vipIds.add(id)); }
    const vips = [...vipIds].map(id => { const os = orders.filter((o: any) => o.customer_id === id); return { customer_id: id, orders_90d: os.length, spend_90d: os.reduce((s: number, o: any) => s + Number(o.amount || 0), 0), last_purchase: os.map((o: any) => o.delivered_at).sort().pop() }; }).sort((a, b) => b.spend_90d - a.spend_90d);
    return json({ settings, events: events || [], totals: { messages: messages.length, sent: messages.filter((m: any) => m.status === "sent").length, tapped: messages.filter((m: any) => clickSet.has(m.id)).length, by_status: byStatus, by_audience: byAudience, subscribers: subscribers || 0, paused: paused || 0 }, comparison: { treatment: buyers("treatment"), holdout: buyers("holdout") }, vips });
  }
  if (action === "stock_plan") {
    const days = Number(url.searchParams.get("days") || 7);
    if (![7, 30].includes(days)) return json({ error: "Choose 7 or 30 days" }, 400);
    const [inventory, orders, pricing, rules] = await Promise.all([all("account_inventory", "id,country,account_type,status,created_at"), all("orders", "id,country,account_type,quantity,status,delivered_at"), all("country_pricing"), all("stock_planning_rules")]);
    return json({ rows: buildStockPlan(inventory, orders, pricing, rules, days), days, refreshed_at: new Date().toISOString() });
  }
  if (action === "needs_action") {
    const [orders, inventory, payments, transactions, topups, events] = await Promise.all([all("orders"), all("account_inventory", "id,country,account_type,status"), all("razorpay_payments"), all("wallet_transactions"), all("wallet_topup_requests", "*", q => q.eq("status", "pending")), all("razorpay_payment_events", "*", q => q.eq("outcome", "unmatched"))]);
    const rows = buildActionQueue(orders, inventory, payments, transactions, topups, events);
    const kind = url.searchParams.get("kind") || "all", search = (url.searchParams.get("search") || "").slice(0, 100).toLowerCase();
    const filtered = rows.filter(r => (kind === "all" || r.kind === kind) && (!search || `${r.reference} ${r.customer_id || ""} ${r.provider_id || ""} ${r.reason}`.toLowerCase().includes(search)));
    const paging = pageBounds(url.searchParams.get("page"));
    return json({ rows: filtered.slice(paging.start, paging.end + 1), total: filtered.length, counts: Object.fromEntries(["orders", "topups", "payments", "events"].map(kind => [kind, rows.filter(r => r.kind === kind).length])), page: paging.page, refreshed_at: new Date().toISOString() });
  }
  if (action === "customer_detail") {
    const id = url.searchParams.get("customer_id") || "";
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return json({ error: "Invalid customer ID" }, 400);
    const [customerResult, walletResult, orders, transactions, payments, topups, notes] = await Promise.all([
      db.from("customers").select("*").eq("telegram_id", id).maybeSingle(), db.from("customer_wallets").select("balance_inr,balance_usdt,updated_at").eq("telegram_id", id).maybeSingle(),
      all("orders", "*", q => q.eq("customer_id", id)), all("wallet_transactions", "*", q => q.eq("telegram_id", id)), all("razorpay_payments", "*", q => q.eq("telegram_id", id)), all("wallet_topup_requests", "*", q => q.eq("telegram_id", id)), all("customer_admin_notes", "*", q => q.eq("customer_id", id)),
    ]);
    if (customerResult.error || walletResult.error) throw customerResult.error || walletResult.error;
    if (!customerResult.data && !orders.length && !transactions.length && !payments.length && !topups.length && !walletResult.data) return json({ error: "Customer not found" }, 404);
    const sections: any = { orders, transactions, payments: payments.map(p => ({ ...p, fulfillment_status: fulfillment(p, orders, transactions) })), topups, notes };
    const totals: any = {};
    for (const key of Object.keys(sections)) {
      const paging = pageBounds(url.searchParams.get(`${key}_page`));
      sections[key].sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
      totals[key] = sections[key].length; sections[key] = sections[key].slice(paging.start, paging.end + 1);
    }
    return json({ customer: customerResult.data || { telegram_id: id, first_name: null, username: null }, wallet: walletResult.data || { balance_inr: 0, balance_usdt: 0 }, ...sections, totals, stats: { orders: orders.length, delivered: orders.filter(o => o.status === "delivered").length, spent_inr: orders.filter(o => o.status === "delivered" && o.currency === "INR").reduce((a, o) => a + Number(o.amount), 0), spent_usdt: orders.filter(o => o.status === "delivered" && o.currency === "USDT").reduce((a, o) => a + Number(o.amount), 0) } });
  }
  return null;
}