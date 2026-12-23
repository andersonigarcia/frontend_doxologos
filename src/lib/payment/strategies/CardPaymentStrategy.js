import { PaymentStrategy } from '../PaymentStrategy';
import MercadoPagoService from '@/lib/mercadoPagoService';
import { supabase } from '@/lib/customSupabaseClient';
import { logger } from '@/lib/logger';

/**
 * Estratégia de pagamento com Cartão (Crédito/Débito)
 * Implementa lógica específica para pagamentos via cartão
 *
 * Características:
 * - Processa pagamento via tokenização
 * - Polling a cada 3 segundos consultando a API do Mercado Pago diretamente
 *   (igual ao PIX — fonte mais confiável que consultar o Supabase)
 * - Timeout de 3 minutos (pagamentos em análise antifraude podem demorar)
 * - confirm() implementado: atualiza booking/inscrição no Supabase
 *
 * FLUXO:
 * 1. Edge Function cria pagamento no MP e salva marketplace_payment_id no booking
 * 2. Se MP retornar 'approved'/'authorized': Edge Function já confirma o booking
 * 3. Se MP retornar 'in_process': polling aguarda webhook confirmar o booking
 *    - Polling verifica status na API do MP (não no Supabase)
 *    - Quando MP retornar 'approved', confirm() atualiza o Supabase
 */
export class CardPaymentStrategy extends PaymentStrategy {
    constructor() {
        super();
        this.pollingInterval = null;
        this.timeoutId = null;
    }

    /**
     * Processa pagamento com cartão
     * @param {Object} paymentData - Dados do pagamento (já com token)
     * @returns {Promise<Object>} - Resultado com paymentId, status, etc.
     */
    async create(paymentData) {
        const logContext = {
            amount: paymentData.amount,
            bookingId: paymentData.booking_id,
            packageId: paymentData.package_id,
            inscricaoId: paymentData.inscricao_id,
            installments: paymentData.installments
        };

        logger.info('CardPaymentStrategy.create:start', logContext);

        try {
            // Processar pagamento com cartão via MercadoPagoService
            const result = await MercadoPagoService.processCardPayment(paymentData);

            if (!result.success) {
                throw new Error(result.error || 'Erro ao processar pagamento com cartão');
            }

            logger.success('CardPaymentStrategy.create:success', {
                ...logContext,
                paymentId: result.payment_id,
                status: result.status
            });

            return {
                paymentId: result.payment_id,
                status: result.status,
                statusDetail: result.status_detail,
                transactionAmount: result.transaction_amount,
                // Preservar referências para o confirm()
                bookingId: paymentData.booking_id,
                packageId: paymentData.package_id,
                inscricaoId: paymentData.inscricao_id
            };

        } catch (error) {
            logger.error('CardPaymentStrategy.create:error', error, logContext);
            throw error;
        }
    }

