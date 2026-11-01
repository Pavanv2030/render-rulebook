CREATE TABLE public.stock_planning_rules (
  country text NOT NULL,
  account_type text NOT NULL,
  low_stock_threshold integer NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0 AND low_stock_threshold <= 100000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (country, account_type)
);
GRANT ALL ON public.stock_planning_rules TO service_role;
ALTER TABLE public.stock_planning_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY no_public_access ON public.stock_planning_rules FOR ALL TO public USING (false) WITH CHECK (false);
CREATE TABLE public.customer_admin_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL,
  note text NOT NULL CHECK (length(note) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.customer_admin_notes TO service_role;
ALTER TABLE public.customer_admin_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY no_public_access ON public.customer_admin_notes FOR ALL TO public USING (false) WITH CHECK (false);
CREATE INDEX customer_admin_notes_customer_idx ON public.customer_admin_notes (customer_id, created_at DESC);