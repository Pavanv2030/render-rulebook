import { deliverMarketing, runLifecycle } from "../_shared/lifecycle-service.ts";
import { readAllRows } from "../_shared/admin-operations.ts";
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

  const { data: s } = await supabase.from("marketing_settings").select("*").eq("id", 1).single();
  const done = (summary: unknown) => supabase.from("restock_events").update({ processed_at: new Date().toISOString(), summary }).eq("id", restockId);
  if (!s?.restock_alerts_enabled) return done({ skipped: "alerts_disabled" });

  const now = Date.now();
  const since = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const all = (table: string, columns: string, filter: (q: any) => any) => readAllRows(() => filter(supabase.from(table).select(columns).order(table === "marketing_preferences" ? "chat_id" : "id")));
  const [subs, views, orders, blocked, paused, issues, priceR, sent, complaints] = await Promise.all([
    all("stock_alerts","chat_id",q=>q.eq("country",country).eq("account_type",type).eq("notified",false)),
    all("marketing_views","chat_id",q=>q.eq("country",country).eq("account_type",type).gte("viewed_at",since(s.viewed_window_hours))),
    all("orders","customer_id,country,account_type,amount,status,delivered_at",q=>q.eq("status","delivered")),
    all("customers","telegram_id",q=>q.eq("is_blocked",true)),
    all("marketing_preferences","chat_id",q=>q.eq("paused",true)),
    all("orders","customer_id",q=>q.eq("delivery_state","unconfirmed")),
    supabase.from("country_pricing").select("country_name,flag,regular_price,aged_price,regular_price_usdt,aged_price_usdt").eq("country_code",country).maybeSingle(),
    all("marketing_messages","chat_id,sent_at",q=>q.eq("status","sent").neq("category","care").gte("sent_at",since(24*7))),
    all("customer_issues","customer_id",q=>q.eq("status","open")),
  ]);
  const excluded = new Set<string>([...blocked.map((r:any)=>r.telegram_id),...paused.map((r:any)=>r.chat_id),...issues.map((r:any)=>r.customer_id),...complaints.map((r:any)=>r.customer_id)]);
  const vips=vipsFor(orders,country,type,now);
  const audience=buildAudience({subscribers:subs.map((r:any)=>r.chat_id),viewers:views.map((r:any)=>r.chat_id),vips,excluded});
  const sentBy=new Map<string,number[]>();
  for(const r of sent){const a=sentBy.get(r.chat_id)||[];a.push(Date.parse(r.sent_at));sentBy.set(r.chat_id,a);}
  const ids = [...audience.keys()];
  const { data: names } = ids.length ? await supabase.from("customers").select("telegram_id, first_name").in("telegram_id", ids) : { data: [] };
  const nameOf = new Map((names || []).map((n: any) => [n.telegram_id, n.first_name]));

  if (priceR.error) throw priceR.error;
  const p = priceR.data;
  if (!p) return done({skipped:"pricing_missing"});
  const price = `₹${Number(type === "aged" ? p?.aged_price : p?.regular_price) || 0}`;
  const counts: Record<string, number> = {};
  const bump = (k: string) => { counts[k] = (counts[k] || 0) + 1; };
  const quiet = inQuietHours(new Date(), s.quiet_start_hour, s.quiet_end_hour);

  const order: [string, Audience][] = [...audience.entries()].sort((a, b) => (a[1] === "vip" ? 0 : 1) - (b[1] === "vip" ? 0 : 1));
  let vipPhaseDone = false;
  for (const [chatId, aud] of order) {
    if (aud !== "vip" && !vipPhaseDone) { vipPhaseDone = true; if (order.some(([, a]) => a === "vip")) await sleep(Math.min(120, s.vip_lead_seconds) * 1000); }
    let status = "sending", reason: string | null = null;
    // People who explicitly asked are never held out and may be alerted anytime.
    if (aud !== "subscriber" && inHoldout(chatId, s.holdout_percent)) { status = "holdout"; }
    else if (aud !== "subscriber" && quiet) { status = "suppressed"; reason = "quiet_hours"; }
    else if (!capAllows(sentBy.get(chatId) || [], now, s)) { status = "suppressed"; reason = "frequency_cap"; }
    const {count:live,error:stockError}=await supabase.from("account_inventory").select("id",{count:"exact",head:true}).eq("country",country).eq("account_type",type).eq("status","available");
    if(stockError)throw stockError;
    if(!live){status="suppressed";reason="sold_out";}
    const text=restockMessage(aud,{name:nameOf.get(chatId) as string,flag:p.flag||"🌍",country:p.country_name||country,type:type==="aged"?"Aged":"Regular",qty:live||0,price,ago:agoText(uploadedAt,Date.now())});
    const result=await deliverMarketing(supabase,{_chat_id:chatId,_key:`restock:${restockId}:${chatId}`,_category:"restock",_audience:aud,_arm:status==="holdout"?"holdout":"treatment",_status:status,_reason:reason,_run_id:null,_restock_id:restockId,_country:country,_type:type,_reference:null,_due:new Date(uploadedAt).toISOString(),_hours:24,_service:false},text,id=>restockButtons(aud,id));
    bump(result.status==="sent"?`sent_${aud}`:result.status);
    if(result.status==="sent"&&aud==="subscriber")await supabase.from("stock_alerts").update({notified:true}).eq("chat_id",chatId).eq("country",country).eq("account_type",type);
    if(aud==="viewed")await consumeViews(supabase,chatId,country,type);
    await sleep(40);
  }
  await runLifecycle(supabase,{country,account_type:type,uploaded_at:uploadedAt});
  return done({ audience: audience.size, ...counts });
}

// A sold-out view triggers at most one alert.
const consumeViews = (sb: any, chatId: string, country: string, type: string) => sb.from("marketing_views").delete().eq("chat_id", chatId).eq("country", country).eq("account_type", type);

