import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { agoText, buildAudience, capAllows, inHoldout, inQuietHours, restockButtons, restockMessage, vipsFor, type Audience } from "../_shared/marketing.ts";
import { timingSafeEqual } from "../_shared/security.ts";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Server-only: sends targeted restock alerts for one upload. Only service-role callers.
Deno.serve(async (req) => {
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("authorization") || "";
  if (req.method !== "POST" || !await timingSafeEqual(auth, `Bearer ${SERVICE}`)) return json({ error: "Unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  const country = String(body.country || "").toUpperCase();
  const type = body.account_type === "aged" ? "aged" : "regular";
  const qtyAdded = Number(body.qty_added) || 0;
  if (!/^[A-Z]{2}$/.test(country) || qtyAdded <= 0) return json({ error: "country and qty_added required" }, 400);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE);
  const { data: ev, error } = await supabase.from("restock_events").insert({ country, account_type: type, qty_added: qtyAdded }).select("id, uploaded_at").single();
  if (error) return json({ error: error.message }, 500);

  const work = run(supabase, ev.id, Date.parse(ev.uploaded_at), country, type).catch(async (e) => {
    console.error("restock-alerts failed", e);
    await supabase.from("restock_events").update({ processed_at: new Date().toISOString(), summary: { error: String(e) } }).eq("id", ev.id);
  });
  // @ts-ignore EdgeRuntime exists in Supabase edge runtime
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(work); else await work;
  return json({ ok: true, restock_id: ev.id }, 202);
});

async function run(supabase: any, restockId: string, uploadedAt: number, country: string, type: string) {
  const BOT = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
  const { data: s } = await supabase.from("marketing_settings").select("*").eq("id", 1).single();
  const done = (summary: unknown) => supabase.from("restock_events").update({ processed_at: new Date().toISOString(), summary }).eq("id", restockId);
  if (!s?.restock_alerts_enabled) return done({ skipped: "alerts_disabled" });

  const now = Date.now();
  const since = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const [subsR, viewsR, ordersR, blockedR, pausedR, issuesR, priceR, sentR] = await Promise.all([
    supabase.from("stock_alerts").select("chat_id").eq("country", country).eq("account_type", type).eq("notified", false),
    supabase.from("marketing_views").select("chat_id").eq("country", country).eq("account_type", type).gte("viewed_at", since(s.viewed_window_hours)),
    supabase.from("orders").select("customer_id, country, account_type, amount, status, delivered_at").eq("status", "delivered").gte("delivered_at", since(24 * 90)).limit(20000),
    supabase.from("customers").select("telegram_id").eq("is_blocked", true),
    supabase.from("marketing_preferences").select("chat_id").eq("paused", true),
    supabase.from("orders").select("customer_id").eq("delivery_state", "unconfirmed"),
    supabase.from("country_pricing").select("country_name, flag, regular_price, aged_price").eq("country_code", country).maybeSingle(),
    supabase.from("marketing_messages").select("chat_id, sent_at").eq("status", "sent").gte("sent_at", since(24 * 7)),
  ]);
  const excluded = new Set<string>([...(blockedR.data || []).map((r: any) => r.telegram_id), ...(pausedR.data || []).map((r: any) => r.chat_id), ...(issuesR.data || []).map((r: any) => r.customer_id)]);
  const vips = vipsFor(ordersR.data || [], country, type, now);
  const audience = buildAudience({ subscribers: (subsR.data || []).map((r: any) => r.chat_id), viewers: [...new Set((viewsR.data || []).map((r: any) => r.chat_id))] as string[], vips, excluded });
  const sentBy = new Map<string, number[]>();
  for (const r of sentR.data || []) { const a = sentBy.get(r.chat_id) || []; a.push(Date.parse(r.sent_at)); sentBy.set(r.chat_id, a); }
  const ids = [...audience.keys()];
  const { data: names } = ids.length ? await supabase.from("customers").select("telegram_id, first_name").in("telegram_id", ids) : { data: [] };
  const nameOf = new Map((names || []).map((n: any) => [n.telegram_id, n.first_name]));

  const p = priceR.data;
  const price = `₹${Number(type === "aged" ? p?.aged_price : p?.regular_price) || 0}`;
  const counts: Record<string, number> = {};
  const bump = (k: string) => { counts[k] = (counts[k] || 0) + 1; };
  const quiet = inQuietHours(new Date(), s.quiet_start_hour, s.quiet_end_hour);

  const order: [string, Audience][] = [...audience.entries()].sort((a, b) => (a[1] === "vip" ? 0 : 1) - (b[1] === "vip" ? 0 : 1));
  let vipPhaseDone = false;
  for (const [chatId, aud] of order) {
    if (aud !== "vip" && !vipPhaseDone) { vipPhaseDone = true; if (order.some(([, a]) => a === "vip")) await sleep(Math.min(120, s.vip_lead_seconds) * 1000); }
    let status = "queued", reason: string | null = null;
    // People who explicitly asked are never held out and may be alerted anytime.
    if (aud !== "subscriber" && inHoldout(chatId, s.holdout_percent)) { status = "holdout"; }
    else if (aud !== "subscriber" && quiet) { status = "suppressed"; reason = "quiet_hours"; }
    else if (!capAllows(sentBy.get(chatId) || [], now, s)) { status = "suppressed"; reason = "frequency_cap"; }
    const { data: msg, error } = await supabase.from("marketing_messages").insert({ chat_id: chatId, category: "restock", restock_id: restockId, audience: aud, arm: status === "holdout" ? "holdout" : "treatment", idempotency_key: `restock:${restockId}:${chatId}`, status, suppression_reason: reason }).select("id").single();
    if (error) { bump("duplicate"); continue; }
    if (status !== "queued") { bump(reason || status); if (aud === "viewed") await consumeViews(supabase, chatId, country, type); continue; }

    const { count: live } = await supabase.from("account_inventory").select("id", { count: "exact", head: true }).eq("country", country).eq("account_type", type).eq("status", "available");
    if (!live) { await supabase.from("marketing_messages").update({ status: "suppressed", suppression_reason: "sold_out" }).eq("id", msg.id); bump("sold_out"); continue; }
    const text = restockMessage(aud, { name: nameOf.get(chatId) as string, flag: p?.flag || "🌍", country: p?.country_name || country, type: type === "aged" ? "Aged" : "Regular", qty: live, price, ago: agoText(uploadedAt, Date.now()) });
    const res = await send(BOT, chatId, text, restockButtons(aud, msg.id));
    await supabase.from("marketing_messages").update(res.ok ? { status: "sent", sent_at: new Date().toISOString(), provider_message_id: res.id } : { status: "failed", suppression_reason: res.reason }).eq("id", msg.id);
    bump(res.ok ? `sent_${aud}` : `failed_${res.reason}`);
    if (res.ok && aud === "subscriber") await supabase.from("stock_alerts").update({ notified: true }).eq("chat_id", chatId).eq("country", country).eq("account_type", type);
    if (aud === "viewed") await consumeViews(supabase, chatId, country, type);
    await sleep(40);
  }
  return done({ audience: audience.size, ...counts });
}

// A sold-out view triggers at most one alert.
const consumeViews = (sb: any, chatId: string, country: string, type: string) => sb.from("marketing_views").delete().eq("chat_id", chatId).eq("country", country).eq("account_type", type);

async function send(bot: string, chatId: string, text: string, markup: unknown, retry = true): Promise<{ ok: boolean; id?: string; reason?: string }> {
  const r = await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text, reply_markup: markup }) });
  const j = await r.json().catch(() => ({}));
  if (j.ok) return { ok: true, id: String(j.result?.message_id ?? "") };
  if (r.status === 429 && retry) { await sleep(((j.parameters?.retry_after ?? 2) + 1) * 1000); return send(bot, chatId, text, markup, false); }
  return { ok: false, reason: r.status === 403 ? "bot_blocked" : `http_${r.status}` };
}
