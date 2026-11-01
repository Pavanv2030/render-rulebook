import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, History, RefreshCw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Payment = { razorpay_order_id: string; razorpay_payment_id: string | null; reference_id: string | null; telegram_id: string; amount: number; purpose: string; status: string; provider_status: string | null; fulfillment_status: string; order_status: string | null; created_at: string; paid_at: string | null; last_checked_at: string | null };
type Event = { id: string; created_at: string; source: string; event_type: string; outcome: string; message: string; provider_id: string | null; payment_id: string | null };
type Report = { payments: Payment[]; total: number; page: number; page_size: number; totals: Record<string, number>; unmatched: number; refreshed_at: string };
const labels: Record<string, string> = { created: "Pending / unchecked", paid: "Paid", failed: "Failed", expired: "Expired", not_paid: "Not paid", delivered: "Delivered", credited: "Wallet credited", order_missing: "Order unavailable", awaiting_delivery: "Awaiting delivery", credit_unconfirmed: "Credit unconfirmed", failed_attempt: "Failed attempt", amount_mismatch: "Amount mismatch", captured: "Captured", authorized: "Authorized", pending: "Pending", unknown: "Unconfirmed" };
const text = (value: string) => labels[value] || value.replace(/_/g, " ");
const time = (value: string | null) => value ? new Date(value).toLocaleString() : "—";
const field = "h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground min-w-0";

