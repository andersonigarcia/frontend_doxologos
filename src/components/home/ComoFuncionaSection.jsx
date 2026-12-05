import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, MessageCircle, Mail, Phone, ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import analytics from '@/lib/analytics';

/**
 * Touch-Optimized "Como Funciona" Component
 * Swipe horizontal para mobile, grid para desktop
 */

const steps = [
    {
        icon: Calendar,
        title: '1. Agende',
        description: 'Escolha o profissional, serviço e horário ideal',
        target: '/agendamento',
        tone: 'primary'
    },
    {
        icon: MessageCircle,
        title: '2. Pagamento',
        description: 'Realize o pagamento via PIX ou Cartão com segurança',
        target: '/agendamento',
        tone: 'soft'
    },
    {
        icon: Mail,
        title: '3. Confirmação',
        description: 'Acesso à Sala Virtual liberado na Área do Paciente',
        target: '/area-do-paciente',
        tone: 'primary'
    },
    {
        icon: Phone,
        title: '4. Atendimento',
        description: 'Participe da sessão online direto no navegador com sigilo',
        target: '/area-do-paciente',
        tone: 'soft'
    }
];

const ComoFuncionaSection = () => {
    const navigate = useNavigate();
    const [currentStep, setCurrentStep] = useState(0);
    const [touchStart, setTouchStart] = useState(0);
    const [touchEnd, setTouchEnd] = useState(0);

    // Mínimo de swipe para mudar de card (50px)
    const minSwipeDistance = 50;

    const handleTouchStart = (e) => {
        setTouchEnd(0); // Reset
        setTouchStart(e.targetTouches[0].clientX);
    };

    const handleTouchMove = (e) => {
        setTouchEnd(e.targetTouches[0].clientX);
    };

    const handleTouchEnd = () => {
        if (!touchStart || !touchEnd) return;

        const distance = touchStart - touchEnd;
        const isLeftSwipe = distance > minSwipeDistance;
        const isRightSwipe = distance < -minSwipeDistance;

        if (isLeftSwipe && currentStep < steps.length - 1) {
            setCurrentStep(currentStep + 1);
        }
        if (isRightSwipe && currentStep > 0) {
            setCurrentStep(currentStep - 1);
        }
    };

    const nextStep = () => {
        if (currentStep < steps.length - 1) {
            setCurrentStep(currentStep + 1);
        }
    };

    const prevStep = () => {
        if (currentStep > 0) {
            setCurrentStep(currentStep - 1);
        }
    };

    const goToStep = (index) => {
        setCurrentStep(index);
    };

    const handleStepClick = (target) => {
        if (target) {
            if (target === '/agendamento') {
                try {
                    analytics.trackEvent('cta_click', {
                        event_category: 'Conversion',
                        event_label: 'agendar_consulta',
                        page_section: 'como_funciona'
                    });
                } catch (e) {}
            }
            navigate(target);
        }
    };

    const toneClasses = {
        primary: 'bg-[#1b3c37] text-[#c9baa3] shadow-sm',
        soft: 'bg-[#2d8659] text-white shadow-sm',
    };

    return (
        <section id="como-funciona" className="py-12 sm:py-20 bg-[#f4efe6]/70">
            <div className="container mx-auto px-4">
                <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    className="text-center mb-8 sm:mb-16"
                >
                    <h2 className="font-serif text-3xl sm:text-4xl font-bold mb-3 sm:mb-4 text-[#1b3c37]">Como Funciona o Atendimento</h2>
                    <p className="text-lg sm:text-xl text-[#262624]/75">Simples, rápido e seguro</p>
                </motion.div>

                {/* Mobile: Swipe Cards */}
                <div className="md:hidden">
                    <div
                        className="relative overflow-hidden"
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                    >
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={currentStep}
                                initial={{ opacity: 0, x: 100 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -100 }}
                                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                                className="bg-white rounded-2xl shadow-lg p-8 min-h-[320px] flex flex-col"
                            >
                                {/* Ícone */}
                                <div className={`w-16 h-16 ${toneClasses[steps[currentStep].tone]} rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm`}>
                                    {React.createElement(steps[currentStep].icon, { className: "w-8 h-8" })}
                                </div>

                                {/* Título */}
                                <h3 className="text-2xl font-bold mb-4 text-center text-gray-900">
                                    {steps[currentStep].title}
                                </h3>

                                {/* Descrição */}
                                <p className="text-gray-600 text-center text-lg mb-6 flex-grow">
                                    {steps[currentStep].description}
                                </p>

                                {/* Indicador de progresso */}
                                <div className="flex justify-center gap-2 mb-6">
                                    {steps.map((_, index) => (
                                        <button
                                            key={index}
                                            onClick={() => goToStep(index)}
                                            className={`h-2 rounded-full transition-all touch-manipulation ${index === currentStep
                                                ? 'w-8 bg-[#1b3c37]'
                                                : 'w-2 bg-[#c9baa3]'
                                                }`}
                                            aria-label={`Ir para passo ${index + 1}`}
                                        />
                                    ))}
                                </div>

                                {/* Navegação */}
                                <div className="flex gap-3">
                                    <button
                                        onClick={prevStep}
                                        disabled={currentStep === 0}
                                        className="flex-1 py-3 px-4 rounded-lg border-2 border-gray-300 text-gray-700 font-medium
                      disabled:opacity-30 disabled:cursor-not-allowed
                      active:scale-95 transition-all touch-manipulation"
                                        aria-label="Passo anterior"
                                    >
                                        <ChevronLeft className="w-5 h-5 mx-auto" />
                                    </button>

                                    {currentStep < steps.length - 1 ? (
                                        <button
                                            onClick={nextStep}
                                            className="flex-1 py-3 px-6 rounded-lg bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] font-semibold
                        active:scale-95 transition-all touch-manipulation shadow-md"
                                        >
                                            Próximo
                                            <ChevronRight className="w-5 h-5 inline ml-2" />
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => handleStepClick('/agendamento')}
                                            className="flex-1 py-3 px-6 rounded-lg bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] font-semibold
                        active:scale-95 transition-all touch-manipulation shadow-md"
                                        >
                                            <Calendar className="w-5 h-5 inline mr-2" />
                                            Agendar Agora
                                        </button>
                                    )}
                                </div>
                            </motion.div>
                        </AnimatePresence>

                        {/* Dica de swipe */}
                        <p className="text-center text-sm text-[#262624]/60 mt-4">
                            👆 Deslize para navegar entre os passos
                        </p>
                    </div>
                </div>

                {/* Desktop: Grid tradicional */}
                <div className="hidden md:grid md:grid-cols-4 gap-8">
                    {steps.map((step, index) => (
                        <motion.button
                            key={step.title}
                            initial={{ opacity: 0, y: 30 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: index * 0.1 }}
                            type="button"
                            onClick={() => handleStepClick(step.target)}
                            className="text-center p-6 rounded-2xl hover:shadow-md hover:border-[#2d8659]/40 transition-all bg-white border border-[#e4ded5] w-full 
                focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b3c37]"
                            aria-label={`Ir para ${step.title}`}
                        >
                            <div className={`w-14 h-14 ${toneClasses[step.tone]} rounded-2xl flex items-center justify-center mx-auto mb-4`}>
                                {React.createElement(step.icon, { className: "w-7 h-7" })}
                            </div>
                            <h3 className="text-lg font-bold mb-2 text-[#1b3c37]">{step.title}</h3>
                            <p className="text-[#262624]/80 leading-relaxed text-sm">{step.description}</p>
                        </motion.button>
                    ))}
                </div>

                {/* CTA sempre visível em mobile */}
                <div className="md:hidden mt-8">
                    <Button
                        onClick={() => handleStepClick('/agendamento')}
                        size="lg"
                        className="w-full bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] text-lg py-6 shadow-md"
                    >
                        <Calendar className="w-5 h-5 mr-2" />
                        Pular e Agendar Agora
                    </Button>
                </div>
            </div>
        </section>
    );
};

export default ComoFuncionaSection;
