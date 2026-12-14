-- Standalone migration script for offerbench isolated tables.
-- Safe to run on a shared Supabase Postgres instance alongside other projects.
-- Configure Vercel env vars: SUPABASE_URL, SUPABASE_API_KEY, OFFERBENCH_SERVER_DB_SECRET

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS offerbench_internal;
REVOKE ALL ON SCHEMA offerbench_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA offerbench_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS offerbench_internal.app_config (
  key text PRIMARY KEY,
  secret_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE offerbench_internal.app_config FROM PUBLIC, anon, authenticated;
ALTER TABLE offerbench_internal.app_config ENABLE ROW LEVEL SECURITY;

-- Register SHA-256 of OFFERBENCH_SERVER_DB_SECRET:
-- INSERT INTO offerbench_internal.app_config (key, secret_hash)
-- VALUES ('server_secret', '<SHA256_OF_OFFERBENCH_SERVER_DB_SECRET>')
-- ON CONFLICT (key) DO UPDATE SET secret_hash = EXCLUDED.secret_hash, updated_at = now();

CREATE OR REPLACE FUNCTION offerbench_internal.verify_server_secret()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  provided text;
  expected_hash text;
BEGIN
  provided := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-offerbench-server-secret', '');
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT secret_hash INTO expected_hash
  FROM offerbench_internal.app_config
  WHERE key = 'server_secret'
  LIMIT 1;
  IF expected_hash IS NULL THEN
    RETURN false;
  END IF;
  RETURN encode(extensions.digest(convert_to(provided, 'UTF8'), 'sha256'), 'hex') = expected_hash;
END;
$$;

REVOKE ALL ON FUNCTION offerbench_internal.verify_server_secret() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION offerbench_internal.verify_server_secret() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.offerbench_workspaces (
  id text PRIMARY KEY,
  version int NOT NULL DEFAULT 1,
  selected_band_id text NOT NULL,
  selected_tier text NOT NULL DEFAULT 'balanced',
  policy jsonb NOT NULL,
  fx_rates jsonb NOT NULL,
  active_simulation jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offerbench_bands (
  workspace_id text NOT NULL REFERENCES public.offerbench_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  role_title text NOT NULL,
  department text NOT NULL,
  level text NOT NULL,
  band_min_eur numeric(12, 2) NOT NULL,
  band_mid_eur numeric(12, 2) NOT NULL,
  band_max_eur numeric(12, 2) NOT NULL,
  budget_cap_eur numeric(12, 2) NOT NULL,
  default_bonus_pct numeric(5, 2) NOT NULL DEFAULT 10,
  default_equity_eur numeric(12, 2) NOT NULL DEFAULT 24000,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.offerbench_peers (
  workspace_id text NOT NULL REFERENCES public.offerbench_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  band_id text NOT NULL,
  employee_code text NOT NULL,
  title text NOT NULL,
  level text NOT NULL,
  base_eur numeric(12, 2) NOT NULL,
  tax_profile text NOT NULL,
  tenure_months int NOT NULL DEFAULT 12,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.offerbench_offers (
  workspace_id text NOT NULL REFERENCES public.offerbench_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  candidate_name text NOT NULL,
  candidate_email text NOT NULL DEFAULT '',
  band_id text NOT NULL,
  tax_profile text NOT NULL,
  selected_tier text NOT NULL,
  monthly_gross_eur numeric(12, 2) NOT NULL,
  monthly_net_eur numeric(12, 2) NOT NULL,
  annual_employer_cost_eur numeric(12, 2) NOT NULL,
  annual_bonus_eur numeric(12, 2) NOT NULL DEFAULT 0,
  signing_bonus_eur numeric(12, 2) NOT NULL DEFAULT 0,
  equity_grant_eur numeric(12, 2) NOT NULL DEFAULT 0,
  compa_ratio numeric(6, 4) NOT NULL,
  peer_percentile numeric(5, 2),
  guard_status text NOT NULL,
  approval_status text NOT NULL DEFAULT 'draft',
  exception_justification text NOT NULL DEFAULT '',
  approved_by text,
  approved_at text,
  competing_offer jsonb,
  created_at text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.offerbench_audit_log (
  workspace_id text NOT NULL REFERENCES public.offerbench_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  actor text NOT NULL,
  actor_name text NOT NULL,
  workflow text NOT NULL,
  summary text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.offerbench_outbox (
  workspace_id text NOT NULL REFERENCES public.offerbench_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  channel text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  body_preview text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL,
  workflow text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.offerbench_rate_limits (
  key text PRIMARY KEY,
  window_hits bigint[] NOT NULL DEFAULT '{}'::bigint[],
  day_key text NOT NULL,
  day_count int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row-Level Security with server-secret gate
ALTER TABLE public.offerbench_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offerbench_bands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offerbench_peers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offerbench_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offerbench_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offerbench_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offerbench_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS offerbench_workspaces_policy ON public.offerbench_workspaces;
CREATE POLICY offerbench_workspaces_policy ON public.offerbench_workspaces
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());

DROP POLICY IF EXISTS offerbench_bands_policy ON public.offerbench_bands;
CREATE POLICY offerbench_bands_policy ON public.offerbench_bands
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());

DROP POLICY IF EXISTS offerbench_peers_policy ON public.offerbench_peers;
CREATE POLICY offerbench_peers_policy ON public.offerbench_peers
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());

DROP POLICY IF EXISTS offerbench_offers_policy ON public.offerbench_offers;
CREATE POLICY offerbench_offers_policy ON public.offerbench_offers
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());

DROP POLICY IF EXISTS offerbench_audit_log_policy ON public.offerbench_audit_log;
CREATE POLICY offerbench_audit_log_policy ON public.offerbench_audit_log
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());

DROP POLICY IF EXISTS offerbench_outbox_policy ON public.offerbench_outbox;
CREATE POLICY offerbench_outbox_policy ON public.offerbench_outbox
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());

DROP POLICY IF EXISTS offerbench_rate_limits_policy ON public.offerbench_rate_limits;
CREATE POLICY offerbench_rate_limits_policy ON public.offerbench_rate_limits
  FOR ALL USING (offerbench_internal.verify_server_secret())
  WITH CHECK (offerbench_internal.verify_server_secret());
