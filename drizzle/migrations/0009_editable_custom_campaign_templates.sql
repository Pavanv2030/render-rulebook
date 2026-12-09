ALTER TABLE public.lifecycle_campaigns
  ADD COLUMN kind text NOT NULL DEFAULT 'lifecycle',
  ADD COLUMN template_body text,
  ADD COLUMN audience text,
  ADD COLUMN schedule_type text,
  ADD COLUMN start_at timestamptz,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.lifecycle_campaigns
  ADD CONSTRAINT lifecycle_campaigns_kind_check CHECK (kind IN ('lifecycle','custom')),
  ADD CONSTRAINT lifecycle_campaigns_audience_check CHECK (audience IS NULL OR audience IN ('all','prospect','first_order','repeat_active','at_risk','lapsed','vip')),
  ADD CONSTRAINT lifecycle_campaigns_schedule_check CHECK (schedule_type IS NULL OR schedule_type IN ('once','daily','weekly','monthly')),
  ADD CONSTRAINT lifecycle_campaigns_custom_fields_check CHECK (kind='lifecycle' OR (template_body IS NOT NULL AND audience IS NOT NULL AND schedule_type IS NOT NULL AND start_at IS NOT NULL));

UPDATE public.lifecycle_campaigns SET template_body = CASE key
  WHEN 'prospect' THEN $template$👋 {{name}}, aapne ye stock check kiya tha. Dekhna hai?

{{detail}}$template$
  WHEN 'checkout' THEN $template$🧾 {{name}}, order {{order}} abhi payment ka wait kar raha hai. Continue karna hai?

{{detail}}$template$
  WHEN 'care' THEN $template$Hi {{name}}, aapka pehla order mil gaya? Koi dikkat ho toh neeche support se baat karein.$template$
  WHEN 'vip' THEN $template$👑 {{name}}, aapke regular accounts abhi available hain. Kitne chahiye?

{{detail}}$template$
  WHEN 'winback' THEN $template$👋 {{name}}, kaafi time ho gaya! Pehle jo accounts liye the, woh abhi available hain. Check kar lo?

{{detail}}$template$
  WHEN 'at_risk' THEN $template$👋 {{name}}, kaafi time ho gaya! Pehle jo accounts liye the, woh abhi available hain. Check kar lo?

{{detail}}$template$
  WHEN 'milestone' THEN $template$🎉 {{name}}, aap ab hamare VIP buyers mein ho. Thank you! Matching restock pe early update milega.

{{detail}}$template$
  WHEN 'digest' THEN $template$📅 {{name}}, aapka weekly stock update!

{{detail}}$template$
  ELSE $template$🔄 {{name}}, phir se accounts chahiye?

{{detail}}$template$
END;

CREATE INDEX lifecycle_campaigns_custom_schedule_idx ON public.lifecycle_campaigns(kind,enabled,start_at);