// Supabase Edge Function (Deno) - mp-create-preference

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, idempotency-key, x-idempotency-key',
};

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  console.log('[MP] === FUNÇÃO INICIADA ===');
  console.log('[MP] Method:', req.method);
  console.log('[MP] URL:', req.url);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    console.log('[MP] Retornando CORS preflight');
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
    const SERVICE_ROLE = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

    // ==========================================
    // M-07: RATE LIMITING (Backend Protection)
    // ==========================================
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    if (SUPABASE_URL && SERVICE_ROLE && clientIp !== 'unknown') {
      const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);
      
      const { data: rlData, error: rlError } = await supabase.rpc('check_rate_limit', {
        p_action: 'mp_create_preference',
        p_key: clientIp,
        p_max_hits: 15,
        p_window_seconds: 60
      });

      if (rlError) {
        console.error('[MP] Rate limit check error:', rlError);
      } else if (rlData && !rlData.allowed) {
        console.warn(`[MP] 🛑 Rate limit exceeded for IP: ${clientIp}`);
        return new Response(
          JSON.stringify({ error: 'Muitas requisições. Tente novamente em alguns minutos.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    console.log('[MP] Parseando body...');
    const body = await req.json();
    console.log('[MP] Body recebido:', JSON.stringify(body));

    const { booking_id, inscricao_id, package_id, amount, description, payer, payment_methods, wallet_used } = body;
    console.log('[MP] payment_methods extraído:', payment_methods);
    console.log('[MP] wallet_used:', wallet_used);

    if (!booking_id && !inscricao_id && !package_id) {
      return new Response(
        JSON.stringify({ error: 'booking_id, inscricao_id or package_id required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN') || '';
    const FRONTEND_URL = Deno.env.get('FRONTEND_URL') || 'https://doxologos.com.br';

    if (!MP_ACCESS_TOKEN) {
      return new Response(
        JSON.stringify({ error: 'MP_ACCESS_TOKEN not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let finalAmount = amount || 0;
    let payerData = payer || {};
    let referenceId = package_id || booking_id || inscricao_id;
    let referenceType = package_id ? 'package' : booking_id ? 'booking' : 'evento';
    const externalReference = package_id
      ? `PACOTE_${package_id}`
      : booking_id
        ? booking_id
        : `EVENTO_${inscricao_id}`;

    // Se for pacote, buscar dados do pacote
    if (package_id) {
      const pkgRes = await fetch(`${SUPABASE_URL}/rest/v1/packages?select=*&id=eq.${package_id}`, {
        headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` }
      });

      if (!pkgRes.ok) {
        return new Response(
          JSON.stringify({ error: 'package lookup failed' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const pkgs = await pkgRes.json();
      const pkg = pkgs[0];

      if (!pkg) {
        return new Response(
          JSON.stringify({ error: 'package not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      finalAmount = amount || pkg.gross_amount || 0;
      payerData = payer || {
        name: pkg.patient_name,
        email: pkg.patient_email
      };
      payerData.user_id = pkg.user_id;
    }
    // Se for booking, buscar dados do booking
    else if (booking_id) {
      const bookingRes = await fetch(`${SUPABASE_URL}/rest/v1/bookings?select=*,services:service_id(*)&id=eq.${booking_id}`, {
        headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` }
      });

      if (!bookingRes.ok) {
        return new Response(
          JSON.stringify({ error: 'booking lookup failed' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const bookings = await bookingRes.json();
      const booking = bookings[0];

      if (!booking) {
        return new Response(
          JSON.stringify({ error: 'booking not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      finalAmount = amount || booking.services?.price || 0;
      payerData = payer || {
        name: booking.patient_name,
        email: booking.patient_email
      };
      // Store user_id for wallet deduction
      payerData.user_id = booking.user_id;
    }
    // Se for inscrição de evento, buscar dados da inscrição
    else if (inscricao_id) {
      const inscricaoRes = await fetch(`${SUPABASE_URL}/rest/v1/inscricoes_eventos?select=*,evento:eventos(*)&id=eq.${inscricao_id}`, {
        headers: { 'apikey': SERVICE_ROLE, 'Authorization': `Bearer ${SERVICE_ROLE}` }
      });

      if (!inscricaoRes.ok) {
        return new Response(
          JSON.stringify({ error: 'inscricao lookup failed' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const inscricoes = await inscricaoRes.json();
      const inscricao = inscricoes[0];

      if (!inscricao) {
        return new Response(
          JSON.stringify({ error: 'inscricao not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      finalAmount = amount || inscricao.evento?.valor || 0;
      payerData = payer || {
        name: inscricao.patient_name,
        email: inscricao.patient_email
      };
    }

    // Subtrair wallet_used do finalAmount
    let walletUsedAmount = Number(wallet_used) || 0;
    if (walletUsedAmount > 0) {
      if (walletUsedAmount > finalAmount) {
        walletUsedAmount = finalAmount;
      }
      finalAmount -= walletUsedAmount;
    }

    // Simplificado: sempre garantir que payment_methods tem a estrutura correta
    let finalPaymentMethods: any = {
      excluded_payment_methods: [] as string[],
      excluded_payment_types: [] as string[],
      installments: 1
    };

    if (payment_methods) {
      console.log('[MP] Received payment_methods:', JSON.stringify(payment_methods));
      console.log('[MP] Type of excluded_payment_types:', typeof payment_methods.excluded_payment_types);
      console.log('[MP] Is array?:', Array.isArray(payment_methods.excluded_payment_types));

      // Se veio installments, usar
      if (payment_methods.installments) {
        finalPaymentMethods.installments = payment_methods.installments;
      }

      // Garantir que excluded_payment_types é array
      if (payment_methods.excluded_payment_types) {
        if (Array.isArray(payment_methods.excluded_payment_types)) {
          finalPaymentMethods.excluded_payment_types = payment_methods.excluded_payment_types;
        } else {
          // Se veio como string ou outro tipo, converter para array
          finalPaymentMethods.excluded_payment_types = [String(payment_methods.excluded_payment_types)];
        }
      }

      // Garantir que excluded_payment_methods é array
      if (payment_methods.excluded_payment_methods) {
        if (Array.isArray(payment_methods.excluded_payment_methods)) {
          finalPaymentMethods.excluded_payment_methods = payment_methods.excluded_payment_methods;
        } else {
          finalPaymentMethods.excluded_payment_methods = [String(payment_methods.excluded_payment_methods)];
        }
      }
    }

    console.log('[MP] Final payment_methods to MP:', JSON.stringify(finalPaymentMethods));
    console.log('[MP] Final excluded_payment_types is array?:', Array.isArray(finalPaymentMethods.excluded_payment_types));

    // Criar objeto de preferência base
    const preference: any = {
      items: [{
        title: description || (referenceType === 'package' ? 'Pacote de Consultas' : referenceType === 'booking' ? 'Consulta Online' : 'Inscrição em Evento'),
        description: referenceType === 'package' ? `Pacote ${package_id}` : referenceType === 'booking' ? `Agendamento ${booking_id}` : `Evento ${inscricao_id}`,
        quantity: 1,
        unit_price: Number(finalAmount),
        currency_id: 'BRL'
      }],
      external_reference: externalReference,
      payer: {
        name: payerData.name,
        email: payerData.email,
        phone: payerData.phone || {},
        identification: payerData.identification || {},
        address: payerData.address || {}
      },
      // Checkout Pro sem purpose='wallet_purchase' permite pagamento como convidado (guest)
      // sem exigir login na conta Mercado Pago.
      binary_mode: false,
      additional_info: JSON.stringify({
        items: [{
          id: referenceId,
          title: description || 'Consulta',
          quantity: 1,
          unit_price: Number(finalAmount)
        }]
      }),
      back_urls: {
        success: `${FRONTEND_URL}/checkout/success?${referenceType === 'package' ? `package_id=${package_id}` : referenceType === 'booking' ? `booking_id=${booking_id}` : `inscricao_id=${inscricao_id}&type=evento`}`,
        failure: `${FRONTEND_URL}/checkout/failure?external_reference=${referenceId}&type=${referenceType}`,
        pending: `${FRONTEND_URL}/checkout/pending?external_reference=${referenceId}&type=${referenceType}`
      },
      auto_return: 'approved',
      notification_url: `${SUPABASE_URL}/functions/v1/mp-webhook`,
      statement_descriptor: 'DOXOLOGOS',
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    };

    // NÃO enviar payment_methods devido a bug de serialização do Deno
    // As configurações purpose e binary_mode já ajudam a evitar saldo em conta
    console.log('[MP] Preferência criada (sem payment_methods):', JSON.stringify(preference, null, 2));

    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(preference)
    });

    if (!mpRes.ok) {
      const txt = await mpRes.text();
      console.error('MP preference failed', txt);
      return new Response(
        JSON.stringify({ error: 'mercadopago error', details: txt }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const mpJson = await mpRes.json();
    console.log('MP preference created:', mpJson.id);

    // Update booking or inscricao com marketplace_preference_id
    if (booking_id) {
      await fetch(`${SUPABASE_URL}/rest/v1/bookings?id=eq.${booking_id}`, {
        method: 'PATCH',
        headers: {
          'apikey': SERVICE_ROLE,
          'Authorization': `Bearer ${SERVICE_ROLE}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({ marketplace_preference_id: mpJson.id })
      });
    } else if (inscricao_id) {
      await fetch(`${SUPABASE_URL}/rest/v1/inscricoes_eventos?id=eq.${inscricao_id}`, {
        method: 'PATCH',
        headers: {
          'apikey': SERVICE_ROLE,
          'Authorization': `Bearer ${SERVICE_ROLE}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify({ marketplace_preference_id: mpJson.id })
      });
    }

    // Create payment record (colunas reais de public.payments)
    const paymentRecord: any = {
      mp_preference_id: mpJson.id,
      status: 'pending',
      amount: finalAmount,
      wallet_balance_used: walletUsedAmount,
      currency: 'BRL',
      payer_email: payerData.email,
      external_reference: externalReference,
      payment_url: mpJson.init_point,
      qr_code: mpJson.qr_code,
      qr_code_base64: mpJson.qr_code_base64,
      metadata: {
        integration_type: 'checkout_pro_preference',
        ...(package_id ? { package_id } : {}),
        ...(booking_id ? { booking_id } : {}),
        ...(inscricao_id ? { inscricao_id } : {}),
      },
      raw_payload: mpJson
    };

    // Deduct wallet balance immediately using RPC
    if (walletUsedAmount > 0 && payerData.user_id) {
        console.log(`[MP] Deducting ${walletUsedAmount} from wallet for user ${payerData.user_id}`);
        
        // We use the supabase client directly for the RPC
        const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const { error: walletError } = await supabase.rpc('process_wallet_transaction', {
            p_patient_id: payerData.user_id,
            p_amount: -walletUsedAmount,
            p_type: 'debit_payment',
            p_description: 'Pagamento parcial via carteira',
            p_booking_id: booking_id || null
        });

        if (walletError) {
            console.error('[MP] Erro ao deduzir da carteira:', walletError);
            return new Response(
                JSON.stringify({ error: 'Erro ao processar saldo da carteira', details: walletError.message }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }
    }

    // Adicionar booking_id ou inscricao_id (package_id é preservado em external_reference e metadata)
    if (booking_id) {
      paymentRecord.booking_id = booking_id;
    } else if (inscricao_id) {
      paymentRecord.inscricao_id = inscricao_id;
    }

    await fetch(`${SUPABASE_URL}/rest/v1/payments`, {
      method: 'POST',
      headers: {
        'apikey': SERVICE_ROLE,
        'Authorization': `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
      },
      body: JSON.stringify(paymentRecord)
    });

    return new Response(
      JSON.stringify({
        success: true,
        init_point: mpJson.init_point,
        sandbox_init_point: mpJson.sandbox_init_point,
        preference_id: mpJson.id,
        qr_code: mpJson.qr_code,
        qr_code_base64: mpJson.qr_code_base64
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('create preference error', err);
    return new Response(
      JSON.stringify({ error: 'internal error', details: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
