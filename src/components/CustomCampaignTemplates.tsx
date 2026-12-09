import { useEffect, useState } from 'react';
import { Eye, Plus, Save, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import AdminPagination from './AdminPagination';

const field = 'bg-background border border-input rounded-md px-3 py-2 text-sm min-w-0';
const audiences = [['all', 'Everyone'], ['prospect', 'Prospects · no delivered order'], ['first_order', 'First-order buyers'], ['repeat_active', 'Active repeat buyers'], ['at_risk', 'At-risk customers'], ['lapsed', 'Lapsed customers'], ['vip', 'VIP customers']];
const schedules = [['once', 'One time'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
const label = (value: string) => value?.replace(/_/g, ' ') || '—';
const time = (value?: string | null) => value ? new Date(value).toLocaleString() : '—';
const toIstInput = (value?: string) => value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : '';
const fromIstInput = (value: string) => new Date(`${value}:00+05:30`).toISOString();
const defaultStart = () => {
  const value = new Date(Date.now() + 25 * 3600000);
  value.setUTCMinutes(0, 0, 0);
  return toIstInput(value.toISOString());
};
const empty = () => ({ title: '', template_body: '👋 {{name}}, aapke liye stock update hai. Abhi check kar lo!', audience: 'all', schedule_type: 'once', start_at: defaultStart() });

type Props = { templates: any[]; request: (action: string, body?: any) => Promise<any>; onChanged: () => Promise<void> | void };

export default function CustomCampaignTemplates({ templates, request, onChanged }: Props) {
  const [key, setKey] = useState(''), [form, setForm] = useState<any>(empty), [preview, setPreview] = useState<any>(null), [history, setHistory] = useState<any>(null), [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const selected = templates.find(template => template.key === key);
  const update = (name: string, value: string) => setForm((current: any) => ({ ...current, [name]: value }));
  const edit = (template: any) => { setKey(template.key); setForm({ title: template.title, template_body: template.template_body, audience: template.audience, schedule_type: template.schedule_type, start_at: toIstInput(template.start_at) }); setPreview(null); setNotice(''); setError(''); setPage(1); };
  const create = () => { setKey(''); setForm(empty()); setPreview(null); setHistory(null); setNotice(''); setError(''); };
  const act = async (work: () => Promise<any>, success: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await work(); setNotice(success); await onChanged(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Template action failed'); }
    finally { setBusy(false); }
  };
  const save = () => act(async () => {
    const result = await request('custom_template', { ...(key ? { key } : {}), title: form.title, template_body: form.template_body, audience: form.audience, schedule_type: form.schedule_type, start_at: fromIstInput(form.start_at) });
    if (result.key) setKey(result.key);
  }, key ? 'Template saved' : 'Template created paused; preview and test it before enabling');
  const loadPreview = () => act(async () => setPreview(await request(`lifecycle_preview&key=${encodeURIComponent(key)}`)), 'Preview ready');
  const test = () => act(() => request('lifecycle_test', { key }), 'Test sent to the configured admin; no customer was messaged');
  useEffect(() => {
    if (!key) { setHistory(null); return; }
    request(`lifecycle_history&key=${encodeURIComponent(key)}&page=${page}`).then(setHistory).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not load template history'));
  }, [request, key, page, templates]);

  return <section className="space-y-4 border-y border-border py-5" aria-label="Custom campaign templates">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold">Custom campaign templates</h3><p className="text-xs text-muted-foreground">Choose an audience and IST first-send time. The 15-minute scheduler sends at its next check.</p></div><Button variant="outline" onClick={create} disabled={busy}><Plus />New template</Button></div>
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}{notice && <p role="status" className="text-primary text-sm">{notice}</p>}
    <div className="grid gap-3 md:grid-cols-2">{templates.map(template => <div key={template.key} className="border border-border rounded-lg p-3 space-y-2">
      <div className="flex items-start justify-between gap-3"><Button variant="link" className="px-0 h-auto whitespace-normal text-left" onClick={() => edit(template)}>{template.title}</Button><Switch aria-label={`Enable ${template.title}`} checked={template.enabled} disabled={busy} onCheckedChange={enabled => act(() => request('custom_template', { key: template.key, enabled }), enabled ? 'Template enabled' : 'Template paused')} /></div>
      <p className="text-xs text-muted-foreground">{audiences.find(row => row[0] === template.audience)?.[1]} · {label(template.schedule_type)} · First: {time(template.start_at)}</p>
      <p className="text-xs text-muted-foreground">Next: {time(template.next_send)} · {template.eligible} due · {template.sent} sent · {template.failed} failed / unconfirmed</p>
    </div>)}{!templates.length && <p className="text-sm text-muted-foreground">No custom templates yet. Create one below.</p>}</div>

    <form className="space-y-3" onSubmit={event => { event.preventDefault(); save(); }}>
      <div className="grid gap-3 md:grid-cols-2"><label className="text-sm">Template title<input aria-label="Custom template title" className={`${field} block w-full mt-1`} required maxLength={100} value={form.title} onChange={event => update('title', event.target.value)} placeholder="Weekend stock offer" /></label><label className="text-sm">Customer audience<select aria-label="Custom template audience" className={`${field} block w-full mt-1`} value={form.audience} onChange={event => update('audience', event.target.value)}>{audiences.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label></div>
      <label className="text-sm block">Hinglish message · English letters only<textarea aria-label="Custom template message" className={`${field} block w-full mt-1`} required rows={5} maxLength={4000} value={form.template_body} onChange={event => update('template_body', event.target.value)} /><span className="text-xs text-muted-foreground">Use {'{{name}}'} to add the customer’s first name.</span></label>
      <div className="grid gap-3 md:grid-cols-2"><label className="text-sm">Repeat<select aria-label="Custom template schedule" className={`${field} block w-full mt-1`} value={form.schedule_type} onChange={event => update('schedule_type', event.target.value)}>{schedules.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label><label className="text-sm">First send · IST<input aria-label="Custom template first send IST" className={`${field} block w-full mt-1`} required type="datetime-local" value={form.start_at} onChange={event => update('start_at', event.target.value)} /></label></div>
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy || !form.title.trim() || !form.template_body.trim() || !form.start_at}><Save />{key ? 'Save template' : 'Create paused template'}</Button><Button type="button" variant="outline" disabled={busy || !key} onClick={loadPreview}><Eye />Preview audience</Button><Button type="button" variant="outline" disabled={busy || !key} onClick={test}><Send />Test to admin</Button></div>
      {selected && <p className="text-xs text-muted-foreground">Currently {selected.enabled ? 'enabled' : 'paused'}. Save your latest edits before previewing or testing.</p>}
    </form>
    {preview && <div className="border-y border-border py-4 space-y-3"><p className="whitespace-pre-wrap break-words text-sm">{preview.preview}</p><p className="text-xs text-muted-foreground">{preview.eligible} due · {preview.total} reviewed · Next: {time(preview.next_send)}</p><div className="space-y-2">{preview.sample.map((customer: any) => <div key={`${customer.customer_id}-${customer.due_at}`} className="flex flex-wrap justify-between gap-2 text-xs border-b border-border py-2"><span>{customer.customer_id} · {label(customer.stage)} · {customer.vip ? 'VIP' : 'Standard'}</span><span>{time(customer.due_at)} · {customer.reason} · {customer.arm}</span></div>)}</div></div>}
    {key && <div className="space-y-2"><h4 className="font-semibold">Template send history</h4>{(history?.rows || []).map((message: any) => <div key={message.id} className="flex flex-wrap justify-between gap-2 border-b border-border py-2 text-sm"><span>{message.chat_id}</span><span>{message.status}{message.suppression_reason ? ` · ${label(message.suppression_reason)}` : ''}<span className="block text-xs text-muted-foreground">{time(message.sent_at || message.created_at)}</span></span></div>)}{history && !history.rows.length && <p className="text-sm text-muted-foreground">No recorded sends for this template.</p>}<AdminPagination label="Template messages" page={page} total={history?.total || 0} busy={busy} onChange={setPage} /></div>}
  </section>;
}
