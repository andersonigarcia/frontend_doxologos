
import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Heart,
  ArrowLeft,
  Calendar,
  User,
  Clock,
  CreditCard,
  Check,
  CheckCircle,
  Video,
  Globe,
  ShieldCheck,
  Lock,
  RefreshCcw,
  ChevronRight,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { createBooking, createChildBookings, prepareBookingSlots } from '@/services/bookingService';
import { useBookingTracking, useFormTracking } from '@/hooks/useAnalytics';
import { BookingEmailManager } from '@/lib/bookingEmailManager';
import { useComponentErrorTracking } from '@/hooks/useErrorTracking';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { secureLog } from '@/lib/secureLogger';
import { reportOperationalError } from '@/lib/observability/sentry';
import analytics from '@/lib/analytics';
import { useBookingData } from '@/hooks/booking/useBookingData';
import { usePatientForm, formatPhoneNumber, validateEmail } from '@/hooks/booking/usePatientForm';
import { isFeatureEnabled } from '@/lib/paymentFeatureFlags';
import BookingStepper from '@/components/booking/BookingStepper';
import DoxologosLogo from '@/components/brand/DoxologosLogo';

// Lazy load heavy components for better performance
const ProfessionalStep = lazy(() => import('@/components/booking/ProfessionalStep'));
const DateTimeStep = lazy(() => import('@/components/booking/DateTimeStep'));
const PatientAccountStep = lazy(() => import('@/components/booking/PatientAccountStep'));
const PaymentSummaryStep = lazy(() => import('@/components/booking/PaymentSummaryStep'));

import { useBookedSlots } from '@/hooks/booking/useBookedSlots';
import { useSystemSettings } from '@/hooks/useSystemSettings';

const MIN_PASSWORD_LENGTH = 8;
const MIN_BOOKING_ADVANCE_HOURS = 4;
// Removido o generateGoogleMeetLink, pois gerava salas aleatórias inválidas. Passamos a usar o link pessoal do profissional.

// Skeleton Loader for lazy-loaded components
const StepLoader = () => (
  <div className="bg-white rounded-xl shadow-lg p-8">
    <div className="animate-pulse space-y-4">
      {/* Title skeleton */}
      <div className="h-8 bg-gray-200 rounded w-3/4 mx-auto" />
      <div className="h-4 bg-gray-200 rounded w-1/2 mx-auto" />

      {/* Content skeletons */}
      <div className="space-y-3 mt-8">
        <div className="h-24 bg-gray-200 rounded" />
        <div className="h-24 bg-gray-200 rounded" />
        <div className="h-24 bg-gray-200 rounded" />
      </div>

      {/* Button skeleton */}
      <div className="flex gap-4 mt-8">
        <div className="h-12 bg-gray-200 rounded flex-1" />
        <div className="h-12 bg-gray-200 rounded flex-1" />
      </div>
    </div>
  </div>
);

const MEETING_OPTIONS = [
  {
    id: 'google_meet',
    label: 'Sala Virtual Segura Doxologos',
    icon: Globe,
    description: 'Ambiente criptografado direto no seu navegador, sem precisar instalar aplicativos.',
    highlights: [
      'Acesso direto pela sua Área do Paciente',
      'Link e lembretes enviados automaticamente por e-mail',
      'Funciona no celular ou computador com total sigilo'
    ]
  }
];

const AgendamentoPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user: authUser, resetPassword } = useAuth();
  const { settings: systemSettings } = useSystemSettings();
  const minBookingAdvanceHours = Number(systemSettings?.booking_min_hours_notice ?? MIN_BOOKING_ADVANCE_HOURS);
  const [searchParams] = useSearchParams();
  const serviceParam = searchParams.get('service');
  const specialtyParam = searchParams.get('specialty');
  const professionalParam = searchParams.get('professional');
  const pacoteParam = searchParams.get('pacote');
  const requestedPackageCount = useMemo(() => {
    const parsed = Number.parseInt(pacoteParam || '', 10);
    return Number.isFinite(parsed) && parsed > 1 ? parsed : 0;
  }, [pacoteParam]);
  const assessmentParam = searchParams.get('assessment');
  const severityParam = searchParams.get('severity');
  const nameParam = searchParams.get('name');
  const emailParam = searchParams.get('email');
  const phoneParam = searchParams.get('phone');
  const [step, setStep] = useState(1);
  const [selectedProfessional, setSelectedProfessional] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [meetingPlatform, setMeetingPlatform] = useState('google_meet');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [supportsMeetingPlatform, setSupportsMeetingPlatform] = useState(false);

  // Manipuladores de Agendamento Múltiplo / Pacotes
  const handleToggleSlot = (slot) => {
    if (!slot?.date || !slot?.time) return;
    setSelectedSlots((prev) => {
      const exists = prev.some((s) => s.date === slot.date && s.time === slot.time);
      if (exists) {
        const next = prev.filter((s) => !(s.date === slot.date && s.time === slot.time));
        if (next.length === 0) {
          setSelectedTime('');
        } else {
          const last = next[next.length - 1];
          setSelectedDate(last.date);
          setSelectedTime(last.time);
        }
        return next;
      } else {
        setSelectedDate(slot.date);
        setSelectedTime(slot.time);
        return [...prev, slot];
      }
    });
  };

  const handleRemoveSlot = (index) => {
    setSelectedSlots((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) {
        setSelectedTime('');
      } else {
        const last = next[next.length - 1];
        setSelectedDate(last.date);
        setSelectedTime(last.time);
      }
      return next;
    });
  };

  const handleSelectSingleSlot = (slot) => {
    if (!slot?.date || !slot?.time) {
      setSelectedSlots([]);
      setSelectedTime('');
      return;
    }
    setSelectedDate(slot.date);
    setSelectedTime(slot.time);
    setSelectedSlots([slot]);
  };

  const handleClearSlots = () => {
    setSelectedSlots([]);
    setSelectedTime('');
  };


  // Engagement features state
  const [isFirstBooking, setIsFirstBooking] = useState(true);
  const [userName, setUserName] = useState('');

  const { bookedSlots, bookedSlotsByDate, isLoadingSlots } = useBookedSlots({
    professionalId: selectedProfessional,
    date: selectedDate,
    currentMonth,
    toast,
  });

  const {
    professionals = [],
    services = [],
    availability = {},
    blockedDates = [],
    testimonials = [],
  } = useBookingData({ toast });

  const {
    patientData,
    register,
    formState: patientFormState,
    emailError,
    passwordError,
    setPasswordError,
    isExistingPatient,
    setIsExistingPatient,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    toggleExistingPatient,
    handlePasswordResetRequest,
    trigger,
    setValue,
    getValues,
    // Novos estados de validação de email
    isCheckingEmail,
    emailExists,
    emailCheckError,
  } = usePatientForm({ authUser, resetPassword, toast });
  const formErrors = patientFormState?.errors || {};

  const whatsappSupportNumber = '5511917287583';
  const servicePriceRange = useMemo(() => {
    if (!services || services.length === 0) return null;
    const parsedPrices = services
      .map(service => Number(service.price))
      .filter(price => !Number.isNaN(price) && price > 0);
    if (parsedPrices.length === 0) return null;
    const min = Math.min(...parsedPrices);
    const max = Math.max(...parsedPrices);
    return { min, max };
  }, [services]);

  const selectedServiceDetails = useMemo(() => {
    if (!selectedService) return null;
    return services.find((service) => service.id === selectedService) || null;
  }, [selectedService, services]);

  const hasScheduleSelection = Boolean(
    selectedService &&
    selectedProfessional &&
    (selectedSlots.length > 0 || (selectedDate && selectedTime))
  );

  const whatsappSupportMessage = 'Olá! Estou no agendamento e tenho uma dúvida.';
  const whatsappSupportLink = `https://wa.me/${whatsappSupportNumber}?text=${encodeURIComponent(whatsappSupportMessage)}`;

  const handleServiceSelect = (serviceId) => {
    setSelectedService(serviceId);
    const currentProf = professionals.find((p) => p.id === selectedProfessional);
    const supportsService = Boolean(currentProf?.services_ids?.includes(serviceId));
    if (!supportsService) {
      setSelectedProfessional('');
    }
    setSelectedDate('');
    setSelectedTime('');
    setSelectedSlots([]);
  };

  const handleProfessionalSelect = (professionalId) => {
    setSelectedProfessional(professionalId);
    setSelectedDate('');
    setSelectedTime('');
  };

  const handleDateSelect = (dateString) => {
    setSelectedDate(dateString);
    setSelectedTime('');
  };


  useEffect(() => {
    let isMounted = true;

    const verifyMeetingPlatformColumn = async () => {
      try {
        const { data, error } = await supabase
          .from('bookings')
          .select('*')
          .limit(1);

        if (!isMounted) {
          return;
        }

        if (error) {
          setSupportsMeetingPlatform(false);
          console.warn('⚠️ [Agendamento] Falha ao consultar bookings para detectar meeting_platform:', error);
          return;
        }

        const firstRow = Array.isArray(data) ? data[0] : null;
        if (firstRow && Object.prototype.hasOwnProperty.call(firstRow, 'meeting_platform')) {
          setSupportsMeetingPlatform(true);
        } else if (firstRow) {
          setSupportsMeetingPlatform(false);
        } else {
          // Nenhum registro disponível; assumimos suporte apenas se o metadado vier na resposta
          setSupportsMeetingPlatform(false);
        }
      } catch (columnError) {
        if (isMounted) {
          setSupportsMeetingPlatform(false);
          console.warn('⚠️ [Agendamento] Falha ao verificar suporte a meeting_platform:', columnError);
        }
      }
    };

    verifyMeetingPlatformColumn();

    return () => {
      isMounted = false;
    };
  }, []);

  // Analytics and Error Tracking Hooks
  const { trackBookingStart, trackBookingStep, trackBookingCompleted, trackBookingAbandonment } = useBookingTracking();
  const { trackFormStart, trackFormSubmit, trackFormError } = useFormTracking('booking');
  const { trackComponentError, trackAsyncError } = useComponentErrorTracking('AgendamentoPage');

  // Disparar início do funil no carregamento da página com delay (400ms)
  // garantindo que o page_view (Etapa 2, disparado em ~120ms) seja registrado no GA4
  // estritamente ANTES do booking_start (Etapa 3) na sequência cronológica do funil
  const bookingStartTrackedRef = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!bookingStartTrackedRef.current) {
        bookingStartTrackedRef.current = true;
        try {
          trackBookingStart();
        } catch (err) {
          console.warn('Erro ao disparar trackBookingStart:', err);
        }
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [trackBookingStart]);

  // Rastreamento reativo de cada etapa do agendamento (Virtual Pageviews + Eventos Canônicos de Etapa)
  const lastTrackedStepRef = useRef(null);
  useEffect(() => {
    if (lastTrackedStepRef.current === step) return;
    lastTrackedStepRef.current = step;

    try {
      trackBookingStep(step, {
        step_name: step === 1 ? 'service_step' :
                   step === 2 ? 'professional_step' :
                   step === 3 ? 'datetime_step' :
                   step === 4 ? 'patient_data_step' : 'payment_summary',
        professionalId: selectedProfessional,
        serviceId: selectedService,
      });
    } catch (trackErr) {
      console.warn('Erro no rastreamento da etapa de agendamento:', trackErr);
    }
  }, [step, selectedProfessional, selectedService, trackBookingStep]);

  // Auto-seleção e avanço via Deep-Link Inteligente (Alavanca 1 CRO)
  const deepLinkProcessedRef = useRef({ service: false, professional: false });

  useEffect(() => {
    if (!services || services.length === 0) return;

    const queryTarget = serviceParam || specialtyParam;
    if (queryTarget && !deepLinkProcessedRef.current.service) {
      const targetLower = queryTarget.toLowerCase();
      let matchedService = services.find(
        (s) => String(s.id) === queryTarget || (s.name && s.name.toLowerCase().includes(targetLower))
      );

      // Fallback inteligente por contexto clínico (ex: ?service=Psicoterapia ou ?specialty=casal/enem)
      if (!matchedService) {
        const isCouplesOrFamily = targetLower.includes('casal') || targetLower.includes('famil');
        if (isCouplesOrFamily) {
          matchedService = services.find((s) => /casal|fam[ií]lia|conjugal/i.test(s.name || ''));
        }
        if (!matchedService) {
          matchedService =
            services.find((s) => /psicoterapia|individual|consulta|terapia|sess[aã]o/i.test(s.name || '')) ||
            services[0];
        }
      }

      if (matchedService) {
        setSelectedService(matchedService.id);
        deepLinkProcessedRef.current.service = true;
        setStep((prev) => (prev === 1 ? 2 : prev));
      }
    }
  }, [services, serviceParam, specialtyParam]);

  useEffect(() => {
    if (!professionals || professionals.length === 0) return;

    if (professionalParam && !deepLinkProcessedRef.current.professional) {
      const matchedProf = professionals.find(
        (p) => p.id === professionalParam || p.name.toLowerCase().includes(professionalParam.toLowerCase())
      );

      if (matchedProf) {
        setSelectedProfessional(matchedProf.id);
        deepLinkProcessedRef.current.professional = true;

        if (selectedService || serviceParam || specialtyParam) {
          setStep((prev) => (prev <= 2 ? 3 : prev));
        } else if (Array.isArray(matchedProf.services_ids) && matchedProf.services_ids.length === 1) {
          setSelectedService(matchedProf.services_ids[0]);
          deepLinkProcessedRef.current.service = true;
          setStep((prev) => (prev <= 2 ? 3 : prev));
        }
      }
    }
  }, [professionals, professionalParam, selectedService, serviceParam, specialtyParam]);

  // Preenchimento de dados do lead no formulário caso tenham vindo da autoavaliação
  const patientDataPrefilledRef = useRef(false);
  useEffect(() => {
    if (patientDataPrefilledRef.current) return;

    let prefilled = false;
    if (nameParam && !getValues('name')) {
      setValue('name', decodeURIComponent(nameParam), { shouldDirty: true });
      prefilled = true;
    }
    if (emailParam && !getValues('email')) {
      setValue('email', decodeURIComponent(emailParam), { shouldDirty: true, shouldValidate: true });
      prefilled = true;
    }
    if (phoneParam && !getValues('phone')) {
      const formatted = formatPhoneNumber(decodeURIComponent(phoneParam));
      setValue('phone', formatted, { shouldDirty: true });
      prefilled = true;
    }

    if (prefilled) {
      patientDataPrefilledRef.current = true;
    }
  }, [nameParam, emailParam, phoneParam, setValue, getValues]);

  // Rastreamento de chegada via teste psicológico
  useEffect(() => {
    if (assessmentParam) {
      analytics.trackEvent('booking_assessment_referral', {
        event_category: 'booking',
        assessment: assessmentParam,
        severity: severityParam || 'unknown',
        service_id: serviceParam || '',
      });
    }
  }, [assessmentParam, severityParam, serviceParam]);

  // Prefetch availability data for next step to improve performance
  useEffect(() => {
    const prefetchAvailability = async () => {
      if (step === 2 && selectedProfessional && !selectedDate) {
        try {
          // Prefetch availability data
          await supabase
            .from('availability')
            .select('*')
            .eq('professional_id', selectedProfessional);

          secureLog.success('Prefetched availability data');
        } catch (error) {
          // Silent fail - not critical
          secureLog.debug('Prefetch failed (non-critical)');
        }
      }
    };

    prefetchAvailability();
  }, [step, selectedProfessional, selectedDate]);

  // Check if user is first-time booker and get name
  useEffect(() => {
    const checkBookingHistory = async () => {
      if (authUser) {
        try {
          const { data } = await supabase
            .from('bookings')
            .select('id')
            .eq('user_id', authUser.id)
            .limit(1);

          setIsFirstBooking(!data || data.length === 0);
          setUserName(authUser.user_metadata?.full_name?.split(' ')[0] || '');
        } catch (error) {
          secureLog.warn('Error checking booking history:', error);
        }
      }
    };

    checkBookingHistory();
  }, [authUser]);

  const handleSupportWhatsappClick = () => {
    analytics.trackEvent('whatsapp_click', {
      event_category: 'booking',
      event_label: 'cta_duvidas_agendamento',
      step
    });
    if (typeof window !== 'undefined') {
      window.open(whatsappSupportLink, '_blank', 'noopener,noreferrer');
    }
  };

  const handleProceedToSummary = async () => {
    // Se o usuário não estiver autenticado, validar campos essenciais
    if (!authUser) {
      if (!patientData.email || patientData.email.trim() === '') {
        toast({
          variant: 'destructive',
          title: 'E-mail obrigatório',
          description: 'Por favor, informe seu e-mail para receber as instruções e confirmação da consulta.'
        });
        return;
      }

      if (emailError) {
        toast({
          variant: 'destructive',
          title: 'E-mail inválido',
          description: typeof emailError === 'string' ? emailError : 'Por favor, insira um endereço de e-mail válido.'
        });
        return;
      }

      if (!isExistingPatient) {
        if (!patientData.name || patientData.name.trim() === '') {
          toast({
            variant: 'destructive',
            title: 'Nome completo obrigatório',
            description: 'Por favor, preencha seu nome completo para identificação no atendimento.'
          });
          return;
        }

        if (!patientData.phone || patientData.phone.trim() === '') {
          toast({
            variant: 'destructive',
            title: 'Telefone/WhatsApp obrigatório',
            description: 'Por favor, informe seu número para receber lembretes e o link da sessão.'
          });
          return;
        }

        if (!patientData.password || patientData.password.length < MIN_PASSWORD_LENGTH) {
          setPasswordError(`A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
          toast({
            variant: 'destructive',
            title: 'Senha muito curta',
            description: `Crie uma senha com pelo menos ${MIN_PASSWORD_LENGTH} caracteres para acessar a área do paciente.`
          });
          return;
        }

        if (patientData.confirmPassword && patientData.password !== patientData.confirmPassword) {
          setPasswordError('As senhas precisam ser iguais.');
          toast({
            variant: 'destructive',
            title: 'Senhas não conferem',
            description: 'As senhas digitadas estão diferentes. Por favor, confira os caracteres ou use o botão de visualização.'
          });
          return;
        }
      }

      // Se for paciente existente, validar senha antes de prosseguir
      if (isExistingPatient) {
        if (!patientData.password || patientData.password.length < MIN_PASSWORD_LENGTH) {
          setPasswordError(`A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
          toast({
            variant: 'destructive',
            title: 'Senha muito curta',
            description: `Informe uma senha com pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
          });
          return;
        }

        // Tentar autenticar para validar a senha
        try {
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email: patientData.email,
            password: patientData.password
          });

          if (signInError) {
            console.error('Erro ao validar senha do paciente existente:', signInError);
            setPasswordError('Senha incorreta. Verifique sua senha ou utilize a opção de recuperação.');
            toast({
              variant: 'destructive',
              title: 'Senha incorreta',
              description: 'A senha informada não está correta. Tente novamente ou clique em "Esqueci minha senha".'
            });
            return;
          }

          // Senha validada com sucesso
          setPasswordError('');
          toast({
            title: 'Senha validada!',
            description: 'Suas credenciais foram confirmadas. Prosseguindo para o resumo.'
          });
        } catch (error) {
          console.error('Erro ao validar senha:', error);
          setPasswordError('Não conseguimos confirmar sua senha. Se preferir, use "Esqueci minha senha" para criar um novo acesso.');
          toast({
            variant: 'destructive',
            title: 'Verifique seus dados de acesso',
            description: 'Não foi possível confirmar suas credenciais. Você pode tentar novamente ou redefinir sua senha com segurança.'
          });
          return;
        }
      }
    }

    if (!hasScheduleSelection) {
      toast({
        variant: 'destructive',
        title: 'Horário não selecionado',
        description: 'Por favor, selecione um profissional, data e horário antes de avançar.'
      });
      return;
    }

    // Se chegou aqui, pode prosseguir
    // Registrar step 5: usuário chegou ao resumo de pagamento
    trackBookingStep(5, { step_name: 'payment_summary' });
    setStep(5);
  };

  const topTestimonials = useMemo(() => testimonials.slice(0, 3), [testimonials]);

  const paymentSecurityHighlights = useMemo(() => ([
    {
      icon: ShieldCheck,
      title: 'Pagamento processado pelo Mercado Pago',
      description: 'Utilizamos a mesma plataforma certificada por milhões de brasileiros para garantir transações seguras e rastreáveis.'
    },
    {
      icon: Lock,
      title: 'Dados protegidos conforme LGPD',
      description: 'Suas informações ficam armazenadas com criptografia e controles auditados para atender às exigências da Lei Geral de Proteção de Dados.'
    },
    {
      icon: RefreshCcw,
      title: 'Flexibilidade para reagendar com 24h de antecedência',
      description: 'Se precisar ajustar a consulta, basta acessar a Área do Paciente até 24 horas antes e escolher um novo horário disponível.'
    }
  ]), []);

  const canProceedToSummary = useMemo(() => {
    if (!hasScheduleSelection) {
      return false;
    }

    if (!authUser) {
      if (!patientData.email || emailError) {
        return false;
      }
      if (!isExistingPatient && (!patientData.name || !patientData.phone)) {
        return false;
      }
    }

    if (authUser) {
      return Boolean(meetingPlatform);
    }

    if (isExistingPatient) {
      return Boolean(
        patientData.password &&
        patientData.password.length >= MIN_PASSWORD_LENGTH &&
        meetingPlatform
      );
    }

    return (
      Boolean(patientData.password) &&
      Boolean(patientData.confirmPassword) &&
      patientData.password.length >= MIN_PASSWORD_LENGTH &&
      patientData.password === patientData.confirmPassword &&
      Boolean(meetingPlatform)
    );
  }, [
    authUser,
    emailError,
    hasScheduleSelection,
    isExistingPatient,
    meetingPlatform,
    patientData.confirmPassword,
    patientData.email,
    patientData.name,
    patientData.password,
    patientData.phone,
  ]);

  const canSubmitBooking = useMemo(() => {
    const termsOk = isFeatureEnabled('CRO_IMPLICIT_TERMS') || Boolean(patientData.acceptTerms);
    return canProceedToSummary && termsOk;
  }, [canProceedToSummary, patientData.acceptTerms]);

  const submitButtonTitle = useMemo(() => {
    if (!authUser) {
      if (emailError) return 'Digite um email válido';
      if (!patientData.email) return 'Preencha seu email';

      if (!isExistingPatient && (!patientData.name || !patientData.phone)) {
        return 'Preencha todos os campos obrigatórios';
      }
    }

    if (!isFeatureEnabled('CRO_IMPLICIT_TERMS') && !patientData.acceptTerms) {
      return 'Aceite os termos e condições';
    }

    if (!meetingPlatform) {
      return 'Selecione a plataforma da consulta';
    }

    if (authUser) {
      return '';
    }

    if (!patientData.password) {
      return isExistingPatient ? 'Informe sua senha de acesso' : 'Crie uma senha para acessar a área do paciente';
    }

    if (patientData.password.length < MIN_PASSWORD_LENGTH) {
      return `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`;
    }

    if (!isExistingPatient && !patientData.confirmPassword) {
      return 'Confirme sua senha';
    }

    if (!isExistingPatient && patientData.password !== patientData.confirmPassword) {
      return 'As senhas precisam ser iguais';
    }

    return '';
  }, [patientData.name, patientData.email, patientData.phone, patientData.password, patientData.confirmPassword, patientData.acceptTerms, emailError, authUser, isExistingPatient, meetingPlatform]);

  const formatPatientName = (name) => {
    if (!name) return 'Paciente atendido';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length === 0) return 'Paciente atendido';
    if (parts.length === 1) return parts[0];
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
  };

  const getRatingValue = (testimonial) => {
    const ratingNumber = Number(testimonial?.rating);
    if (!Number.isFinite(ratingNumber) || ratingNumber <= 0) return 5;
    return Math.min(5, Math.max(1, Math.round(ratingNumber)));
  };

  const getTestimonialComment = (testimonial) => {
    return (testimonial?.comment || testimonial?.feedback || 'Atendimento acolhedor, profissional e com resultados reais.');
  };

  const getProfessionalName = (testimonial) => {
    const professionalData = testimonial?.professionals;
    if (!professionalData) return null;
    if (Array.isArray(professionalData)) {
      return professionalData[0]?.name || null;
    }
    if (typeof professionalData === 'object') {
      return professionalData.name || null;
    }
    if (typeof professionalData === 'string') {
      return professionalData;
    }
    return null;
  };

  const getAvailableTimesForDate = useCallback((targetDate = selectedDate, targetBookedSlots = bookedSlots) => {
    if (!targetDate || !selectedProfessional || !availability[selectedProfessional]) return [];

    const date = new Date(targetDate + 'T00:00:00');
    const dayOfWeek = date.getUTCDay();
    const selectedMonth = date.getUTCMonth() + 1; // 1-12
    const selectedYear = date.getUTCFullYear();

    const dayMapping = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayKey = dayMapping[dayOfWeek];

    // Get availability for this day - could be object with {times, month, year} or array (for multi-month mode)
    const dayAvailability = availability[selectedProfessional]?.[dayKey];

    let times = [];

    if (!dayAvailability) {
      return [];
    }

    // Handle new structure: {times, month, year}
    if (dayAvailability.times && Array.isArray(dayAvailability.times)) {
      // Single month mode - check if month/year matches
      if (dayAvailability.month === selectedMonth && dayAvailability.year === selectedYear) {
        times = dayAvailability.times;
      }
    }
    // Handle multi-month mode: array of {times, month, year}
    else if (Array.isArray(dayAvailability)) {
      const matchingEntry = dayAvailability.find(
        entry => entry.month === selectedMonth && entry.year === selectedYear
      );
      if (matchingEntry && Array.isArray(matchingEntry.times)) {
        times = matchingEntry.times;
      } else if (dayAvailability.length > 0 && typeof dayAvailability[0] === 'string') {
        times = dayAvailability;
      }
    }

    if (times.length === 0) return [];

    // Aplicar bloqueios de data
    const professionalBlockedDates = blockedDates.filter(d => d.professional_id === selectedProfessional && d.blocked_date === targetDate);
    if (professionalBlockedDates.length > 0) {
      professionalBlockedDates.forEach(block => {
        if (!block.start_time || !block.end_time) { // Dia todo
          times = [];
        } else { // Intervalo
          times = times.filter(time => time < block.start_time || time >= block.end_time);
        }
      });
    }

    if (times.length === 0) return [];

    // Filtrar horários baseado na duração do serviço
    if (selectedService) {
      const service = services.find(s => s.id === selectedService);
      if (service && service.duration_minutes) {
        const serviceDurationMinutes = service.duration_minutes;

        // Função para converter horário "HH:MM" em minutos desde meia-noite
        const timeToMinutes = (timeStr) => {
          const [hours, minutes] = timeStr.split(':').map(Number);
          return hours * 60 + minutes;
        };

        const currentBooked = targetBookedSlots || [];

        // Filtrar horários que têm espaço suficiente para o serviço
        times = times.filter(time => {
          const startMinutes = timeToMinutes(time);
          const endMinutes = startMinutes + serviceDurationMinutes;

          // Verificar se há conflito com agendamentos existentes
          const hasConflict = currentBooked.some(bookedTime => {
            const bookedMinutes = timeToMinutes(bookedTime);
            return bookedMinutes >= startMinutes && bookedMinutes < endMinutes;
          });

          if (hasConflict) return false;

          const sortedTimes = [...times].sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
          const currentIndex = sortedTimes.indexOf(time);

          for (let i = currentIndex + 1; i < sortedTimes.length; i++) {
            const nextTime = sortedTimes[i];
            const nextMinutes = timeToMinutes(nextTime);
            if (nextMinutes >= endMinutes) break;
            if (currentBooked.includes(nextTime)) {
              return false;
            }
          }

          return true;
        });
      }
    }

    // Filtrar horários com antecedência mínima (prevenção visual no calendário)
    const minAdvanceTime = new Date();
    minAdvanceTime.setHours(minAdvanceTime.getHours() + minBookingAdvanceHours);

    times = times.filter((timeStr) => {
      const slotDateTime = new Date(`${targetDate}T${timeStr}:00`);
      return slotDateTime >= minAdvanceTime;
    });

    return times;
  }, [selectedDate, selectedProfessional, availability, blockedDates, selectedService, services, bookedSlots, minBookingAdvanceHours]);

  const availableTimes = useMemo(
    () => getAvailableTimesForDate(selectedDate, bookedSlots),
    [selectedDate, bookedSlots, getAvailableTimesForDate]
  );

  // Mapear vagas disponíveis para todos os dias do mês visível
  const availableSlotsCountByDate = useMemo(() => {
    if (!selectedProfessional || !currentMonth || !availability[selectedProfessional]) return {};

    const map = {};
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysCount = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let d = 1; d <= daysCount; d++) {
      const dateObj = new Date(year, month, d);
      if (dateObj < today) continue;
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayBookedSlots = bookedSlotsByDate?.[dateStr] || [];
      const times = getAvailableTimesForDate(dateStr, dayBookedSlots);
      if (times.length > 0) {
        map[dateStr] = times.length;
      }
    }
    return map;
  }, [selectedProfessional, currentMonth, availability, bookedSlotsByDate, getAvailableTimesForDate]);

  // Auto-selecionar a primeira data com horários livres no mês ao chegar no Step 3
  useEffect(() => {
    if (step === 3 && selectedProfessional) {
      const availableDates = Object.keys(availableSlotsCountByDate).sort();
      if (availableDates.length > 0) {
        // Se ainda não escolheu ou se a data atual não tem mais vagas livres
        if (!selectedDate || !availableSlotsCountByDate[selectedDate]) {
          setSelectedDate(availableDates[0]);
          setSelectedTime('');
        }
      }
    }
  }, [step, selectedProfessional, selectedDate, availableSlotsCountByDate]);

  // Funções do calendário
  const getDaysInMonth = (date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];

    // Adicionar dias vazios do mês anterior
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }

    // Adicionar dias do mês atual
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }

    return days;
  };

  const isDateDisabled = (date) => {
    if (!date) return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) return true;

    if (!selectedProfessional) return false;

    // Verificar se o dia inteiro está bloqueado para o profissional
    if (blockedDates.length > 0) {
      const dateStr = formatDateToString(date);
      const isFullDayBlocked = blockedDates.some(
        (b) =>
          b.professional_id === selectedProfessional &&
          b.blocked_date === dateStr &&
          !b.start_time &&
          !b.end_time
      );
      if (isFullDayBlocked) return true;
    }

    const dateStr = formatDateToString(date);
    // Desabilita dias que não possuem horários livres
    return !availableSlotsCountByDate[dateStr];
  };

  const formatDateToString = (date) => {
    if (!date) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const nextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));
  };

  const prevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  };

  const isPrevMonthDisabled = () => {
    const today = new Date();
    const currentYear = currentMonth.getFullYear();
    const currentMonthNum = currentMonth.getMonth();
    return currentYear < today.getFullYear() ||
      (currentYear === today.getFullYear() && currentMonthNum <= today.getMonth());
  };


  const handleBooking = async () => {
    secureLog.info('[handleBooking] INÍCIO - Iniciando processo de agendamento');
    secureLog.info('[handleBooking] Dados do formulário:', {
      selectedDate,
      selectedTime,
      selectedService,
      selectedProfessional,
      patientData: {
        ...patientData,
        password: patientData.password ? '***' : '',
        confirmPassword: patientData.confirmPassword ? '***' : ''
      },
      authUser: !!authUser,
      isExistingPatient
    });

    setIsSubmitting(true);
    setPasswordError('');

    // Validar aceitação dos termos (bypass quando CRO_IMPLICIT_TERMS estiver ativo)
    if (!isFeatureEnabled('CRO_IMPLICIT_TERMS') && !patientData.acceptTerms) {
      toast({
        variant: 'destructive',
        title: 'Aceite os termos',
        description: 'Você precisa aceitar os termos e condições para continuar.'
      });
      setIsSubmitting(false);
      return;
    }

    // Garante pareamento coerente entre data e horário (nunca mistura data de um dia com horário de outro)
    const hasExplicitSelection = Boolean(selectedDate && selectedTime);
    const matchingSelectedSlot = selectedDate
      ? selectedSlots.find((s) => s?.date === selectedDate && s?.time)
      : null;
    const primarySlot = matchingSelectedSlot || (selectedSlots.length > 0 ? selectedSlots[0] : null);
    const effectiveDate = hasExplicitSelection ? selectedDate : (primarySlot?.date || '');
    const effectiveTime = hasExplicitSelection ? selectedTime : (primarySlot?.time || '');

    if (!effectiveDate || !effectiveTime || !/^\d{1,2}:\d{2}(:\d{2})?$/.test(String(effectiveTime).trim())) {
      toast({
        variant: 'destructive',
        title: 'Escolha data e horário',
        description: 'Selecione pelo menos um dia e horário disponíveis para continuar.'
      });
      setIsSubmitting(false);
      return;
    }


    const selectedDateTime = new Date(`${effectiveDate}T${effectiveTime}:00`);
    if (Number.isNaN(selectedDateTime.getTime())) {
      toast({
        variant: 'destructive',
        title: 'Horário inválido',
        description: 'Não conseguimos interpretar a data escolhida. Tente novamente.'
      });
      setIsSubmitting(false);
      return;
    }

    const minimumAdvance = new Date();
    minimumAdvance.setHours(minimumAdvance.getHours() + minBookingAdvanceHours);
    if (selectedDateTime < minimumAdvance) {
      toast({
        variant: 'destructive',
        title: 'Antecedência mínima',
        description: `Consultas precisam ser agendadas com pelo menos ${minBookingAdvanceHours} horas de antecedência.`
      });
      setIsSubmitting(false);
      return;
    }

    try {
      if (!authUser) {
        if (!patientData.password || patientData.password.length < MIN_PASSWORD_LENGTH) {
          setPasswordError(`A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
          toast({
            variant: 'destructive',
            title: 'Senha muito curta',
            description: `Crie uma senha com pelo menos ${MIN_PASSWORD_LENGTH} caracteres para acessar a área do paciente.`
          });
          return;
        }

        if (!isExistingPatient && patientData.confirmPassword && patientData.password !== patientData.confirmPassword) {
          setPasswordError('As senhas precisam ser iguais.');
          toast({
            variant: 'destructive',
            title: 'Senhas não conferem',
            description: 'As senhas digitadas estão diferentes. Por favor, confira os caracteres ou use o botão de visualização.'
          });
          return;
        }
      }

      let userId;
      let dynamicAuthMetadata = {};

      const isTransientAuthNetworkError = (err) => {
        const msg = String(err?.message || err || '').toLowerCase();
        return (
          msg.includes('failed to fetch') ||
          msg.includes('load failed') ||
          msg.includes('networkerror') ||
          msg.includes('network request failed') ||
          msg.includes('fetch')
        );
      };

      const runAuthWithRetry = async (fn) => {
        try {
          return await fn();
        } catch (firstErr) {
          if (isTransientAuthNetworkError(firstErr)) {
            await new Promise((r) => setTimeout(r, 400));
            return await fn();
          }
          throw firstErr;
        }
      };

      secureLog.info('[handleBooking] Verificando autenticação...');

      if (authUser) {
        userId = authUser.id;
        secureLog.success('[handleBooking] Usuário autenticado:', userId);
      } else if (isExistingPatient) {
        secureLog.info('[handleBooking] Paciente existente - tentando login com senha informada...');
        let signInData, signInError;
        try {
          ({ data: signInData, error: signInError } = await runAuthWithRetry(() =>
            supabase.auth.signInWithPassword({
              email: String(patientData.email ?? '').trim(),
              password: patientData.password
            })
          ));
        } catch (authThrown) {
          reportOperationalError({
            service: 'AgendamentoPage',
            flow: 'handleBooking.signInWithPassword',
            severity: 'error',
            error: authThrown,
            context: { step: 5, isExistingPatient: true },
          });
          toast({
            variant: 'destructive',
            title: 'Instabilidade na conexão ao entrar',
            description: 'Não conseguimos conectar para validar seu acesso neste navegador. Tente novamente ou abra o link no Safari/Chrome.'
          });
          return;
        }

        if (signInError) {
          console.error('Erro ao autenticar paciente existente:', signInError);
          setPasswordError('Não foi possível validar sua senha. Você pode recuperar o acesso com o link abaixo.');
          toast({
            variant: 'destructive',
            title: 'Senha incorreta',
            description: 'Confirme sua senha ou utilize a opção de recuperação para continuar.'
          });
          return;
        }

        userId = signInData.user?.id;
        dynamicAuthMetadata = signInData.user?.user_metadata || {};
        setIsExistingPatient(true);
        toast({
          title: 'Login confirmado!',
          description: 'Reconhecemos seu cadastro e vamos prosseguir com o agendamento.'
        });
      } else {
        secureLog.info('[handleBooking] Usuário não autenticado - criando conta com senha informada...');
        const cleanSignupEmail = String(patientData.email ?? '').trim();
        const cleanSignupName = String(patientData.name ?? '').trim();
        const cleanSignupPhone = String(patientData.phone ?? '').trim();
        let signUpData, signUpError;
        try {
          ({ data: signUpData, error: signUpError } = await runAuthWithRetry(() =>
            supabase.auth.signUp({
              email: cleanSignupEmail,
              password: patientData.password,
              options: {
                data: {
                  full_name: cleanSignupName,
                  phone: cleanSignupPhone,
                  role: 'user'
                },
                emailRedirectTo: `${window.location.origin}/area-do-paciente`
              }
            })
          ));
        } catch (signUpThrown) {
          reportOperationalError({
            service: 'AgendamentoPage',
            flow: 'handleBooking.signUp',
            severity: 'error',
            error: signUpThrown,
            context: { step: 5, isExistingPatient: false },
          });
          toast({
            variant: 'destructive',
            title: 'Instabilidade na conexão ao criar seu acesso',
            description: 'Houve uma oscilação na rede ou bloqueio do navegador integrado. Tente novamente ou abra o site no Safari/Chrome.'
          });
          return;
        }

        if (signUpError) {
          if (signUpError.message?.includes('already registered') || signUpError.message?.includes('already exists')) {
            secureLog.warn('[handleBooking] Email já cadastrado - tentando login automático...');
            let signInData, signInError;
            try {
              ({ data: signInData, error: signInError } = await runAuthWithRetry(() =>
                supabase.auth.signInWithPassword({
                  email: cleanSignupEmail,
                  password: patientData.password
                })
              ));
            } catch (autoLoginThrown) {
              reportOperationalError({
                service: 'AgendamentoPage',
                flow: 'handleBooking.existingAutoLogin',
                severity: 'error',
                error: autoLoginThrown,
                context: { step: 5 },
              });
              toast({
                variant: 'destructive',
                title: 'Instabilidade na conexão ao entrar',
                description: 'Este e-mail já tem cadastro, mas houve oscilação na conexão. Tente novamente ou clique em "Já sou paciente".'
              });
              return;
            }

            if (signInError) {
              console.error('Erro ao autenticar paciente já cadastrado:', signInError);
              setIsExistingPatient(true);
              setPasswordError('Este email já possui cadastro. Faça login informando sua senha ou recupere o acesso.');
              toast({
                variant: 'destructive',
                title: 'Email já cadastrado',
                description: 'Se não lembrar a senha, clique em "Esqueci minha senha" para receber um novo acesso.'
              });
              return;
            }

            userId = signInData.user?.id;
            dynamicAuthMetadata = signInData.user?.user_metadata || {};
            toast({
              title: 'Bem-vindo de volta!',
              description: 'Localizamos seu cadastro e fizemos login para continuar.'
            });
          } else {
            console.error('Erro ao criar usuário:', signUpError);
            toast({
              variant: 'destructive',
              title: 'Não foi possível criar seu acesso',
              description: 'Use outro email ou tente novamente em alguns minutos.'
            });
            return;
          }
        } else {
          userId = signUpData.user?.id || signUpData.session?.user?.id;
          dynamicAuthMetadata = signUpData.user?.user_metadata || signUpData.session?.user?.user_metadata || {};
          toast({
            title: 'Cadastro criado!',
            description: 'Enviamos um email para confirmar seu acesso à Área do Paciente.'
          });

          try {
            if (!signUpData.session) {
              secureLog.info('[handleBooking] Criando sessão pós-cadastro para garantir acesso imediato...');
              const { data: autoSignInData, error: autoSignInError } = await supabase.auth.signInWithPassword({
                email: cleanSignupEmail,
                password: patientData.password
              });

              if (autoSignInError) {
                console.warn('⚠️ [handleBooking] Não foi possível criar sessão automática após cadastro:', autoSignInError.message);
              } else {
                const sessionUserId = autoSignInData.session?.user?.id || autoSignInData.user?.id;
                if (sessionUserId) {
                  userId = sessionUserId;
                  dynamicAuthMetadata = autoSignInData.session?.user?.user_metadata || autoSignInData.user?.user_metadata || dynamicAuthMetadata;
                  secureLog.success('[handleBooking] Sessão autenticada após cadastro:', sessionUserId);
                }
              }
            }
          } catch (autoSignInException) {
            console.warn('⚠️ [handleBooking] Tentativa de sessão automática falhou:', autoSignInException);
          }
        }
      }

      if (!userId) {
        secureLog.info('[handleBooking] userId não disponível imediatamente - tentando recuperar via RPC...');
        try {
          const { data: rpcUserId } = await supabase.rpc('get_user_id_by_email', { user_email: patientData.email });
          if (rpcUserId) {
            userId = rpcUserId;
            secureLog.success('user_id recuperado via RPC:', userId);
          }
        } catch (rpcError) {
          console.warn('Não foi possível recuperar user_id via RPC:', rpcError);
        }
      }

      if (!userId) {
        console.error('❌ [handleBooking] user_id não disponível para associar ao agendamento.');
        toast({
          variant: 'destructive',
          title: 'Sessão não identificada',
          description: 'Não foi possível autenticar sua conta. Por favor, confirme seus dados ou faça login para prosseguir.'
        });
        setIsSubmitting(false);
        return;
      }

      secureLog.info('[handleBooking] Buscando detalhes do serviço...');

      // 3. Get service details to capture current price
      const serviceDetails = services.find(s => s.id === selectedService);
      const professionalDetails = professionals.find(p => p.id === selectedProfessional);
      const valorConsulta = parseFloat(serviceDetails?.price || 0);
      const valorRepasseProfissionalRaw = parseFloat(
        serviceDetails?.professional_payout ?? serviceDetails?.price ?? 0
      );
      const valorRepasseProfissional = Number.isFinite(valorRepasseProfissionalRaw)
        ? valorRepasseProfissionalRaw
        : valorConsulta;

      secureLog.info('[handleBooking] Serviço encontrado:', {
        serviceName: serviceDetails?.name,
        price: valorConsulta,
        professionalPayout: valorRepasseProfissional,
        platformFee: Math.max(valorConsulta - valorRepasseProfissional, 0)
      });

      secureLog.info('[handleBooking] Preparando dados do agendamento...');

      const authMetadata = (authUser?.user_metadata && Object.keys(authUser.user_metadata).length > 0)
        ? authUser.user_metadata
        : (dynamicAuthMetadata || {});
      const normalizedPatientEmail = String(patientData.email ?? authUser?.email ?? authMetadata.email ?? '').trim();
      const normalizedPatientName = String(patientData.name ?? authMetadata.full_name ?? authMetadata.name ?? '').trim();
      const safePatientName = normalizedPatientName || (authUser?.email ? String(authUser.email).split('@')[0] : 'Paciente Doxologos');
      const rawPatientPhone = String(patientData.phone ?? authMetadata.phone ?? authMetadata.phone_number ?? '').trim();
      const safePatientPhone = rawPatientPhone ? formatPhoneNumber(rawPatientPhone) : '';
      const safePatientCpf = String(patientData.cpf ?? authMetadata.cpf ?? '').trim();


      if (!normalizedPatientEmail || !validateEmail(normalizedPatientEmail)) {
        console.error('❌ [handleBooking] Email do paciente ausente ou inválido. Abortando fluxo para evitar erros no envio de email.');
        toast({
          variant: 'destructive',
          title: 'Email obrigatório para o agendamento',
          description: 'Não identificamos um email válido para enviar a confirmação. Faça login novamente ou informe o email na etapa anterior.'
        });
        setIsSubmitting(false);
        return;
      }

      // 4. Preparar dados do agendamento (incluindo atribuição multicanal persistida)
      const attribution = analytics.getAttributionParams() || {};
      const bookingData = {
        professional_id: selectedProfessional,
        service_id: selectedService,
        booking_date: effectiveDate,
        booking_time: effectiveTime,
        status: 'pending_payment',
        patient_name: safePatientName,
        patient_email: normalizedPatientEmail,
        patient_phone: safePatientPhone,
        valor_consulta: valorConsulta,
        valor_repasse_profissional: valorRepasseProfissional,
        business_model: attribution.utm_source === 'book_qrcode' ? 'livro' : 'b2c',
        ...(attribution.utm_source ? { utm_source: attribution.utm_source } : {}),
        ...(attribution.utm_medium ? { utm_medium: attribution.utm_medium } : {}),
        ...(attribution.utm_campaign ? { utm_campaign: attribution.utm_campaign } : {}),
        ...(attribution.utm_content ? { utm_content: attribution.utm_content } : {}),
        ...(attribution.utm_term ? { utm_term: attribution.utm_term } : {}),
        ...(attribution.fbclid ? { fbclid: attribution.fbclid } : {}),
        ...(attribution.gclid ? { gclid: attribution.gclid } : {}),
        ...(attribution.landing_page ? { landing_page: attribution.landing_page } : {})
      };

      if (supportsMeetingPlatform) {
        bookingData.meeting_platform = meetingPlatform;
      }

      if (meetingPlatform === 'google_meet') {
        const personalLink = professionalDetails?.personal_meet_link || null;
        bookingData.meeting_link = personalLink;
        bookingData.meeting_password = null;
        bookingData.meeting_id = null;
        bookingData.meeting_start_url = personalLink;
        secureLog.info('Link Google Meet do profissional utilizado:', personalLink || 'Nenhum link cadastrado');
      }

      // Adicionar user_id (obrigatório na tabela bookings)
      bookingData.user_id = userId;

      secureLog.info('[handleBooking] bookingData preparado:', {
        ...bookingData,
        user_id: bookingData.user_id ? '***' : null
      });
      // 4.5. O link do Google Meet é informado manualmente pelo profissional no painel
      //      e salvo em bookingData.meeting_link antes da inserção.

      // 5. Criar o agendamento
      secureLog.info('Dados do agendamento antes de inserir no banco:', {
        ...bookingData,
        has_meeting_link: !!bookingData.meeting_link,
        has_meeting_password: !!bookingData.meeting_password,
        has_meeting_id: !!bookingData.meeting_id,
        has_meeting_start_url: !!bookingData.meeting_start_url
      });

      // 4.9. Verificar disponibilidade real e cancelar eventuais pendências antigas do mesmo paciente no(s) horário(s)
      const slotsToReserve = selectedSlots.length > 1
        ? selectedSlots
        : [{ date: effectiveDate, time: effectiveTime }];

      try {
        await prepareBookingSlots({
          professionalId: selectedProfessional,
          slots: slotsToReserve,
          userId,
          patientEmail: normalizedPatientEmail,
        });
      } catch (slotError) {
        if (slotError?.code === 'SLOT_CONFLICT') {
          toast({
            variant: 'destructive',
            title: 'Horário indisponível',
            description: slotError.message,
          });
          setStep(3);
          return;
        }
        throw slotError;
      }

      // 5. Se houver mais de 1 slot no carrinho, criar registro em public.packages e agendamentos filhos
      if (selectedSlots.length > 1) {
        const uniqueSlots = [];
        const seenSlotKeys = new Set();
        for (const slot of selectedSlots) {
          if (!slot?.date || !slot?.time) continue;
          const slotKey = `${slot.date}|${slot.time}`;
          if (!seenSlotKeys.has(slotKey)) {
            seenSlotKeys.add(slotKey);
            uniqueSlots.push(slot);
          }
        }

        secureLog.info('Criando pacote para', uniqueSlots.length, 'sessões...');
        const servicePrice = parseFloat(serviceDetails?.price || 150);
        const totalSessions = uniqueSlots.length;
        const grossAmount = servicePrice * totalSessions;
        const repasseTotal = (servicePrice * 0.60) * totalSessions;
        const platformFeeTotal = (servicePrice * 0.40) * totalSessions;

        const { data: pkgRecord, error: pkgError } = await supabase.from('packages').insert([{
          patient_name: safePatientName,
          patient_email: normalizedPatientEmail,
          patient_phone: safePatientPhone,
          patient_cpf: safePatientCpf,
          professional_id: selectedProfessional,
          total_sessions: totalSessions,
          gross_amount: grossAmount,
          professional_repasse_total: repasseTotal,
          platform_fee_total: platformFeeTotal,
          status: 'pending'
        }]).select().single();

        if (pkgError) {
          console.error('❌ Erro ao criar pacote:', pkgError);
          toast({
            variant: 'destructive',
            title: 'Não foi possível criar seu pacote',
            description: 'Tente novamente em instantes ou entre em contato com nossa equipe.'
          });
          return;
        } else if (pkgRecord) {
          secureLog.success('Pacote criado com sucesso:', pkgRecord.id);

          // Criar agendamentos filhos vinculados ao package_id
          const childBookings = uniqueSlots.map(slot => ({
            ...bookingData,
            booking_date: slot.date,
            booking_time: slot.time,
            package_id: pkgRecord.id
          }));

          try {
            await createChildBookings(childBookings);
          } catch (childErr) {
            console.error('❌ Erro ao criar sessões do pacote:', childErr);
            reportOperationalError({
              service: 'AgendamentoPage',
              flow: 'handleBooking.createChildBookings',
              severity: 'critical',
              error: childErr,
              context: { packageId: pkgRecord.id, professionalId: selectedProfessional, serviceId: selectedService },
              userId,
            });
            toast({
              variant: 'destructive',
              title: 'Não foi possível reservar os horários do pacote',
              description: 'Ocorreu uma oscilação ao gravar as sessões. Tente novamente ou fale com nossa equipe no WhatsApp.'
            });
            return;
          }

          // Registrar etapa de funil: booking criado para pacote
          try {
            analytics.trackEvent('booking_created', {
              event_category: 'Booking Flow',
              booking_id: pkgRecord.id,
              package_id: pkgRecord.id,
              professional_id: selectedProfessional,
              service_id: selectedService,
              session_count: totalSessions,
              value: grossAmount
            });
            analytics.trackFunnelStep('booking', 4, {
              step_name: 'booking_created',
              booking_id: pkgRecord.id,
              value: grossAmount
            });
          } catch (trackingError) {
            console.warn('⚠️ [handleBooking] Erro no tracking de pacote (não crítico):', trackingError);
          }

          setIsSubmitting(false);
          navigate(`/checkout?package_id=${pkgRecord.id}`, {
            state: {
              packageId: pkgRecord.id,
              totalAmount: grossAmount,
              professionalName: professionalDetails?.name,
              serviceName: serviceDetails?.name,
              sessionCount: totalSessions,
              patientName: safePatientName,
              patientEmail: normalizedPatientEmail
            }
          });
          return;
        }
      }

      let insertPayload = { ...bookingData };
      let bookingInsertData = null;
      let bookingError = null;


      try {
        bookingInsertData = await createBooking(insertPayload);
      } catch (err) {
        bookingError = err;
      }

      secureLog.info('Resultado do insert:', {
        success: !bookingError,
        data: bookingInsertData,
        error: bookingError,
        meeting_link_saved: bookingInsertData?.meeting_link,
        meeting_password_saved: bookingInsertData?.meeting_password
      });

      if (bookingError) {
        console.error('Erro ao criar agendamento:', bookingError);
        toast({
          variant: 'destructive',
          title: 'Não foi possível reservar este horário agora',
          description: 'Pode ter ocorrido uma oscilação momentânea. Seus dados estão preservados; tente novamente ou fale com nossa equipe de apoio.'
        });
        return;
      }

      const bookingId = bookingInsertData?.id;

      // Vincular eventual lead de autoavaliação (assessment_leads.converted_to_booking_id) via RPC segura
      if (bookingId && (assessmentParam || normalizedPatientEmail)) {
        try {
          Promise.resolve(
            supabase.rpc('link_assessment_lead_booking', {
              p_assessment_id: assessmentParam || null,
              p_patient_email: normalizedPatientEmail,
              p_booking_id: bookingId
            })
          )
            .then(({ error: rpcErr }) => {
              if (rpcErr) {
                secureLog.warn('link_assessment_lead_booking RPC não aplicada/ignorada:', rpcErr.message);
              }
            })
            .catch(() => {});
        } catch {
          // ignore non-critical lead linking errors
        }
      }

      // 5.5. Enviar email de confirmação do agendamento
      try {
        secureLog.info('Preparando envio de email de confirmação...');
        const emailManager = new BookingEmailManager();

        const bookingDetails = {
          id: bookingId,
          patient_name: safePatientName,
          patient_email: normalizedPatientEmail,
          patient_phone: safePatientPhone,
          service_name: serviceDetails?.name || 'Consulta',
          professional_name: professionalDetails?.name || 'Profissional',
          appointment_date: effectiveDate,
          appointment_time: effectiveTime,
          status: 'pending',
          meeting_link: bookingInsertData?.meeting_link,
          meeting_password: bookingInsertData?.meeting_password,
          meeting_platform: 'google_meet'
        };

        secureLog.info('Enviando email para o paciente (endereço redactado por LGPD)');
        await emailManager.sendBookingConfirmation(bookingDetails);

        // Nota: a confirmação para o profissional é disparada após pagamento aprovado pelo
        // post-payment-orchestrator (ou confirmação manual no painel), evitando duplicidade e
        // avisos prematuros antes do pagamento. Apenas encaixes para hoje disparam alerta imediato.
        const todayStr = new Date().toLocaleDateString('en-CA');
        if (effectiveDate === todayStr) {
          secureLog.info('Enviando notificação URGENTE para profissional e backoffice...');
          await emailManager.sendUrgentProfessionalNotification({
            ...bookingDetails,
            professional_id: selectedProfessional,
            user_id: professionalDetails?.user_id,
            professional_email: professionalDetails?.email
          });
        }

        secureLog.success('Email de confirmação e alertas enviados com sucesso!');
      } catch (emailError) {
        // Não bloquear o fluxo se o email falhar
        console.error('⚠️ Erro ao enviar email (não crítico):', emailError);
      }

      // 6. Redirecionar para checkout
      secureLog.success('[handleBooking] Agendamento criado com sucesso! Redirecionando para checkout...');

      // Registrar etapa de funil: booking criado (aguardando pagamento no checkout)
      try {
        analytics.trackEvent('booking_created', {
          event_category: 'Booking Flow',
          booking_id: bookingId,
          professional_id: selectedProfessional,
          service_id: selectedService,
          ...(specialtyParam ? { specialty: specialtyParam } : {}),
          ...(assessmentParam ? { assessment_id: assessmentParam } : {}),
          value: valorConsulta
        });
        analytics.trackFunnelStep('booking', 4, {
          step_name: 'booking_created',
          booking_id: bookingId,
          value: valorConsulta
        });
      } catch (trackingError) {
        // Não bloquear o fluxo se o tracking falhar
        console.warn('⚠️ [handleBooking] Erro no tracking (não crítico):', trackingError);
      }

      // Redirecionar para página de checkout
      navigate(`/checkout?booking_id=${bookingId}`);

    } catch (error) {
      console.error('Erro geral no processo de agendamento:', error);
      const rawErrMsg = String(error?.message || error || '').toLowerCase();
      const isNetworkOrWebView =
        rawErrMsg.includes('failed to fetch') ||
        rawErrMsg.includes('load failed') ||
        rawErrMsg.includes('networkerror') ||
        rawErrMsg.includes('network request failed');

      try {
        trackAsyncError(error instanceof Error ? error : new Error(String(error)), 'handleBooking');
      } catch {
        // ignore
      }
      reportOperationalError({
        service: 'AgendamentoPage',
        flow: 'handleBooking',
        severity: 'critical',
        error,
        context: {
          step,
          professionalId: selectedProfessional || null,
          serviceId: selectedService || null,
          bookingDate: effectiveDate || null,
          bookingTime: effectiveTime || null,
          slotsCount: selectedSlots?.length || 0,
          isAuthenticated: Boolean(authUser),
          isExistingPatient: Boolean(isExistingPatient),
          isNetworkOrWebView,
        },
        userId: authUser?.id || null,
      });

      toast({
        variant: 'destructive',
        title: isNetworkOrWebView ? 'Instabilidade na conexão' : 'Erro inesperado no agendamento',
        description: isNetworkOrWebView
          ? 'Não conseguimos completar a conexão neste navegador. Tente novamente ou abra o site no Safari/Chrome.'
          : 'Nossa equipe foi notificada. Atualize a página e tente novamente ou entre em contato para concluir o atendimento.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <ProfessionalStep
            services={services}
            professionals={professionals}
            servicePriceRange={servicePriceRange}
            selectedService={selectedService}
            selectedProfessional={selectedProfessional}
            onSelectService={handleServiceSelect}
            onSelectProfessional={handleProfessionalSelect}
            onNext={() => {
              if (!bookingStartTrackedRef.current) {
                bookingStartTrackedRef.current = true;
                try { trackBookingStart(); } catch (e) { /* ignore */ }
              }
              const preselectedProf = professionals.find((p) => p.id === selectedProfessional);
              const canJumpToSchedule = Boolean(
                selectedProfessional && preselectedProf?.services_ids?.includes(selectedService)
              );
              if (canJumpToSchedule) {
                trackBookingStep(3, { step_name: 'datetime_step', professionalId: selectedProfessional, serviceId: selectedService });
                setStep(3);
              } else {
                trackBookingStep(2, { step_name: 'professional_selected', professionalId: selectedProfessional, serviceId: selectedService });
                setStep(2);
              }
            }}
            availability={availability}
            minBookingAdvanceHours={minBookingAdvanceHours}
            displayMode="service-only"
          />
        );
      case 2:
        return (
          <ProfessionalStep
            services={services}
            professionals={professionals}
            servicePriceRange={servicePriceRange}
            selectedService={selectedService}
            selectedProfessional={selectedProfessional}
            onSelectService={handleServiceSelect}
            onSelectProfessional={handleProfessionalSelect}
            onBack={() => setStep(1)}
            onNext={() => { trackBookingStep(3, { step_name: 'datetime_step', professionalId: selectedProfessional, serviceId: selectedService }); setStep(3); }}
            availability={availability}
            minBookingAdvanceHours={minBookingAdvanceHours}
            initialSpecialty={specialtyParam}
            displayMode="professional-only"
          />
        );
      case 3:
        return (
          <DateTimeStep
            professionals={professionals}
            selectedProfessional={selectedProfessional}
            selectedServiceDetails={selectedServiceDetails}
            selectedDate={selectedDate}
            selectedTime={selectedTime}
            onSelectDate={handleDateSelect}
            onSelectTime={setSelectedTime}
            selectedSlots={selectedSlots}
            onToggleSlot={handleToggleSlot}
            onSelectSingleSlot={handleSelectSingleSlot}
            onRemoveSlot={handleRemoveSlot}
            onClearSlots={handleClearSlots}
            requestedPackageCount={requestedPackageCount}
            currentMonth={currentMonth}
            onPrevMonth={prevMonth}
            onNextMonth={nextMonth}
            isPrevMonthDisabled={isPrevMonthDisabled}
            isDateDisabled={isDateDisabled}
            getDaysInMonth={getDaysInMonth}
            formatDateToString={formatDateToString}
            availableTimes={availableTimes}
            availableSlotsCountByDate={availableSlotsCountByDate}
            bookedSlots={bookedSlots}
            isLoadingTimes={isLoadingSlots}
            topTestimonials={topTestimonials}
            onBack={() => setStep(2)}
            onNext={() => {
              if (!hasScheduleSelection) {
                toast({
                  variant: 'destructive',
                  title: 'Horário não selecionado',
                  description: 'Por favor, selecione uma data e horário antes de avançar.'
                });
                return;
              }
              trackBookingStep(4, { step_name: 'patient_data_step', professionalId: selectedProfessional, serviceId: selectedService });
              setStep(4);
            }}
          />
        );

      case 4:
        return (
          <>
            <PatientAccountStep
              authUser={authUser}
              patientData={patientData}
              register={register}
              errors={formErrors}
              emailError={emailError}
              passwordError={passwordError}
              isExistingPatient={isExistingPatient}
              minPasswordLength={MIN_PASSWORD_LENGTH}
              showPassword={showPassword}
              showConfirmPassword={showConfirmPassword}
              meetingPlatform={meetingPlatform}
              meetingOptions={MEETING_OPTIONS}
              onToggleExistingPatient={toggleExistingPatient}
              onToggleShowPassword={() => setShowPassword((prev) => !prev)}
              onToggleShowConfirmPassword={() => setShowConfirmPassword((prev) => !prev)}
              onPasswordResetRequest={handlePasswordResetRequest}
              onSelectMeetingPlatform={setMeetingPlatform}
              // Novos props de validação de email
              isCheckingEmail={isCheckingEmail}
              emailExists={emailExists}
              emailCheckError={emailCheckError}
            />
            {/* Botões Desktop */}
            <div className="hidden sm:flex flex-row gap-4 mt-6">
              <Button
                onClick={() => setStep(3)}
                variant="outline"
                aria-label="Voltar para a escolha de data e horário"
                className="min-h-[44px] px-6 text-gray-700 hover:text-gray-900"
              >
                Voltar
              </Button>
              <Button
                onClick={handleProceedToSummary}
                aria-label="Continuar para a revisão do agendamento e pagamento"
                className="bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] active:scale-95 min-h-[44px] px-8 font-semibold shadow-md"
              >
                Continuar para Pagamento
              </Button>
            </div>

            {/* Sticky Mobile CTA para Etapa 4 - Acima da dobra mobile */}
            <div className="fixed bottom-0 left-0 right-0 p-3 bg-[#f8f6f0]/95 backdrop-blur-md border-t border-[#e4ded5] shadow-2xl z-40 sm:hidden">
              <div className="container max-w-4xl mx-auto flex items-center gap-3">
                <Button
                  onClick={() => setStep(3)}
                  variant="outline"
                  aria-label="Voltar para a escolha de data e horário"
                  className="min-h-[44px] px-4 text-gray-700"
                >
                  Voltar
                </Button>
                <Button
                  onClick={handleProceedToSummary}
                  aria-label="Continuar para o resumo do agendamento"
                  className="flex-1 bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] min-h-[48px] font-bold shadow-lg shadow-[#1b3c37]/20 transition-all text-base"
                >
                  Continuar para Pagamento
                </Button>
              </div>
            </div>
          </>
        );
      case 5:
        return (
          <PaymentSummaryStep
            professionals={professionals}
            selectedProfessional={selectedProfessional}
            serviceDetails={selectedServiceDetails}
            selectedDate={selectedDate}
            selectedTime={selectedTime}
            selectedSlots={selectedSlots}
            meetingPlatform={meetingPlatform}
            paymentSecurityHighlights={paymentSecurityHighlights}
            acceptTermsField={register('acceptTerms')}
            acceptTermsError={formErrors.acceptTerms?.message}
            onBack={() => setStep(4)}
            onSubmit={handleBooking}
            onSupport={handleSupportWhatsappClick}
            isSubmitting={isSubmitting}
            canSubmit={canSubmitBooking}
            submitButtonTitle={submitButtonTitle}
          />
        );
      case 6:
        return (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl border border-[#e4ded5] shadow-xs p-8 sm:p-12 text-center">
            <div className="w-20 h-20 bg-[#1b3c37] rounded-full flex items-center justify-center mx-auto mb-6 shadow-md ring-4 ring-[#edf0ed]">
              <Check className="w-10 h-10 text-[#c9baa3]" />
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold mb-3 text-[#1b3c37]">Agendamento Confirmado!</h2>
            <p className="text-lg sm:text-xl text-[#262624]/80 mb-8">Seu agendamento foi registrado com sucesso</p>

            <div className="bg-[#edf0ed] p-6 rounded-2xl border border-[#9bab9b]/40 mb-8">
              <div className="grid md:grid-cols-3 gap-4 text-sm text-[#1b3c37]">
                <div className="flex items-center gap-2 justify-center">
                  <Calendar className="w-5 h-5 text-[#2d8659]" />
                  <span className="font-medium">Agendamento salvo</span>
                </div>
                <div className="flex items-center gap-2 justify-center">
                  <CreditCard className="w-5 h-5 text-[#2d8659]" />
                  <span className="font-medium">Pagamento processando</span>
                </div>
                <div className="flex items-center gap-2 justify-center">
                  <CheckCircle className="w-5 h-5 text-[#1b3c37]" />
                  <span className="font-medium">Email será enviado</span>
                </div>
              </div>
            </div>

            <div className="bg-[#f4efe6] border border-[#c9baa3] rounded-2xl p-6 mb-8">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 bg-[#1b3c37] rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                  <div className="w-2 h-2 bg-[#c9baa3] rounded-full"></div>
                </div>
                <div className="text-left">
                  <h4 className="font-semibold text-[#1b3c37] mb-2">Próximos passos:</h4>
                  <ul className="text-sm text-[#262624]/85 space-y-1">
                    <li>• Você será redirecionado para o pagamento</li>
                    <li>• Após confirmação, receberá email com detalhes</li>
                    <li>• Link da consulta fica disponível na Área do Paciente</li>
                    <li>• Lembre-se: a sessão começa pontualmente no horário marcado</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
              <Button onClick={() => navigate('/')} variant="outline" className="border-[#1b3c37]/40 text-[#1b3c37] hover:bg-[#f8f6f0] min-h-[44px]">
                <ArrowLeft className="w-4 h-4 mr-2" />Voltar ao Início
              </Button>
              <Button onClick={() => navigate('/area-do-paciente')} className="bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] min-h-[44px]">
                Acessar Área do Paciente
              </Button>
            </div>
          </motion.div>
        );
      default:
        return null;
    }
  };

  const progressSteps = [
    { id: 1, label: 'Serviço' },
    { id: 2, label: 'Profissional' },
    { id: 3, label: 'Data/Hora' },
    { id: 4, label: 'Dados do Paciente' },
    { id: 5, label: 'Pagamento' },
  ];

  const selectionLabels = useMemo(() => {
    const serviceList = Array.isArray(services) ? services : [];
    const professionalList = Array.isArray(professionals) ? professionals : [];
    const serviceLabel = selectedService ? serviceList.find((service) => service.id === selectedService)?.name : null;
    const professionalLabel = selectedProfessional
      ? professionalList.find((professional) => professional.id === selectedProfessional)?.name
      : null;

    const dateLabel = selectedSlots.length > 1
      ? `${selectedSlots.length} Sessões`
      : selectedDate
        ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR', {
          day: 'numeric',
          month: 'short',
          timeZone: 'UTC',
        })
        : null;

    const timeLabel = selectedSlots.length > 1
      ? 'Pacote'
      : (selectedTime || null);

    return {
      serviceLabel,
      professionalLabel,
      dateLabel,
      timeLabel,
    };
  }, [selectedDate, selectedProfessional, selectedService, selectedTime, selectedSlots, services, professionals]);


  const handleStepClick = (clickedStep) => {
    if (clickedStep <= step) {
      if (clickedStep === 1) {
        setSelectedService('');
        setSelectedProfessional('');
        setSelectedDate('');
        setSelectedTime('');
      }
      setStep(clickedStep);
    }
  };

  const canAccessStep = (stepNumber) => {
    if (stepNumber === 1) return true;
    if (stepNumber === 2) return Boolean(selectedService);
    if (stepNumber === 3) return Boolean(selectedService && selectedProfessional);
    if (stepNumber === 4) return hasScheduleSelection;
    if (stepNumber === 5) return canProceedToSummary;
    return false;
  };

  return (
    <>
      <Helmet>
        {/* Title ≤60 chars — keyword: agendamento psicólogo online */}
        <title>Agende sua Consulta de Psicologia Online | Doxologos</title>
        {/* Meta description ≤155 chars com CTA natural */}
        <meta
          name="description"
          content="Escolha seu psicólogo, selecione o horário ideal e agende sua consulta online com segurança. Processo simples e acolhedor. Comece agora."
        />
        <link rel="canonical" href="https://doxologos.com.br/agendamento" />
        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:locale" content="pt_BR" />
        <meta property="og:site_name" content="Doxologos" />
        <meta property="og:title" content="Agende sua Consulta de Psicologia Online | Doxologos" />
        <meta property="og:description" content="Escolha seu psicólogo, selecione o horário ideal e agende sua consulta online com segurança. Processo simples e acolhedor." />
        <meta property="og:url" content="https://doxologos.com.br/agendamento" />
        <meta property="og:image" content="https://doxologos.com.br/og-image.jpg" />
        <meta property="og:image:alt" content="Agendamento de consulta psicológica online — Doxologos" />
        {/* Twitter / X Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Agende sua Consulta Online | Doxologos" />
        <meta name="twitter:description" content="Escolha seu psicólogo e horário ideal para sua consulta online. Processo acolhedor e seguro." />
        <meta name="twitter:image" content="https://doxologos.com.br/og-image.jpg" />
        {/* Schema: Service */}
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Service',
            name: 'Consulta Psicológica Online',
            description: 'Atendimento psicológico individual online com profissionais habilitados pelo CRP, com abordagem integrativa e acolhedora.',
            provider: {
              '@type': 'MedicalBusiness',
              '@id': 'https://doxologos.com.br/#organization',
              name: 'Doxologos'
            },
            areaServed: { '@type': 'Country', name: 'Brasil' },
            availableChannel: {
              '@type': 'ServiceChannel',
              serviceUrl: 'https://doxologos.com.br/agendamento',
              serviceType: 'Online'
            },
            url: 'https://doxologos.com.br/agendamento'
          })}
        </script>
      </Helmet>
      <header className="sticky top-0 w-full bg-[#f8f6f0] border-b border-[#e4ded5] shadow-xs z-50">
        <nav className="container mx-auto px-4 py-3.5" role="navigation" aria-label="Navegação principal">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center space-x-2" aria-label="Doxologos - Página inicial">
              <DoxologosLogo className="h-9 md:h-10 w-auto" />
            </Link>
            <div className="flex items-center space-x-4">
              <Link
                to="/"
                aria-label="Voltar para a página inicial do site"
                className="text-[#262624] hover:text-[#1b3c37] transition-colors min-h-[44px] inline-flex items-center px-3 py-2 rounded-lg font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37]"
              >
                ← Voltar ao Site
              </Link>
            </div>
          </div>
        </nav>
      </header>
      <div className="min-h-screen bg-[#f8f6f0] pt-6 sm:pt-10 pb-36 sm:pb-16">
        <div className="container mx-auto px-4 max-w-4xl">


          {step <= progressSteps.length && (
            <BookingStepper
              steps={progressSteps}
              currentStep={step}
              onStepClick={handleStepClick}
              canAccessStep={canAccessStep}
              selections={selectionLabels}
            />
          )}

          {/* Banner Contextual Inteligente para Origem em Testes Psicométricos */}
          {assessmentParam && step < 5 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 bg-[#edf0ed] border border-[#9bab9b]/40 rounded-xl p-4 md:p-5 shadow-xs text-[#262624]"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#1b3c37] flex items-center justify-center flex-shrink-0 text-[#f0ebe1]">
                  <Sparkles className="w-5 h-5 text-[#c9baa3]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-semibold text-[#1b3c37] text-sm md:text-base">
                      Cuidado recomendado com base na sua autoavaliação
                    </span>
                    {severityParam && severityParam !== 'unknown' && severityParam !== 'undefined' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#f4efe6] text-[#1b3c37] border border-[#c9baa3] capitalize">
                        {severityParam.replace('-', ' ')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs md:text-sm text-[#262624]/80 leading-relaxed">
                    Pré-selecionamos a modalidade clínica mais indicada para o seu resultado. Escolha abaixo o psicólogo especialista para seu acolhimento.
                  </p>
                </div>
              </div>
            </motion.div>
          )}




          {/* Conteúdo da etapa atual */}
          <Suspense fallback={<StepLoader />}>
            {renderStepContent()}
          </Suspense>
        </div>
      </div>

      {/* Floating Summary Card - Mobile Only */}
      {(selectedService || selectedProfessional || selectedDate || selectedTime) && step < 5 && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="fixed bottom-0 left-0 right-0 bg-[#f8f6f0]/95 backdrop-blur-md border-t border-[#e4ded5] shadow-2xl p-4 z-50 md:hidden"
        >
          <div className="container mx-auto max-w-md">
            {/* Selection Summary */}
            <div className="text-sm space-y-1.5 mb-3">
              {selectedServiceDetails && (
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#1b3c37] flex-shrink-0" />
                  <span className="font-semibold text-[#1b3c37] truncate">{selectedServiceDetails.name}</span>
                  {selectedServiceDetails.price && (
                    <span className="ml-auto font-bold text-[#2d8659] whitespace-nowrap">
                      R$ {parseFloat(selectedServiceDetails.price).toLocaleString('pt-BR', {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  )}
                </div>
              )}
              {selectedProfessional && (
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-[#2d8659] flex-shrink-0" />
                  <span className="text-[#262624]/85 truncate">
                    {professionals.find((p) => p.id === selectedProfessional)?.name || 'Profissional'}
                  </span>
                </div>
              )}
              {selectedDate && selectedTime && (
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#8a6523] flex-shrink-0" />
                  <span className="text-[#262624]/85">
                    {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR', {
                      day: 'numeric',
                      month: 'short',
                      timeZone: 'UTC',
                    })}{' '}
                    às {selectedTime}
                  </span>
                </div>
              )}
            </div>

            {/* Continue Button */}
            <Button
              onClick={async () => {
                if (step === 1 && selectedService) {
                  if (!bookingStartTrackedRef.current) {
                    bookingStartTrackedRef.current = true;
                    try { trackBookingStart(); } catch (e) { /* ignore */ }
                  }
                  const preselectedProf = professionals.find((p) => p.id === selectedProfessional);
                  const canJumpToSchedule = Boolean(
                    selectedProfessional && preselectedProf?.services_ids?.includes(selectedService)
                  );
                  if (canJumpToSchedule) {
                    trackBookingStep(3, { step_name: 'datetime_step', professionalId: selectedProfessional, serviceId: selectedService });
                    setStep(3);
                  } else {
                    trackBookingStep(2, { step_name: 'professional_selected', professionalId: selectedProfessional, serviceId: selectedService });
                    setStep(2);
                  }
                } else if (step === 2 && selectedProfessional) {
                  trackBookingStep(3, { step_name: 'datetime_step', professionalId: selectedProfessional, serviceId: selectedService });
                  setStep(3);
                } else if (step === 3 && (selectedSlots.length > 0 || (selectedDate && selectedTime))) {
                  trackBookingStep(4, { step_name: 'patient_data_step', professionalId: selectedProfessional, serviceId: selectedService });
                  setStep(4);
                } else if (step === 4) {
                  await handleProceedToSummary();
                }
              }}
              disabled={(
                (step === 1 && !selectedService) ||
                (step === 2 && !selectedProfessional) ||
                (step === 3 && selectedSlots.length === 0 && (!selectedDate || !selectedTime))
              )}
              aria-label={step === 4 ? 'Avançar para o resumo de pagamento' : 'Continuar para a próxima etapa'}
              className="w-full bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] disabled:opacity-50 disabled:cursor-not-allowed h-12 min-h-[48px] text-base font-semibold shadow-md flex items-center justify-center gap-1 active:scale-95"
            >
              {step === 4 ? 'Avançar para Pagamento' : 'Continuar'} <ChevronRight className="w-5 h-5 ml-1" />
            </Button>
          </div>
        </motion.div>
      )}
    </>
  );
};

export default AgendamentoPage;
