import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DoxologosLogo from '@/components/brand/DoxologosLogo';

const CheckoutHeader = ({ onBack }) => {
    return (
        <header className="bg-[#f8f6f0] border-b border-[#e4ded5] shadow-xs sticky top-0 z-50">
            <nav className="container mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
                <Link to="/" className="flex items-center space-x-2" aria-label="Doxologos - Página inicial">
                    <DoxologosLogo className="h-9 md:h-10 w-auto" />
                </Link>
                <div className="flex items-center gap-3">
                    <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#edf0ed] border border-[#9bab9b]/40 text-xs font-semibold text-[#1b3c37]">
                        <Lock className="w-3.5 h-3.5 text-[#2d8659]" aria-hidden="true" />
                        Ambiente Seguro
                    </span>
                    <Button
                        variant="outline"
                        className="border-[#1b3c37]/40 text-[#1b3c37] hover:bg-[#1b3c37] hover:text-[#f0ebe1] min-h-[40px]"
                        onClick={onBack}
                    >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Voltar
                    </Button>
                </div>
            </nav>
        </header>
    );
};

export default CheckoutHeader;
