import { loadLifecycle, previewCandidate } from './lifecycle-service.ts';
import { planLifecycle, KEYS, buyingInterval, customerStage } from './marketing-lifecycle.ts';
import { CUSTOM_AUDIENCES, SCHEDULES, nextCustomOccurrence, planCustomCampaigns, renderCustomTemplate } from './custom-campaigns.ts';
import { pageBounds } from './admin-operations.ts';

const customKey = (key: unknown) => typeof key === 'string' && /^custom_[0-9a-f-]{36}$/i.test(key);
const knownKey = (key: unknown) => KEYS.includes(key as any) || customKey(key);

function validTemplate(value: unknown, custom = false): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > 4000) return null;
  for (const character of value) {
    if (/\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character)) return null;
  }
  const allowed = custom ? ['name'] : ['name', 'detail', 'item', 'quantity', 'price', 'order', 'stock_note'];
  const tokens = [...value.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map(match => match[1].toLowerCase());
  if (tokens.some(token => !allowed.includes(token)) || /\{\{[^}]*\}\}/.test(value.replace(/\{\{\s*(?:name|detail|item|quantity|price|order|stock_note)\s*\}\}/gi, ''))) return null;
  return value.trim();
}

async function tested(db: any, key: string) {
  const { count, error } = await db.from('marketing_audit').select('id', { count: 'exact', head: true }).eq('action', 'test_send').contains('detail', { key });
  if (error) throw error;
  return Boolean(count);
}

async function buildPreview(db: any, key: string) {
  const snapshot = await loadLifecycle(db);
  const definition = snapshot.definitions.find((item: any) => item.key === key);
  if (!definition) return { error: 'Choose a valid campaign', status: 404 };
  if ((definition as any).kind === 'custom') {
    const template = definition as any;
    const rows = planCustomCampaigns(snapshot, Date.now(), true).filter(candidate => candidate.key === key);
    const start = Date.parse(template.start_at);
    return { data: { preview: renderCustomTemplate(template.template_body, 'Admin preview'), available: null, preview_only: false, eligible: rows.filter(candidate => !candidate.reason || candidate.reason === 'campaign_paused').length, sample: rows.slice(0, 50).map(candidate => ({ customer_id: candidate.chat_id, stage: candidate.stage, vip: candidate.vip, due_at: candidate.due_at, reason: candidate.reason || 'ready', arm: candidate.arm })), total: rows.length, next_send: nextCustomOccurrence(start, template.schedule_type, Date.now()) } };
  }
  const rows = planLifecycle(snapshot, Date.now(), true).filter(candidate => candidate.key === key);
  const product = snapshot.inventory[0];
  const example = rows.find(candidate => !candidate.reason || candidate.reason === 'campaign_paused') || rows[0] || (product ? { chat_id: '0', key, event_key: 'admin-preview', country: product.country, account_type: product.account_type, due_at: new Date().toISOString(), reference_order: null, stage: 'preview', vip: key === 'vip', reason: 'preview_only', arm: 'treatment', name: 'Admin preview', language: 'en', template_body: (definition as any).template_body } : null);
  if (!example) return { error: 'No stock available for a real-price preview', status: 409 };
  const preview = await previewCandidate(db, example as any);
  return { data: { preview: preview.text, available: preview.available, preview_only: (example as any).stage === 'preview', eligible: rows.filter(candidate => !candidate.reason || candidate.reason === 'campaign_paused').length, sample: rows.slice(0, 50).map(candidate => ({ customer_id: candidate.chat_id, stage: candidate.stage, vip: candidate.vip, due_at: candidate.due_at, reason: candidate.reason || 'ready', arm: candidate.arm })), total: rows.length } };
}

