import { capAllows, inHoldout, inQuietHours, vipsFor } from './marketing.ts';
import { buyingInterval, customerStage, DAY, isStale, type Snapshot } from './marketing-lifecycle.ts';

export const CUSTOM_AUDIENCES = ['all', 'prospect', 'first_order', 'repeat_active', 'at_risk', 'lapsed', 'vip'] as const;
export const SCHEDULES = ['once', 'daily', 'weekly', 'monthly'] as const;
export type CustomAudience = typeof CUSTOM_AUDIENCES[number];
export type ScheduleType = typeof SCHEDULES[number];
export interface CustomCandidate {
  chat_id: string;
  key: string;
  event_key: string;
  due_at: string;
  stage: string;
  vip: boolean;
  reason: string | null;
  arm: string;
  name: string;
  audience: CustomAudience;
  template_body: string;
}

const stamp = (value: unknown) => Date.parse(String(value || '')) || 0;
const delivered = (order: any) => order.status === 'delivered' && stamp(order.delivered_at) > 0;
const IST = 330 * 60000;

function monthlyOccurrence(start: number, months: number): number {
  const source = new Date(start + IST);
  const year = source.getUTCFullYear();
  const month = source.getUTCMonth() + months;
  const targetYear = Math.floor(month / 12) + year;
  const targetMonth = ((month % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(source.getUTCDate(), lastDay);
  return Date.UTC(targetYear, targetMonth, day, source.getUTCHours(), source.getUTCMinutes(), source.getUTCSeconds(), source.getUTCMilliseconds()) - IST;
}

export function customSlot(start: number, schedule: ScheduleType, now: number): number | null {
  if (!Number.isFinite(start) || start > now) return null;
  if (schedule === 'once') return start;
  const interval = schedule === 'daily' ? DAY : schedule === 'weekly' ? 7 * DAY : 0;
  if (interval) return start + Math.floor((now - start) / interval) * interval;
  const source = new Date(start + IST), current = new Date(now + IST);
  let months = (current.getUTCFullYear() - source.getUTCFullYear()) * 12 + current.getUTCMonth() - source.getUTCMonth();
  let occurrence = monthlyOccurrence(start, months);
  if (occurrence > now) occurrence = monthlyOccurrence(start, --months);
  if (occurrence < start) return start;
  return occurrence;
}

export function nextCustomOccurrence(start: number, schedule: ScheduleType, now: number): number | null {
  if (start > now) return start;
  if (schedule === 'once') return null;
  const current = customSlot(start, schedule, now);
  if (current === null) return null;
  if (schedule === 'daily') return current + DAY;
  if (schedule === 'weekly') return current + 7 * DAY;
  const source = new Date(start + IST), next = new Date(current + IST);
  const months = (next.getUTCFullYear() - source.getUTCFullYear()) * 12 + next.getUTCMonth() - source.getUTCMonth() + 1;
  return monthlyOccurrence(start, months);
}

export function renderCustomTemplate(body: string, name: string): string {
  return body.replace(/\{\{\s*name\s*\}\}/gi, name || 'dost');
}

export function customAudienceMatches(audience: CustomAudience, deliveredCount: number, stage: string, vip: boolean): boolean {
  if (audience === 'all') return true;
  if (audience === 'prospect') return deliveredCount === 0;
  if (audience === 'first_order') return deliveredCount === 1;
  if (audience === 'repeat_active') return stage === 'repeat_active';
  if (audience === 'at_risk') return stage === 'at_risk';
  if (audience === 'lapsed') return stage === 'lapsed';
  return vip;
}

export function planCustomCampaigns(snapshot: Snapshot, now = Date.now(), includePaused = false): CustomCandidate[] {
  const out: CustomCandidate[] = [];
  const definitions = snapshot.definitions.filter((definition: any) => definition.kind === 'custom' && (definition.enabled || includePaused));
  const pairs = [...new Set(snapshot.orders.filter(delivered).map(order => `${order.country}|${order.account_type || 'regular'}`))];
  const vipIds = new Set<string>();
  for (const pair of pairs) {
    const [country, type] = pair.split('|');
    vipsFor(snapshot.orders, country, type, now).forEach(id => vipIds.add(id));
  }
  for (const definition of definitions) {
    const template = definition as any;
    const start = stamp(template.start_at);
    const slot = customSlot(start, template.schedule_type, now);
    if (slot === null) continue;
    for (const customer of snapshot.customers) {
      const id = customer.telegram_id;
      if (!/^\d+$/.test(id)) continue;
      const orders = snapshot.orders.filter(order => order.customer_id === id);
      const deliveredOrders = orders.filter(delivered).sort((a, b) => stamp(a.delivered_at) - stamp(b.delivered_at));
      const last = deliveredOrders.at(-1);
      const preference = snapshot.preferences.find(item => item.chat_id === id);
      const issue = snapshot.issues.some(item => item.customer_id === id && item.status === 'open') || orders.some(order => order.delivery_state === 'unconfirmed' || ['approved', 'payment_received'].includes(order.status));
      const next = stamp(last?.delivered_at) + buyingInterval(deliveredOrders, snapshot.settings.interval_min_days || 7, snapshot.settings.interval_min_days || 3, snapshot.settings.interval_max_days || 30) * DAY;
      const stage = customerStage(orders, next, now, issue);
      const vip = vipIds.has(id);
      if (!customAudienceMatches(template.audience, deliveredOrders.length, stage, vip)) continue;
      const eventKey = `custom:${definition.key}:${new Date(slot).toISOString()}:${id}`;
      const messages = snapshot.messages.filter(message => message.chat_id === id);
      let reason: string | null = null;
      if (customer.is_blocked || preference?.paused || issue) reason = 'excluded';
      else if (template.schedule_type === 'once' && isStale(slot, now)) reason = 'stale';
      else if (messages.some(message => message.idempotency_key === eventKey)) reason = 'already_processed';
      else if (inQuietHours(new Date(now), snapshot.settings.quiet_start_hour, snapshot.settings.quiet_end_hour)) reason = 'quiet_hours';
      else if (!capAllows(messages.filter(message => message.status === 'sent' && message.category !== 'care').map(message => stamp(message.sent_at)), now, snapshot.settings)) reason = 'frequency_cap';
      else if (!definition.enabled) reason = 'campaign_paused';
      const arm = inHoldout(id, snapshot.settings.holdout_percent, 'lifecycle_v1') ? 'holdout' : 'treatment';
      out.push({ chat_id: id, key: definition.key, event_key: eventKey, due_at: new Date(slot).toISOString(), stage, vip, reason, arm, name: customer.first_name || 'dost', audience: template.audience, template_body: template.template_body });
    }
  }
  return out;
}

export function customCandidateParams(candidate: CustomCandidate, run: string | null) {
  return { _chat_id: candidate.chat_id, _key: candidate.event_key, _category: candidate.key, _audience: candidate.audience, _arm: candidate.arm, _status: candidate.arm === 'holdout' ? 'holdout' : 'sending', _reason: candidate.arm === 'holdout' ? 'holdout' : null, _run_id: run, _restock_id: null, _country: null, _type: null, _reference: null, _due: candidate.due_at, _hours: 168, _service: false };
}

export function customButtons(messageId: string) {
  return { inline_keyboard: [[{ text: '🛒 Accounts Dekho', url: 'https://t.me/airdro12pbot' }], [{ text: '🔕 Messages Band Karo', callback_data: `mk:${messageId}:stop` }]] };
}
