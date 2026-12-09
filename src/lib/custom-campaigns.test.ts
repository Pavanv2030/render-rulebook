import { describe, expect, it } from 'vitest';
import { customAudienceMatches, customSlot, nextCustomOccurrence, planCustomCampaigns, renderCustomTemplate } from '../../supabase/functions/_shared/custom-campaigns';
import { KEYS, type Snapshot } from '../../supabase/functions/_shared/marketing-lifecycle';

const now = Date.parse('2026-12-09T06:00:00Z');
const iso = (value: number) => new Date(value).toISOString();
const key = 'custom_11111111-1111-1111-1111-111111111111';
function snapshot(): Snapshot {
  return {
    customers: [{ telegram_id: '123', first_name: 'Pavan' }], orders: [], interests: [], inventory: [], pricing: [], preferences: [], issues: [], payments: [], messages: [],
    definitions: [...KEYS.map(key => ({ key, title: key, enabled: false, delay_minutes: 0, cooldown_days: 0 })), { key, title: 'Custom', enabled: true, delay_minutes: 0, cooldown_days: 0, kind: 'custom', template_body: 'Hi {{name}}, stock dekh lo.', audience: 'all', schedule_type: 'once', start_at: iso(now - 60000) } as any],
    settings: { daily_cap: 2, weekly_cap: 6, quiet_start_hour: 22, quiet_end_hour: 8, holdout_percent: 0, interval_min_days: 3, interval_max_days: 30 },
  };
}
const order = (days: number, id = 'order') => ({ customer_id: '123', order_id: id, country: 'ET', account_type: 'regular', status: 'delivered', delivered_at: iso(now - days * 86400000), created_at: iso(now - days * 86400000), amount: 100 });

describe('custom campaign schedules', () => {
  it('does not send before the chosen first date and sends a one-time schedule once', () => {
    expect(customSlot(now + 60000, 'once', now)).toBeNull();
    expect(customSlot(now - 60000, 'once', now)).toBe(now - 60000);
    expect(nextCustomOccurrence(now - 60000, 'once', now)).toBeNull();
  });
  it('uses only the latest daily and weekly occurrence, never a backlog', () => {
    const start = now - 10 * 86400000 + 60000;
    expect(customSlot(start, 'daily', now)).toBe(now - 86400000 + 60000);
    expect(customSlot(start, 'weekly', now)).toBe(now - 3 * 86400000 + 60000);
  });
  it('keeps monthly schedules on the chosen IST time and clamps short months', () => {
    const start = Date.parse('2026-01-30T18:30:00Z');
    expect(new Date(customSlot(start, 'monthly', Date.parse('2026-03-01T00:00:00Z'))!).toISOString()).toBe('2026-02-27T18:30:00.000Z');
  });
});

describe('custom campaign audiences and safeguards', () => {
  it('matches each customer group using delivered purchases and lifecycle stage', () => {
    expect(customAudienceMatches('all', 0, 'prospect', false)).toBe(true);
    expect(customAudienceMatches('prospect', 0, 'prospect', false)).toBe(true);
    expect(customAudienceMatches('prospect', 1, 'first_order', false)).toBe(false);
    expect(customAudienceMatches('first_order', 1, 'first_order', false)).toBe(true);
    expect(customAudienceMatches('repeat_active', 2, 'repeat_active', false)).toBe(true);
    expect(customAudienceMatches('at_risk', 2, 'at_risk', false)).toBe(true);
    expect(customAudienceMatches('lapsed', 2, 'lapsed', false)).toBe(true);
    expect(customAudienceMatches('vip', 5, 'repeat_active', true)).toBe(true);
  });
  it('personalizes the template without changing other text', () => {
    expect(renderCustomTemplate('Hi {{name}}, {{name}}! Stock dekh lo.', 'Pavan')).toBe('Hi Pavan, Pavan! Stock dekh lo.');
  });
  it('creates one stable customer claim for a scheduled occurrence', () => {
    const first = planCustomCampaigns(snapshot(), now)[0];
    expect(first.reason).toBeNull();
    expect(first.event_key).toBe(`custom:${key}:${iso(now - 60000)}:123`);
    expect(planCustomCampaigns(snapshot(), now + 60000)[0].event_key).toBe(first.event_key);
  });
  it('suppresses opted-out customers and customers with open issues', () => {
    for (const exclusion of ['paused', 'issue']) {
      const value = snapshot();
      if (exclusion === 'paused') value.preferences = [{ chat_id: '123', paused: true }];
      else value.issues = [{ customer_id: '123', status: 'open' }];
      expect(planCustomCampaigns(value, now)[0].reason).toBe('excluded');
    }
  });
  it('uses quiet hours and shared frequency caps', () => {
    expect(planCustomCampaigns(snapshot(), Date.parse('2026-12-09T17:00:00Z'))[0]?.reason).toBe('quiet_hours');
    const value = snapshot();
    value.messages = [1, 2].map(hour => ({ chat_id: '123', status: 'sent', category: 'custom', sent_at: iso(now - hour * 3600000) }));
    expect(planCustomCampaigns(value, now)[0].reason).toBe('frequency_cap');
  });
  it('does not repeat an already processed occurrence', () => {
    const value = snapshot();
    value.messages = [{ chat_id: '123', idempotency_key: `custom:${key}:${iso(now - 60000)}:123`, status: 'sent', sent_at: iso(now) }];
    expect(planCustomCampaigns(value, now)[0].reason).toBe('already_processed');
  });
  it('targets only the selected prospect audience', () => {
    const value = snapshot();
    (value.definitions.at(-1) as any).audience = 'prospect';
    expect(planCustomCampaigns(value, now)).toHaveLength(1);
    value.orders = [order(1)];
    expect(planCustomCampaigns(value, now)).toHaveLength(0);
  });
});