export async function lifecycleAdmin(req: Request, db: any, json: (value: unknown, status?: number) => Response) {
  const url = new URL(req.url), action = url.searchParams.get('action') || '';
  if (!action.startsWith('lifecycle_') && action !== 'customer_issue' && action !== 'custom_template') return null;
  const body = req.method === 'POST' ? await req.json().catch(() => null) : null;

  if (req.method === 'POST' && action === 'customer_issue') {
    if (!body || !/^\d{1,30}$/.test(body.customer_id || '')) return json({ error: 'Choose a valid customer' }, 400);
    if (body.id) {
      if (!/^[0-9a-f-]{36}$/i.test(body.id)) return json({ error: 'Invalid issue' }, 400);
      const { error } = await db.from('customer_issues').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', body.id).eq('customer_id', body.customer_id);
      if (error) throw error;
    } else {
      if (!['complaint', 'refund', 'replacement', 'delivery'].includes(body.kind) || typeof body.note !== 'string' || !body.note.trim() || body.note.length > 2000) return json({ error: 'Choose an issue type and enter a note (1–2000 characters)' }, 400);
      const { error } = await db.from('customer_issues').insert({ customer_id: body.customer_id, kind: body.kind, note: body.note.trim() });
      if (error) throw error;
    }
    return json({ success: true });
  }

  if (req.method === 'POST' && action === 'lifecycle_setting') {
    if (!body || !KEYS.includes(body.key)) return json({ error: 'Invalid campaign' }, 400);
    const patch: any = { updated_at: new Date().toISOString() };
    if ('enabled' in body) {
      if (typeof body.enabled !== 'boolean') return json({ error: 'Choose on or off' }, 400);
      if (body.enabled && !await tested(db, body.key)) return json({ error: 'Preview and send a test to the admin before enabling this campaign' }, 400);
      patch.enabled = body.enabled;
    }
    for (const [field, maximum] of [['delay_minutes', 525600], ['cooldown_days', 365]] as const) {
      if (field in body) {
        if (!Number.isInteger(body[field]) || body[field] < 0 || body[field] > maximum) return json({ error: `Invalid ${field}` }, 400);
        patch[field] = body[field];
      }
    }
    if ('title' in body) {
      if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 100) return json({ error: 'Enter a title of 1–100 characters' }, 400);
      patch.title = body.title.trim();
    }
    if ('template_body' in body) {
      const template = validTemplate(body.template_body);
      if (!template) return json({ error: 'Use 1–4000 characters, English letters, and only the listed template fields' }, 400);
      patch.template_body = template;
    }
    const { error } = await db.from('lifecycle_campaigns').update(patch).eq('key', body.key);
    if (error) throw error;
    await db.from('marketing_audit').insert({ action: 'setting', detail: { key: body.key, ...patch } });
    return json({ success: true });
  }

  if (req.method === 'POST' && action === 'custom_template') {
    if (!body || (body.key && !customKey(body.key))) return json({ error: 'Invalid custom template' }, 400);
    const existing = body.key ? await db.from('lifecycle_campaigns').select('*').eq('key', body.key).eq('kind', 'custom').maybeSingle() : null;
    if (existing?.error) throw existing.error;
    if (body.key && !existing.data) return json({ error: 'Custom template not found' }, 404);
    const patch: any = { updated_at: new Date().toISOString() };
    if (!body.key || 'title' in body) {
      if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 100) return json({ error: 'Enter a title of 1–100 characters' }, 400);
      patch.title = body.title.trim();
    }
    if (!body.key || 'template_body' in body) {
      const template = validTemplate(body.template_body, true);
      if (!template) return json({ error: 'Use Hinglish in English letters, 1–4000 characters, and {{name}} as the only field' }, 400);
      patch.template_body = template;
    }
    if (!body.key || 'audience' in body) {
      if (!CUSTOM_AUDIENCES.includes(body.audience)) return json({ error: 'Choose a valid customer audience' }, 400);
      patch.audience = body.audience;
    }
    if (!body.key || 'schedule_type' in body) {
      if (!SCHEDULES.includes(body.schedule_type)) return json({ error: 'Choose a valid schedule' }, 400);
      patch.schedule_type = body.schedule_type;
    }
    if (!body.key || 'start_at' in body) {
      const start = Date.parse(body.start_at || '');
      if (!Number.isFinite(start)) return json({ error: 'Choose a valid first send date and time' }, 400);
      const unchanged = existing?.data && Date.parse(existing.data.start_at) === start;
      if (start <= Date.now() && !unchanged) return json({ error: 'Choose a future first send date and time' }, 400);
      patch.start_at = new Date(start).toISOString();
    }
    if ('enabled' in body) {
      if (typeof body.enabled !== 'boolean') return json({ error: 'Choose on or off' }, 400);
      if (body.enabled && !await tested(db, body.key)) return json({ error: 'Save, preview, and send a test to the admin before enabling this template' }, 400);
      patch.enabled = body.enabled;
    }
    const key = body.key || `custom_${crypto.randomUUID()}`;
    const record = body.key ? patch : { ...patch, key, kind: 'custom', enabled: false, delay_minutes: 0, cooldown_days: 0 };
    const { error } = body.key ? await db.from('lifecycle_campaigns').update(record).eq('key', key).eq('kind', 'custom') : await db.from('lifecycle_campaigns').insert(record);
    if (error) throw error;
    await db.from('marketing_audit').insert({ action: body.key ? 'custom_update' : 'custom_create', detail: { key, ...patch } });
    return json({ success: true, key });
  }

  if (req.method === 'GET' && action === 'lifecycle_overview') {
    const snapshot = await loadLifecycle(db);
    const lifecycleRows = planLifecycle(snapshot, Date.now(), true);
    const customRows = planCustomCampaigns(snapshot, Date.now(), true);
    const { data: state, error } = await db.from('marketing_scheduler_state').select('*').eq('id', 1).single();
    if (error) throw error;
    const stats = (key: string, rows: any[]) => {
      const candidates = rows.filter(candidate => candidate.key === key);
      const reasons: Record<string, number> = {};
      for (const candidate of candidates) reasons[candidate.reason || 'ready'] = (reasons[candidate.reason || 'ready'] || 0) + 1;
      const history = snapshot.messages.filter(message => message.campaign_key === key);
      return { eligible: candidates.filter(candidate => !candidate.reason || candidate.reason === 'campaign_paused').length, reasons, sent: history.filter(message => message.status === 'sent').length, failed: history.filter(message => ['failed', 'unconfirmed'].includes(message.status)).length, last_sent: history.filter(message => message.sent_at).map(message => message.sent_at).sort().at(-1) || null };
    };
    const campaigns = snapshot.definitions.filter((definition: any) => definition.kind !== 'custom').map((definition: any) => ({ ...definition, ...stats(definition.key, lifecycleRows) }));
    const templates = snapshot.definitions.filter((definition: any) => definition.kind === 'custom').map((definition: any) => ({ ...definition, ...stats(definition.key, customRows), next_send: nextCustomOccurrence(Date.parse(definition.start_at), definition.schedule_type, Date.now()) }));
    return json({ campaigns, templates, state, settings: snapshot.settings, next_check: new Date((Math.floor((Date.now() - 3 * 60000) / (15 * 60000)) + 1) * 15 * 60000 + 3 * 60000).toISOString(), refreshed_at: new Date().toISOString() });
  }

  if (req.method === 'GET' && action === 'lifecycle_history') {
    const paging = pageBounds(url.searchParams.get('page'));
    const key = url.searchParams.get('key') || '';
    if (key && !knownKey(key)) return json({ error: 'Invalid campaign' }, 400);
    let query = db.from('marketing_messages').select('id,chat_id,campaign_key,status,suppression_reason,created_at,sent_at,country,account_type,reference_order', { count: 'exact' }).not('run_id', 'is', null);
    if (key) query = query.eq('campaign_key', key);
    const { data, count, error } = await query.order('created_at', { ascending: false }).range(paging.start, paging.end);
    if (error) throw error;
    const { data: audit } = await db.from('marketing_audit').select('*').order('created_at', { ascending: false }).limit(20);
    return json({ rows: data || [], total: count || 0, page: paging.page, audit: audit || [] });
  }

  if ((req.method === 'GET' && action === 'lifecycle_preview') || (req.method === 'POST' && action === 'lifecycle_test')) {
    const key = req.method === 'POST' ? body?.key : url.searchParams.get('key');
    if (!knownKey(key)) return json({ error: 'Choose a campaign' }, 400);
    const result = await buildPreview(db, key);
    if (result.error || !result.data) return json({ error: result.error || 'Preview unavailable' }, result.status || 400);
    if (req.method === 'GET') return json(result.data);
    const token = Deno.env.get('TELEGRAM_BOT_TOKEN'), admin = Deno.env.get('ADMIN_TELEGRAM_CHAT_ID');
    if (!token || !admin) return json({ error: 'Admin test recipient not configured' }, 503);
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: admin, text: `ADMIN TEST — ${key}\n\n${result.data.preview}` }) });
    const telegram = await response.json();
    if (!telegram.ok) return json({ error: 'Test could not be delivered to the configured admin; no customer was messaged' }, 502);
    await db.from('marketing_audit').insert({ action: 'test_send', detail: { key, provider_message_id: String(telegram.result.message_id) } });
    return json({ success: true });
  }
  return json({ error: 'Unknown campaign action' }, 400);
}

