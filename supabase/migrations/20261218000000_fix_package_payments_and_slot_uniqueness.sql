-- Migration: fix_package_payments_and_slot_uniqueness
-- Corrige schema drift detectado em produção:
-- 1. Adiciona reminder_24h_sent em public.bookings (usado por send-24h-reminders)
-- 2. Adiciona package_id em public.payments (referência opcional ao pacote)
-- 3. Garante unicidade de horário ativo (confirmed/paid/completed) por profissional/data/hora

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS reminder_24h_sent BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_bookings_reminder_24h_pending
  ON public.bookings (booking_date, status)
  WHERE status IN ('confirmed', 'paid') AND (reminder_24h_sent IS NULL OR reminder_24h_sent = FALSE);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS package_id UUID REFERENCES public.packages(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payments_package_id
  ON public.payments (package_id)
  WHERE package_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_bookings_active_slot
  ON public.bookings (professional_id, booking_date, booking_time)
  WHERE status IN ('confirmed', 'paid', 'completed');

