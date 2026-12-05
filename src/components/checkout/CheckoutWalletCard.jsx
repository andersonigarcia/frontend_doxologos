import React from 'react';
import { CreditCard } from 'lucide-react';
import { Card } from '@/components/ui/card';

const CheckoutWalletCard = ({
    creditLoading,
    creditError,
    usingCredit,
    setUsingCredit,
    processing,
    availableCreditAmount,
    creditCoversTotal,
    bookingTotal,
    formatCurrency
}) => {
    return (
        <Card className="p-5 sm:p-6 mb-6 border-[#e4ded5] bg-white shadow-xs rounded-2xl">
            <h2 className="text-xl font-bold text-[#1b3c37] mb-4 flex items-center">
                <CreditCard className="w-5 h-5 mr-2 text-[#2d8659]" />
                Créditos financeiros disponíveis
            </h2>

            {creditLoading ? (
                <div className="flex items-center text-sm text-[#262624]/75">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#1b3c37] mr-2"></div>
                    Carregando saldo...
                </div>
            ) : creditError ? (
                <p className="text-sm text-red-600">{creditError}</p>
            ) : (
                <div className="space-y-4">
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            className="form-checkbox h-5 w-5 text-[#1b3c37] border-[#e4ded5] rounded focus:ring-[#1b3c37]"
                            checked={usingCredit}
                            onChange={(event) => {
                                setUsingCredit(event.target.checked);
                            }}
                            disabled={processing}
                        />
                        <div>
                            <p className="font-semibold text-[#1b3c37]">Desejo utilizar saldo da carteira nesta consulta</p>
                            <p className="text-xs text-[#262624]/70">
                                Saldo disponível: {formatCurrency(availableCreditAmount)}
                            </p>
                        </div>
                    </label>

                    {usingCredit && !creditCoversTotal && (
                        <div className="text-xs text-[#8a6523] mt-2 bg-[#f4efe6] p-3 rounded-xl border border-[#c9baa3]">
                            O saldo da carteira cobre parcialmente o valor da consulta. O restante ({formatCurrency(bookingTotal - availableCreditAmount)}) será cobrado via Mercado Pago.
                        </div>
                    )}
                </div>
            )}
        </Card>
    );
};

export default CheckoutWalletCard;
