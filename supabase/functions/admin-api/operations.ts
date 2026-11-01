import { pageBounds, readAllRows } from "../_shared/admin-operations.ts";
import { buildActionQueue, buildStockPlan, fulfillment } from "../_shared/admin-planning.ts";

export async function operationsAdmin(req: Request, db: any, headers: Record<string, string>) {
  const url = new URL(req.url), action = url.searchParams.get("action");
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...headers, "Content-Type": "application/json" } });
  const all = (table: string, columns = "*", filter?: (q: any) => any) => readAllRows(() => {
    const q = db.from(table).select(columns).order(table === "razorpay_payments" ? "razorpay_order_id" : table === "stock_planning_rules" ? "country" : "id");
    return filter ? filter(q) : q;
  });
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
  if (req.method !== "GET") return null;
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