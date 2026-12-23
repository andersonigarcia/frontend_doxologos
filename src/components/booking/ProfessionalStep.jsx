import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Clock, User, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, ArrowLeft, Quote, CheckCircle, ShieldCheck, Zap, Moon, Brain, Sprout, MessageCircle, Filter, X } from 'lucide-react';
import analytics from '@/lib/analytics';

const ProfessionalStep = ({
  services = [],
  professionals = [],
  servicePriceRange,
  selectedService,
  onSelectService,
  selectedProfessional,
  onSelectProfessional,
  onNext,
  onBack,
  availability = {},
  displayMode = 'combined',
  minBookingAdvanceHours = null,
  initialSpecialty = null,
}) => {
  const [isMobile, setIsMobile] = useState(false);
  const [mobileStage, setMobileStage] = useState('service');
  const professionalsSectionRef = useRef(null);
  const professionalCarouselRef = useRef(null);
  const professionalsViewedRef = useRef(null);
  const [activeFilters, setActiveFilters] = useState([]);
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [showUnavailableServices, setShowUnavailableServices] = useState(false);

  const dayLabelMap = {
    sunday: { label: 'Domingo', index: 0 },
    monday: { label: 'Segunda-feira', index: 1 },
    tuesday: { label: 'Terça-feira', index: 2 },
    wednesday: { label: 'Quarta-feira', index: 3 },
    thursday: { label: 'Quinta-feira', index: 4 },
    friday: { label: 'Sexta-feira', index: 5 },
    saturday: { label: 'Sábado', index: 6 },
  };

  const selectedServiceData = useMemo(
    () => services.find((service) => service.id === selectedService),
    [services, selectedService]
  );

  const availableProfessionals = useMemo(() => {
    if (!selectedService) {
      return [];
    }
    return professionals.filter(
      (professional) => professional.services_ids && professional.services_ids.includes(selectedService)
    );
  }, [professionals, selectedService]);

  const professionalHasAvailability = (professional) => {
    if (!professional?.id) {
      return false;
    }
    const schedule = availability[professional.id];
    if (!schedule) {
      return false;
    }

    // Check if any day has available times
    return Object.values(schedule).some((dayData) => {
      if (!dayData) return false;

      // New structure: {times: [...], month, year}
      if (dayData.times && Array.isArray(dayData.times)) {
        return dayData.times.length > 0;
      }

      // Multi-month structure: [{times: [...], month, year}, ...]
      if (Array.isArray(dayData) && dayData.length > 0) {
        if (dayData[0].times) {
          return dayData.some(entry => entry.times && entry.times.length > 0);
        }
        // Old structure: direct array of times
        return dayData.length > 0;
      }

      return false;
    });
  };

  const getNextAvailableSlot = (professional) => {
    const schedule = availability[professional.id];
    if (!schedule) {
      return null;
    }

    // Helper to extract times from new structure
    const extractTimes = (dayData) => {
      if (!dayData) return [];

      // New structure: {times: [...], month, year}
      if (dayData.times && Array.isArray(dayData.times)) {
        return dayData.times;
      }

      // Multi-month structure: [{times: [...], month, year}, ...]
      if (Array.isArray(dayData) && dayData.length > 0) {
        if (dayData[0].times) {
          // Return times from first available month
          return dayData[0].times;
        }
        // Old structure: direct array of times
        return dayData;
      }

      // Old structure: direct array
      if (Array.isArray(dayData)) {
        return dayData;
      }

      return [];
    };

    const now = new Date();
    const todayIdx = now.getDay();
    const todayKeyName = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][todayIdx];
    const minAdvanceTime =
      minBookingAdvanceHours !== null && minBookingAdvanceHours >= 0
        ? new Date(now.getTime() + Number(minBookingAdvanceHours) * 60 * 60 * 1000)
        : null;

    const filterValidTimesForDay = (dayKey, rawTimes) => {
      const normalized = rawTimes
        .map((t) => (typeof t === 'string' ? t : t?.time || ''))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));

      if (!minAdvanceTime || dayKey?.toLowerCase?.() !== todayKeyName) {
        return normalized;
      }

      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');

      return normalized.filter((timeStr) => {
        const slotDate = new Date(`${yyyy}-${mm}-${dd}T${timeStr}:00`);
        return !Number.isNaN(slotDate.getTime()) && slotDate >= minAdvanceTime;
      });
    };

    const days = Object.entries(schedule)
      .map(([day, dayData]) => [day, filterValidTimesForDay(day, extractTimes(dayData))])
      .filter(([, times]) => times.length > 0)
      .sort((a, b) => {
        const aIdx = dayLabelMap[a[0]?.toLowerCase?.()]?.index ?? 99;
        const bIdx = dayLabelMap[b[0]?.toLowerCase?.()]?.index ?? 99;
        const aOffset = aIdx <= 6 ? (aIdx - todayIdx + 7) % 7 : 99;
        const bOffset = bIdx <= 6 ? (bIdx - todayIdx + 7) % 7 : 99;
        return aOffset - bOffset;
      });

    if (!days.length) {
      return null;
    }

    return {
      day: days[0][0],
      time: days[0][1][0],
    };
  };

  const dayMappingKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  const getProfessionalApproach = (professional) => {
    const text = ((professional?.mini_curriculum || '') + ' ' + (professional?.name || '')).toLowerCase();
    if (text.includes('logoterapia') || text.includes('logoterapeuta')) return '🌱 Logoterapia';
    if (text.includes('tcc') || text.includes('cognitivo-comportamental') || text.includes('cognitiva')) return '🧠 TCC (Cognitiva)';
    if (text.includes('psicanálise') || text.includes('psicanalítica') || text.includes('psicanalista')) return '🗣️ Psicanálise';
    if (text.includes('humanista') || text.includes('centrada na pessoa') || text.includes('gestalt')) return '🤝 Humanista / Gestalt';
    if (text.includes('sistêmica') || text.includes('família')) return '👨‍👩‍👧 Sistêmica';
    return null;
  };

  const quickFilterDefinitions = useMemo(() => [
    {
      id: 'available-today',
      label: 'Disponível Hoje',
      icon: Zap,
      iconColor: 'text-[#2d8659]',
      predicate: (professional) => {
        const nextSlot = getNextAvailableSlot(professional);
        if (!nextSlot) return false;
        const todayKey = dayMappingKeys[new Date().getDay()];
        return nextSlot.day?.toLowerCase() === todayKey;
      },
    },
    {
      id: 'logoterapia',
      label: 'Logoterapia',
      icon: Sprout,
      iconColor: 'text-[#2d8659]',
      predicate: (professional) => {
        const text = ((professional?.mini_curriculum || '') + ' ' + (professional?.name || '')).toLowerCase();
        return text.includes('logoterapia') || text.includes('logoterapeuta');
      },
    },
    {
      id: 'tcc',
      label: 'TCC (Cognitiva)',
      icon: Brain,
      iconColor: 'text-[#1b3c37]',
      predicate: (professional) => {
        const text = ((professional?.mini_curriculum || '') + ' ' + (professional?.name || '')).toLowerCase();
        return text.includes('tcc') || text.includes('cognitivo-comportamental') || text.includes('cognitiva');
      },
    },
    {
      id: 'psicanalise',
      label: 'Psicanálise',
      icon: MessageCircle,
      iconColor: 'text-[#1b3c37]',
      predicate: (professional) => {
        const text = ((professional?.mini_curriculum || '') + ' ' + (professional?.name || '')).toLowerCase();
        return text.includes('psicanálise') || text.includes('psicanalítica') || text.includes('psicanalista');
      },
    },
    {
      id: 'night-slots',
      label: 'Atendimento Noturno',
      icon: Moon,
      iconColor: 'text-[#8a6523]',
      predicate: (professional) => {
        const profAvail = availability[professional.id];
        if (!profAvail) return false;
        return Object.values(profAvail).some((dayData) => {
          let times = [];
          if (Array.isArray(dayData)) {
            times = dayData.flatMap((entry) => (entry?.times ? entry.times : (typeof entry === 'string' ? [entry] : [])));
          } else if (dayData?.times && Array.isArray(dayData.times)) {
            times = dayData.times;
          }
          return times.some((t) => {
            const timeStr = typeof t === 'string' ? t : (t?.time || '');
            const hour = parseInt(timeStr.split(':')[0], 10);
            return !isNaN(hour) && hour >= 18;
          });
        });
      },
    },
  ], [availability]);

  const filteredProfessionals = useMemo(() => {
    if (!activeFilters.length) {
      return availableProfessionals;
    }
    return availableProfessionals.filter((professional) =>
      activeFilters.every((filterId) => {
        const filter = quickFilterDefinitions.find((definition) => definition.id === filterId);
        return filter ? filter.predicate(professional) : true;
      })
    );
  }, [activeFilters, availableProfessionals, quickFilterDefinitions]);

  const SPECIALTY_CONTEXT = {
    ansiedade: { label: 'Ansiedade', keywords: ['ansiedade', 'pânico', 'estresse', 'tcc'] },
    depressao: { label: 'Depressão & Luto', keywords: ['depressão', 'luto', 'humor', 'tristeza'] },
    tdah: { label: 'TDAH em Adultos', keywords: ['tdah', 'atenção', 'foco', 'neurodiverg'] },
    casal: { label: 'Terapia de Casal & Família', keywords: ['casal', 'família', 'conjugal', 'sistêmica'] },
    burnout: { label: 'Burnout & Sobrecarga', keywords: ['burnout', 'esgotamento', 'trabalho', 'estresse'] },
    'dependencia-emocional': { label: 'Dependência Emocional & Autoestima', keywords: ['dependência', 'autoestima', 'vínculo', 'limites'] },
    'vicio-apostas': { label: 'Vício em Jogos e Apostas', keywords: ['dependência', 'compulsão', 'aposta', 'vício'] },
    'abuso-espiritual': { label: 'Abuso Espiritual & Trauma Religioso', keywords: ['espiritual', 'religi', 'trauma', 'fé'] },
    enem: { label: 'Apoio Emocional (ENEM / Vestibular)', keywords: ['ansiedade', 'jovem', 'adolescente', 'estudo', 'tcc'] },
  };

  const normalizedSpecialtyKey = initialSpecialty ? String(initialSpecialty).toLowerCase().trim() : '';
  const specialtyConfig = SPECIALTY_CONTEXT[normalizedSpecialtyKey] || null;
  const matchesInitialSpecialty = (professional) => {
    if (!specialtyConfig) return false;
    const text = `${professional?.specialty || ''} ${professional?.mini_curriculum || ''} ${professional?.description || ''}`.toLowerCase();
    return specialtyConfig.keywords.some((kw) => text.includes(kw));
  };

  // Sort professionals: available first, then specialty match (if deep-linked), then next slot from TODAY, with Fair Share Rotation
  const sortedProfessionals = useMemo(() => {
    return [...filteredProfessionals].sort((a, b) => {
      const aHasAvail = professionalHasAvailability(a);
      const bHasAvail = professionalHasAvailability(b);

      // Available professionals first
      if (aHasAvail && !bHasAvail) return -1;
      if (!aHasAvail && bHasAvail) return 1;

      // If deep-linked with ?specialty=, prioritize matching specialists among available professionals
      if (aHasAvail && bHasAvail && specialtyConfig) {
        const aMatch = matchesInitialSpecialty(a);
        const bMatch = matchesInitialSpecialty(b);
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
      }

      // If both have availability, sort by next available slot
      if (aHasAvail && bHasAvail) {
        const aNext = getNextAvailableSlot(a);
        const bNext = getNextAvailableSlot(b);
        if (aNext && bNext) {
          // Dynamic day order starting from TODAY's weekday index
          const todayIdx = new Date().getDay();
          const dynamicDayOrder = [];
          for (let i = 0; i < 7; i++) {
            dynamicDayOrder.push(dayMappingKeys[(todayIdx + i) % 7]);
          }

          const aDayIndex = dynamicDayOrder.indexOf(aNext.day?.toLowerCase());
          const bDayIndex = dynamicDayOrder.indexOf(bNext.day?.toLowerCase());
          if (aDayIndex !== bDayIndex) return aDayIndex - bDayIndex;

          // Then compare times - ensure they are strings
          const aTime = String(aNext.time || '');
          const bTime = String(bNext.time || '');
          const timeDiff = aTime.localeCompare(bTime);
          if (timeDiff !== 0) return timeDiff;

          // Rotatividade Equitativa (Fair Share tie-breaker): usa o ID do profissional para alternar exibição justa
          return (a.id || '').localeCompare(b.id || '');
        }
      }

      // Keep original order for professionals without availability
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [filteredProfessionals, availability, normalizedSpecialtyKey]);

  // Separate available and unavailable professionals
  const { availableProfessionals: sortedAvailable, unavailableProfessionals } = useMemo(() => {
    const available = [];
    const unavailable = [];

    sortedProfessionals.forEach(prof => {
      if (professionalHasAvailability(prof)) {
        available.push(prof);
      } else {
        unavailable.push(prof);
      }
    });

    return {
      availableProfessionals: available,
      unavailableProfessionals: unavailable
    };
  }, [sortedProfessionals]);

  const trackBookingEvent = (action, payload = {}) => {
    const eventPayload = { event: 'booking_funnel', action, ...payload };
    let pushed = false;
    try {
      if (window?.dataLayer) {
        window.dataLayer.push(eventPayload);
        pushed = true;
      }
    } catch (_error) {
      pushed = false;
    }

    if (!pushed) {
      analytics.trackEvent('booking_funnel', {
        event_category: 'Booking Flow',
        event_label: action,
        ...payload,
      });
    }
  };

  const formatNextSlotLabel = (dayKey, time) => {
    if (!dayKey || !time) {
      return null;
    }
    const todayIndex = new Date().getDay();
    const tomorrowIndex = (todayIndex + 1) % 7;
    const dayInfo = dayLabelMap[dayKey?.toLowerCase?.()] || { label: dayKey, index: null };

    if (dayInfo.index === todayIndex) {
      return `Hoje às ${time}`;
    }
    if (dayInfo.index === tomorrowIndex) {
      return `Amanhã às ${time}`;
    }
    return `${dayInfo.label} às ${time}`;
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const handleChange = (event) => setIsMobile(event.matches);
    setIsMobile(mediaQuery.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      mediaQuery.addListener(handleChange);
    }
    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  useEffect(() => {
    if (!isMobile || !selectedService) {
      setMobileStage('service');
      return;
    }
    if (mobileStage === 'professional') {
      requestAnimationFrame(() => {
        professionalsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [isMobile, mobileStage, selectedService]);

  const isServiceOnly = displayMode === 'service-only';
  const isProfessionalOnly = displayMode === 'professional-only';
  const showServiceSelection =
    !isProfessionalOnly && (isServiceOnly || !isMobile || mobileStage === 'service');
  const showProfessionalSelection =
    !isServiceOnly &&
    selectedService &&
    (isProfessionalOnly || !isMobile || mobileStage === 'professional');
  const reserveMobileCtaSpace =
    displayMode === 'combined' && isMobile && selectedService && mobileStage === 'service';
  const stageIndicator = (() => {
    if (isServiceOnly) {
      return 'service';
    }
    if (isProfessionalOnly) {
      return 'professional';
    }
    return isMobile ? mobileStage : selectedProfessional ? 'professional' : 'service';
  })();
  const canContinue = isServiceOnly
    ? Boolean(selectedService)
    : isProfessionalOnly
      ? Boolean(selectedProfessional)
      : Boolean(selectedService && selectedProfessional);

  const handleMoveToProfessionals = () => {
    if (displayMode !== 'combined' || !selectedService) {
      return;
    }
    setMobileStage('professional');
    trackBookingEvent('view_professionals', { via: 'cta' });
  };

  const [selectedServiceCategory, setSelectedServiceCategory] = useState('all');

  const serviceCategories = [
    { id: 'all', label: 'Todos' },
    { id: 'individual', label: 'Para Você (Individual)' },
    { id: 'casal_familia', label: 'Casal & Família' },
    { id: 'jovens_idosos', label: 'Crianças, Jovens & Idosos' },
    { id: 'carreira_testes', label: 'Carreira & Avaliações' },
  ];

  const getServiceCategory = (serviceName) => {
    const nameLower = (serviceName || '').toLowerCase();
    if (nameLower.includes('casal') || nameLower.includes('familiar')) {
      return 'casal_familia';
    }
    if (nameLower.includes('criança') || nameLower.includes('adolescente') || nameLower.includes('idoso')) {
      return 'jovens_idosos';
    }
    if (nameLower.includes('empresarial') || nameLower.includes('vocacional') || nameLower.includes('recrutamento') || nameLower.includes('escolar') || nameLower.includes('avaliação')) {
      return 'carreira_testes';
    }
    return 'individual';
  };

  const selectedProfObj = useMemo(
    () => professionals.find((p) => p.id === selectedProfessional) || null,
    [professionals, selectedProfessional]
  );

  const servicesWithDetails = useMemo(() => {
    const baseServices = isServiceOnly && selectedProfObj?.services_ids?.length > 0
      ? services.filter((s) => selectedProfObj.services_ids.includes(s.id))
      : services;

    return baseServices.map((service) => {
      const professionalCount = professionals.filter(
        (professional) => professional.services_ids && professional.services_ids.includes(service.id)
      ).length;
      return {
        ...service,
        professionalCount,
        category: getServiceCategory(service.name)
      };
    });
  }, [services, professionals, isServiceOnly, selectedProfObj]);

  const maxProfCount = useMemo(() => {
    if (!servicesWithDetails.length) return 0;
    return Math.max(...servicesWithDetails.map(s => s.professionalCount));
  }, [servicesWithDetails]);

  const filteredAndSortedServices = useMemo(() => {
    let list = servicesWithDetails;

    // Filtrar por categoria selecionada
    if (selectedServiceCategory !== 'all') {
      list = list.filter((s) => s.category === selectedServiceCategory);
    }

    // Ordenação Inteligente:
    // 1. Serviços com profissionais disponíveis primeiro
    // 2. Por volume de profissionais atendendo (decrescente)
    return [...list].sort((a, b) => {
      if (a.professionalCount > 0 && b.professionalCount === 0) return -1;
      if (a.professionalCount === 0 && b.professionalCount > 0) return 1;
      return b.professionalCount - a.professionalCount;
    });
  }, [servicesWithDetails, selectedServiceCategory]);

  const handleSelectService = (serviceId) => {
    onSelectService?.(serviceId);
    trackBookingEvent('select_service', { serviceId });

    // Auto-advance de zero-fricção: avança automaticamente após 250ms de animação do clique
    if (isServiceOnly) {
      setTimeout(() => {
        onNext?.();
      }, 250);
    }
  };

  const handleSelectProfessional = (profId) => {
    onSelectProfessional?.(profId);
    trackBookingEvent('select_professional', { professionalId: profId });

    // Auto-advance na escolha do profissional: avança para o Calendário (Etapa 3) em 250ms
    if (isProfessionalOnly) {
      setTimeout(() => {
        onNext?.();
      }, 250);
    }
  };

  const handleContinue = () => {
    if (isServiceOnly) {
      trackBookingEvent('continue_to_professionals');
    } else if (isProfessionalOnly) {
      trackBookingEvent('open_calendar');
    } else {
      trackBookingEvent('open_calendar');
    }
    onNext?.();
  };

  const scrollProfessionalCarousel = (direction) => {
    const node = professionalCarouselRef.current;
    if (!node) {
      return;
    }
    const amount = node.offsetWidth * 0.8;
    node.scrollBy({ left: direction === 'next' ? amount : -amount, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!professionalsSectionRef.current) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !professionalsViewedRef.current) {
            professionalsViewedRef.current = true;
            trackBookingEvent('view_professionals', { via: 'scroll' });
          }
        });
      },
      { threshold: 0.4 }
    );
    observer.observe(professionalsSectionRef.current);
    return () => observer.disconnect();
  }, [professionalsSectionRef]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-white rounded-2xl border border-[#e4ded5] shadow-xs p-5 sm:p-8 ${reserveMobileCtaSpace ? 'pb-24' : ''}`}
    >
      {stageIndicator === 'service' ? <div className="text-center mb-8">
        <h2 className="font-serif text-2xl sm:text-3xl font-bold mb-3 text-[#1b3c37]">Qual atendimento você procura?</h2>
        <p className="text-[#262624]/80 text-base sm:text-lg">Selecione a especialidade desejada para encontrarmos o psicólogo ideal para o seu momento.</p>
        {isServiceOnly && selectedProfObj && (
          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#edf0ed] border border-[#9bab9b]/40 text-xs sm:text-sm text-[#1b3c37]">
            <span>
              Agendando com <strong>{selectedProfObj.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => onSelectProfessional?.('')}
              className="font-semibold text-[#1b3c37] underline hover:text-[#132d29] ml-1"
            >
              Escolher outro profissional
            </button>
          </div>
        )}
      </div> : ''}


      {servicePriceRange && stageIndicator === 'service' && (
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 md:p-5 bg-[#f8f6f0] rounded-xl border border-[#e4ded5] shadow-xs">
          <div className="flex items-start md:items-center gap-3 md:gap-4">
            <div className="bg-[#edf0ed] p-2.5 rounded-full text-[#1b3c37] shrink-0 border border-[#9bab9b]/35">
              <ShieldCheck className="w-5 h-5 md:w-6 md:h-6" />
            </div>
            <div>
              <p className="font-semibold text-[#1b3c37] text-sm md:text-base mb-0.5">Agendamento sem compromisso inicial</p>
              <p className="text-xs md:text-sm text-[#262624]/75">Você só informa seus dados após escolher o profissional e horário ideal.</p>
            </div>
          </div>
          <div className="text-left md:text-right pt-3 md:pt-0 border-t md:border-0 border-[#e4ded5] mt-1 md:mt-0">
            <p className="text-xs font-semibold text-[#262624]/65 uppercase tracking-wide mb-1">Valor das sessões</p>
            <p className="font-bold text-[#1b3c37] text-base md:text-lg">
              {servicePriceRange.max !== servicePriceRange.min 
                ? `R$ ${servicePriceRange.min.toLocaleString('pt-BR')} a R$ ${servicePriceRange.max.toLocaleString('pt-BR')}`
                : `R$ ${servicePriceRange.min.toLocaleString('pt-BR')}`
              }
            </p>
          </div>
        </div>
      )}

      {/* <motion.div
        key={stageIndicator}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full bg-gray-100 px-4 py-2 text-xs font-semibold text-gray-600"
      >
        <span className="inline-block h-2 w-2 rounded-full bg-[#2d8659]" aria-hidden />
        {stageIndicator === 'service' ? 'Etapa 1 de 2 · Serviço' : 'Etapa 2 de 2 · Profissional'}
      </motion.div> */}

      <AnimatePresence mode="wait">
        {showServiceSelection && (
          <motion.div
            key="service-selection"
            initial={{ opacity: 0, x: isMobile ? -20 : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: isMobile ? 20 : 0 }}
            transition={{ duration: 0.25 }}
          >
            {/* Progress Indicator Mobile */}
            {/* <div className="md:hidden mb-4 flex items-center justify-between">
              <div className="text-xs text-gray-500 flex items-center gap-2">
                <ChevronRight className="w-4 h-4 text-[#2d8659]" />
                Arraste para ver todos
              </div>
              <div className="flex gap-1.5">
                {services.map((_, index) => (
                  <div
                    key={index}
                    className={`h-1.5 rounded-full transition-all ${services.findIndex(s => s.id === selectedService) === index
                      ? 'w-6 bg-[#2d8659]'
                      : 'w-1.5 bg-gray-300'
                      }`}
                  />
                ))}
              </div>
            </div> */}

            {/* Category Chips Bar */}
            <div className="mb-6 flex gap-2 overflow-x-auto pb-2 no-scrollbar -mx-2 px-2 md:m-0 md:px-0 md:flex-wrap md:justify-center" role="toolbar" aria-label="Categorias de serviços">
              {serviceCategories.map((cat) => {
                const isActive = selectedServiceCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedServiceCategory(cat.id)}
                    aria-pressed={isActive}
                    className={`px-4 py-2 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold whitespace-nowrap border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] ${
                      isActive
                        ? 'bg-[#1b3c37] text-[#f0ebe1] border-[#1b3c37] shadow-sm'
                        : 'bg-white text-[#262624] border-[#e4ded5] hover:border-[#1b3c37]/50 hover:bg-[#f8f6f0]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Service Cards - Vertical Stack (Mobile) / Grid (Desktop) */}
            <div className="space-y-3 md:space-y-0 md:grid md:gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredAndSortedServices
                .filter((service) => showUnavailableServices || service.professionalCount > 0)
                .map((service) => {
                const professionalCount = service.professionalCount;
                const isSelected = selectedService === service.id;
                const isDisabled = professionalCount === 0;
                const isTopPopular = maxProfCount > 0 && professionalCount === maxProfCount;
                const isPopular = !isTopPopular && professionalCount >= 7;

                return (
                  <button
                    key={service.id}
                    type="button"
                    disabled={isDisabled}
                    aria-pressed={isSelected}
                    onClick={() => !isDisabled && handleSelectService(service.id)}
                    className={`relative w-full p-4 rounded-xl border transition-all text-left group min-h-[44px] flex flex-col justify-between
                    ${isDisabled ? 'cursor-not-allowed border-[#e4ded5] bg-[#f8f6f0]/70' : 'active:scale-95 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1b3c37]'}
                    ${!isDisabled && isSelected
                        ? 'border-[#1b3c37] bg-[#edf0ed]/70 shadow-sm ring-1 ring-[#1b3c37]'
                        : !isDisabled ? 'border-[#e4ded5] hover:border-[#1b3c37]/60 bg-white hover:shadow-sm' : ''
                      }`}
                  >
                    <div className="w-full">
                      {(isTopPopular || isPopular) && !isDisabled && (
                        <div className="mb-2 flex justify-start">
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full tracking-wide border ${
                            isTopPopular
                              ? 'bg-[#f4efe6] text-[#8a6523] border-[#c9baa3]'
                              : 'bg-[#2d8659]/10 text-[#1e6b44] border-[#2d8659]/25'
                          }`}>
                            {isTopPopular ? 'Mais Procurado' : 'Popular'}
                          </span>
                        </div>
                      )}

                      {/* Mobile Compact Layout */}
                      <div className="md:hidden">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className={`font-semibold text-sm leading-snug flex-1 line-clamp-2 ${isDisabled ? 'text-[#262624]/65' : 'text-[#262624]'}`}>
                            {service.name}
                          </h3>
                          {!isDisabled && (
                            <div className="text-sm font-bold text-[#2d8659] whitespace-nowrap">
                              R$ {parseFloat(service.price).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-[#262624]/70">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {service.duration_minutes >= 60
                              ? `${Math.floor(service.duration_minutes / 60)}h${service.duration_minutes % 60 > 0 ? ` ${service.duration_minutes % 60}min` : ''}`
                              : `${service.duration_minutes}min`}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="w-3.5 h-3.5" />
                            {professionalCount === 0 ? 'Sem agenda aberta' : `${professionalCount} prof.`}
                          </span>
                        </div>
                      </div>

                      {/* Desktop Layout */}
                      <div className="hidden md:block">
                        <h3 className={`font-semibold text-[15px] mb-2 transition-colors line-clamp-2 leading-snug ${isDisabled ? 'text-[#262624]/65' : 'text-[#262624] group-hover:text-[#1b3c37]'}`}>
                          {service.name}
                        </h3>
                        <div className="flex items-center gap-3 text-xs text-[#262624]/70 mb-3">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {service.duration_minutes >= 60
                              ? `${Math.floor(service.duration_minutes / 60)}h${service.duration_minutes % 60 > 0 ? ` ${service.duration_minutes % 60}min` : ''}`
                              : `${service.duration_minutes}min`}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="w-3.5 h-3.5" />
                            {professionalCount === 0 ? 'Sem agenda aberta' : `${professionalCount} prof.`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="hidden md:flex justify-between items-center w-full border-t border-[#e4ded5]/80 pt-2.5 mt-auto">
                      {isDisabled ? (
                        <span className="text-xs font-medium text-[#262624]/60">Indisponível no momento</span>
                      ) : (
                        <div className="text-base font-bold text-[#2d8659]">
                          R$ {parseFloat(service.price).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {filteredAndSortedServices.some((s) => s.professionalCount === 0) && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setShowUnavailableServices((prev) => !prev)}
                  className="text-xs font-semibold text-[#1b3c37] hover:underline inline-flex items-center gap-1.5 min-h-[44px] px-3"
                >
                  <span>
                    {showUnavailableServices
                      ? 'Ocultar especialidades sem agenda aberta'
                      : (() => {
                          const unavailableCount = filteredAndSortedServices.filter((s) => s.professionalCount === 0).length;
                          return `Ver ${unavailableCount} ${unavailableCount === 1 ? 'especialidade' : 'especialidades'} sem agenda no momento`;
                        })()}
                  </span>
                  {showUnavailableServices ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {showProfessionalSelection && (
          <motion.div
            key="professional-selection"
            initial={{ opacity: 0, x: isMobile ? 20 : 0 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: isMobile ? -20 : 0 }}
            transition={{ duration: 0.25 }}
            className="mt-10"
            ref={professionalsSectionRef}
          >
            <div className="text-center mb-6">
              <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#1b3c37]">Escolha o profissional</h3>
              <p className="text-[#262624]/80 mt-1">
                Serviço selecionado:
                <span className="font-semibold text-[#1b3c37] ml-1">{selectedServiceData?.name}</span>
              </p>
              {specialtyConfig && (
                <div className="mt-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#edf0ed] text-[#1b3c37] border border-[#9bab9b]/40 px-3 py-1 rounded-full">
                    Foco sugerido: {specialtyConfig.label}
                  </span>
                </div>
              )}
              <p className="text-sm text-[#262624]/70 mt-2">
                {(() => {
                  const availableCount = sortedAvailable.length;
                  const unavailableCount = unavailableProfessionals.length;
                  const total = availableCount + unavailableCount;

                  if (unavailableCount === 0) {
                    return `${availableCount} ${availableCount === 1 ? 'profissional disponível' : 'profissionais disponíveis'}`;
                  }

                  return `${availableCount} de ${total} profissionais com horários disponíveis`;
                })()}
              </p>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setMobileStage('service')}
                  className="mt-3 text-sm font-semibold text-[#1b3c37] underline min-h-[44px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37]"
                >
                  Trocar serviço
                </button>
              )}
            </div>

            <div className="mb-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#edf0ed] border border-[#9bab9b]/35 text-[#1b3c37] text-xs sm:text-sm font-semibold w-full justify-center">
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#2d8659]" aria-hidden="true" />
                <span>Psicólogos habilitados pelo CRP · Atendimento 100% sigiloso</span>
              </div>
              <div className="flex flex-wrap gap-2 justify-center text-sm">
                <div className="px-4 py-2 bg-[#f8f6f0] border border-[#e4ded5] rounded-full shadow-xs flex items-center gap-2">
                  <span className="font-semibold text-[#1b3c37]">{selectedServiceData?.name}</span>
                  {selectedServiceData?.price && (
                    <span className="text-[#262624]/80">
                      · R${' '}
                      {parseFloat(selectedServiceData.price).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  )}
                  {selectedServiceData?.duration_minutes && (
                    <span className="text-[#262624]/80">
                      · {selectedServiceData.duration_minutes} min
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="mb-6">
              <div className="flex items-center justify-between mb-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-[#1b3c37]" aria-hidden="true" />
                  Filtros rápidos
                </p>
                {activeFilters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveFilters([])}
                    className="text-xs text-[#1e5c3c] hover:text-[#132d29] font-semibold flex items-center gap-1 underline transition-colors min-h-[44px] px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#236b47]"
                    aria-label={`Limpar ${activeFilters.length} filtros selecionados`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    Limpar ({activeFilters.length})
                  </button>
                )}
              </div>

              <div className="relative -mx-4 px-4 md:mx-0 md:px-0">
                <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-0.5 no-scrollbar scroll-smooth" role="toolbar" aria-label="Filtros de profissionais">
                  {quickFilterDefinitions.map((filter) => {
                    const isActive = activeFilters.includes(filter.id);
                    const IconComponent = filter.icon;
                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() =>
                          setActiveFilters((prev) =>
                            prev.includes(filter.id)
                              ? prev.filter((id) => id !== filter.id)
                              : [...prev, filter.id]
                          )
                        }
                        aria-pressed={isActive}
                        className={`whitespace-nowrap flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-full text-xs font-semibold border transition-all duration-200 shadow-xs touch-manipulation active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] ${isActive
                            ? 'bg-[#1b3c37] text-white border-[#1b3c37] ring-2 ring-[#1b3c37]/20 shadow-md'
                            : 'bg-white text-gray-800 border-gray-200 hover:border-[#1b3c37]/40 hover:bg-gray-50'
                          }`}
                      >
                        {IconComponent && (
                          <IconComponent className={`w-3.5 h-3.5 ${isActive ? 'text-white' : filter.iconColor}`} aria-hidden="true" />
                        )}
                        <span>{filter.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {availableProfessionals.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <User className="w-8 h-8 text-gray-400" aria-hidden="true" />
                </div>
                <p className="text-gray-700 mb-4 font-medium">Nenhum profissional disponível para este serviço</p>
                {onBack && (
                  <Button onClick={onBack} variant="outline" className="border-[#236b47] text-[#236b47] min-h-[44px]">
                    <ArrowLeft className="w-4 h-4 mr-2" aria-hidden="true" />Escolher outro serviço
                  </Button>
                )}
              </div>
            ) : (
              <div className="relative">
                <div className="flex justify-end gap-2 mb-2">
                  <button
                    type="button"
                    className="hidden md:inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-300 text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#236b47]"
                    onClick={() => scrollProfessionalCarousel('prev')}
                    aria-label="Ver profissionais anteriores"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="hidden md:inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-300 text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#236b47]"
                    onClick={() => scrollProfessionalCarousel('next')}
                    aria-label="Ver mais profissionais"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
                <div
                  ref={professionalCarouselRef}
                  className="flex flex-col gap-4 md:grid md:gap-4 md:grid-flow-col md:auto-cols-[minmax(280px,_85%)] md:overflow-x-auto md:pb-4 md:-mx-4 md:px-4 md:snap-x md:snap-mandatory md:scroll-smooth md:focus:outline-none md:no-scrollbar lg:mx-0 lg:px-0 lg:overflow-visible lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-2"
                  role="listbox"
                  aria-label="Lista de profissionais disponíveis"
                >
                  {/* Available Professionals */}
                  {sortedAvailable.map((professional) => {
                    const isSelectable = professionalHasAvailability(professional);
                    const nextSlot = getNextAvailableSlot(professional);
                    const approachTag = getProfessionalApproach(professional);

                    return (
                      <button
                        key={professional.id}
                        type="button"
                        onClick={() => isSelectable && handleSelectProfessional(professional.id)}
                        disabled={!isSelectable}
                        role="option"
                        aria-selected={selectedProfessional === professional.id}
                        aria-disabled={!isSelectable}
                        className={`relative p-5 sm:p-6 rounded-2xl border transition-all text-left group snap-center min-h-[44px] flex flex-col justify-between ${selectedProfessional === professional.id && isSelectable
                          ? 'border-[#1b3c37] bg-[#edf0ed]/60 shadow-md ring-2 ring-[#1b3c37]/20'
                          : 'border-[#e4ded5] bg-white'
                          } ${isSelectable
                            ? 'hover:shadow-md hover:border-[#1b3c37]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1b3c37]'
                            : 'opacity-60 cursor-not-allowed'
                          }`}
                      >
                        {/* Linha superior em fluxo flex: Abordagem + Badge de Disponibilidade (nunca sobrepõe o nome) */}
                        <div className="flex items-center justify-between gap-2 mb-3 w-full min-h-[26px]">
                          {approachTag ? (
                            <span className="inline-flex items-center bg-[#edf0ed] text-[#1b3c37] text-xs font-semibold px-2.5 py-1 rounded-full border border-[#9bab9b]/35 truncate">
                              {approachTag}
                            </span>
                          ) : <span />}
                          {(() => {
                            if (!nextSlot) return null;

                            const todayIndex = new Date().getDay();
                            const tomorrowIndex = (todayIndex + 1) % 7;
                            const dayInfo = dayLabelMap[nextSlot.day?.toLowerCase?.()] || {};

                            if (dayInfo.index === todayIndex) {
                              return (
                                <span className="shrink-0 bg-[#2d8659] text-white px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 shadow-xs">
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  Disponível Hoje
                                </span>
                              );
                            }

                            if (dayInfo.index === tomorrowIndex) {
                              return (
                                <span className="shrink-0 bg-[#f4efe6] text-[#8a6523] border border-[#c9baa3] px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1">
                                  <Clock className="w-3 h-3" aria-hidden="true" />
                                  Disponível Amanhã
                                </span>
                              );
                            }

                            return null;
                          })()}
                        </div>

                        <div className="flex items-start gap-4 w-full">
                          <div className="flex-shrink-0">
                            {professional.image_url ? (
                              <img
                                src={professional.image_url}
                                alt={professional.name}
                                loading="lazy"
                                decoding="async"
                                className="w-16 h-16 rounded-full object-cover object-top border-2 border-[#e4ded5] group-hover:border-[#1b3c37] transition-colors"
                                onError={(e) => {
                                  e.target.style.display = 'none';
                                  e.target.nextElementSibling.style.display = 'flex';
                                }}
                              />
                            ) : null}
                            <div
                              className="w-16 h-16 rounded-full bg-[#1b3c37] flex items-center justify-center text-[#f0ebe1] font-bold text-xl"
                              style={{ display: professional.image_url ? 'none' : 'flex' }}
                              aria-hidden="true"
                            >
                              {professional.name.charAt(0)}
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-lg text-[#1b3c37] group-hover:text-[#132d29] transition-colors leading-snug mb-1.5">
                              {professional.name}
                            </h4>
                            {professional.mini_curriculum && (
                              <p className="text-sm text-[#262624]/80 mb-3 leading-relaxed line-clamp-3">
                                {professional.mini_curriculum}
                              </p>
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs text-[#262624]/70 truncate">✓ {selectedServiceData?.name}</span>
                              <span className="bg-[#1b3c37] text-[#f0ebe1] px-3 py-1 rounded-full text-xs font-semibold opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                Selecionar
                              </span>
                            </div>
                            {nextSlot && (
                              <div className="mt-4 flex items-center gap-2.5 px-3 py-2 bg-emerald-50/70 border border-emerald-200/80 rounded-xl">
                                <Clock className="w-4 h-4 text-[#2d8659] shrink-0" aria-hidden="true" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-[11px] text-[#262624]/70">Próximo horário</p>
                                  <p className="text-sm font-bold text-[#1e6b44]">
                                    {formatNextSlotLabel(nextSlot.day, nextSlot.time)}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                        {!isSelectable && (
                          <div className="absolute inset-0 rounded-lg bg-gray-50/95 backdrop-blur-sm border-2 border-gray-300 flex flex-col items-center justify-center gap-2">
                            <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center">
                              <Clock className="w-6 h-6 text-gray-500" aria-hidden="true" />
                            </div>
                            <span className="text-sm font-semibold text-gray-800">
                              Sem horários disponíveis
                            </span>
                            <span className="text-xs text-gray-600 px-4 text-center">
                              Este profissional não tem agenda aberta no momento
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}

                  {/* Unavailable Professionals Section */}
                  {unavailableProfessionals.length > 0 && (
                    <>
                      {/* Separator */}
                      {sortedAvailable.length > 0 && (
                        <div className="col-span-full my-4">
                          <div className="flex items-center gap-4">
                            <div className="flex-1 h-px bg-gray-300"></div>
                            <span className="text-sm text-gray-700 font-medium">
                              Profissionais sem agenda disponível
                            </span>
                            <div className="flex-1 h-px bg-gray-300"></div>
                          </div>
                        </div>
                      )}

                      {/* Show More Button */}
                      {!showUnavailable && (
                        <div className="col-span-full">
                          <button
                            type="button"
                            onClick={() => setShowUnavailable(true)}
                            className="w-full py-3 px-4 min-h-[44px] border-2 border-dashed border-gray-300 rounded-lg text-gray-700 hover:border-gray-400 hover:text-gray-900 transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#236b47]"
                          >
                            <span>Exibir {unavailableProfessionals.length} {unavailableProfessionals.length === 1 ? 'profissional' : 'profissionais'} sem agenda</span>
                            <ChevronDown className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}

                      {/* Unavailable Professionals (when expanded) */}
                      {showUnavailable && (
                        <>
                          {unavailableProfessionals.map((professional) => {
                            return (
                              <button
                                key={professional.id}
                                type="button"
                                disabled={true}
                                role="option"
                                aria-selected={false}
                                aria-disabled={true}
                                className="relative p-5 sm:p-6 rounded-2xl border border-[#e4ded5] bg-[#f8f6f0]/75 opacity-80 text-left cursor-not-allowed snap-center flex flex-col justify-between"
                              >
                                <div className="flex items-center justify-between gap-2 mb-3 w-full">
                                  <span className="inline-flex items-center bg-[#f4efe6] text-[#8a6523] border border-[#c9baa3] px-3 py-1 rounded-full text-xs font-semibold gap-1">
                                    <Clock className="w-3 h-3" aria-hidden="true" />
                                    Sem Agenda Aberta
                                  </span>
                                </div>

                                <div className="flex items-start gap-4 w-full">
                                  <div className="flex-shrink-0">
                                    {professional.image_url ? (
                                      <img
                                        src={professional.image_url}
                                        alt={professional.name}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-16 h-16 rounded-full object-cover object-top border-2 border-[#e4ded5] grayscale-[30%]"
                                        onError={(e) => {
                                          e.target.style.display = 'none';
                                          e.target.nextElementSibling.style.display = 'flex';
                                        }}
                                      />
                                    ) : null}
                                    <div
                                      className="w-16 h-16 rounded-full bg-[#e4ded5] flex items-center justify-center text-[#1b3c37] font-bold text-xl"
                                      style={{ display: professional.image_url ? 'none' : 'flex' }}
                                      aria-hidden="true"
                                    >
                                      {professional.name.charAt(0)}
                                    </div>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <h4 className="font-bold text-lg mb-1.5 text-[#1b3c37]/80 leading-snug">
                                      {professional.name}
                                    </h4>
                                    {professional.mini_curriculum && (
                                      <p className="text-sm text-[#262624]/70 mb-3 line-clamp-3 leading-relaxed">
                                        {professional.mini_curriculum}
                                      </p>
                                    )}
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs text-[#262624]/60 truncate">✓ Especialista em {selectedServiceData?.name}</span>
                                    </div>
                                  </div>
                                </div>
                              </button>
                            );
                          })}

                          {/* Collapse Button */}
                          <div className="col-span-full">
                            <button
                              type="button"
                              onClick={() => setShowUnavailable(false)}
                              className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors flex items-center justify-center gap-2"
                            >
                              <span>Ocultar profissionais indisponíveis</span>
                              <ChevronUp className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {reserveMobileCtaSpace && (
        <div className="md:hidden fixed left-1/2 -translate-x-1/2 bottom-6 w-[90%] max-w-md z-50">
          <button
            type="button"
            onClick={handleMoveToProfessionals}
            className="w-full bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] py-4 rounded-full font-semibold shadow-2xl flex items-center justify-center gap-2"
            aria-label="Avançar para escolha de profissional"
          >
            Escolher profissional
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {(!isServiceOnly || onBack) && (
        <div className="mt-8 flex flex-wrap gap-4">
          {onBack && (
            <Button onClick={onBack} variant="outline" className="border-[#e4ded5] text-[#1b3c37] hover:bg-[#f8f6f0] min-h-[44px]">
              <ArrowLeft className="w-4 h-4 mr-2" />Voltar
            </Button>
          )}
          {!isServiceOnly && (
            <Button
              disabled={!canContinue}
              className="bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={handleContinue}
            >
              Continuar
            </Button>
          )}
        </div>
      )}
    </motion.div>
  );
};

export default ProfessionalStep;