export default function RazorpayPayments({ apiFetch, baseUrl, refreshSignal = 0 }: { apiFetch: (url: string, options?: RequestInit) => Promise<any>; baseUrl: string; refreshSignal?: number }) {
  const [status, setStatus] = useState("all"), [purpose, setPurpose] = useState("all"), [search, setSearch] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), [page, setPage] = useState(1);
  const [report, setReport] = useState<Report | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState("");
  const [message, setMessage] = useState(""), [checking, setChecking] = useState<string | null>(null);
  const [history, setHistory] = useState<{ title: string; events: Event[] } | null>(null);
  const request = useRef(0);
  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true); setError("");
    try {
      const query = new URLSearchParams({ action: "razorpay_payments", rzp_status: status, purpose, search, page: String(page) });
      if (from) query.set("from", new Date(`${from}T00:00:00`).toISOString());
      if (to) { const end = new Date(`${to}T00:00:00`); end.setDate(end.getDate() + 1); query.set("to", end.toISOString()); }
      const result = await apiFetch(`${baseUrl}/admin-api?${query}`);
      if (result.error) throw new Error(result.error);
      if (version === request.current) setReport(result);
    } catch (e) { if (version === request.current) setError(e instanceof Error ? e.message : "Could not load payments"); }
    finally { if (version === request.current) setLoading(false); }
  }, [apiFetch, baseUrl, from, to, page, purpose, search, status]);
  useEffect(() => { const timer = window.setTimeout(load, 250); return () => { clearTimeout(timer); request.current++; }; }, [load, refreshSignal]);
  const events = async (id?: string) => {
    setError("");
    try {
      const result = await apiFetch(`${baseUrl}/admin-api?action=razorpay_events${id ? `&provider_id=${encodeURIComponent(id)}` : ""}`);
      if (result.error) throw new Error(result.error);
      setHistory({ title: id || "Unmatched webhook events", events: result.events });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load history"); }
  };
  const recheck = async (id: string) => {
    setChecking(id); setError(""); setMessage("");
    try {
      const result = await apiFetch(`${baseUrl}/admin-api?action=razorpay_recheck`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider_id: id }) });
      if (result.error) throw new Error(result.error);
      setMessage(result.message); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Provider check failed"); }
    finally { setChecking(null); }
  };
  const change = (setter: (v: string) => void, v: string) => { setter(v); setPage(1); };
  return <section className="space-y-5" aria-label="Razorpay payments">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-bold">Razorpay Payments</h2><p className="text-xs text-muted-foreground mt-1">Last refreshed: {time(report?.refreshed_at || null)}</p></div>
      <Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-y border-border py-4">
      {[["Requests recorded", "total"], ["Paid", "paid"], ["Pending / unchecked", "created"], ["Delivered / credited", "fulfilled"], ["Needs attention", "attention"], ["Failed", "failed"], ["Expired", "expired"]].map(([label, key]) => <div key={key}><p className="text-xs text-muted-foreground">{label}</p><p className={`text-2xl font-bold mt-1 ${key === "attention" ? "text-warning" : "text-foreground"}`}>{report?.totals[key] ?? "—"}</p></div>)}
      <div><p className="text-xs text-muted-foreground">Paid requested total</p><p className="text-2xl font-bold mt-1 text-primary">₹{Number(report?.totals.paid_amount || 0).toLocaleString()}</p></div>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex-1 min-w-48 text-xs text-muted-foreground">Order, QR, payment ID or customer<div className="relative mt-1"><Search className="absolute left-3 top-3 w-4 h-4" /><input aria-label="Search Razorpay payments" className={`${field} w-full pl-9`} maxLength={100} value={search} onChange={e => change(setSearch, e.target.value)} /></div></label>
      <label className="text-xs text-muted-foreground">Status<select aria-label="Payment status" className={`${field} block mt-1`} value={status} onChange={e => change(setStatus, e.target.value)}>{["all", "paid", "created", "attention", "failed", "expired"].map(s => <option key={s} value={s}>{s === "all" ? "All statuses" : s === "attention" ? "Needs attention" : text(s)}</option>)}</select></label>
      <label className="text-xs text-muted-foreground">Purpose<select className={`${field} block mt-1`} value={purpose} onChange={e => change(setPurpose, e.target.value)}><option value="all">All purposes</option><option value="order">Orders</option><option value="topup">Wallet top-ups</option></select></label>
      <label className="text-xs text-muted-foreground">From<input aria-label="From date" type="date" className={`${field} block mt-1`} value={from} onChange={e => change(setFrom, e.target.value)} /></label>
      <label className="text-xs text-muted-foreground">Through<input aria-label="Through date" type="date" className={`${field} block mt-1`} min={from} value={to} onChange={e => change(setTo, e.target.value)} /></label>
    </div>
    <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Summary covers matching dates, purpose and search across all pages.</span><Button variant="link" size="sm" onClick={() => events()}>Unmatched events: {report?.unmatched ?? "—"}</Button></div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    {message && <p role="status" className="text-primary text-sm">{message}</p>}
    <div className="overflow-x-auto border-y border-border">
      <table className="w-full text-sm whitespace-nowrap"><thead className="text-left text-muted-foreground"><tr>{["Created / Paid", "Customer / Purpose", "Order / Reference", "QR / Order ID", "Payment ID", "Amount", "Recorded status", "Provider check", "Delivery / Credit", "Actions"].map(h => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody>
        {report?.payments.map(p => <tr key={p.razorpay_order_id} className="border-t border-border hover:bg-muted/40">
          <td className="p-3 text-xs">{time(p.created_at)}<div className="text-muted-foreground mt-1">{time(p.paid_at)}</div></td>
          <td className="p-3"><code className="text-xs">{p.telegram_id}</code><div className="text-xs text-muted-foreground">{p.purpose === "topup" ? "Wallet top-up" : "Order"}</div></td>
          <td className="p-3"><code className="text-xs">{p.reference_id || "—"}</code></td><td className="p-3"><code className="text-xs">{p.razorpay_order_id}</code></td><td className="p-3"><code className="text-xs">{p.razorpay_payment_id || "—"}</code></td>
          <td className="p-3 font-semibold">₹{Number(p.amount).toFixed(2)}</td><td className="p-3">{text(p.status)}</td><td className="p-3">{p.provider_status ? text(p.provider_status) : "Not checked"}<div className="text-xs text-muted-foreground mt-1">{time(p.last_checked_at)}</div></td>
          <td className={`p-3 ${["delivered", "credited"].includes(p.fulfillment_status) ? "text-primary" : p.status === "paid" ? "text-warning" : "text-muted-foreground"}`}>{text(p.fulfillment_status)}<div className="text-xs text-muted-foreground">{p.order_status ? text(p.order_status) : ""}</div></td>
          <td className="p-3"><div className="flex gap-1"><Button variant="ghost" size="icon" aria-label={`History ${p.razorpay_order_id}`} title="Payment history" onClick={() => events(p.razorpay_order_id)}><History /></Button><Button variant="outline" size="sm" title="Read-only provider check; no credit or delivery" disabled={checking !== null || !p.razorpay_order_id.startsWith("qr_")} onClick={() => recheck(p.razorpay_order_id)}><RefreshCw className={checking === p.razorpay_order_id ? "animate-spin" : ""} />Check Razorpay</Button></div></td>
        </tr>)}
        {!report?.payments.length && <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">{loading ? "Loading payments…" : "No matching payments"}</td></tr>}
      </tbody></table>
    </div>
    <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{report?.total || 0} matching payments · Page {page} of {Math.max(1, Math.ceil((report?.total || 0) / 50))}</span><div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Previous payment page" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}><ChevronLeft /></Button><Button variant="outline" size="icon" aria-label="Next payment page" disabled={loading || page * 50 >= (report?.total || 0)} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div></div>
    {history && <div role="dialog" aria-modal="true" aria-label="Payment history" className="fixed inset-0 z-50 bg-background/90 flex items-center justify-center p-4" onClick={() => setHistory(null)}><div className="bg-card border border-border rounded-lg p-5 w-full max-w-2xl max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}><div className="flex justify-between gap-3 mb-4"><h3 className="font-bold break-all">{history.title}</h3><Button variant="ghost" size="icon" aria-label="Close payment history" onClick={() => setHistory(null)}><X /></Button></div><p className="text-xs text-muted-foreground mb-4">History starts when tracking was enabled. Up to 100 recent events; earlier events are unavailable.</p>{history.events.length ? history.events.map(e => <div key={e.id} className="border-t border-border py-3"><p className="text-xs text-muted-foreground">{time(e.created_at)} · {e.source}</p><p className="font-medium text-sm mt-1">{text(e.outcome)} · {text(e.event_type)}</p><p className="text-sm text-muted-foreground mt-1">{e.message}</p>{e.payment_id && <code className="text-xs break-all">{e.payment_id}</code>}</div>) : <p className="text-muted-foreground">No recorded events for this request.</p>}</div></div>}
  </section>;
}