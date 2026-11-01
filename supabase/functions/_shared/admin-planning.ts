export const normalizeType = (value: string) => value.toLowerCase().includes("aged") ? "aged" : "regular";
export function buildStockPlan(inventory: any[], orders: any[], pricing: any[], rules: any[], days: number, now = Date.now()) {
  const rows = new Map<string, any>();
  const ensure = (country: string, type: string) => {
    const key = `${country}:${normalizeType(type)}`;
    if (!rows.has(key)) rows.set(key, { key, country, country_name: pricing.find(p => p.country_code === country)?.country_name || country, account_type: normalizeType(type), available: 0, allocated: 0, demand: 0, backlog: 0, oldest_at: null, threshold: rules.find(r => `${r.country}:${r.account_type}` === key)?.low_stock_threshold ?? 10 });
    return rows.get(key);
  };
  pricing.forEach(p => { ensure(p.country_code, "regular"); ensure(p.country_code, "aged"); });
  for (const item of inventory) {
    const row = ensure(item.country, item.account_type);
    if (item.status === "available") { row.available++; if (!row.oldest_at || item.created_at < row.oldest_at) row.oldest_at = item.created_at; }
    if (item.status === "allocated") row.allocated++;
  }
  for (const order of orders) {
    const row = ensure(order.country, order.account_type);
    if (order.status === "delivered" && order.delivered_at && Date.parse(order.delivered_at) >= now - days * 86400000 && Date.parse(order.delivered_at) <= now) row.demand += Number(order.quantity);
    if (["approved", "payment_received"].includes(order.status)) row.backlog += Number(order.quantity);
  }
  return [...rows.values()].map(row => ({ ...row, daily_demand: row.demand / days, coverage_days: row.demand ? Math.max(0, row.available - row.backlog) / (row.demand / days) : null, shortage: Math.max(0, row.backlog - row.available), low_stock: row.available <= row.threshold, oldest_days: row.oldest_at ? Math.max(0, Math.floor((now - Date.parse(row.oldest_at)) / 86400000)) : null })).sort((a, b) => b.shortage - a.shortage || Number(b.low_stock) - Number(a.low_stock) || a.country.localeCompare(b.country) || a.account_type.localeCompare(b.account_type));
}

export function fulfillment(payment: any, orders: any[], transactions: any[]) {
  if (payment.status !== "paid") return "not_paid";
  if (payment.purpose === "order") {
    const order = orders.find(o => o.order_id === payment.reference_id);
    return !order ? "order_unconfirmed" : order.status === "delivered" ? "delivered" : "awaiting_delivery";
  }
  if (payment.purpose === "topup") return transactions.some(t => t.telegram_id === payment.telegram_id && t.type === "topup" && t.currency === "INR" && t.reference_id === payment.razorpay_payment_id && Number(t.amount) >= Number(payment.amount)) ? "credited" : "credit_unconfirmed";
  return "unconfirmed";
}

export function buildActionQueue(orders: any[], inventory: any[], payments: any[], transactions: any[], topups: any[], events: any[]) {
  const result: any[] = [];
  const add = (item: any) => result.push(item);
  for (const order of orders.filter(o => ["approved", "payment_received"].includes(o.status))) {
    const available = inventory.filter(i => i.status === "available" && i.country === order.country && normalizeType(i.account_type) === normalizeType(order.account_type)).length;
    const shortage = Math.max(0, Number(order.quantity) - available);
    add({ id: `order:${order.order_id}`, kind: "orders", reference: order.order_id, customer_id: order.customer_id, created_at: order.created_at, amount: order.amount, currency: order.currency, reason: shortage ? `Stock shortage: ${available}/${order.quantity} available` : order.status === "approved" ? "Approved; delivery not confirmed" : "Payment review required", status: order.status, shortage, provider_id: payments.find(p => p.reference_id === order.order_id)?.razorpay_order_id || null });
  }
  for (const t of topups.filter(t => t.status === "pending")) add({ id: `topup:${t.id}`, kind: "topups", reference: t.id, customer_id: t.telegram_id, created_at: t.created_at, amount: t.amount, currency: t.currency, reason: "Wallet top-up awaiting review", status: t.status });
  for (const p of payments) {
    const state = fulfillment(p, orders, transactions);
    const discrepancy = p.provider_status === "captured" && p.status !== "paid";
    const mismatch = p.provider_status === "amount_mismatch";
    if (discrepancy || mismatch || ["order_unconfirmed", "credit_unconfirmed", "unconfirmed"].includes(state)) add({ id: `payment:${p.razorpay_order_id}`, kind: "payments", reference: p.reference_id || p.razorpay_order_id, provider_id: p.razorpay_order_id, customer_id: p.telegram_id, created_at: p.paid_at || p.created_at, amount: p.amount, currency: p.currency, reason: discrepancy ? "Provider captured; recorded payment unconfirmed" : mismatch ? "Payment amount mismatch" : state === "order_unconfirmed" ? "Historical order unavailable; fulfillment unconfirmed" : "Wallet credit or fulfillment unconfirmed", status: state });
  }
  for (const e of events.filter(e => e.outcome === "unmatched")) add({ id: `event:${e.id}`, kind: "events", reference: e.payment_id || e.provider_id || e.id, provider_id: e.provider_id, customer_id: null, created_at: e.created_at, amount: null, currency: "INR", reason: "Unmatched payment event; association unconfirmed", status: "unconfirmed" });
  return result.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}