    /**
     * Inicia monitoramento do status do pagamento com cartão
     *
     * Consulta a API do Mercado Pago diretamente (igual ao PIX),
     * em vez de consultar o Supabase.
     * Isso garante que o status reflita a realidade do MP,
     * independente de o webhook já ter chegado ou não.
     *
     * @param {string} paymentId - ID do pagamento no Mercado Pago
     * @param {Function} onStatusChange - Callback de mudança de status
     * @returns {Promise<Function>} - Função para parar monitoramento
     */
    async startMonitoring(paymentId, onStatusChange) {
        logger.info('CardPaymentStrategy.startMonitoring:start', { paymentId });

        // Limpar polling anterior se existir
        this.stopMonitoring();

        // Aguardar 2 segundos antes de iniciar polling
        // (dar tempo para Edge Function processar e salvar no banco)
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Polling a cada 3 segundos consultando a API do MP diretamente
        // (Mesmo comportamento do PIX via MercadoPagoService.checkPaymentStatus)
        this.pollingInterval = setInterval(async () => {
            try {
                const statusResult = await MercadoPagoService.checkPaymentStatus(paymentId);

                if (!statusResult.success) {
                    logger.warn('CardPaymentStrategy.polling:check-failed', {
                        paymentId,
                        error: statusResult.error
                    });
                    return;
                }

                logger.info('CardPaymentStrategy.polling:status', {
                    paymentId,
                    status: statusResult.status,
                    statusDetail: statusResult.status_detail
                });

                // Notificar mudança de status ao Orchestrator
                onStatusChange({
                    status: statusResult.status,
                    statusDetail: statusResult.status_detail
                });

                // Parar polling em status finais
                if (['approved', 'authorized', 'rejected', 'cancelled'].includes(statusResult.status)) {
                    logger.info('CardPaymentStrategy.polling:final-status', {
                        paymentId,
                        status: statusResult.status
                    });
                    this.stopMonitoring();
                }

            } catch (error) {
                logger.error('CardPaymentStrategy.polling:error', error, { paymentId });
            }
        }, 3000); // 3 segundos (igual ao PIX)

        // Timeout de 3 minutos
        // Pagamentos em análise antifraude (in_process) podem demorar.
        // Se não confirmou em 3 min, há um problema e notificamos timeout.
        // O webhook ainda pode chegar e confirmar o booking em background.
        this.timeoutId = setTimeout(() => {
            logger.warn('CardPaymentStrategy.polling:timeout', {
                paymentId,
                message: 'Timeout após 3min - o webhook ainda pode confirmar em background'
            });

            this.stopMonitoring();

            onStatusChange({
                status: 'timeout',
                statusDetail: 'confirmation_timeout'
            });
        }, 180000); // 3 minutos

        // Retornar função para parar monitoramento
        return () => this.stopMonitoring();
    }

    /**
     * Para o monitoramento do pagamento
     */
    stopMonitoring() {
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = null;
            logger.info('CardPaymentStrategy.stopMonitoring:interval-cleared');
        }

