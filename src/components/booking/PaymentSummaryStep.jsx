import React from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Calendar, Check, CheckCircle, Clock, CreditCard, MessageCircle, Shield, User, Zap } from 'lucide-react';
import { isFeatureEnabled } from '@/lib/paymentFeatureFlags';

const PaymentSummaryStep = ({
  professionals = [],
  selectedProfessional,
  serviceDetails,
  selectedDate,
  selectedTime,
  selectedSlots = [],
  meetingPlatform,
  paymentSecurityHighlights = [],
  acceptTermsField = {},
  acceptTermsError,
  onBack,
  onSubmit,
  onSupport,
  isSubmitting,
  canSubmit,
  submitButtonTitle,
}) => {
  const isImplicitTerms = isFeatureEnabled('CRO_IMPLICIT_TERMS');
  const effectiveCanSubmit = isImplicitTerms ? true : canSubmit;

  const isPackage = selectedSlots.length > 1;
  const unitPrice = parseFloat(serviceDetails?.price || 150);
  const totalPrice = isPackage ? selectedSlots.length * unitPrice : unitPrice;

  const professional = professionals.find((prof) => prof.id === selectedProfessional);
  const formattedDate = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
    : 'Selecione a data';

  const serviceDuration = (() => {
    if (!serviceDetails?.duration_minutes) return null;
    const minutes = serviceDetails.duration_minutes;
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const remaining = minutes % 60;
      return `${hours}h${remaining > 0 ? ` ${remaining}min` : ''}`;
    }
    return `${minutes}min`;
  })();

  const formatPrice = (value) =>
    parseFloat(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl border border-[#e4ded5] shadow-xs p-5 sm:p-8 pb-28 sm:pb-8">
      <div className="text-center mb-6 sm:mb-8">
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#1b3c37] mb-2 sm:mb-3 flex items-center justify-center gap-3">
          Tudo pronto para o seu encontro de cuidado
        </h2>
        <p className="text-[#262624]/80 text-sm sm:text-base">Confira os detalhes abaixo antes de reservar o seu horário</p>
      </div>

      {/* Container Estilo Ticket */}
      <div className="bg-white rounded-2xl border border-[#e4ded5] shadow-xs overflow-hidden mb-6">
        {/* Top Header */}
        <div className="bg-[#f8f6f0] px-6 py-4 border-b border-[#e4ded5] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-[#2d8659]" />
            <h3 className="font-bold text-[#1b3c37]">
              {isPackage ? `Resumo do Pacote (${selectedSlots.length} Sessões)` : 'Resumo do Agendamento'}
            </h3>
          </div>
          {isPackage && (
            <span className="px-2.5 py-1 bg-[#2d8659]/10 text-[#1e6b44] border border-[#2d8659]/25 font-extrabold text-xs rounded-full">
              Pacote Promocional
            </span>
          )}
        </div>
        
        {/* Detalhes do Agendamento */}
        <div className="p-6 grid sm:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <User className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-gray-600 font-semibold uppercase tracking-wider mb-0.5">Profissional</p>
                <p className="font-semibold text-gray-900">{professional?.name || 'Selecione um profissional'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CreditCard className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-gray-600 font-semibold uppercase tracking-wider mb-0.5">Serviço</p>
                <p className="font-semibold text-gray-900">
                  {serviceDetails?.name || 'Selecione o serviço'}
                  {isPackage && <span className="text-emerald-700 font-bold block text-sm mt-0.5">({selectedSlots.length} Consultas)</span>}
                </p>
                {serviceDuration && <p className="text-sm text-gray-700 mt-1">Duração por sessão: {serviceDuration}</p>}
              </div>
            </div>
          </div>
          <div className="space-y-4">
            {isPackage ? (
              <div className="flex items-start gap-3">
                <Calendar className="w-5 h-5 text-[#1b3c37] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-gray-600 font-semibold uppercase tracking-wider mb-1">Sessões Agendadas ({selectedSlots.length})</p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {selectedSlots.map((slot, index) => (
                      <div key={`${slot.date}-${slot.time}`} className="text-xs font-bold text-gray-800 bg-emerald-50 px-2.5 py-1.5 rounded border border-emerald-200 flex items-center justify-between gap-2">
                        <span>Sessão {index + 1}:</span>
                        <span className="text-emerald-950 font-bold">
                          {new Date(`${slot.date}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })} às {slot.time}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <Calendar className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-gray-600 font-semibold uppercase tracking-wider mb-0.5">Data</p>
                    <p className="font-semibold text-gray-900">{formattedDate}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-gray-600 font-semibold uppercase tracking-wider mb-0.5">Horário</p>
                    <p className="font-semibold text-gray-900">{selectedTime || 'Escolha um horário'}</p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Linha Tracejada Estilo Ticket */}
        <div className="relative flex items-center justify-center h-4">
           <div className="absolute left-[-10px] w-5 h-5 rounded-full bg-white border-r border-[#e4ded5] z-10"></div>
           <div className="w-full border-t-2 border-dashed border-[#e4ded5]"></div>
           <div className="absolute right-[-10px] w-5 h-5 rounded-full bg-white border-l border-[#e4ded5] z-10"></div>
        </div>

        {/* Valor Total */}
        <div className="p-6 bg-[#f8f6f0] flex items-center justify-between">
           <div>
             <span className="text-[#262624]/80 font-medium block">Valor total a pagar:</span>
             {isPackage && <span className="text-xs text-[#262624]/65">({selectedSlots.length}x de R$ {formatPrice(unitPrice)})</span>}
           </div>
           <span className="text-3xl font-bold text-[#2d8659]">R$ {formatPrice(totalPrice)}</span>
        </div>
      </div>

      <div className="mb-6 p-4 bg-[#edf0ed]/70 rounded-2xl border border-[#9bab9b]/40 flex items-start gap-3" role="note">
        <Zap className="w-5 h-5 text-[#1b3c37] mt-0.5 shrink-0" />
        <p className="text-sm text-[#1b3c37] leading-relaxed font-medium">
          {isPackage
            ? 'Após a confirmação, suas Salas Virtuais Seguras Doxologos estarão disponíveis direto na sua Área do Paciente (sem precisar instalar aplicativos). O atendimento é 100% individual, confidencial e seguro.'
            : 'Após a confirmação, sua Sala Virtual Segura Doxologos estará disponível direto na sua Área do Paciente (sem precisar instalar aplicativos). O atendimento é 100% individual, confidencial e seguro.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 mb-6">
        <div className="flex items-center gap-2 text-[#1b3c37]">
          <Shield className="w-4 h-4 text-[#2d8659]" />
          <span className="text-xs font-semibold uppercase tracking-wider">Pagamento Seguro</span>
        </div>
        {paymentSecurityHighlights.slice(0, 2).map((highlight) => {
          const Icon = highlight.icon || Shield;
          return (
            <div key={highlight.title} className="flex items-center gap-2 text-[#262624]/75">
              <Icon className="w-4 h-4 text-[#2d8659]" />
              <span className="text-xs font-medium">{highlight.title}</span>
            </div>
          );
        })}
      </div>

      {!isImplicitTerms && (
        <div className="flex flex-col gap-1 mb-6 bg-[#f4efe6]/70 p-4 rounded-2xl border border-[#c9baa3]">
          <div className="flex items-center gap-3 min-h-[44px]">
            <input
              type="checkbox"
              id="acceptTerms"
              aria-describedby={acceptTermsError ? "acceptTermsError" : undefined}
              aria-invalid={!!acceptTermsError}
              className="w-5 h-5 text-[#1b3c37] border-[#c9baa3] rounded focus:ring-2 focus:ring-[#1b3c37] focus:ring-offset-2 cursor-pointer"
              {...acceptTermsField}
            />
            <label htmlFor="acceptTerms" className="text-sm text-[#1b3c37] font-medium cursor-pointer select-none">
              Estou ciente do sigilo profissional absoluto e concordo com os{' '}
              <a
                href="/termos-e-condicoes"
                target="_blank"
                rel="noreferrer"
                className="text-[#1b3c37] hover:text-[#2d8659] underline font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1b3c37] rounded"
                aria-label="Termos de Cuidado e Atendimento (abre em uma nova aba)"
              >
                Termos de Cuidado e Atendimento
              </a>
            </label>
          </div>
          {acceptTermsError && (
            <p id="acceptTermsError" role="alert" className="text-red-700 text-sm ml-8 mt-1 font-medium">
              {acceptTermsError}
            </p>
          )}
        </div>
      )}

      {/* Botões de Ação - Sticky no Mobile para garantir CTA sempre visível acima da dobra */}
      <div className="fixed bottom-0 left-0 right-0 p-3 bg-[#f8f6f0]/95 backdrop-blur-md border-t border-[#e4ded5] shadow-2xl z-40 sm:static sm:bg-transparent sm:p-0 sm:border-0 sm:shadow-none sm:z-auto">
        <div className="container max-w-4xl mx-auto flex flex-col sm:flex-row items-center gap-3">
          <Button
            onClick={onBack}
            variant="outline"
            aria-label="Voltar para a etapa anterior"
            className="hidden sm:inline-flex rounded-full min-h-[44px] px-6 border-[#e4ded5] text-[#1b3c37] hover:bg-[#f8f6f0]"
          >
            Voltar
          </Button>
          <motion.div
            whileHover={!isSubmitting && effectiveCanSubmit ? { scale: 1.02, y: -1 } : {}}
            whileTap={!isSubmitting && effectiveCanSubmit ? { scale: 0.98 } : {}}
            className="w-full flex-1"
          >
            <Button
              onClick={onSubmit}
              disabled={isSubmitting || !effectiveCanSubmit}
              aria-label={
                isSubmitting
                  ? 'Preparando seu horário com carinho...'
                  : submitButtonTitle || (isPackage ? `Garantir Meu Horário de Cuidado por R$ ${formatPrice(totalPrice)}` : 'Garantir Meu Horário de Cuidado')
              }
              className="w-full bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] py-3.5 sm:py-6 rounded-full font-bold shadow-lg shadow-[#1b3c37]/20 hover:shadow-xl hover:shadow-[#1b3c37]/30 transition-all text-base disabled:opacity-50 disabled:cursor-not-allowed min-h-[48px]"
            >
              {isSubmitting
                ? 'Preparando seu horário...'
                : submitButtonTitle || (isPackage ? `Garantir Meu Horário de Cuidado (R$ ${formatPrice(totalPrice)})` : 'Garantir Meu Horário de Cuidado')}
            </Button>
          </motion.div>
          {onSupport && (
            <Button
              onClick={onSupport}
              variant="outline"
              aria-label="Fale conosco no WhatsApp para tirar dúvidas"
              className="inline-flex w-full sm:w-auto justify-center rounded-full border-[#2d8659] text-[#1e6b44] hover:bg-[#edf0ed] min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4 mr-2" />
              Dúvidas? Fale no WhatsApp
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default PaymentSummaryStep;
