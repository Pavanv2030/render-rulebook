CREATE TABLE public.marketing_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id text NOT NULL,
  country text NOT NULL,
  account_type text NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketing_views_lookup_idx ON public.marketing_views (country, account_type, viewed_at DESC);

CREATE TABLE public.restock_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country text NOT NULL,
  account_type text NOT NULL,
  qty_added integer NOT NULL DEFAULT 0,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  summary jsonb
);
CREATE INDEX restock_events_uploaded_idx ON public.restock_events (uploaded_at DESC);

CREATE TABLE public.marketing_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id text NOT NULL,
  category text NOT NULL,
  restock_id uuid,
  audience text,
  arm text NOT NULL DEFAULT 'treatment',
  idempotency_key text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'queued',
  suppression_reason text,
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX marketing_messages_chat_idx ON public.marketing_messages (chat_id, sent_at DESC);
CREATE INDEX marketing_messages_restock_idx ON public.marketing_messages (restock_id);

CREATE TABLE public.marketing_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.marketing_messages(id) ON DELETE CASCADE,
  action text NOT NULL,
  clicked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketing_clicks_message_idx ON public.marketing_clicks (message_id);

CREATE TABLE public.marketing_preferences (
  chat_id text PRIMARY KEY,
  paused boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.marketing_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  restock_alerts_enabled boolean NOT NULL DEFAULT true,
  daily_broadcast_enabled boolean NOT NULL DEFAULT false,
  daily_cap integer NOT NULL DEFAULT 2,
  weekly_cap integer NOT NULL DEFAULT 6,
  quiet_start_hour integer NOT NULL DEFAULT 22,
  quiet_end_hour integer NOT NULL DEFAULT 8,
  holdout_percent integer NOT NULL DEFAULT 10,
  vip_lead_seconds integer NOT NULL DEFAULT 60,
  viewed_window_hours integer NOT NULL DEFAULT 48,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.marketing_settings (id) VALUES (1);

GRANT ALL ON public.marketing_views, public.restock_events, public.marketing_messages, public.marketing_clicks, public.marketing_preferences, public.marketing_settings TO service_role;
ALTER TABLE public.marketing_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restock_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No public access" ON public.marketing_views FOR ALL TO anon, authenticated USING (false);
CREATE POLICY "No public access" ON public.restock_events FOR ALL TO anon, authenticated USING (false);
CREATE POLICY "No public access" ON public.marketing_messages FOR ALL TO anon, authenticated USING (false);
CREATE POLICY "No public access" ON public.marketing_clicks FOR ALL TO anon, authenticated USING (false);
CREATE POLICY "No public access" ON public.marketing_preferences FOR ALL TO anon, authenticated USING (false);
CREATE POLICY "No public access" ON public.marketing_settings FOR ALL TO anon, authenticated USING (false);