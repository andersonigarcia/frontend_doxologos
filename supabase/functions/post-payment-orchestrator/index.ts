// Supabase Edge Function (Deno) - post-payment-orchestrator
// Orquestra todas as ações pós-pagamento: email de confirmação (paciente + profissional)
// e WhatsApp (quando serviço contratado).
//
// IDEMPOTENTE: se notification_sent_at já preenchido, retorna early sem re-disparar.
// PLUGÁVEL: WhatsApp atrás de flag WHATSAPP_BOOKING_CONFIRMATION (desativado por padrão).
//
// Invocado por:
//   - mp-webhook/index.ts (aprovação assíncrona via operadora)
//   - mp-process-card-payment/index.ts (aprovação síncrona imediata)
//   - reconcile-pending-bookings/index.ts (safety net — cron a cada 10min)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: any;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function dispatchServerSideConversions(booking: any) {
  const value = Number(booking?.valor_consulta || 0);
  const currency = 'BRL';
  const eventId = String(booking?.id || '');
  const results: Record<string, string> = {};

  // 1. Meta Conversions API (opcional — requer META_PIXEL_ID e META_CAPI_ACCESS_TOKEN)
  const metaPixelId = Deno.env.get('META_PIXEL_ID') || Deno.env.get('VITE_META_PIXEL_ID');
  const metaToken = Deno.env.get('META_CAPI_ACCESS_TOKEN');
  if (metaPixelId && metaToken && eventId) {
    try {
      const userData: Record<string, any> = {};
      if (booking?.patient_email) {
        userData.em = [await sha256Hex(String(booking.patient_email))];
      }
      if (booking?.patient_phone) {
        const cleanPhone = String(booking.patient_phone).replace(/\D/g, '');
        if (cleanPhone) {
          const e164 = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
          userData.ph = [await sha256Hex(e164)];
        }
      }
      const capiPayload = {
        data: [
          {
            event_name: 'Purchase',
            event_time: Math.floor(Date.now() / 1000),
            event_id: eventId,
            action_source: 'website',
            event_source_url: 'https://doxologos.com.br/checkout/success',
            user_data: userData,
            custom_data: {
              currency,
              value,
              content_type: 'product',
              content_ids: [String(booking?.service_id || 'consulta')],
              order_id: eventId,
            },
          },
        ],
      };

      const capiRes = await fetch(
        `https://graph.facebook.com/v20.0/${metaPixelId}/events?access_token=${encodeURIComponent(metaToken)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(capiPayload),
          signal: AbortSignal.timeout(4000),
        }
      );
      results.meta_capi = capiRes.ok ? 'sent' : `http_${capiRes.status}`;
    } catch (capiErr) {
      console.warn('[Orchestrator] Meta CAPI erro (non-fatal):', capiErr);
      results.meta_capi = 'error';
    }
  } else {
    results.meta_capi = 'not_configured';
  }

  // 2. GA4 Measurement Protocol (opcional — requer GA4_MEASUREMENT_ID e GA4_API_SECRET)
  const ga4MeasurementId = Deno.env.get('GA4_MEASUREMENT_ID') || Deno.env.get('VITE_GA_MEASUREMENT_ID');
  const ga4ApiSecret = Deno.env.get('GA4_API_SECRET');
  if (ga4MeasurementId && ga4ApiSecret && eventId) {
    try {
      const clientId = booking?.user_id ? String(booking.user_id) : `srv.${eventId}`;
      const ga4Res = await fetch(
        `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(ga4MeasurementId)}&api_secret=${encodeURIComponent(ga4ApiSecret)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: clientId,
            events: [
              {
                name: 'purchase',
                params: {
                  transaction_id: eventId,
                  booking_id: eventId,
                  currency,
                  value,
                  service_id: String(booking?.service_id || 'consulta'),
                  professional_id: String(booking?.professional_id || 'clinic'),
                  engagement_time_msec: 1,
                },
              },
            ],
          }),
          signal: AbortSignal.timeout(4000),
        }
      );
      results.ga4_mp = ga4Res.ok ? 'sent' : `http_${ga4Res.status}`;
    } catch (ga4Err) {
      console.warn('[Orchestrator] GA4 MP erro (non-fatal):', ga4Err);
      results.ga4_mp = 'error';
    }
  } else {
    results.ga4_mp = 'not_configured';
  }

  return results;
}

