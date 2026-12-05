import React from 'react';
import { Lock, CheckCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';

const CheckoutPaymentMethodSelector = ({
    paymentMethods,
    selectedMethod,
    onSelectMethod,
    processing,
    creditCoversTotal
}) => {
    return (
        <Card className="p-5 sm:p-6 mb-6 border-[#e4ded5] bg-white shadow-xs rounded-2xl">
            <h2 className="text-xl font-bold text-[#1b3c37] mb-4 flex items-center">
                <Lock className="w-5 h-5 mr-2 text-[#2d8659]" />
                Escolha o método de pagamento
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {paymentMethods.map((method) => (
                    <button
                        key={method.id}
                        type="button"
                        onClick={() => onSelectMethod(method.id)}
                        disabled={!method.available || processing || creditCoversTotal}
                        className={`p-4 rounded-xl border-2 transition-all relative text-left min-h-[72px] ${
                            selectedMethod === method.id
                                ? 'border-[#1b3c37] bg-[#edf0ed]/60 ring-1 ring-[#1b3c37]/20'
                                : 'border-[#e4ded5] bg-white hover:border-[#1b3c37]/40 hover:bg-[#f8f6f0]/60'
                        } ${!method.available ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        {method.badge && (
                            <span className="absolute top-2.5 right-2.5 text-[10px] font-bold uppercase bg-[#2d8659]/10 text-[#1e6b44] px-2 py-0.5 rounded-full border border-[#2d8659]/30">
                                {method.badge}
                            </span>
                        )}
                        <div className="flex items-center gap-3">
                            <div className="text-[#1b3c37]">{method.icon}</div>
                            <div className="text-left">
                                <p className="font-semibold text-[#1b3c37]">{method.name}</p>
                                <p className="text-xs text-[#262624]/70">{method.description}</p>
                            </div>
                        </div>
                    </button>
                ))}
            </div>

            {(selectedMethod === 'credit_card' || selectedMethod === 'debit_card') && (
                <div className="mt-6 bg-[#edf0ed]/70 border border-[#9bab9b]/40 rounded-xl p-4">
                    <h4 className="font-semibold text-[#1b3c37] mb-2 flex items-center">
                        <CheckCircle className="w-4 h-4 mr-2 text-[#2d8659]" />
                        Opção Segura: Formulário de Cartão Integrado
                    </h4>
                    <ul className="text-sm text-[#262624]/85 space-y-1 mb-3">
                        <li>• Pague diretamente sem sair do site</li>
                        <li>• Formulário integrado e protegido por SSL</li>
                        <li>• Tokenização instantânea via Mercado Pago SDK</li>
                        <li>• Compatível com Visa, Master, Elo, Hipercard e Amex</li>
                    </ul>
                    <p className="text-xs text-[#1b3c37]/80 italic">
                        Ou escolha a opção tradicional via redirect seguro do Mercado Pago
                    </p>
                </div>
            )}

            {selectedMethod === 'pix' && (
                <div className="mt-6 bg-[#f4efe6] border border-[#c9baa3] rounded-xl p-4">
                    <p className="text-sm text-[#1b3c37]">
                        <strong>PIX é instantâneo:</strong> após o pagamento, seu agendamento será confirmado automaticamente em segundos.
                    </p>
                </div>
            )}

            {selectedMethod === 'bank_transfer' && (
                <div className="mt-6 bg-[#f4efe6] border border-[#c9baa3] rounded-xl p-4">
                    <p className="text-sm text-[#8a6523]">
                        <strong>Atenção:</strong> o boleto bancário pode levar até 2 dias úteis para compensação.
                    </p>
                </div>
            )}
        </Card>
    );
};

export default CheckoutPaymentMethodSelector;
