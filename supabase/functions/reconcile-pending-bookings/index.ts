// Supabase Edge Function (Deno) - reconcile-pending-bookings
// Safety Net: cron job a cada 10 minutos que detecta bookings com pagamento
// aprovado no MP mas ainda pendentes no sistema (webhook não chegou ou falhou).
//
// Invocado via pg_cron — ver setup_crons.sql.
// Controlado por env var RECONCILIATION_CRON=true.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: any;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Thresholds
const PENDING_THRESHOLD_MINUTES = 15; // bookings pendentes há mais de X min
const BATCH_LIMIT = 20;               // processar no máx N bookings por execução

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Guard: só executa se reconciliação está habilitada
  const enabled = (Deno.env.get('RECONCILIATION_CRON') || 'false').toLowerCase() === 'true';
  if (!enabled) {
    console.log('[Reconcile] RECONCILIATION_CRON=false. Skipping.');
    return new Response(
      JSON.stringify({ skipped: true, reason: 'RECONCILIATION_CRON disabled' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN');
  if (!MP_ACCESS_TOKEN) {
    return new Response(
      JSON.stringify({ error: 'MP_ACCESS_TOKEN não configurado' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const thresholdDate = new Date(Date.now() - PENDING_THRESHOLD_MINUTES * 60 * 1000).toISOString();
  const results: any[] = [];

  try {
    console.log(`[Reconcile] Iniciando varredura. Threshold: ${PENDING_THRESHOLD_MINUTES}min (antes de ${thresholdDate})`);

    // ── 1. Buscar bookings pendentes há mais de PENDING_THRESHOLD_MINUTES ──
    const { data: pendingBookings, error: fetchErr } = await supabase
      .from('bookings')
      .select('id, status, marketplace_payment_id, package_id, booking_date, booking_time, notification_sent_at, created_at, patient_name')
      .in('status', ['pending_payment', 'awaiting_payment'])
      .is('notification_sent_at', null)
      .lt('created_at', thresholdDate)
      .order('created_at', { ascending: true })
      .limit(BATCH_LIMIT);

    if (fetchErr) {
      console.error('[Reconcile] Erro ao buscar bookings pendentes:', fetchErr);
      throw fetchErr;
    }

    console.log(`[Reconcile] ${pendingBookings?.length || 0} booking(s) pendente(s) encontrado(s).`);

    if (pendingBookings && pendingBookings.length > 0) {
      // ── 2. Para cada booking pendente, verificar status no MP ──────────────
      for (const booking of pendingBookings) {
        const result: any = { booking_id: booking.id, patient: booking.patient_name, action: 'none' };

        try {
          // Se não tem mp_payment_id ainda, procurar na tabela payments ou no pacote vinculado
          let mpPaymentId = booking.marketplace_payment_id;

          if (!mpPaymentId && booking.package_id) {
            const { data: pkg } = await supabase
              .from('packages')
              .select('marketplace_payment_id')
              .eq('id', booking.package_id)
              .maybeSingle();

            if (pkg?.marketplace_payment_id) {
              mpPaymentId = pkg.marketplace_payment_id;
              console.log(`[Reconcile] Booking ${booking.id}: mp_payment_id encontrado no pacote ${booking.package_id}: ${mpPaymentId}`);
            }
          }

          if (!mpPaymentId) {
            const { data: payment } = await supabase
              .from('payments')
              .select('mp_payment_id, status')
              .eq('booking_id', booking.id)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (payment?.mp_payment_id) {
              mpPaymentId = payment.mp_payment_id;
              console.log(`[Reconcile] Booking ${booking.id}: mp_payment_id encontrado na tabela payments: ${mpPaymentId}`);
            }
          }

          if (!mpPaymentId) {
            // Sem pagamento vinculado — expirar e cancelar após a janela de reserva (15/30/60 min)
            const createdAtMs = new Date(booking.created_at).getTime();
            const minutesPending = Math.round((Date.now() - createdAtMs) / 60000);
            let allowedWindowMinutes = 60;
            if (booking.booking_date) {
              let bTime = booking.booking_time || '00:00';
              if (bTime.length === 5) bTime += ':00';
              const bookingMs = new Date(`${booking.booking_date}T${bTime}`).getTime();
              if (!Number.isNaN(bookingMs)) {
                const leadTimeMs = bookingMs - createdAtMs;
                if (leadTimeMs < 3 * 60 * 60 * 1000) {
                  allowedWindowMinutes = 15;
                } else if (leadTimeMs < 24 * 60 * 60 * 1000) {
                  allowedWindowMinutes = 30;
                }
              }
            }

            result.action = 'no_payment_id';
            result.minutes_pending = minutesPending;

            if (minutesPending >= allowedWindowMinutes) {
              const { error: cancelOrphanErr } = await supabase
                .from('bookings')
                .update({
                  status: 'cancelled',
                  updated_at: new Date().toISOString()
                })
                .eq('id', booking.id)
                .in('status', ['pending_payment', 'awaiting_payment']);

              if (cancelOrphanErr) {
                console.error(`[Reconcile] Erro ao cancelar booking órfão ${booking.id}:`, cancelOrphanErr);
                result.action = 'orphan_cancel_failed';
              } else {
                console.log(`[Reconcile] 🧹 Booking órfão ${booking.id} (${minutesPending}min >= ${allowedWindowMinutes}min) cancelado automaticamente.`);
                result.action = 'cancelled_expired_orphan';
              }
            }
            results.push(result);
            continue;
          }

        // ── 3. Double-check na API do MP ─────────────────────────────────
        console.log(`[Reconcile] Verificando MP para booking ${booking.id}, payment ${mpPaymentId}...`);
        const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${mpPaymentId}`, {
          headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` }
        });

        if (!mpRes.ok) {
          console.warn(`[Reconcile] MP API retornou ${mpRes.status} para payment ${mpPaymentId}`);
          result.action = 'mp_api_error';
          result.mp_status_code = mpRes.status;
          results.push(result);
          continue;
        }

        const mpPayment = await mpRes.json();
        result.mp_status = mpPayment.status;

        // ── 4. Se aprovado no MP mas pendente aqui → confirmar + notificar ─
        if (['approved', 'authorized'].includes(mpPayment.status)) {
          console.log(`[Reconcile] ✅ Booking ${booking.id} aprovado no MP (${mpPayment.status}) mas ainda pendente. Reconciliando...`);

          // Confirmar booking
          const { error: updateErr } = await supabase
            .from('bookings')
            .update({
              status: 'confirmed',
              payment_status: mpPayment.status,
              marketplace_payment_id: mpPaymentId.toString(),
              updated_at: new Date().toISOString()
            })
            .eq('id', booking.id)
            .in('status', ['pending_payment', 'awaiting_payment']); // guard contra race condition

          if (updateErr) {
            console.error(`[Reconcile] Erro ao confirmar booking ${booking.id}:`, updateErr);
            result.action = 'confirm_failed';
          } else {
            // Invocar Orchestrator para notificação
            const orchestratorEnabled = (Deno.env.get('POST_PAYMENT_ORCHESTRATOR') || 'true').toLowerCase() !== 'false';
            if (orchestratorEnabled) {
              const { error: orchErr } = await supabase.functions.invoke('post-payment-orchestrator', {
                body: { booking_id: booking.id }
              });
              result.action = orchErr ? 'confirmed_notification_failed' : 'confirmed_and_notified';
              if (orchErr) console.error(`[Reconcile] Orchestrator falhou para booking ${booking.id}:`, orchErr);
            } else {
              result.action = 'confirmed_orchestrator_disabled';
            }

            // Criar alerta admin sobre reconciliação
            await supabase.from('notifications').insert([{
              user_id: null,
              type: 'system:booking_alert',
              title: '🔄 Booking reconciliado automaticamente',
              message: `Booking #${booking.id} (${booking.patient_name}) foi confirmado pelo cron de reconciliação — webhook havia falhado.`,
              link: `/admin?tab=bookings&booking_id=${booking.id}`,
              metadata: { booking_id: booking.id, mp_payment_id: mpPaymentId, mp_status: mpPayment.status }
            }]).catch((e: any) => console.error('[Reconcile] Falha ao criar alerta de reconciliação:', e));
          }
        } else if (['rejected', 'cancelled'].includes(mpPayment.status)) {
          // Só cancela se o agendamento já tiver mais de 15 minutos da criação (tempo do cronômetro de reserva),
          // liberando o horário para outros pacientes sem travar a agenda do psicólogo caso haja abandono.
          const minutesPending = Math.round((Date.now() - new Date(booking.created_at).getTime()) / 60000);
          if (minutesPending >= 15) {
            await supabase.from('bookings').update({
              status: 'cancelled',
              payment_status: mpPayment.status,
              updated_at: new Date().toISOString()
            }).eq('id', booking.id);
            result.action = 'cancelled_rejected_payment_after_grace_period';
          } else {
            result.action = 'rejected_in_grace_period';
            console.log(`[Reconcile] Booking ${booking.id} pagamento recusado no MP, mas em período de carência (${minutesPending}min < 15min). Mantendo ativo para retentativa do paciente.`);
          }
        } else {
          // in_process ou pending — ainda aguardando, não fazer nada
          result.action = 'still_pending_at_mp';
        }

      } catch (e: any) {
        console.error(`[Reconcile] Exceção ao processar booking ${booking.id}:`, e);
        result.action = 'exception';
        result.error = e.message;
      }

      results.push(result);
    }
    } // end if (pendingBookings && pendingBookings.length > 0)

    // ── 5. Safety net de notificações: bookings confirmados sem notificação ─
    const orchestratorEnabled = (Deno.env.get('POST_PAYMENT_ORCHESTRATOR') || 'true').toLowerCase() !== 'false';
    if (orchestratorEnabled) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data: unnotifiedConfirmed } = await supabase
        .from('bookings')
        .select('id, patient_name')
        .in('status', ['confirmed', 'paid'])
        .is('notification_sent_at', null)
        .gte('created_at', sevenDaysAgo)
        .order('created_at', { ascending: true })
        .limit(BATCH_LIMIT);

      for (const confirmedBooking of (unnotifiedConfirmed || [])) {
        try {
          const { error: orchErr } = await supabase.functions.invoke('post-payment-orchestrator', {
            body: { booking_id: confirmedBooking.id }
          });
          results.push({
            booking_id: confirmedBooking.id,
            patient: confirmedBooking.patient_name,
            action: orchErr ? 'confirmed_notification_retry_failed' : 'confirmed_notification_recovered'
          });
        } catch (orchEx: any) {
          results.push({
            booking_id: confirmedBooking.id,
            patient: confirmedBooking.patient_name,
            action: 'confirmed_notification_exception',
            error: orchEx.message
          });
        }
      }
    }

    console.log(`[Reconcile] Concluído. ${results.length} booking(s) processado(s).`);

    return new Response(
      JSON.stringify({ success: true, processed: results.length, results }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (err: any) {
    console.error('[Reconcile] Erro interno:', err);
    return new Response(
      JSON.stringify({ error: 'Erro interno', details: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
