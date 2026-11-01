import { z } from "https://esm.sh/zod@3.25.76";
import { classifyProviderCheck } from "../_shared/razorpay-status.ts";

const filters = z.object({
  rzp_status: z.enum(["all", "paid", "created", "failed", "expired", "attention"]).default("all"),
  search: z.string().max(100).default(""),
  from: z.string().datetime().optional(), to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  purpose: z.enum(["all", "order", "topup"]).default("all"),
});

export async function razorpayAdmin(req: Request, db: any, headers: Record<string, string>) {
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json" } });
  if (req.method === "GET" && action === "razorpay_payments") {
    const parsed = filters.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return json({ error: "Invalid payment filters" }, 400);
    const f = parsed.data;
    if (f.from && f.to && new Date(f.from) >= new Date(f.to)) return json({ error: "Through date must not be earlier than From date" }, 400);
    const { data, error } = await db.rpc("get_razorpay_admin_report", { _status: f.rzp_status, _search: f.search, _from: f.from || null, _to: f.to || null, _page: f.page, _purpose: f.purpose });
    if (error) throw error;
    return json(data);
  }
  if (req.method === "GET" && action === "razorpay_events") {
    const providerId = url.searchParams.get("provider_id");
    if (providerId && !/^[A-Za-z0-9_-]{1,100}$/.test(providerId)) return json({ error: "Invalid provider ID" }, 400);
    let query = db.from("razorpay_payment_events").select("*").order("created_at", { ascending: false }).limit(100);
    query = providerId ? query.eq("provider_id", providerId) : query.eq("outcome", "unmatched");
    const { data, error } = await query;
    if (error) throw error;
    return json({ events: data || [] });
  }
  if (req.method === "POST" && action === "razorpay_recheck") {
    const parsed = z.object({ provider_id: z.string().regex(/^qr_[A-Za-z0-9]+$/).max(100) }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "A valid Razorpay QR ID is required" }, 400);
    const id = parsed.data.provider_id;
    const { data: rp, error: lookupError } = await db.from("razorpay_payments").select("*").eq("razorpay_order_id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!rp) return json({ error: "Payment request not found" }, 404);
    const key = Deno.env.get("RAZORPAY_KEY_ID"), secret = Deno.env.get("RAZORPAY_KEY_SECRET");
    if (!key || !secret) return json({ error: "Razorpay connection is not configured" }, 503);
    const log = async (outcome: string, message: string, paymentId?: string) => {
      const { error } = await db.from("razorpay_payment_events").insert({ provider_id: id, payment_id: paymentId || null, reference_id: rp.reference_id, event_type: "provider_check", source: "admin", outcome, message });
      if (error) throw error;
    };
    try {
      const auth = { Authorization: "Basic " + btoa(`${key}:${secret}`) };
      const [qrResponse, paymentsResponse] = await Promise.all([
        fetch(`https://api.razorpay.com/v1/payments/qr_codes/${id}`, { headers: auth }),
        fetch(`https://api.razorpay.com/v1/payments/qr_codes/${id}/payments?count=100`, { headers: auth }),
      ]);
      if (!qrResponse.ok || !paymentsResponse.ok) throw new Error("Razorpay could not verify this request; try again later");
      const [qr, payments] = await Promise.all([qrResponse.json(), paymentsResponse.json()]);
      const result = classifyProviderCheck(qr, payments.items || [], Number(rp.amount));
      // Checks are observational: never claim payment, credit wallets, or deliver inventory here.
      const { error } = await db.from("razorpay_payments").update({ provider_status: result.status, last_checked_at: new Date().toISOString(), expires_at: qr.close_by ? new Date(qr.close_by * 1000).toISOString() : null }).eq("razorpay_order_id", id);
      if (error) throw error;
      await log(result.status, result.message, result.paymentId);
      return json(result);
    } catch (e) {
      await log("error", "Provider check failed. No balances or orders were changed.");
      return json({ error: e instanceof Error ? e.message : "Provider check failed" }, 502);
    }
  }
  return null;
}