// ─── Templates de Email ──────────────────────────────────────────────────────

function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return 'Não informado';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0]}*@${domain}`;
  return `${user.slice(0, 2)}***@${domain}`;
}

function maskPhone(phone?: string): string {
  if (!phone) return 'Não informado';
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length < 8) return 'Protegido';
  const last4 = cleaned.slice(-4);
  const ddd = cleaned.length >= 10 ? cleaned.slice(0, 2) : '';
  return ddd ? `(${ddd}) *****-${last4}` : `*****-${last4}`;
}

function formatBookingDatePtBr(bookingDate?: string): string {
  if (!bookingDate) return 'Data a confirmar';
  const normalized = bookingDate.includes('T') ? bookingDate : `${bookingDate}T00:00:00Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return bookingDate;
  return parsed.toLocaleDateString('pt-BR', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
  });
}

function formatBookingTimeDisplay(bookingTime?: string): string {
  const cleaned = String(bookingTime || '').trim().slice(0, 5);
  return /^\d{2}:\d{2}$/.test(cleaned) ? cleaned : 'A confirmar';
}

function buildPatientConfirmationEmail(booking: any, professional: any): string {
  const safeSessionUrl = `https://novo.doxologos.com.br/sala-espera/${booking.id}`;
  const bookingDate = formatBookingDatePtBr(booking.booking_date);
  const bookingTime = formatBookingTimeDisplay(booking.booking_time);
  const profName = professional?.name || booking.professional_name || 'seu profissional';
  const patientName = booking.patient_name?.split(' ')[0] || 'Paciente';

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Consulta Confirmada — Doxologos</title></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#2d6a4f,#52b788);padding:32px 40px;text-align:center;">
      <h1 style="color:#fff;margin:0;font-size:24px;font-weight:700;">✅ Consulta Confirmada!</h1>
      <p style="color:rgba(255,255,255,0.85);margin:8px 0 0;font-size:15px;">Seu pagamento foi aprovado com sucesso</p>
    </div>

    <!-- Body -->
    <div style="padding:32px 40px;">
      <p style="color:#374151;font-size:16px;margin:0 0 24px;">Olá, <strong>${patientName}</strong>! 👋</p>
      <p style="color:#374151;font-size:15px;margin:0 0 24px;">
        Sua consulta com <strong>${profName}</strong> está confirmada. Aqui estão os detalhes:
      </p>

      <!-- Detalhes -->
      <div style="background:#f0fdf4;border-left:4px solid #2d6a4f;border-radius:8px;padding:20px 24px;margin:0 0 24px;">
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:6px 0;width:40%;">📅 Data</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:6px 0;">${bookingDate}</td>
          </tr>
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:6px 0;">⏰ Horário</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:6px 0;">${bookingTime}</td>
          </tr>
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:6px 0;">👩‍⚕️ Profissional</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:6px 0;">${profName}</td>
          </tr>
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:6px 0;">📱 Modalidade</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:6px 0;">Teleconsulta Segura (Sala Virtual Doxologos)</td>
          </tr>
        </table>
      </div>

      <!-- Link Sala Virtual -->
      <div style="text-align:center;margin:0 0 28px;">
        <p style="color:#374151;font-size:14px;margin:0 0 12px;">Sua sala virtual já está reservada. Acesse no dia e horário agendados:</p>
        <a href="${safeSessionUrl}" style="display:inline-block;background:#2d6a4f;color:#fff;text-decoration:none;padding:14px 32px;border-radius:8px;font-size:15px;font-weight:600;">
          🌱 Acessar Sala Virtual Doxologos
        </a>
        <p style="color:#9ca3af;font-size:12px;margin:10px 0 0;">Por segurança e privacidade, a sala é liberada alguns minutos antes da consulta.</p>
      </div>

      <!-- Dicas -->
      <div style="background:#f8fafc;border-radius:8px;padding:20px 24px;margin:0 0 24px;">
        <p style="color:#374151;font-size:14px;font-weight:600;margin:0 0 12px;">💡 Dicas para sua consulta:</p>
        <ul style="color:#6b7280;font-size:13px;margin:0;padding-left:18px;line-height:1.8;">
          <li>Esteja em um ambiente tranquilo, seguro e bem iluminado</li>
          <li>Teste sua câmera e microfone antes do horário</li>
          <li>Acesse a Sala Virtual 5 a 10 minutos antes</li>
          <li>Em caso de dúvidas, consulte sua Área do Paciente</li>
        </ul>
      </div>

      <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0;">
        Você receberá lembretes por email 24h e 2h antes da consulta.
      </p>
    </div>

    <!-- Footer -->
    <div style="background:#f8fafc;border-top:1px solid #e5e7eb;padding:20px 40px;text-align:center;">
      <p style="color:#9ca3af;font-size:12px;margin:0;">
        Doxologos Psicologia · 
        <a href="https://novo.doxologos.com.br/area-do-paciente" style="color:#2d6a4f;text-decoration:none;">Área do Paciente</a>
      </p>
    </div>
  </div>
</body>
</html>`;
}

function buildProfessionalConfirmationEmail(booking: any, professional: any): string {
  const bookingDate = formatBookingDatePtBr(booking.booking_date);
  const bookingTime = formatBookingTimeDisplay(booking.booking_time);
  const patientName = booking.patient_name || 'Paciente';
  const maskedEmail = maskEmail(booking.patient_email);
  const maskedPhone = maskPhone(booking.patient_phone);
  const profFirstName = professional?.name?.split(' ')[0] || 'Profissional';

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Nova Consulta Confirmada — Doxologos</title></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

    <!-- Header -->
    <div style="background:linear-gradient(135deg,#1e3a5f,#2563eb);padding:32px 40px;text-align:center;">
      <h1 style="color:#fff;margin:0;font-size:22px;font-weight:700;">📅 Nova Consulta Confirmada</h1>
      <p style="color:rgba(255,255,255,0.85);margin:8px 0 0;font-size:14px;">Pagamento aprovado — paciente aguarda atendimento</p>
    </div>

    <!-- Body -->
    <div style="padding:32px 40px;">
      <p style="color:#374151;font-size:16px;margin:0 0 20px;">Olá, <strong>${profFirstName}</strong>!</p>
      <p style="color:#374151;font-size:15px;margin:0 0 24px;">
        Um novo agendamento foi confirmado via pagamento. Veja os detalhes abaixo:
      </p>

      <!-- Detalhes da Consulta -->
      <div style="background:#eff6ff;border-left:4px solid #2563eb;border-radius:8px;padding:20px 24px;margin:0 0 20px;">
        <p style="color:#1e3a5f;font-size:13px;font-weight:700;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.5px;">Dados da Consulta</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:5px 0;width:40%;">📅 Data</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:5px 0;">${bookingDate}</td>
          </tr>
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:5px 0;">⏰ Horário</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:5px 0;">${bookingTime}</td>
          </tr>
        </table>
      </div>

      <!-- Dados do Paciente -->
      <div style="background:#f0fdf4;border-left:4px solid #2d6a4f;border-radius:8px;padding:20px 24px;margin:0 0 24px;">
        <p style="color:#14532d;font-size:13px;font-weight:700;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.5px;">Dados do Paciente</p>
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:5px 0;width:40%;">👤 Nome</td>
            <td style="color:#111827;font-size:14px;font-weight:600;padding:5px 0;">${patientName}</td>
          </tr>
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:5px 0;">✉️ Email</td>
            <td style="color:#111827;font-size:14px;padding:5px 0;">${maskedEmail} <span style="color:#6b7280;font-size:11px;">(Protegido)</span></td>
          </tr>
          <tr>
            <td style="color:#6b7280;font-size:13px;padding:5px 0;">📱 Telefone</td>
            <td style="color:#111827;font-size:14px;padding:5px 0;">${maskedPhone} <span style="color:#6b7280;font-size:11px;">(Protegido)</span></td>
          </tr>
        </table>
      </div>

      <!-- Diretriz de Atendimento -->
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:16px 20px;margin:0 0 24px;text-align:left;">
        <p style="color:#1e40af;font-size:13px;font-weight:600;margin:0 0 6px;">🛡️ Diretriz de Atendimento e Ética:</p>
        <p style="color:#3b82f6;font-size:12px;margin:0;line-height:1.6;">
          Para conformidade com o CFP e segurança jurídica da sua prática, os atendimentos e registros devem ser mantidos via plataforma Doxologos. O paciente aguardará na Sala Virtual no horário agendado.
        </p>
      </div>

      <!-- Ações: Google Agenda e Painel -->
      <div style="text-align:center;margin:0 0 24px;">
        <a href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Consulta Doxologos: ' + patientName)}&dates=${new Date(booking.booking_date + 'T' + (booking.booking_time?.slice(0, 5) || '00:00') + ':00').toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'}/${new Date(new Date(booking.booking_date + 'T' + (booking.booking_time?.slice(0, 5) || '00:00') + ':00').getTime() + 50 * 60 * 1000).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'}&details=${encodeURIComponent('Atendimento Psicológico Doxologos com ' + patientName + '.\nSala Virtual: https://novo.doxologos.com.br/sala-espera/' + booking.id)}&location=${encodeURIComponent('https://novo.doxologos.com.br/sala-espera/' + booking.id)}" target="_blank" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:600;margin:4px 6px;">
          📅 Adicionar ao Google Agenda
        </a>
        <a href="https://novo.doxologos.com.br/area-do-profissional" style="display:inline-block;background:#1e3a5f;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:600;margin:4px 6px;">
          Acessar Meu Painel
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div style="background:#f8fafc;border-top:1px solid #e5e7eb;padding:20px 40px;text-align:center;">
      <p style="color:#9ca3af;font-size:12px;margin:0;">Doxologos Psicologia</p>
    </div>
  </div>
</body>
</html>`;
}

