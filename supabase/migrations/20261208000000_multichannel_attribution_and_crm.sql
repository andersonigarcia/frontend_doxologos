-- ==============================================================================
-- MIGRATION: 20261208000000_multichannel_attribution_and_crm.sql
-- DESCRIÇÃO: Persistência de atribuição multicanal (UTMs/fbclid/gclid),
--            vínculo seguro assessment_leads -> bookings, RLS de leads e
--            tabela de follow-up de retenção clínica (substitui localStorage).
-- ==============================================================================

-- 1. Colunas de atribuição em bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS utm_content text,
  ADD COLUMN IF NOT EXISTS utm_term text,
  ADD COLUMN IF NOT EXISTS fbclid text,
  ADD COLUMN IF NOT EXISTS gclid text,
  ADD COLUMN IF NOT EXISTS landing_page text;

CREATE INDEX IF NOT EXISTS idx_bookings_utm_source
  ON public.bookings (utm_source)
  WHERE utm_source IS NOT NULL;

-- 2. Colunas de atribuição em assessment_leads
ALTER TABLE public.assessment_leads
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS utm_content text,
  ADD COLUMN IF NOT EXISTS utm_term text,
  ADD COLUMN IF NOT EXISTS fbclid text,
  ADD COLUMN IF NOT EXISTS gclid text,
  ADD COLUMN IF NOT EXISTS source_path text;

-- 3. Colunas de atribuição em inscricoes_eventos
ALTER TABLE public.inscricoes_eventos
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS fbclid text,
  ADD COLUMN IF NOT EXISTS gclid text;

-- 4. RLS de inserção pública na tabela leads (lead magnets)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'leads'
  ) THEN
    ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Visitantes podem registrar leads" ON public.leads;
    CREATE POLICY "Visitantes podem registrar leads"
      ON public.leads FOR INSERT
      TO anon, authenticated
      WITH CHECK (true);

    DROP POLICY IF EXISTS "Admins podem ler leads" ON public.leads;
    CREATE POLICY "Admins podem ler leads"
      ON public.leads FOR SELECT
      TO authenticated
      USING (
        (auth.jwt() ->> 'role') IN ('admin', 'service_role') OR
        (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'gestor') OR
        (auth.jwt() -> 'user_metadata' ->> 'role') IN ('admin', 'gestor')
      );
  END IF;
END $$;

-- 5. RPC segura para vincular assessment_lead ao booking após agendamento
CREATE OR REPLACE FUNCTION public.link_assessment_lead_booking(
  p_assessment_id text,
  p_patient_email text,
  p_booking_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead_id uuid;
BEGIN
  IF p_booking_id IS NULL OR p_patient_email IS NULL OR btrim(p_patient_email) = '' THEN
    RETURN;
  END IF;

  SELECT id
  INTO v_lead_id
  FROM public.assessment_leads
  WHERE lower(patient_email) = lower(btrim(p_patient_email))
    AND (p_assessment_id IS NULL OR assessment_id = p_assessment_id)
    AND converted_to_booking_id IS NULL
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_lead_id IS NOT NULL THEN
    UPDATE public.assessment_leads
    SET converted_to_booking_id = p_booking_id,
        status = 'agendou',
        updated_at = timezone('utc'::text, now())
    WHERE id = v_lead_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.link_assessment_lead_booking(text, text, uuid) TO anon, authenticated;

-- 6. Tabela persistente para follow-up de retenção clínica (substitui localStorage)
CREATE TABLE IF NOT EXISTS public.patient_retention_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_key text NOT NULL UNIQUE,
  patient_email text,
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'contatado', 'reagendado', 'pausa', 'concluido')),
  notes text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.patient_retention_followups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins gerenciam followups de retencao" ON public.patient_retention_followups;
CREATE POLICY "Admins gerenciam followups de retencao"
  ON public.patient_retention_followups FOR ALL
  TO authenticated
  USING (
    (auth.jwt() ->> 'role') IN ('admin', 'service_role') OR
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'gestor') OR
    (auth.jwt() -> 'user_metadata' ->> 'role') IN ('admin', 'gestor')
  )
  WITH CHECK (
    (auth.jwt() ->> 'role') IN ('admin', 'service_role') OR
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'gestor') OR
    (auth.jwt() -> 'user_metadata' ->> 'role') IN ('admin', 'gestor')
  );

