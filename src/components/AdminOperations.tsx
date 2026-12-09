import LifecycleCampaigns, { CustomerCampaignStatus } from "./LifecycleCampaigns";
import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, RefreshCw, Save, Send, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import AdminPagination from "./AdminPagination";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Api = { apiFetch: (url: string, options?: RequestInit) => Promise<any>; baseUrl: string; refreshSignal?: number };
const field = "bg-background border border-input rounded-md px-3 py-2 text-sm min-w-0";
const time = (value: string) => value ? new Date(value).toLocaleString() : "—";
const money = (amount: number | null, currency = "INR") => amount === null ? "—" : `${currency === "INR" ? "₹" : "$"}${Number(amount).toFixed(2)}`;
const label = (value: string) => value.replace(/_/g, " ");
const age = (value: string) => { const hours = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 3600000)); return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d ${hours % 24}h`; };

function DataTable({ headings, rows }: { headings: string[]; rows: React.ReactNode[][] }) {
  return <div className="overflow-x-auto border-y border-border"><table className="w-full text-sm"><thead><tr>{headings.map(h => <th key={h} className="text-left text-muted-foreground font-medium p-3 whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{rows.map((cells, i) => <tr key={i} className="border-t border-border hover:bg-muted/30">{cells.map((cell, j) => <td key={j} className="p-3 align-top">{cell}</td>)}</tr>)}{!rows.length && <tr><td colSpan={headings.length} className="p-8 text-center text-muted-foreground">No matching records</td></tr>}</tbody></table></div>;
}

export function StockPlanning({ apiFetch, baseUrl, refreshSignal = 0, onInventory }: Api & { onInventory: (country: string, type: string) => void }) {
  const [report, setReport] = useState<any>(null), [days, setDays] = useState("7"), [search, setSearch] = useState(""), [lowOnly, setLowOnly] = useState(false);
  const [error, setError] = useState(""), [loading, setLoading] = useState(false), [saving, setSaving] = useState<string | null>(null), [thresholds, setThresholds] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const r = await apiFetch(`${baseUrl}/admin-api?action=stock_plan&days=${days}`); if (r.error) throw new Error(r.error); setReport(r); setThresholds(Object.fromEntries(r.rows.map((row: any) => [row.key, String(row.threshold)]))); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load stock planning"); } finally { setLoading(false); }
  }, [apiFetch, baseUrl, days]);
  useEffect(() => { load(); }, [load, refreshSignal]);
  const save = async (row: any) => {
    const threshold = Number(thresholds[row.key]);
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100000) { setError("Threshold must be a whole number from 0 to 100000"); return; }
    setSaving(row.key); setError("");
    try { const r = await apiFetch(`${baseUrl}/admin-api?action=stock_rule`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ country: row.country, account_type: row.account_type, threshold }) }); if (r.error) throw new Error(r.error); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save threshold"); } finally { setSaving(null); }
  };
  const rows = (report?.rows || []).filter((r: any) => (!lowOnly || r.low_stock || r.shortage) && `${r.country} ${r.country_name} ${r.account_type}`.toLowerCase().includes(search.toLowerCase()));
  return <section className="space-y-4" aria-label="Stock planning">
    <div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="text-xl font-bold">Stock planning</h2><p className="text-xs text-muted-foreground mt-1">Last refreshed: {time(report?.refreshed_at)}</p></div><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button></div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-border">{[["Available", report?.rows.reduce((n: number, r: any) => n + r.available, 0)], ["Allocated", report?.rows.reduce((n: number, r: any) => n + r.allocated, 0)], ["Low-stock lines", report?.rows.filter((r: any) => r.low_stock).length], ["Backlog shortage", report?.rows.reduce((n: number, r: any) => n + r.shortage, 0)]].map(([title, value]) => <div key={title}><p className="text-xs text-muted-foreground">{title}</p><p className="text-2xl font-bold mt-1">{value ?? "—"}</p></div>)}</div>
    <div className="flex flex-wrap gap-3 items-center"><input className={field} aria-label="Search stock" placeholder="Country or type" value={search} onChange={e => setSearch(e.target.value)} /><select className={field} aria-label="Stock demand period" value={days} onChange={e => setDays(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select><label className="flex gap-2 text-sm items-center"><input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)} />Low stock / shortages</label></div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    <DataTable headings={["Country / Type", "Available / Allocated", "Awaiting accounts", `Delivered (${days}d)`, "Coverage after backlog", "Oldest available", "Low-stock threshold", "Actions"]} rows={rows.map((r: any) => [<div><p className="font-medium">{r.country_name} · {r.country}</p><p className="text-xs text-muted-foreground capitalize">{r.account_type}</p>{r.shortage > 0 && <span className="text-xs text-destructive">{r.shortage} short</span>}</div>, <span className={r.low_stock ? "text-warning font-semibold" : ""}>{r.available} / {r.allocated}</span>, r.backlog, r.demand, r.coverage_days === null ? "No recent delivered demand" : `${r.coverage_days.toFixed(1)} days`, r.oldest_days === null ? "—" : `${r.oldest_days} days`, <div className="flex gap-1"><input type="number" min="0" max="100000" className={`${field} w-20`} aria-label={`Threshold ${r.country} ${r.account_type}`} value={thresholds[r.key] ?? ""} onChange={e => setThresholds(p => ({ ...p, [r.key]: e.target.value }))} /><Button size="icon" variant="outline" aria-label={`Save threshold ${r.country} ${r.account_type}`} title="Save threshold" disabled={saving !== null} onClick={() => save(r)}><Save /></Button></div>, <Button variant="ghost" size="sm" onClick={() => onInventory(r.country, r.account_type)}><Eye />Inventory</Button>])} />
    <p className="text-xs text-muted-foreground">Coverage estimate uses delivered quantities and delivery dates; available stock is reduced by the current payment-review and approved backlog.</p>
  </section>;
}

export function NeedsAction({ apiFetch, baseUrl, refreshSignal = 0, onCustomer, onRelated }: Api & { onCustomer: (id: string) => void; onRelated: (kind: string, provider?: string) => void }) {
  const [report, setReport] = useState<any>(null), [page, setPage] = useState(1), [kind, setKind] = useState("all"), [search, setSearch] = useState("");
  const [error, setError] = useState(""), [loading, setLoading] = useState(false); const version = useRef(0);
  const load = useCallback(async () => { const current = ++version.current; setLoading(true); setError(""); try { const q = new URLSearchParams({ action: "needs_action", page: String(page), kind, search }); const r = await apiFetch(`${baseUrl}/admin-api?${q}`); if (r.error) throw new Error(r.error); if (current === version.current) setReport(r); } catch (e) { if (current === version.current) setError(e instanceof Error ? e.message : "Could not load action queue"); } finally { if (current === version.current) setLoading(false); } }, [apiFetch, baseUrl, page, kind, search]);
  useEffect(() => { const timer = setTimeout(load, 250); return () => { clearTimeout(timer); version.current++; }; }, [load, refreshSignal]);
  return <section className="space-y-4" aria-label="Needs action">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Needs action</h2><p className="text-xs text-muted-foreground mt-1">Oldest first · Last refreshed: {time(report?.refreshed_at)}</p></div><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button></div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-border">{[["Orders", "orders"], ["Pending top-ups", "topups"], ["Payment discrepancies", "payments"], ["Unmatched events", "events"]].map(([title, key]) => <div key={key}><p className="text-xs text-muted-foreground">{title}</p><p className="text-2xl font-bold mt-1 text-warning">{report?.counts[key] ?? "—"}</p></div>)}</div>
    <div className="flex flex-wrap gap-3"><input className={`${field} flex-1`} aria-label="Search needs action" placeholder="Order, customer or payment ID" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /><select className={field} aria-label="Action category" value={kind} onChange={e => { setKind(e.target.value); setPage(1); }}>{["all", "orders", "topups", "payments", "events"].map(k => <option key={k} value={k}>{k === "all" ? "All categories" : label(k)}</option>)}</select></div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    <DataTable headings={["Reference", "Customer", "Amount", "Waiting", "Reason", "Actions"]} rows={(report?.rows || []).map((r: any) => [<code className="text-xs break-all">{r.reference}</code>, r.customer_id ? <Button variant="link" size="sm" onClick={() => onCustomer(r.customer_id)}>{r.customer_id}</Button> : "Unlinked", money(r.amount, r.currency), <span title={time(r.created_at)}>{age(r.created_at)}</span>, <div><p>{r.reason}</p><p className="text-xs text-muted-foreground capitalize">{label(r.status)}</p></div>, <Button size="sm" variant="outline" onClick={() => onRelated(r.kind, r.provider_id)}><Eye />{r.kind === "orders" ? "Orders" : r.kind === "topups" ? "Wallets" : "Payment history"}</Button>])} />
    <AdminPagination label="Action items" page={page} total={report?.total || 0} busy={loading} onChange={setPage} />
  </section>;
}

export function CustomerOverview({ customerId, onClose, apiFetch, baseUrl, refreshSignal = 0 }: Api & { customerId: string; onClose: () => void }) {
  const [report, setReport] = useState<any>(null), [tab, setTab] = useState("orders"), [pages, setPages] = useState<Record<string, number>>({}), [note, setNote] = useState(""), [message, setMessage] = useState("");
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const load = useCallback(async () => { setLoading(true); setError(""); try { const q = new URLSearchParams({ action: "customer_detail", customer_id: customerId }); Object.entries(pages).forEach(([key, value]) => q.set(`${key}_page`, String(value))); const r = await apiFetch(`${baseUrl}/admin-api?${q}`); if (r.error) throw new Error(r.error); setReport(r); } catch (e) { setError(e instanceof Error ? e.message : "Could not load customer"); } finally { setLoading(false); } }, [apiFetch, baseUrl, customerId, pages]);
  useEffect(() => { load(); }, [load, refreshSignal]);
  const act = async (action: string, body: any, query = false) => { setBusy(true); setError(""); setNotice(""); try { const r = await apiFetch(`${baseUrl}/admin-api${query ? `?action=${action}` : ""}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) }); if (r.error) throw new Error(r.error); setNotice(action === "customer_note" ? "Note saved" : action === "send_customer_message" ? "Message sent" : "Customer updated"); if (action === "customer_note") setNote(""); if (action === "send_customer_message") setMessage(""); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Action failed"); } finally { setBusy(false); } };
  const c = report?.customer;
  const rows = report?.[tab] || [];
  let headings: string[], cells: React.ReactNode[][];
  if (tab === "orders") { headings = ["Order", "Country / Type", "Qty", "Amount", "Payment / Status", "Created / Delivered"]; cells = rows.map((r: any) => [<code>{r.order_id}</code>, `${r.country} · ${r.account_type}`, r.quantity, money(r.amount, r.currency), `${r.payment_method || "—"} / ${label(r.status)}`, `${time(r.created_at)} / ${time(r.delivered_at)}`]); }
  else if (tab === "transactions") { headings = ["Date", "Type", "Amount", "Reference", "Note"]; cells = rows.map((r: any) => [time(r.created_at), label(r.type), money(r.amount, r.currency), <code className="break-all">{r.reference_id || "—"}</code>, r.note || "—"]); }
  else if (tab === "payments") { headings = ["Date", "QR / Payment ID", "Order / Purpose", "Amount", "Payment / Fulfillment"]; cells = rows.map((r: any) => [time(r.created_at), <div className="text-xs break-all"><code>{r.razorpay_order_id}</code><p>{r.razorpay_payment_id || "—"}</p></div>, `${r.reference_id || "—"} / ${r.purpose}`, money(r.amount, r.currency), `${label(r.status)} / ${label(r.fulfillment_status)}`]); }
  else if (tab === "topups") { headings = ["Date", "Amount", "Method", "Proof", "Status / Notes"]; cells = rows.map((r: any) => [time(r.created_at), money(r.amount, r.currency), r.payment_method, r.proof_text || "—", `${r.status} / ${r.admin_notes || "—"}`]); }
  else { headings = ["Date", "Internal note"]; cells = rows.map((r: any) => [time(r.created_at), <p className="whitespace-pre-wrap break-words">{r.note}</p>]); }
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{c?.first_name || (loading ? "Loading customer…" : "Customer")} {c?.username ? `· @${c.username}` : ""}</DialogTitle></DialogHeader>
    <div className="flex flex-wrap items-center gap-3"><code className="text-xs break-all">{customerId}</code>{c?.customer_code && <span className="text-xs text-muted-foreground">{c.customer_code}</span>}<span className="text-xs">{c?.is_blocked ? "Blocked" : "Active"}</span><Button size="icon" variant="outline" title="Refresh customer" aria-label="Refresh customer" onClick={load} disabled={loading}><RefreshCw /></Button>{c && <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (confirm(`${c.is_blocked ? "Unblock" : "Block"} this customer?`)) act("block_customer", { telegram_id: customerId, block: !c.is_blocked }); }}><Ban />{c.is_blocked ? "Unblock" : "Block"}</Button>}</div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}{notice && <p role="status" className="text-primary text-sm">{notice}</p>}
    {report && <><div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-border">{[["Wallet INR", money(report.wallet.balance_inr)], ["Wallet USDT", money(report.wallet.balance_usdt, "USDT")], ["Orders / Delivered", `${report.stats.orders} / ${report.stats.delivered}`], ["Delivered purchases", `${money(report.stats.spent_inr)} · ${money(report.stats.spent_usdt, "USDT")}`]].map(([title, value]) => <div key={title}><p className="text-xs text-muted-foreground">{title}</p><p className="font-semibold mt-1">{value}</p></div>)}</div>
      <CustomerCampaignStatus report={report.lifecycle} customerId={customerId} onAction={act} busy={busy} />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Customer records">{["orders", "transactions", "payments", "topups", "notes"].map(k => <Button key={k} role="tab" aria-selected={tab === k} size="sm" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{k === "transactions" ? "Wallet activity" : k === "topups" ? "Top-ups" : k === "notes" ? "Internal notes" : label(k)} ({report.totals[k]})</Button>)}</div>
      <DataTable headings={headings} rows={cells} /><AdminPagination label={tab} page={pages[tab] || 1} total={report.totals[tab]} busy={loading} onChange={page => setPages(p => ({ ...p, [tab]: page }))} />
      {tab === "notes" && <form className="space-y-2" onSubmit={e => { e.preventDefault(); act("customer_note", { customer_id: customerId, note }, true); }}><label className="text-sm" htmlFor="customer-note">Internal note</label><textarea id="customer-note" className={`${field} w-full`} rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /><Button disabled={busy || !note.trim()} type="submit"><Save />Save note</Button></form>}
      <form className="flex flex-wrap gap-2 border-t border-border pt-4" onSubmit={e => { e.preventDefault(); act("send_customer_message", { telegram_id: customerId, message }); }}><input className={`${field} flex-1`} aria-label="Message customer" placeholder="Message customer" maxLength={4000} value={message} onChange={e => setMessage(e.target.value)} /><Button disabled={busy || !message.trim() || !/^\d+$/.test(customerId)} type="submit"><Send />Send</Button></form>
    </>}
  </DialogContent></Dialog>;
}
export function MarketingPanel({ apiFetch, baseUrl, refreshSignal = 0 }: Api) {
  const [data, setData] = useState<any>(null), [error, setError] = useState(""), [loading, setLoading] = useState(false), [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const r = await apiFetch(`${baseUrl}/admin-api?action=marketing_overview`); if (r.error) throw new Error(r.error); setData(r); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load marketing"); } finally { setLoading(false); }
  }, [apiFetch, baseUrl]);
  useEffect(() => { load(); }, [load, refreshSignal]);
  const update = async (patch: Record<string, unknown>) => {
    setSaving(true); setError("");
    try { const r = await apiFetch(`${baseUrl}/admin-api?action=marketing_settings`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }); if (r.error) throw new Error(r.error); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save"); } finally { setSaving(false); }
  };
  const s = data?.settings, t = data?.totals, c = data?.comparison;
  const rate = (x: any) => x?.customers ? `${((x.buyers / x.customers) * 100).toFixed(1)}%` : "—";
  return <section className="space-y-4" aria-label="Marketing">
    <div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="text-xl font-bold">Restock alerts</h2><p className="text-xs text-muted-foreground mt-1">Last 30 days · Automatic sold-out subscriptions and matching VIP buyers.</p></div><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button></div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    {s && <div className="flex flex-wrap gap-4 items-center py-3 border-y border-border text-sm">
      <label className="flex gap-2 items-center"><input type="checkbox" checked={s.restock_alerts_enabled} disabled={saving} onChange={e => update({ restock_alerts_enabled: e.target.checked })} />Restock alerts on</label>
      <label className="flex gap-2 items-center"><input type="checkbox" checked={s.daily_broadcast_enabled} disabled={saving} onChange={e => update({ daily_broadcast_enabled: e.target.checked })} />Daily 9 AM broadcast to everyone</label>
      <span className="text-muted-foreground">Limit {s.daily_cap}/day · {s.weekly_cap}/week · quiet {s.quiet_start_hour}:00–{s.quiet_end_hour}:00 IST · holdout {s.holdout_percent}%</span>
    </div>}
    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">{[["Sent", t?.sent], ["Tapped", t?.tapped], ["Waiting for alerts", t?.subscribers], ["Stopped alerts", t?.paused], ["VIP customers", data?.vips?.length]].map(([k, v]) => <div key={k as string}><p className="text-xs text-muted-foreground">{k}</p><p className="text-2xl font-bold mt-1">{v ?? "—"}</p></div>)}</div>
    <h3 className="font-semibold pt-2">Did alerts bring extra sales?</h3>
    <DataTable headings={["Group", "Customers", "Bought within 24h", "Rate", "Revenue"]} rows={c ? [["Got the alert", c.treatment.customers, c.treatment.buyers, rate(c.treatment), money(c.treatment.revenue)], ["Holdout (no alert)", c.holdout.customers, c.holdout.buyers, rate(c.holdout), money(c.holdout.revenue)]] : []} />
    <p className="text-xs text-muted-foreground">Purchases within 24 hours are "attributed", not proof the alert caused them. Compare with the holdout group, and wait for more data before drawing conclusions.</p>
    <h3 className="font-semibold pt-2">Recent restocks</h3>
    <DataTable headings={["Uploaded", "Country / Type", "Added", "Result"]} rows={(data?.events || []).map((e: any) => [time(e.uploaded_at), `${e.country} · ${e.account_type}`, e.qty_added, e.summary ? Object.entries(e.summary).map(([k, v]) => `${label(k)}: ${v}`).join(", ") : "Sending…"])} />
    <LifecycleCampaigns apiFetch={apiFetch} baseUrl={baseUrl} refreshSignal={refreshSignal} />
    <h3 className="font-semibold pt-2">VIP customers</h3>
    <DataTable headings={["Customer", "Orders (90d)", "Spend (90d)", "Last purchase"]} rows={(data?.vips || []).slice(0, 50).map((v: any) => [v.customer_id, v.orders_90d, money(v.spend_90d), time(v.last_purchase)])} />
  </section>;
}
