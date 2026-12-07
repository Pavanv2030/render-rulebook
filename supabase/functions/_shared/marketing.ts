// Pure marketing rules shared by the restock-alert sender and tests.

export type Audience = "subscriber" | "viewed" | "vip";
export interface OrderLite { customer_id: string; country: string | null; account_type: string | null; amount: number | null; status: string; delivered_at: string | null }
export interface Settings { daily_cap: number; weekly_cap: number; quiet_start_hour: number; quiet_end_hour: number; holdout_percent: number; viewed_window_hours: number }

const DAY = 86_400_000;

// Stable 0-99 bucket from a string (FNV-1a), so a customer stays in the same group.
export function bucket(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) % 100;
}
export function inHoldout(chatId: string, percent: number, experiment = "restock_pilot"): boolean {
  return bucket(`${experiment}:${chatId}`) < Math.max(0, Math.min(100, percent));
}

// Quiet hours in IST (UTC+5:30); window may wrap midnight.
export function inQuietHours(now: Date, startHour: number, endHour: number): boolean {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const h = ist.getUTCHours();
  return startHour > endHour ? (h >= startHour || h < endHour) : (h >= startHour && h < endHour);
}

export function capAllows(sentTimes: number[], now: number, s: Pick<Settings, "daily_cap" | "weekly_cap">): boolean {
  const day = sentTimes.filter(t => now - t < DAY).length;
  const week = sentTimes.filter(t => now - t < 7 * DAY).length;
  return day < s.daily_cap && week < s.weekly_cap;
}

const delivered = (o: OrderLite) => o.status === "delivered" && !!o.delivered_at;

// VIP: (5+ delivered orders OR top 10% spend in 90 days) AND bought in the last 30 days.
// Returns the VIPs whose last-60-day purchases include this country/type.
export function vipsFor(orders: OrderLite[], country: string, type: string, now: number): Set<string> {
  const by = new Map<string, OrderLite[]>();
  for (const o of orders) if (delivered(o)) { const a = by.get(o.customer_id) || []; a.push(o); by.set(o.customer_id, a); }
  const spend90 = [...by.entries()].map(([id, os]) => [id, os.filter(o => now - Date.parse(o.delivered_at!) < 90 * DAY).reduce((s, o) => s + Number(o.amount || 0), 0)] as const).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const topN = Math.max(1, Math.ceil(spend90.length * 0.1));
  const top = new Set(spend90.slice(0, topN).map(([id]) => id));
  const out = new Set<string>();
  for (const [id, os] of by) {
    const last = Math.max(...os.map(o => Date.parse(o.delivered_at!)));
    if (now - last >= 30 * DAY) continue;
    if (!(os.length >= 5 || top.has(id))) continue;
    if (os.some(o => o.country === country && (o.account_type || "regular") === type && now - Date.parse(o.delivered_at!) < 60 * DAY)) out.add(id);
  }
  return out;
}

// One audience per customer, priority: subscriber > vip > viewed. Blocked/paused removed.
export function buildAudience(input: { subscribers: string[]; viewers: string[]; vips: Set<string>; excluded: Set<string> }): Map<string, Audience> {
  const m = new Map<string, Audience>();
  const add = (id: string, a: Audience) => { if (!id || id.startsWith("web_") || input.excluded.has(id) || m.has(id)) return; m.set(id, a); };
  input.subscribers.forEach(id => add(id, "subscriber"));
  input.vips.forEach(id => add(id, "vip"));
  input.viewers.forEach(id => add(id, "viewed"));
  return m;
}

export function agoText(uploadedAt: number, now: number): string {
  const mins = Math.max(1, Math.round((now - uploadedAt) / 60_000));
  return mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} ghante`;
}

// Hinglish templates (English letters only) — see message-templates-final.md.
export function restockMessage(a: Audience, v: { name?: string | null; flag: string; country: string; type: string; qty: number; price: string; ago: string }): string {
  const name = v.name?.trim() || "dost";
  const item = `${v.flag} ${v.country} ${v.type}`;
  if (a === "vip") return `👑 ${name}, aapke liye early access\n\n${item} abhi restock hua hai: ${v.qty} accounts, ${v.price} per account.\n\nAap hamare regular buyer ho, isliye aapko sabse pehle bata rahe hain.`;
  if (a === "viewed") return `👋 Hi ${name}, aapne haal hi mein ${item} check kiya tha.\n\nAb wapas aa gaya hai: ${v.qty} accounts, ${v.price} per account, ${v.ago} pehle add hue.\n\nYe sirf ek baar ka message hai. Aage bhi chahiye toh "Haan, Bata Dena" dabao.`;
  return `✅ ${name}, stock wapas aa gaya!\n\n📦 ${item}: ${v.qty} accounts, ${v.ago} pehle add hue\n💰 ${v.price} per account\n\nStock reserve nahi hota, zaroorat ho toh jaldi check kar lo.`;
}

export function restockButtons(a: Audience, msgId: string) {
  const buy = { text: "🛒 Abhi Buy Karo", callback_data: `mk:${msgId}:buy` };
  if (a === "viewed") return { inline_keyboard: [[buy], [{ text: "🔔 Haan, Bata Dena", callback_data: `mk:${msgId}:notify` }, { text: "🔕 Nahi Chahiye", callback_data: `mk:${msgId}:no` }]] };
  if (a === "vip") return { inline_keyboard: [[buy], [{ text: "🔕 Alerts Band Karo", callback_data: `mk:${msgId}:stop` }]] };
  return { inline_keyboard: [[buy], [{ text: "🔕 Alerts Band Karo", callback_data: `mk:${msgId}:stop` }]] };
}
