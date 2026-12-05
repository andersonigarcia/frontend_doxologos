import React from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';

const CheckoutTcleCard = ({
    acceptedTcle,
    setAcceptedTcle,
    highlightWarning = false
}) => {
    return (
        <Card
            id="checkout-tcle-card"
            className={`p-4 mb-4 rounded-2xl transition-all ${
                highlightWarning && !acceptedTcle
                    ? 'border-2 border-red-400 bg-red-50/70 ring-2 ring-red-200'
                    : 'border-[#c9baa3] bg-[#f4efe6]/70'
            }`}
        >
            <label className="flex items-start gap-3 cursor-pointer">
                <input
                    type="checkbox"
                    id="tcle-checkbox"
                    data-testid="tcle-checkbox"
                    checked={acceptedTcle}
                    onChange={(e) => setAcceptedTcle(e.target.checked)}
                    aria-invalid={highlightWarning && !acceptedTcle}
                    className="mt-1 h-4 w-4 rounded border-[#c9baa3] text-[#1b3c37] focus:ring-[#1b3c37]"
                />
                <span className="text-xs text-[#1b3c37] leading-relaxed">
                    Estou ciente de que meu atendimento é 100% confidencial sob <strong>sigilo ético profissional</strong> e concordo com os <strong>Termos de Cuidado e Política de Reagendamento</strong> (reagende gratuitamente até 24h antes).{' '}
                    <Link to="/termos-e-condicoes" target="_blank" className="underline font-semibold hover:text-[#2d8659]">
                        Ver termos completos
                    </Link>
                </span>
            </label>
            {highlightWarning && !acceptedTcle && (
                <p role="alert" className="mt-2 ml-7 text-xs font-semibold text-red-700">
                    Confirme esta caixa de consentimento (TCLE / CFP) para liberar o pagamento.
                </p>
            )}
        </Card>
    );
};

export default CheckoutTcleCard;
