import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Shield, Users, Clock, Award, CheckCircle, Lock } from 'lucide-react';

/**
 * Compact Trust Indicators - Mobile-First
 * Carrossel horizontal de badges de confiança com identidade visual Doxologos
 */

const trustIndicators = [
    {
        icon: Clock,
        value: '50 min',
        label: 'Sessão Online',
        badgeClass: 'bg-[#1b3c37] text-[#f0ebe1]',
        valueClass: 'text-[#1b3c37]'
    },
    {
        icon: Users,
        value: '280+',
        label: 'Consultas',
        badgeClass: 'bg-[#2d8659] text-white',
        valueClass: 'text-[#1e6b44]'
    },
    {
        icon: Shield,
        value: 'CRP',
        label: 'Registrado',
        badgeClass: 'bg-[#1b3c37] text-[#c9baa3]',
        valueClass: 'text-[#1b3c37]'
    },
    {
        icon: Lock,
        value: 'LGPD',
        label: 'Compliant',
        badgeClass: 'bg-[#b89352] text-white',
        valueClass: 'text-[#8a6523]'
    },
    {
        icon: Award,
        value: '100%',
        label: 'Sigilo CFP',
        badgeClass: 'bg-[#2d8659] text-white',
        valueClass: 'text-[#1e6b44]'
    },
    {
        icon: CheckCircle,
        value: '24h',
        label: 'Resposta',
        badgeClass: 'bg-[#b89352] text-white',
        valueClass: 'text-[#8a6523]'
    }
];

const TrustIndicatorsSection = () => {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isAutoPlaying, setIsAutoPlaying] = useState(true);

    // Auto-rotate a cada 3 segundos
    useEffect(() => {
        if (!isAutoPlaying) return;

        const interval = setInterval(() => {
            setCurrentIndex((prev) => (prev + 1) % trustIndicators.length);
        }, 3000);

        return () => clearInterval(interval);
    }, [isAutoPlaying]);

    const handleIndicatorClick = (index) => {
        setCurrentIndex(index);
        setIsAutoPlaying(false);

        // Retomar auto-play após 10 segundos
        setTimeout(() => setIsAutoPlaying(true), 10000);
    };

    return (
        <section className="py-8 sm:py-12 bg-white border-y border-[#e4ded5]">
            <div className="container mx-auto px-4">
                {/* Mobile: Carrossel */}
                <div className="md:hidden">
                    <motion.div
                        key={currentIndex}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.5 }}
                        className="flex flex-col items-center"
                    >
                        {/* Ícone */}
                        <div className={`w-16 h-16 ${trustIndicators[currentIndex].badgeClass} rounded-2xl flex items-center justify-center mb-4 shadow-md`}>
                            {React.createElement(trustIndicators[currentIndex].icon, {
                                className: "w-8 h-8"
                            })}
                        </div>

                        {/* Valor */}
                        <div className={`text-3xl font-bold mb-1 ${trustIndicators[currentIndex].valueClass}`}>
                            {trustIndicators[currentIndex].value}
                        </div>

                        {/* Label */}
                        <div className="text-base text-[#262624]/80 mb-6">
                            {trustIndicators[currentIndex].label}
                        </div>

                        {/* Indicadores de progresso */}
                        <div className="flex gap-2">
                            {trustIndicators.map((_, index) => (
                                <button
                                    key={index}
                                    onClick={() => handleIndicatorClick(index)}
                                    className={`h-2 rounded-full transition-all touch-manipulation ${index === currentIndex
                                        ? 'w-8 bg-[#2d8659]'
                                        : 'w-2 bg-[#c9baa3]'
                                        }`}
                                    aria-label={`Ver indicador ${index + 1}`}
                                />
                            ))}
                        </div>
                    </motion.div>
                </div>

                {/* Desktop: Grid compacto */}
                <div className="hidden md:grid md:grid-cols-6 gap-4">
                    {trustIndicators.map((indicator, index) => (
                        <motion.div
                            key={indicator.label}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: index * 0.1 }}
                            className="flex flex-col items-center p-4 bg-[#f8f6f0]/70 rounded-xl border border-[#e4ded5] shadow-xs hover:shadow-md hover:bg-white transition-all"
                        >
                            <div className={`w-11 h-11 ${indicator.badgeClass} rounded-xl flex items-center justify-center mb-2.5 shadow-xs`}>
                                {React.createElement(indicator.icon, {
                                    className: "w-5 h-5"
                                })}
                            </div>
                            <div className={`text-2xl font-bold ${indicator.valueClass}`}>
                                {indicator.value}
                            </div>
                            <div className="text-sm text-[#262624]/80 text-center font-medium">
                                {indicator.label}
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* Texto de apoio */}
                <p className="text-center text-sm text-[#262624]/70 mt-6">
                    Ética profissional, acolhimento humano e sigilo clínico em cada sessão
                </p>
            </div>
        </section>
    );
};

export default TrustIndicatorsSection;