// ─── Handler Principal ────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  try {
    const { booking_id } = await req.json();

    if (!booking_id) {
      return new Response(
        JSON.stringify({ error: 'booking_id é obrigatório' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`[Orchestrator] Iniciando para booking ${booking_id}`);

    // ── 1. Buscar booking com dados do profissional ─────────────────────────
    const { data: booking, error: bookingErr } = await supabase
      .from('bookings')
      .select(`
        id, status, patient_name, patient_email, patient_phone,
        booking_date, booking_time, meeting_link,
        notification_sent_at, notification_status,
        professional_id,
        professional:professionals (id, name, user_id, phone, whatsapp, personal_meet_link)
      `)
      .eq('id', booking_id)
      .single();

    if (bookingErr || !booking) {
      console.error(`[Orchestrator] Booking ${booking_id} não encontrado:`, bookingErr);
      return new Response(
        JSON.stringify({ error: 'Booking não encontrado', details: bookingErr?.message }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── 2. Idempotência: já notificado? ────────────────────────────────────
    if (booking.notification_sent_at) {
      console.log(`[Orchestrator] Booking ${booking_id} já notificado em ${booking.notification_sent_at}. Retornando early.`);
      return new Response(
        JSON.stringify({ already_processed: true, notification_sent_at: booking.notification_sent_at }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ── 3. Verificar status ────────────────────────────────────────────────
    if (booking.status !== 'confirmed') {
      console.warn(`[Orchestrator] Booking ${booking_id} não está confirmado (status: ${booking.status}). Abortando.`);
      return new Response(
        JSON.stringify({ skipped: true, reason: `status=${booking.status}` }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const professional = Array.isArray(booking.professional)
      ? booking.professional[0]
      : booking.professional;

    // meeting_link: prioridade para o personal_meet_link ATUAL do profissional (fonte de verdade),
    // fallback para o que estava salvo no booking (pode ser um link antigo ou legado).
    const currentProfLink = professional?.personal_meet_link || null;
    const meetLink = currentProfLink || booking.meeting_link || null;

    // Sincronizar meeting_link no banco se estiver ausente ou desatualizado.
    // Isso corrige casos em que o booking foi criado com um link antigo do profissional
    // ou quando o profissional atualizou seu personal_meet_link após o agendamento.
    if (meetLink && meetLink !== booking.meeting_link) {
      console.log(`[Orchestrator] Sincronizando meeting_link do booking ${booking_id}: "${booking.meeting_link}" → "${meetLink}"`);
      const { error: syncErr } = await supabase
        .from('bookings')
        .update({ meeting_link: meetLink, meeting_start_url: meetLink })
        .eq('id', booking_id);
      if (syncErr) {
        console.error('[Orchestrator] Falha ao sincronizar meeting_link:', syncErr);
      } else {
        console.log(`[Orchestrator] meeting_link sincronizado com sucesso para booking ${booking_id}`);
      }
    }

    if (!meetLink) {
      console.warn(`[Orchestrator] Profissional ${professional?.id} sem personal_meet_link cadastrado.`);
      // Criar alerta admin
      await supabase.from('notifications').insert([{
        user_id: null,
        type: 'system:booking_alert',
        title: '⚠️ Consulta confirmada sem link Google Meet',
        message: `Booking #${booking_id} confirmado, mas o profissional ${professional?.name || booking.professional_id} não tem link Meet cadastrado no perfil.`,
        link: `/admin?tab=bookings&booking_id=${booking_id}`,
        metadata: { booking_id, professional_id: booking.professional_id }
      }]).catch((e: any) => console.error('[Orchestrator] Falha ao criar alerta admin:', e));
    }

    const results: Record<string, any> = {};

    // ── 4. Email para o PACIENTE ───────────────────────────────────────────
    if (booking.patient_email) {
      try {
        const patientHtml = buildPatientConfirmationEmail({ ...booking, meeting_link: meetLink }, professional);
        const { error: emailErr } = await supabase.functions.invoke('send-email', {
          body: {
            to: booking.patient_email,
            subject: '✅ Sua consulta está confirmada — Doxologos',
            html: patientHtml,
          }
        });

        if (emailErr) {
          console.error('[Orchestrator] Erro ao enviar email ao paciente:', emailErr);
          
          // M-08: Inserir na fila de retentativas
          await supabase.from('background_tasks_queue').insert([{
            task_type: 'email',
            payload: {
              to: booking.patient_email,
              subject: '✅ Sua consulta está confirmada — Doxologos',
              html: patientHtml,
            },
            status: 'pending',
            last_error: emailErr.message || JSON.stringify(emailErr)
          }]);
          
          results.patient_email = 'queued_for_retry';
        } else {
          console.log(`[Orchestrator] Email enviado ao paciente ${booking.patient_email}`);
          results.patient_email = 'sent';
        }
      } catch (e: any) {
        console.error('[Orchestrator] Exceção no email ao paciente:', e);
        results.patient_email = 'error';
      }
    } else {
      console.warn('[Orchestrator] Paciente sem email — notificação por email pulada.');
      results.patient_email = 'skipped_no_email';
    }

    // ── 5. Email para o PROFISSIONAL ──────────────────────────────────────
    let profEmail = professional?.email || null;
    if (!profEmail && professional?.user_id) {
      try {
        const { data: authUser, error: authErr } = await supabase.auth.admin.getUserById(professional.user_id);
        if (!authErr && authUser?.user?.email) {
          profEmail = authUser.user.email;
        } else if (authErr) {
          console.warn(`[Orchestrator] Falha ao buscar email do profissional (${professional.user_id}) no Auth:`, authErr);
        }
      } catch (authEx) {
        console.warn(`[Orchestrator] Exceção ao buscar auth user do profissional:`, authEx);
      }
    }

    if (profEmail) {
      try {
        const profHtml = buildProfessionalConfirmationEmail(booking, professional);
        const { error: profEmailErr } = await supabase.functions.invoke('send-email', {
          body: {
            to: profEmail,
            subject: `📅 Nova consulta confirmada — ${booking.patient_name} — Doxologos`,
            html: profHtml,
          }
        });

        if (profEmailErr) {
          console.error('[Orchestrator] Erro ao enviar email ao profissional:', profEmailErr);
          
          // M-08: Inserir na fila de retentativas
          await supabase.from('background_tasks_queue').insert([{
            task_type: 'email',
            payload: {
              to: profEmail,
              subject: `📅 Nova consulta confirmada — ${booking.patient_name} — Doxologos`,
              html: profHtml,
            },
            status: 'pending',
            last_error: profEmailErr.message || JSON.stringify(profEmailErr)
          }]);
          
          results.professional_email = 'queued_for_retry';
        } else {
          console.log(`[Orchestrator] Email enviado ao profissional ${profEmail}`);
          results.professional_email = 'sent';
        }
      } catch (e: any) {
        console.error('[Orchestrator] Exceção no email ao profissional:', e);
        results.professional_email = 'error';
      }
    } else {
      console.warn(`[Orchestrator] Profissional sem email cadastrado (user_id: ${professional?.user_id}).`);
      results.professional_email = 'skipped_no_email';
    }

    // ── 5.1 Notificação In-App para o PROFISSIONAL ───────────────────────
    if (professional?.user_id) {
      try {
        const bookingDateStr = booking.booking_date
          ? new Date(`${String(booking.booking_date).slice(0, 10)}T00:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
          : '';
        const bookingTimeStr = formatBookingTimeDisplay(booking.booking_time);
        const timeSuffix = bookingTimeStr === 'A confirmar' ? '' : ` às ${bookingTimeStr}h`;
        await supabase.from('notifications').insert([{
          user_id: professional.user_id,
          type: 'booking:confirmed',
          title: `📅 Nova Consulta: ${booking.patient_name || 'Paciente'}`,
          message: `Consulta confirmada para ${bookingDateStr}${timeSuffix}.`,
          link: '/profissional',
          metadata: {
            booking_id: booking.id,
            patient_name: booking.patient_name,
            booking_date: booking.booking_date,
            booking_time: booking.booking_time,
          }
        }]);
        console.log(`[Orchestrator] Notificação in-app criada para profissional ${professional.user_id}`);
      } catch (notifErr) {
        console.error('[Orchestrator] Falha ao criar notificação in-app para profissional (non-fatal):', notifErr);
      }
    }

    // ── 6. WhatsApp (plugável — ativar quando serviço contratado) ──────────
    const waEnabled = (Deno.env.get('WHATSAPP_BOOKING_CONFIRMATION') || 'false').toLowerCase() === 'true';
    if (waEnabled) {
      const waPhone = booking.patient_phone;
      if (waPhone) {
        try {
          const { error: waErr } = await supabase.functions.invoke('send-whatsapp-reminder', {
            body: {
              booking_id,
              recipient_phone: waPhone,
              recipient_name: booking.patient_name,
              reminder_type: 'confirmation',
              meeting_link: `https://novo.doxologos.com.br/sala-espera/${booking_id}`,
            }
          });
          results.patient_whatsapp = waErr ? 'failed' : 'sent';
        } catch (e: any) {
          results.patient_whatsapp = 'error';
        }
      }
    } else {
      console.log('[Orchestrator] WhatsApp desativado (WHATSAPP_BOOKING_CONFIRMATION=false). Apenas email enviado.');
      results.patient_whatsapp = 'disabled';
    }

    // ── 6.5 Conversões Server-Side (Meta CAPI + GA4 Measurement Protocol) ─
    try {
      const s2sResults = await dispatchServerSideConversions(booking);
      Object.assign(results, s2sResults);
    } catch (s2sErr) {
      console.warn('[Orchestrator] Conversão server-side erro (non-fatal):', s2sErr);
    }

    // ── 7. Determinar status final da notificação ──────────────────────────
    const allChannels = [results.patient_email, results.professional_email];
    const hasSent = allChannels.some(s => s === 'sent');
    const hasFailed = allChannels.some(s => s === 'failed' || s === 'error');

    let notificationStatus: string;
    if (hasSent && !hasFailed) {
      notificationStatus = 'sent';
    } else if (allChannels.some(s => s === 'queued_for_retry')) {
      notificationStatus = 'queued_for_retry';
    } else if (hasSent && hasFailed) {
      notificationStatus = 'partial_failure';
    } else {
      notificationStatus = 'failed';
    }

    // ── 8. Atualizar booking com timestamp de notificação ─────────────────
    const { error: updateErr } = await supabase
      .from('bookings')
      .update({
        notification_sent_at: new Date().toISOString(),
        notification_status: notificationStatus,
      })
      .eq('id', booking_id);

    if (updateErr) {
      console.error('[Orchestrator] Erro ao atualizar notification_sent_at:', updateErr);
    }

    // ── 9. Alerta admin se falha total ─────────────────────────────────────
    if (notificationStatus === 'failed') {
      await supabase.from('notifications').insert([{
        user_id: null,
        type: 'system:booking_alert',
        title: '🔴 Falha no envio de notificações pós-pagamento',
        message: `Booking #${booking_id} (${booking.patient_name}) confirmado, mas notificações falharam. Verificar manualmente.`,
        link: `/admin?tab=bookings&booking_id=${booking_id}`,
        metadata: { booking_id, results }
      }]).catch((e: any) => console.error('[Orchestrator] Falha ao criar alerta de falha:', e));
    }

    console.log(`[Orchestrator] Concluído para booking ${booking_id}:`, { notificationStatus, results });

    return new Response(
      JSON.stringify({
        success: true,
        booking_id,
        notification_status: notificationStatus,
        channels: results,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (err: any) {
    console.error('[Orchestrator] Erro interno:', err);
    return new Response(
      JSON.stringify({ error: 'Erro interno', details: err.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
