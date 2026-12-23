import React, { useState, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import {
  Calendar,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Quote,
  Star,
  User,
  Zap,
  Sun,
  Sunset,
  Moon,
  Lightbulb,
  MessageCircle,
  AlertCircle,
  Sparkles,
  X,
  Check,
} from 'lucide-react';
import { CLINIC_CONTACT } from '@/constants/contact';
import analytics from '@/lib/analytics';



const DateTimeStep = ({
  professionals = [],
  selectedProfessional,
  selectedServiceDetails,
  selectedDate,
  selectedTime,
  onSelectDate,
  onSelectTime,
  selectedSlots = [],
  onToggleSlot,
  onSelectSingleSlot,
  onRemoveSlot,
  onClearSlots,
  requestedPackageCount = 0,
  currentMonth,
  onPrevMonth,
  onNextMonth,
  isPrevMonthDisabled,
  isDateDisabled,
  getDaysInMonth,
  formatDateToString,
  availableTimes = [],
  availableSlotsCountByDate = {},
  bookedSlots = [],
  isLoadingTimes,
  topTestimonials = [],
  onBack,
  onNext,
}) => {

  const professional = professionals.find((prof) => prof.id === selectedProfessional);
  const [bookingMode, setBookingMode] = useState(() =>
    requestedPackageCount > 1 || selectedSlots.length > 1 ? 'package' : 'single'
  );

  React.useEffect(() => {
    if (requestedPackageCount > 1 || selectedSlots.length > 1) {
      setBookingMode('package');
    }
  }, [requestedPackageCount, selectedSlots.length]);

  const handleModeChange = (mode) => {
    setBookingMode(mode);
    if (mode === 'single' && selectedSlots.length > 1) {
      const latestSlot = selectedSlots[selectedSlots.length - 1];
      if (onSelectSingleSlot) {
        onSelectSingleSlot(latestSlot);
      }
    }
  };

  // Datas disponíveis no mês exibido
  const availableDatesInMonth = useMemo(() => {
    return Object.keys(availableSlotsCountByDate).sort();
  }, [availableSlotsCountByDate]);

  const firstAvailableDateInMonth = availableDatesInMonth[0] || null;

  // Swipe gesture state
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);
  const calendarRef = useRef(null);

  // Minimum swipe distance (in px)
  const minSwipeDistance = 50;

  const onTouchStart = (e) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe) {
      onNextMonth();
    } else if (isRightSwipe && !isPrevMonthDisabled()) {
      onPrevMonth();
    }
  };

  // Quick pick handlers
  const handleQuickPick = (quickPickType) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Define search parameters based on quick pick type
    let startDate = new Date(today);
    let maxDaysToCheck;

    if (quickPickType === 0) {
      // "Hoje" - only check today
      maxDaysToCheck = 1;
    } else if (quickPickType === 1) {
      // "Amanhã" - start from tomorrow, check up to 2 days ahead
      startDate.setDate(startDate.getDate() + 1);
      maxDaysToCheck = 2;
    } else {
      // "Esta Semana" - start from TODAY, check next 7 days
      // This searches: today, tomorrow, +2, +3, +4, +5, +6
      maxDaysToCheck = 7;
    }

    // Find the first available date within range
    let checkDate = new Date(startDate);

    for (let i = 0; i < maxDaysToCheck; i++) {
      if (!isDateDisabled(checkDate)) {
        const dateString = formatDateToString(checkDate);
        onSelectDate?.(dateString);
        if (bookingMode === 'single') {
          onClearSlots?.();
        }

        // Scroll to time slots after a brief delay
        setTimeout(() => {
          const timeSlotsElement = document.getElementById('available-times-label');
          if (timeSlotsElement) {
            timeSlotsElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }, 300);
        return;
      }
      checkDate.setDate(checkDate.getDate() + 1);
    }

    // If no available date found in range, log for debugging
    const pickName = quickPickType === 0 ? 'Hoje' : quickPickType === 1 ? 'Amanhã' : 'Esta Semana';
    console.log(`Nenhuma data disponível encontrada para "${pickName}" nos próximos ${maxDaysToCheck} dias`);
  };

  // Handler de seleção de dia com auto-scroll suave para horários no mobile
  const handleSelectDay = (dateString) => {
    onSelectDate?.(dateString);
    if (bookingMode === 'single') {
      onClearSlots?.();
    }
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setTimeout(() => {
        const timesSection = document.getElementById('available-times-section') || document.getElementById('available-times-label');
        if (timesSection) {
          timesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
    }
  };

  // Group times by period
  const groupTimesByPeriod = (times) => {
    const periods = {
      manha: [],
      tarde: [],
      noite: [],
    };

    times.forEach((time) => {
      const hour = parseInt(time.split(':')[0]);
      if (hour < 12) {
        periods.manha.push(time);
      } else if (hour < 18) {
        periods.tarde.push(time);
      } else {
        periods.noite.push(time);
      }
    });

    return periods;
  };

  const timePeriods = groupTimesByPeriod(availableTimes);

  // Handler com suporte a modo avulso (1 horário) e pacote (múltiplos horários)
  const handleSlotToggle = (time) => {
    const isSlotSelected = selectedSlots.some((s) => s.date === selectedDate && s.time === time);
    if (bookingMode === 'single') {
      if (isSlotSelected) {
        onSelectSingleSlot ? onSelectSingleSlot(null) : onToggleSlot?.({ date: selectedDate, time });
      } else {
        onSelectTime?.(time);
        onSelectSingleSlot
          ? onSelectSingleSlot({ date: selectedDate, time })
          : onToggleSlot?.({ date: selectedDate, time });
      }
      return;
    }

    if (isSlotSelected) {
      onToggleSlot?.({ date: selectedDate, time });
    } else {
      onSelectTime?.(time);
      onToggleSlot?.({ date: selectedDate, time });
    }
  };

  // Support contact handler
  const handleContactSupport = () => {
    analytics.trackWhatsAppClick({ label: 'datetime_no_slots_whatsapp', source: 'datetime_step' });
    const message = encodeURIComponent(
      `Olá! Estou tentando agendar ${selectedServiceDetails?.name || 'uma consulta'} mas não encontrei horários disponíveis para ${selectedDate ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : 'a data selecionada'}. Podem me ajudar?`
    );
    window.open(`https://wa.me/${CLINIC_CONTACT.whatsappNumber}?text=${message}`, '_blank');
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl border border-[#e4ded5] shadow-xs p-4 sm:p-8 pb-32 sm:pb-8">
      <div className="text-center mb-8">
        <h2 className="font-serif text-2xl sm:text-3xl font-bold mb-3 flex items-center justify-center text-[#1b3c37]">
          <Clock className="w-7 h-7 mr-3 text-[#1b3c37]" />Escolha Data e Horário
        </h2>
        <p className="text-[#262624]/80 text-base sm:text-lg">Selecione o melhor dia e horário para sua consulta</p>
      </div>

      <div className="mb-8 p-5 sm:p-6 bg-[#f8f6f0] rounded-xl border border-[#e4ded5]">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-[#1b3c37] rounded-full flex items-center justify-center flex-shrink-0">
              {professional?.image_url ? (
                <img src={professional.image_url} alt={professional.name} className="w-12 h-12 rounded-full object-cover" width={48} height={48} loading="lazy" />
              ) : (
                <User className="w-6 h-6 text-[#f0ebe1]" />
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#262624]/65">Profissional</p>
              <p className="font-bold text-[#1b3c37]">{professional?.name}</p>
            </div>
          </div>
          {selectedServiceDetails && (
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-[#edf0ed] border border-[#9bab9b]/40 rounded-full flex items-center justify-center flex-shrink-0">
                <CreditCard className="w-6 h-6 text-[#1b3c37]" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#262624]/65">Serviço</p>
                <p className="font-bold text-[#1b3c37]">{selectedServiceDetails.name}</p>
                <p className="text-sm text-[#262624]/80">
                  {selectedServiceDetails.duration_minutes >= 60
                    ? `${Math.floor(selectedServiceDetails.duration_minutes / 60)}h${selectedServiceDetails.duration_minutes % 60 > 0
                      ? ` ${selectedServiceDetails.duration_minutes % 60}min`
                      : ''
                    }`
                    : `${selectedServiceDetails.duration_minutes}min`}
                  {' '}
                  • R$ {parseFloat(selectedServiceDetails.price || 0).toLocaleString('pt-BR', {
                    minimumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>



      {/* Quick Pick Buttons */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-5 h-5 text-[#1b3c37]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#1b3c37]">Atalhos Rápidos</p>
        </div>
        <div className="grid grid-cols-3 gap-2 md:gap-3">
          <motion.button
            type="button"
            onClick={() => handleQuickPick(0)}
            aria-label="Buscar horários disponíveis hoje"
            className="flex flex-col items-center justify-center p-3 md:p-4 rounded-xl border border-[#e4ded5] bg-[#f8f6f0] hover:border-[#1b3c37] hover:bg-[#edf0ed] hover:shadow-sm transition-all group min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37]"
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
          >
            <Sun className="w-5 h-5 md:w-6 md:h-6 text-[#1b3c37] mb-1 group-hover:scale-110 transition-transform" aria-hidden="true" />
            <span className="text-xs md:text-sm font-semibold text-[#1b3c37]">Hoje</span>
          </motion.button>
          <motion.button
            type="button"
            onClick={() => handleQuickPick(1)}
            aria-label="Buscar horários disponíveis a partir de amanhã"
            className="flex flex-col items-center justify-center p-3 md:p-4 rounded-xl border border-[#e4ded5] bg-[#f8f6f0] hover:border-[#1b3c37] hover:bg-[#edf0ed] hover:shadow-sm transition-all group min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37]"
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
          >
            <Sunset className="w-5 h-5 md:w-6 md:h-6 text-[#1b3c37] mb-1 group-hover:scale-110 transition-transform" aria-hidden="true" />
            <span className="text-xs md:text-sm font-semibold text-[#1b3c37]">Amanhã</span>
          </motion.button>
          <motion.button
            type="button"
            onClick={() => handleQuickPick(7)}
            aria-label="Buscar horários disponíveis nesta semana"
            className="flex flex-col items-center justify-center p-3 md:p-4 rounded-xl border border-[#e4ded5] bg-[#f8f6f0] hover:border-[#1b3c37] hover:bg-[#edf0ed] hover:shadow-sm transition-all group min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37]"
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
          >
            <Calendar className="w-5 h-5 md:w-6 md:h-6 text-[#1b3c37] mb-1 group-hover:scale-110 transition-transform" aria-hidden="true" />
            <span className="text-xs md:text-sm font-semibold text-[#1b3c37]">Esta Semana</span>
          </motion.button>
        </div>
      </div>

      {/* Seletor Explícito de Modalidade: Consulta Avulsa vs Pacote */}
      <div className="mb-6">
        <div
          role="radiogroup"
          aria-label="Modalidade de agendamento"
          className="grid grid-cols-2 gap-2 p-1.5 bg-[#f4efe6] rounded-xl border border-[#e4ded5] max-w-lg mx-auto"
        >
          <button
            type="button"
            role="radio"
            aria-checked={bookingMode === 'single'}
            onClick={() => handleModeChange('single')}
            className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all min-h-[44px] ${
              bookingMode === 'single'
                ? 'bg-white text-[#1b3c37] shadow-xs ring-1 ring-[#1b3c37]/20'
                : 'text-[#262624]/70 hover:text-[#1b3c37]'
            }`}
          >
            Consulta Avulsa (1 sessão)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={bookingMode === 'package'}
            onClick={() => handleModeChange('package')}
            className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all min-h-[44px] flex items-center justify-center gap-1.5 ${
              bookingMode === 'package'
                ? 'bg-white text-[#1b3c37] shadow-xs ring-1 ring-[#1b3c37]/20'
                : 'text-[#262624]/70 hover:text-[#1b3c37]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#2d8659] shrink-0" aria-hidden="true" />
            <span>Pacote (2+ sessões)</span>
          </button>
        </div>
      </div>

      {/* Carrinho de Agendamento Múltiplo / Pacote de Sessões (visível apenas no modo Pacote) */}
      {bookingMode === 'package' && (
      <div className={`mb-6 p-3 sm:p-4 bg-[#edf0ed] rounded-2xl border border-[#9bab9b]/50 shadow-xs ${selectedSlots.length === 0 ? 'py-3' : ''}`}>
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 ${selectedSlots.length > 0 ? 'mb-3 pb-3 border-b border-[#9bab9b]/30' : ''}`}>
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 sm:p-2 bg-[#1b3c37] text-[#f0ebe1] rounded-lg shrink-0">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#c9baa3]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-bold text-[#1b3c37] text-sm sm:text-base flex flex-wrap items-center gap-2">
                Pacote de Sessões
                {requestedPackageCount > 1 && selectedSlots.length < requestedPackageCount && (
                  <span className="px-2.5 py-0.5 text-xs font-bold bg-[#f4efe6] text-[#8a6523] border border-[#c9baa3] rounded-full">
                    Meta sugerida: {requestedPackageCount} sessões
                  </span>
                )}
                {selectedSlots.length > 0 && (
                  <span className="px-2.5 py-0.5 text-xs font-extrabold bg-[#2d8659] text-white rounded-full">
                    {selectedSlots.length} {selectedSlots.length === 1 ? 'Sessão' : 'Sessões'}
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#262624]/80 mt-0.5">
                Selecione datas e horários no calendário para reservar seu acompanhamento com pagamento único.
              </p>
            </div>
          </div>
          {selectedSlots.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearSlots}
              className="text-xs text-red-700 hover:text-red-800 hover:bg-red-50 shrink-0 min-h-[44px]"
              aria-label={`Limpar todas as ${selectedSlots.length} sessões selecionadas`}
            >
              Limpar ({selectedSlots.length})
            </Button>
          )}
        </div>

        {/* Lista de Sessões Selecionadas */}
        {selectedSlots.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {selectedSlots.map((slot, index) => (
                <div
                  key={`${slot.date}-${slot.time}`}
                  className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-emerald-300 shadow-xs text-xs font-semibold text-gray-800 animate-in fade-in"
                >
                  <span className="text-[#1b3c37] font-bold">Sessão {index + 1}:</span>
                  <span>
                    {new Date(`${slot.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às {slot.time}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSlot?.(index)}
                    className="text-gray-500 hover:text-red-700 transition-colors ml-1 p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    title="Remover sessão do pacote"
                    aria-label={`Remover sessão ${index + 1} marcada para ${new Date(`${slot.date}T00:00:00`).toLocaleDateString('pt-BR')} às ${slot.time}`}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            {/* Resumo Financeiro do Pacote */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 border-t border-emerald-200/50 text-xs font-medium text-gray-700 gap-1">
              <span>
                Total de Consultas: <strong className="text-emerald-900">{selectedSlots.length}x</strong> ({selectedServiceDetails?.name || 'Psicoterapia'})
              </span>
              <span className="text-sm font-bold text-emerald-950">
                Total do Pacote: R$ {(selectedSlots.length * parseFloat(selectedServiceDetails?.price || 150)).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#1b3c37] italic flex items-center gap-1.5 font-medium">
            Clique em uma ou mais datas no calendário e selecione os horários abaixo para formar seu pacote.
          </p>
        )}
      </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6 mb-6">

        <div>
          {firstAvailableDateInMonth && (
            <div className="mb-3 px-3 py-2 bg-emerald-50/90 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs text-emerald-900 shadow-xs">
              <span className="flex items-center gap-2 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                Próxima data com vagas: <strong className="capitalize">{new Date(`${firstAvailableDateInMonth}T00:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
              </span>
              <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-100/80 px-2 py-0.5 rounded-full">
                {availableSlotsCountByDate[firstAvailableDateInMonth]} {availableSlotsCountByDate[firstAvailableDateInMonth] === 1 ? 'vaga' : 'vagas'}
              </span>
            </div>
          )}

          {availableDatesInMonth.length === 0 && (
            <div className="mb-3 px-3.5 py-2.5 bg-[#f4efe6] border border-[#c9baa3] rounded-xl flex items-center justify-between text-xs text-[#8a6523] shadow-xs">
              <span>Nenhum horário livre em {currentMonth.toLocaleDateString('pt-BR', { month: 'long' })}.</span>
              <button
                type="button"
                onClick={onNextMonth}
                className="font-bold text-[#1b3c37] underline hover:text-[#132d29] min-h-[44px] inline-flex items-center"
              >
                Ver próximo mês →
              </button>
            </div>
          )}

          <div
            ref={calendarRef}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-200"
          >
            <div className="bg-[#1b3c37] text-[#f0ebe1] px-4 py-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={onPrevMonth}
                  disabled={isPrevMonthDisabled()}
                  className={`p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${isPrevMonthDisabled() ? 'opacity-30 cursor-not-allowed' : 'hover:bg-white/20 active:scale-95'
                    }`}
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <h3 className="text-lg font-bold capitalize">
                  {currentMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                </h3>
                <button
                  type="button"
                  onClick={onNextMonth}
                  className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/20 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-center text-xs text-white/90 mt-1">Deslize para mudar de mês</p>
            </div>

            <div className="grid grid-cols-7 gap-1 px-3 py-2 bg-gray-50" role="row" aria-label="Dias da semana">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => (
                <div key={day} className="text-center text-xs font-semibold text-gray-700 py-1" role="columnheader">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5 p-3" role="grid" aria-label="Calendário de dias do mês">
              {getDaysInMonth(currentMonth).map((date, index) => {
                if (!date) {
                  return <div key={`empty-${index}`} className="aspect-square" role="presentation" />;
                }
                const dateString = formatDateToString(date);
                const isSelected = selectedDate === dateString;
                const disabled = isDateDisabled(date);
                const isToday = date.toDateString() === new Date().toDateString();
                const availableCount = availableSlotsCountByDate[dateString] || 0;
                const hasSlots = availableCount > 0;

                return (
                  <motion.button
                    key={dateString}
                    type="button"
                    onClick={() => !disabled && handleSelectDay(dateString)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && handleSelectDay(dateString)}
                    disabled={disabled}
                    aria-label={`Dia ${date.getDate()} de ${currentMonth.toLocaleDateString('pt-BR', { month: 'long' })}${isToday ? ', Hoje' : ''}${hasSlots ? `, ${availableCount} horários disponíveis` : ', sem horários'}`}
                    aria-selected={isSelected}
                    aria-disabled={disabled}
                    role="gridcell"
                    className={`aspect-square rounded-lg flex flex-col items-center justify-center text-sm font-medium transition-all relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] ${disabled
                      ? 'text-gray-400 cursor-not-allowed bg-gray-50/60 border border-transparent'
                      : isSelected
                        ? 'bg-[#1b3c37] text-[#f0ebe1] shadow-lg scale-105 font-bold ring-2 ring-[#1b3c37] ring-offset-1'
                        : isToday
                          ? 'bg-[#f4efe6] text-[#1b3c37] border-2 border-[#c9baa3] hover:bg-[#edf0ed] font-bold'
                          : 'text-[#262624] hover:bg-[#edf0ed] hover:border-[#1b3c37]/50 border border-[#e4ded5] bg-white shadow-xs'
                      }`}
                    whileHover={!disabled ? { scale: 1.05 } : {}}
                    whileTap={!disabled ? { scale: 0.95 } : {}}
                  >
                    <span className="text-base leading-none">{date.getDate()}</span>
                    {isToday && !isSelected && (
                      <span className="text-[9px] text-[#8a6523] font-bold leading-none mt-0.5">Hoje</span>
                    )}
                    {hasSlots && !isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2d8659] mt-1" aria-hidden="true" />
                    )}
                  </motion.button>
                );

              })}
            </div>

            <div className="flex items-center justify-center gap-4 px-3 py-2 bg-[#f8f6f0] border-t border-[#e4ded5] text-xs">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-[#2d8659]" aria-hidden="true" />
                <span className="text-[#262624]/80 font-medium">Com vagas</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 bg-[#1b3c37] rounded flex items-center justify-center text-[#f0ebe1] text-[10px] font-bold" aria-hidden="true">✓</div>
                <span className="text-[#262624]/80 font-medium">Selecionado</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 bg-gray-100 border border-[#e4ded5] rounded" aria-hidden="true" />
                <span className="text-[#262624]/60">Sem horários</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col" id="available-times-section">
          {selectedDate ? (
            <>
              <div className="mb-4">
                <div className="bg-[#edf0ed] rounded-xl p-4 border border-[#9bab9b]/40">
                  <p className="text-base font-semibold text-[#1b3c37] text-center flex items-center justify-center gap-2 capitalize">
                    <Calendar className="w-4 h-4 text-[#2d8659]" aria-hidden="true" />
                    {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      timeZone: 'UTC',
                    })}
                  </p>
                </div>
              </div>

              <div className="flex-1 bg-white rounded-2xl shadow-xs border border-[#e4ded5] p-4">
                <h3 className="text-lg font-semibold text-[#1b3c37] mb-3 flex items-center gap-2" id="available-times-label">
                  <Clock className="w-5 h-5 text-[#2d8659]" aria-hidden="true" />
                  Horários Disponíveis
                </h3>



                {isLoadingTimes ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <motion.div
                      className="w-8 h-8 border-4 border-[#2d8659] border-t-transparent rounded-full"
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    />
                    <span className="mt-3 text-gray-600">Carregando horários...</span>
                  </div>
                ) : availableTimes.length > 0 ? (
                  <>
                    {/* Scarcity Indicator - Few Slots Available */}
                    {availableTimes.length <= 3 && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="mb-4 p-3 bg-[#f4efe6] border border-[#c9baa3] rounded-xl shadow-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <AlertCircle className="w-5 h-5 text-[#8a6523] flex-shrink-0" aria-hidden="true" />
                          <div>
                            <p className="text-sm font-bold text-[#1b3c37]">
                              Últimos horários disponíveis
                            </p>
                            <p className="text-xs text-[#8a6523] font-medium">
                              Apenas {availableTimes.length} {availableTimes.length === 1 ? 'vaga restante' : 'vagas restantes'} para esta data.
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    )}



                    <div className="space-y-4 max-h-96 overflow-y-auto pr-2" role="group" aria-labelledby="available-times-label">
                      {/* Manhã */}
                      {timePeriods.manha.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-2 sticky top-0 bg-white py-1 z-10">
                            <Sun className="w-4 h-4 text-amber-600" aria-hidden="true" />
                            <h4 className="text-sm font-semibold text-gray-800">Manhã</h4>
                            <span className="text-xs text-gray-600">({timePeriods.manha.length} {timePeriods.manha.length === 1 ? 'horário' : 'horários'})</span>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-2 gap-2.5">
                            {timePeriods.manha.map((time) => {
                              const disabled = bookedSlots.includes(time);
                              const isSlotSelected = selectedSlots.some((s) => s.date === selectedDate && s.time === time);
                              return (
                                <motion.button
                                  key={time}
                                  type="button"
                                  onClick={() => !disabled && handleSlotToggle(time)}
                                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && handleSlotToggle(time)}
                                  disabled={disabled}
                                  role={bookingMode === 'package' ? 'checkbox' : 'radio'}
                                  aria-checked={isSlotSelected}
                                  aria-disabled={disabled}
                                  aria-label={`Horário ${time} da manhã${disabled ? ', ocupado' : isSlotSelected ? ', selecionado' : ''}`}
                                  className={`h-14 md:h-12 p-3 rounded-xl border transition-all duration-200 font-medium relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] ${disabled
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200 line-through'
                                    : isSlotSelected
                                      ? 'border-[#1b3c37] bg-[#1b3c37] text-[#f0ebe1] shadow-md font-semibold'
                                      : 'border-[#e4ded5] bg-white text-[#262624] hover:border-[#1b3c37] hover:bg-[#edf0ed] hover:shadow-xs'
                                    }`}
                                  whileHover={!disabled ? { scale: 1.02, y: -2 } : {}}
                                  whileTap={!disabled ? { scale: 0.98 } : {}}
                                  title={disabled ? 'Horário não disponível' : bookingMode === 'package' ? `Adicionar/remover ${time} no pacote` : `Selecionar ${time}`}
                                >
                                  <div className="text-base flex items-center justify-center gap-1.5">
                                    {isSlotSelected && <Check className="w-4 h-4" aria-hidden="true" />}
                                    {time}
                                  </div>
                                  {disabled && <div className="text-xs text-gray-400 mt-1">Ocupado</div>}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Tarde */}
                      {timePeriods.tarde.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-2 sticky top-0 bg-white py-1 z-10">
                            <Sunset className="w-4 h-4 text-[#8a6523]" aria-hidden="true" />
                            <h4 className="text-sm font-semibold text-gray-800">Tarde</h4>
                            <span className="text-xs text-gray-600">({timePeriods.tarde.length} {timePeriods.tarde.length === 1 ? 'horário' : 'horários'})</span>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-2 gap-2.5">
                            {timePeriods.tarde.map((time) => {
                              const disabled = bookedSlots.includes(time);
                              const isSlotSelected = selectedSlots.some((s) => s.date === selectedDate && s.time === time);
                              return (
                                <motion.button
                                  key={time}
                                  type="button"
                                  onClick={() => !disabled && handleSlotToggle(time)}
                                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && handleSlotToggle(time)}
                                  disabled={disabled}
                                  role={bookingMode === 'package' ? 'checkbox' : 'radio'}
                                  aria-checked={isSlotSelected}
                                  aria-disabled={disabled}
                                  aria-label={`Horário ${time} da tarde${disabled ? ', ocupado' : isSlotSelected ? ', selecionado' : ''}`}
                                  className={`h-14 md:h-12 p-3 rounded-xl border transition-all duration-200 font-medium relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] ${disabled
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200 line-through'
                                    : isSlotSelected
                                      ? 'border-[#1b3c37] bg-[#1b3c37] text-[#f0ebe1] shadow-md font-semibold'
                                      : 'border-[#e4ded5] bg-white text-[#262624] hover:border-[#1b3c37] hover:bg-[#edf0ed] hover:shadow-xs'
                                    }`}
                                  whileHover={!disabled ? { scale: 1.02, y: -2 } : {}}
                                  whileTap={!disabled ? { scale: 0.98 } : {}}
                                  title={disabled ? 'Horário não disponível' : bookingMode === 'package' ? `Adicionar/remover ${time} no pacote` : `Selecionar ${time}`}
                                >
                                  <div className="text-base flex items-center justify-center gap-1.5">
                                    {isSlotSelected && <Check className="w-4 h-4" aria-hidden="true" />}
                                    {time}
                                  </div>
                                  {disabled && <div className="text-xs text-gray-400 mt-1">Ocupado</div>}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Noite */}
                      {timePeriods.noite.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-2 sticky top-0 bg-white py-1 z-10">
                            <Moon className="w-4 h-4 text-[#1b3c37]" aria-hidden="true" />
                            <h4 className="text-sm font-semibold text-gray-800">Noite</h4>
                            <span className="text-xs text-gray-600">({timePeriods.noite.length} {timePeriods.noite.length === 1 ? 'horário' : 'horários'})</span>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-2 gap-2.5">
                            {timePeriods.noite.map((time) => {
                              const disabled = bookedSlots.includes(time);
                              const isSlotSelected = selectedSlots.some((s) => s.date === selectedDate && s.time === time);
                              return (
                                <motion.button
                                  key={time}
                                  type="button"
                                  onClick={() => !disabled && handleSlotToggle(time)}
                                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && handleSlotToggle(time)}
                                  disabled={disabled}
                                  role={bookingMode === 'package' ? 'checkbox' : 'radio'}
                                  aria-checked={isSlotSelected}
                                  aria-disabled={disabled}
                                  aria-label={`Horário ${time} da noite${disabled ? ', ocupado' : isSlotSelected ? ', selecionado' : ''}`}
                                  className={`h-14 md:h-12 p-3 rounded-xl border transition-all duration-200 font-medium relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] ${disabled
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200 line-through'
                                    : isSlotSelected
                                      ? 'border-[#1b3c37] bg-[#1b3c37] text-[#f0ebe1] shadow-md font-semibold'
                                      : 'border-[#e4ded5] bg-white text-[#262624] hover:border-[#1b3c37] hover:bg-[#edf0ed] hover:shadow-xs'
                                    }`}
                                  whileHover={!disabled ? { scale: 1.02, y: -2 } : {}}
                                  whileTap={!disabled ? { scale: 0.98 } : {}}
                                  title={disabled ? 'Horário não disponível' : bookingMode === 'package' ? `Adicionar/remover ${time} no pacote` : `Selecionar ${time}`}
                                >
                                  <div className="text-base flex items-center justify-center gap-1.5">
                                    {isSlotSelected && <Check className="w-4 h-4" aria-hidden="true" />}
                                    {time}
                                  </div>
                                  {disabled && <div className="text-xs text-gray-400 mt-1">Ocupado</div>}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  /* Empty State - No Times Available */
                  <div className="text-center py-12 bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl border-2 border-dashed border-gray-300">
                    <CalendarX className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-xl font-bold text-gray-900 mb-2">
                      Nenhum horário disponível
                    </h3>
                    <p className="text-gray-600 mb-6 max-w-md mx-auto">
                      Não encontramos horários livres para{' '}
                      {selectedDate && (
                        <strong>
                          {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR', {
                            day: 'numeric',
                            month: 'long',
                            timeZone: 'UTC',
                          })}
                        </strong>
                      )}.
                      Tente selecionar outra data ou entre em contato conosco.
                    </p>

                    {/* Suggestions */}
                    <div className="mb-6 p-4 bg-[#f8f6f0] border border-[#e4ded5] rounded-xl max-w-md mx-auto text-left">
                      <div className="flex items-start gap-2.5">
                        <Lightbulb className="w-5 h-5 text-[#2d8659] flex-shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="text-sm text-[#1b3c37]">
                          <p className="font-semibold mb-1">Sugestões:</p>
                          <ul className="list-disc list-inside space-y-1 text-[#262624]/80">
                            <li>Tente datas nos próximos 7-14 dias</li>
                            <li>Manhãs e tardes têm mais opções</li>
                            <li>Terças e quintas são populares</li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                      <Button
                        variant="outline"
                        onClick={() => onSelectDate?.('')}
                        className="border-[#1b3c37]/40 text-[#1b3c37] hover:bg-[#edf0ed] min-h-[44px]"
                      >
                        <Calendar className="w-4 h-4 mr-2" aria-hidden="true" />
                        Escolher outra data
                      </Button>
                      <Button
                        onClick={handleContactSupport}
                        className="bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] min-h-[44px]"
                      >
                        <MessageCircle className="w-4 h-4 mr-2" aria-hidden="true" />
                        Falar com suporte
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 bg-gray-50 rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center p-8">
              <div className="text-center">
                <Calendar className="w-12 h-12 text-gray-400 mx-auto mb-3" aria-hidden="true" />
                <p className="text-gray-700 font-medium mb-1">Selecione uma data para continuar</p>
                <p className="text-sm text-gray-600">Os horários disponíveis serão exibidos aqui.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 pt-6 border-t flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="text-sm text-gray-700">
          {selectedSlots.length > 1 ? (
            <span>
              Você selecionou <strong className="text-emerald-900">{selectedSlots.length} consultas</strong> para o seu pacote.
            </span>
          ) : selectedSlots.length === 1 ? (
            <span>
              Você selecionou <strong>{new Date(`${selectedSlots[0].date}T00:00:00`).toLocaleDateString('pt-BR')}</strong> às{' '}
              <strong>{selectedSlots[0].time}</strong>
            </span>
          ) : selectedDate && selectedTime ? (
            <span>
              Você selecionou <strong>{new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR')}</strong> às{' '}
              <strong>{selectedTime}</strong>
            </span>
          ) : (
            <span>Escolha a data e o horário para avançar.</span>
          )}
        </div>
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
          <Button variant="outline" onClick={onBack} className="w-full md:w-auto min-h-[44px]">
            Voltar
          </Button>
          <Button
            onClick={onNext}
            disabled={selectedSlots.length === 0 && (!selectedDate || !selectedTime)}
            className="w-full md:w-auto bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Continuar {selectedSlots.length > 1 ? `(${selectedSlots.length} Sessões)` : ''}
          </Button>
        </div>
      </div>

    </motion.div>
  );
};

export default DateTimeStep;
