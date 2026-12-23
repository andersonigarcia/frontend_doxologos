import React, { useEffect, useState, useRef } from 'react';
import { Link, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { CheckCircle, Calendar, Download, Home, User, ExternalLink, Mail, Clock, Video, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/customSupabaseClient';
import { getPaymentByMpId } from '@/services/paymentService';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import analytics from '@/lib/analytics';
import { logger } from '@/lib/logger';

const CheckoutSuccessPage = () => {
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const [booking, setBooking] = useState(null);
    const [payment, setPayment] = useState(null);
    const [loading, setLoading] = useState(true);
    const conversionTrackedRef = useRef(false);

    // Pegar dados do state (quando vem do CheckoutPage)
    const stateBookingId = location.state?.bookingId;
    const statePaymentId = location.state?.paymentId;
    const statePackageId = location.state?.packageId;
    const stateInscricaoId = location.state?.inscricaoId;

    const paymentId = statePaymentId || searchParams.get('payment_id');
    const externalReference = stateBookingId || statePackageId || stateInscricaoId || searchParams.get('external_reference') || searchParams.get('booking_id') || searchParams.get('package_id') || searchParams.get('inscricao_id');

    useEffect(() => {
        const fetchPaymentAndBooking = async () => {
            try {
                // 1. Buscar pagamento se paymentId estiver presente
                let fetchedPayment = null;
                if (paymentId) {
                    const paymentData = await getPaymentByMpId(paymentId);
                    if (paymentData) {
                        fetchedPayment = paymentData;
                        setPayment(paymentData);
                    }
                }

                // 2. Determinar o identificador de referência (booking, pacote ou evento)
                const targetRefId = externalReference || fetchedPayment?.booking_id || fetchedPayment?.package_id || fetchedPayment?.external_reference;

                if (targetRefId) {
                    // Tentar encontrar na tabela bookings
                    const { data: bookingData } = await supabase
                        .from('bookings')
                        .select(`
                            *,
                            professional:professionals(name, specialty, personal_meet_link),
                            service:services(name, price, duration_minutes)
                        `)
                        .eq('id', targetRefId)
                        .maybeSingle();

                    let resolvedItem = bookingData;

                    // Se não encontrou em bookings, verificar se é um pacote (packages)
                    if (!resolvedItem) {
                        const { data: pkgData } = await supabase
                            .from('packages')
                            .select(`
                                *,
                                professional:professionals(name, specialty, personal_meet_link)
                            `)
                            .eq('id', targetRefId)
                            .maybeSingle();

                        if (pkgData) {
                            const { data: childBookings } = await supabase
                                .from('bookings')
                                .select(`
                                    *,
                                    professional:professionals(name, specialty, personal_meet_link),
                                    service:services(name, price, duration_minutes)
                                `)
                                .eq('package_id', pkgData.id)
                                .order('booking_date', { ascending: true });

                            const firstChild = childBookings?.[0];
                            resolvedItem = {
                                id: pkgData.id,
                                professional_id: pkgData.professional_id,
                                professional: pkgData.professional || firstChild?.professional,
                                booking_date: firstChild?.booking_date || pkgData.created_at,
                                booking_time: firstChild?.booking_time || 'Múltiplas sessões',
                                service: {
                                    name: `Pacote (${pkgData.total_sessions} sessões)`,
                                    price: pkgData.gross_amount
                                },
                                isPackage: true,
                                totalSessions: pkgData.total_sessions,
                                childBookings: childBookings || [],
                                primaryBookingId: firstChild?.id || null,
                                zoom_link: firstChild?.zoom_link,
                                meeting_link: firstChild?.meeting_link
                            };
                        }
                    }

                    // Se não for pacote nem booking, verificar se é uma inscrição em evento
                    if (!resolvedItem) {
                        const { data: inscricaoData } = await supabase
                            .from('inscricoes_eventos')
                            .select(`
                                *,
                                evento:eventos(titulo, descricao, valor, data_inicio)
                            `)
                            .eq('id', targetRefId)
                            .maybeSingle();

                        if (inscricaoData) {
                            resolvedItem = {
                                id: inscricaoData.id,
                                isEvent: true,
                                professional: { name: inscricaoData.evento?.titulo || 'Evento Doxologos' },
                                service: {
                                    name: inscricaoData.evento?.titulo || 'Inscrição em Evento',
                                    price: inscricaoData.evento?.valor || 0
                                },
                                booking_date: inscricaoData.evento?.data_inicio,
                                booking_time: ''
                            };
                        }
                    }

                    if (resolvedItem) {
                        setBooking(resolvedItem);

                        // Disparar conversão apenas uma vez
                        if (!conversionTrackedRef.current) {
                            conversionTrackedRef.current = true;
                            const finalPrice = resolvedItem.service?.price || resolvedItem.valor_consulta || fetchedPayment?.transaction_amount || 0;

                            logger.success('Booking completed successfully', {
                                bookingId: resolvedItem.id,
                                professionalId: resolvedItem.professional_id || 'clinic',
                                serviceId: resolvedItem.service_id || (resolvedItem.isPackage ? 'package' : 'consultation'),
                                amount: finalPrice
                            });

                            analytics.trackBookingCompleted(
                                resolvedItem.id,
                                resolvedItem.professional_id || 'clinic',
                                resolvedItem.service_id || (resolvedItem.isPackage ? 'package' : 'consultation'),
                                finalPrice,
                                fetchedPayment?.payment_method_id || location.state?.paymentMethod || 'pix'
                            );
                        }
                    }
                }
            } catch (error) {
                console.error('Erro ao buscar dados:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchPaymentAndBooking();
    }, [paymentId, externalReference]);

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1b3c37]"></div>
            </div>
        );
    }

    return (
        <>
            <Helmet>
                <title>Pagamento Aprovado - Doxologos</title>
            </Helmet>

            <div className="min-h-screen bg-gradient-to-b from-green-50 to-white py-12">
                <div className="container mx-auto px-4 max-w-2xl">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8"
                    >
                        {/* Success Icon */}
                        <div className="text-center mb-8">
                            <motion.div
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                                className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-green-100 mb-4 shadow-sm ring-4 ring-green-50 animate-pulse"
                            >
                                <CheckCircle className="w-16 h-16 text-green-600" />
                            </motion.div>
                            <h1 className="text-3xl font-bold text-gray-900 mb-2">
                                Pagamento Confirmado!
                            </h1>
                            <p className="text-gray-600">
                                Sua consulta foi agendada com sucesso
                            </p>
                        </div>

                        {/* Payment Details */}
                        {payment && (
                            <div className="bg-gray-50 rounded-2xl p-6 mb-6">
                                <h3 className="font-semibold text-gray-900 mb-4">Detalhes do Pagamento</h3>
                                <div className="space-y-2 text-sm">
                                    <div className="flex justify-between">
                                        <span className="text-gray-600">ID do Pagamento:</span>
                                        <span className="font-mono">{payment.mp_payment_id}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-gray-600">Método:</span>
                                        <span className="capitalize">{payment.payment_method_id?.replace('_', ' ')}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-gray-600">Valor:</span>
                                        <span className="font-semibold text-green-600">
                                            R$ {payment.transaction_amount?.toFixed(2)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-gray-600">Data:</span>
                                        <span>{new Date(payment.date_approved || payment.created_at).toLocaleString('pt-BR')}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Booking Details */}
                        {booking && (
                            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 mb-6 border border-blue-100">
                                <h3 className="font-semibold text-gray-900 mb-4 flex items-center">
                                    <Calendar className="w-5 h-5 mr-2 text-blue-600" />
                                    {booking.isPackage ? 'Detalhes do Seu Pacote' : (booking.isEvent ? 'Detalhes do Evento' : 'Detalhes da Sua Consulta')}
                                </h3>
                                <div className="space-y-4">
                                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-50">
                                        <div className="flex items-center justify-between mb-3">
                                            <div>
                                                <p className="font-semibold text-lg text-gray-900">{booking.professional?.name}</p>
                                                <p className="text-sm text-gray-600">{booking.professional?.specialty || booking.service?.name}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-2xl font-bold text-green-600">
                                                    R$ {(booking.service?.price || payment?.amount || 0).toFixed(2)}
                                                </p>
                                            </div>
                                        </div>
                                        
                                        <div className="border-t pt-3 space-y-2">
                                            <div className="flex items-center text-gray-700">
                                                <Calendar className="w-4 h-4 mr-2 text-blue-600" />
                                                <span className="font-medium">
                                                    {booking.booking_date ? (
                                                        String(booking.booking_date).includes('T')
                                                            ? new Date(booking.booking_date).toLocaleDateString('pt-BR', {
                                                                weekday: 'long',
                                                                year: 'numeric',
                                                                month: 'long',
                                                                day: 'numeric',
                                                                timeZone: 'UTC'
                                                            })
                                                            : new Date(`${booking.booking_date}T00:00:00`).toLocaleDateString('pt-BR', {
                                                                weekday: 'long',
                                                                year: 'numeric',
                                                                month: 'long',
                                                                day: 'numeric'
                                                            })
                                                    ) : 'A combinar'}
                                                </span>
                                            </div>
                                            <div className="flex items-center text-gray-700">
                                                <Clock className="w-4 h-4 mr-2 text-blue-600" />
                                                <span className="font-medium">{booking.booking_time}</span>
                                                {booking.service?.duration_minutes && (
                                                    <span className="ml-2 text-sm text-gray-500">
                                                        ({booking.service.duration_minutes} minutos)
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Sala Virtual Segura Doxologos */}
                                    <motion.div
                                        initial={{ scale: 0.95, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ delay: 0.3 }}
                                        className="bg-gradient-to-r from-[#1b3c37] to-[#244c46] text-[#f0ebe1] rounded-lg p-4 shadow-lg"
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex-1">
                                                <p className="font-semibold mb-1 flex items-center">
                                                    <Video className="w-4 h-4 mr-2" />
                                                    Sala Virtual Doxologos
                                                </p>
                                                <p className="text-sm text-emerald-50 mb-3">
                                                    Sua consulta acontecerá em ambiente seguro da plataforma. Acesse no dia e horário marcados.
                                                </p>
                                                {booking.isPackage && Array.isArray(booking.childBookings) && booking.childBookings.length > 0 ? (
                                                    <div className="space-y-2">
                                                        {booking.childBookings.map((child, idx) => (
                                                            <div
                                                                key={child.id}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/10 rounded-lg px-3 py-2 text-sm"
                                                            >
                                                                <span>
                                                                    Sessão {idx + 1}:{' '}
                                                                    <strong>
                                                                        {child.booking_date
                                                                            ? new Date(`${child.booking_date}T00:00:00`).toLocaleDateString('pt-BR')
                                                                            : 'Data'}{' '}
                                                                        às {child.booking_time?.slice(0, 5)}
                                                                    </strong>
                                                                </span>
                                                                <Link
                                                                    to={`/sala-espera/${child.id}`}
                                                                    className="inline-flex items-center justify-center bg-[#f0ebe1] text-[#1b3c37] px-3 py-1.5 rounded-md font-semibold hover:bg-white transition-colors shadow-sm text-xs"
                                                                >
                                                                    Acessar Sala Virtual
                                                                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                                                                </Link>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : !booking.isEvent && (booking.primaryBookingId || !booking.isPackage) ? (
                                                    <Link
                                                        to={`/sala-espera/${booking.primaryBookingId || booking.id}`}
                                                        className="inline-flex items-center bg-[#f0ebe1] text-[#1b3c37] px-4 py-2 rounded-lg font-semibold hover:bg-white transition-colors shadow-sm"
                                                    >
                                                        Acessar Sala Virtual
                                                        <ArrowRight className="w-4 h-4 ml-2" />
                                                    </Link>
                                                ) : null}
                                            </div>
                                        </div>
                                    </motion.div>
                                </div>
                            </div>
                        )}

                        {/* Next Steps */}
                        <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-l-4 border-amber-500 rounded-lg p-5 mb-6">
                            <h4 className="font-semibold text-amber-900 mb-3 flex items-center">
                                <Mail className="w-5 h-5 mr-2" />
                                Próximos Passos
                            </h4>
                            <ul className="text-sm text-amber-900 space-y-2">
                                <li className="flex items-start">
                                    <span className="text-amber-600 mr-2">✓</span>
                                    <span>Você receberá um <strong>e-mail de confirmação</strong> com todos os detalhes</span>
                                </li>
                                <li className="flex items-start">
                                    <span className="text-amber-600 mr-2">✓</span>
                                    <span>Um <strong>lembrete será enviado</strong> 24 horas antes da consulta</span>
                                </li>
                                <li className="flex items-start">
                                    <span className="text-amber-600 mr-2">✓</span>
                                    <span>O <strong>link da videochamada</strong> está disponível na sua Área do Paciente</span>
                                </li>
                                <li className="flex items-start">
                                    <span className="text-amber-600 mr-2">✓</span>
                                    <span>Em caso de dúvidas, <strong>entre em contato</strong> conosco pelo WhatsApp</span>
                                </li>
                            </ul>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Button
                                onClick={() => navigate('/area-do-paciente')}
                                className="flex-1 bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] shadow-lg h-12"
                            >
                                <User className="w-5 h-5 mr-2" />
                                Ir para Área do Paciente
                            </Button>
                            <Link to="/" className="flex-1">
                                <Button
                                    variant="outline"
                                    className="w-full border-2 border-gray-300 hover:bg-gray-50 h-12"
                                >
                                    <Home className="w-5 h-5 mr-2" />
                                    Voltar ao Início
                                </Button>
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </div>
        </>
    );
};

export default CheckoutSuccessPage;