        if (this.timeoutId) {
            clearTimeout(this.timeoutId);
            this.timeoutId = null;
            logger.info('CardPaymentStrategy.stopMonitoring:timeout-cleared');
        }
    }

    /**
     * Confirma o pagamento no sistema Supabase
     *
     * Chamado pelo Orchestrator quando o polling detecta status 'approved'.
     * Atualiza a tabela payments e booking/inscrição no Supabase.
     * Segue o mesmo padrão da PixPaymentStrategy.confirm().
     *
     * NOTA: Esta lógica é complementar ao webhook.
     * Se o webhook chegou primeiro, os UPDATEs são idempotentes (sem efeito colateral).
     *
     * @param {string} paymentId - ID do pagamento no Mercado Pago
     * @returns {Promise<boolean>} - true se confirmado com sucesso
     */
    async confirm(paymentId, context = {}) {
        logger.info('CardPaymentStrategy.confirm:start', { paymentId });

        try {
            // 1. Atualizar status do pagamento na tabela payments
            const { error: paymentError } = await supabase
                .from('payments')
                .update({
                    status: 'approved',
                    status_detail: 'accredited'
                })
                .eq('mp_payment_id', paymentId.toString());

            if (paymentError) {
                logger.error('CardPaymentStrategy.confirm:payment-error', paymentError, { paymentId });
            } else {
                logger.info('CardPaymentStrategy.confirm:payment-updated', { paymentId });
            }

            // 2. Buscar referências vinculadas ao pagamento (com fallback para context)
            const { data: payment, error: fetchError } = await supabase
                .from('payments')
                .select('booking_id, inscricao_id, external_reference, metadata')
                .eq('mp_payment_id', paymentId.toString())
                .maybeSingle();

            if (fetchError) {
                logger.warn('CardPaymentStrategy.confirm:fetch-warning', fetchError, { paymentId });
            }

            const resolvedBookingId = payment?.booking_id || context?.bookingId || null;
            const resolvedInscricaoId = payment?.inscricao_id || context?.inscricaoId || null;
            const resolvedPackageId =
                payment?.metadata?.package_id ||
                (payment?.external_reference?.startsWith('PACOTE_')
                    ? payment.external_reference.replace('PACOTE_', '')
                    : null) ||
                context?.packageId ||
                null;

            if (!resolvedBookingId && !resolvedInscricaoId && !resolvedPackageId) {
                logger.error('CardPaymentStrategy.confirm:no-reference', null, { paymentId });
                return false;
            }

            // 3. Atualizar booking, pacote ou inscrição
            if (resolvedPackageId) {
                const nowIso = new Date().toISOString();
                const { error: pkgError } = await supabase
                    .from('packages')
                    .update({
                        status: 'paid',
                        marketplace_payment_id: paymentId.toString(),
                        updated_at: nowIso
                    })
                    .eq('id', resolvedPackageId);

                if (pkgError) {
                    logger.error('CardPaymentStrategy.confirm:package-error', pkgError, {
                        paymentId,
                        packageId: resolvedPackageId
                    });
                    return false;
                }

                const { data: updatedChildren, error: childError } = await supabase
                    .from('bookings')
                    .update({
                        status: 'confirmed',
                        payment_status: 'approved',
                        marketplace_payment_id: paymentId.toString(),
                        updated_at: nowIso
                    })
                    .eq('package_id', resolvedPackageId)
                    .in('status', ['pending', 'pending_payment', 'awaiting_payment'])
                    .select('id, notification_sent_at');

                if (childError) {
                    logger.error('CardPaymentStrategy.confirm:package-bookings-error', childError, {
                        paymentId,
                        packageId: resolvedPackageId
                    });
                    return false;
                }

                const { data: allConfirmedChildren } = await supabase
                    .from('bookings')
                    .select('id, notification_sent_at')
                    .eq('package_id', resolvedPackageId)
                    .eq('status', 'confirmed')
                    .is('notification_sent_at', null);

                const childrenToNotify = allConfirmedChildren || updatedChildren || [];
                for (const child of childrenToNotify) {
                    if (!child.notification_sent_at) {
                        supabase.functions.invoke('post-payment-orchestrator', {
                            body: { booking_id: child.id }
                        }).catch((orchErr) => {
                            logger.warn('CardPaymentStrategy.confirm:package-orchestrator-warning', orchErr);
                        });
                    }
                }

                logger.success('CardPaymentStrategy.confirm:package-confirmed', {
                    paymentId,
                    packageId: resolvedPackageId,
                    childrenCount: childrenToNotify.length
                });
            } else if (resolvedBookingId) {
                const { error: bookingError } = await supabase
                    .from('bookings')
                    .update({
                        status: 'confirmed',
                        payment_status: 'approved',
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', resolvedBookingId);

                if (bookingError) {
                    logger.error('CardPaymentStrategy.confirm:booking-error', bookingError, {
                        paymentId,
                        bookingId: resolvedBookingId
                    });
                    return false;
                }

                logger.success('CardPaymentStrategy.confirm:booking-confirmed', {
                    paymentId,
                    bookingId: resolvedBookingId
                });

                // Disparo resiliente do orquestrador pós-pagamento
                supabase.functions.invoke('post-payment-orchestrator', {
                    body: { booking_id: resolvedBookingId }
                }).catch((orchErr) => {
                    logger.warn('CardPaymentStrategy.confirm:orchestrator-invoke-warning', orchErr);
                });

            } else if (resolvedInscricaoId) {
                const { error: inscricaoError } = await supabase
                    .from('inscricoes_eventos')
                    .update({
                        status_pagamento: 'confirmado',
                        payment_status: 'approved',
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', resolvedInscricaoId);

                if (inscricaoError) {
                    logger.error('CardPaymentStrategy.confirm:inscricao-error', inscricaoError, {
                        paymentId,
                        inscricaoId: resolvedInscricaoId
                    });
                    return false;
                }

                logger.success('CardPaymentStrategy.confirm:inscricao-confirmed', {
                    paymentId,
                    inscricaoId: resolvedInscricaoId
                });
            }

            return true;

        } catch (error) {
            logger.error('CardPaymentStrategy.confirm:error', error, { paymentId });
            return false;
        }
    }

    /**
     * Retorna configuração de UI para Cartão
     * @returns {Object} - Configuração de UI
     */
    getUIConfig() {
        return {
            showQRCode: false,
            showForm: true,
            redirectToExternal: false,
            pollingInterval: 3000,
            message: 'Processando pagamento com cartão...'
        };
    }
}