export async function lifecycleCustomer(db: any, id: string, orders: any[]) {
  const [{ data: issues, error }, { data: preferences }, { data: last }, { data: interest }] = await Promise.all([db.from('customer_issues').select('*').eq('customer_id', id).order('created_at', { ascending: false }), db.from('marketing_preferences').select('*').eq('chat_id', id).maybeSingle(), db.from('marketing_messages').select('campaign_key,status,sent_at').eq('chat_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle(), db.from('marketing_interests').select('country,account_type,viewed_at').eq('chat_id', id).order('viewed_at', { ascending: false }).limit(1).maybeSingle()]);
  if (error) throw error;
  const delivered = orders.filter(order => order.status === 'delivered' && order.delivered_at).sort((a, b) => a.delivered_at.localeCompare(b.delivered_at));
  const latest = delivered.at(-1);
  const next = latest ? Date.parse(latest.delivered_at) + buyingInterval(delivered) * 86400000 : 0;
  return { stage: customerStage(orders, next, Date.now(), (issues || []).some((issue: any) => issue.status === 'open') || orders.some(order => order.delivery_state === 'unconfirmed')), issues: issues || [], preferences: preferences || { paused: false, weekly_digest: false }, last_campaign: last, interest: latest ? { country: latest.country, account_type: latest.account_type } : interest, next_purchase: next ? new Date(next).toISOString() : null, vip: delivered.length >= 5 };
}
