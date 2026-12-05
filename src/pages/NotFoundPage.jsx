import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Home, Calendar, User, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DoxologosLogo from '@/components/brand/DoxologosLogo';

/**
 * Página de fallback 404 com identidade visual Doxologos e rotas rápidas de recuperação.
 */
const NotFoundPage = () => {
  return (
    <>
      <Helmet>
        <title>Página não encontrada | Doxologos</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="min-h-screen bg-[#f8f6f0] text-[#262624] flex flex-col">
        <header className="bg-[#f8f6f0]/95 border-b border-[#e4ded5] py-4 px-4">
          <div className="container mx-auto max-w-5xl flex items-center justify-between">
            <Link to="/" aria-label="Doxologos - Página inicial">
              <DoxologosLogo className="h-9 w-auto" />
            </Link>
            <Button asChild variant="outline" className="border-[#1b3c37]/30 text-[#1b3c37] hover:bg-[#1b3c37] hover:text-[#f0ebe1]">
              <Link to="/">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Voltar ao Início
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-[#e4ded5] shadow-sm p-8 sm:p-10 text-center">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#edf0ed] text-[#1b3c37] text-xs font-bold uppercase tracking-wider mb-4">
              Erro 404
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#1b3c37] mb-3">
              Não encontramos esta página
            </h1>
            <p className="text-sm sm:text-base text-[#262624]/80 leading-relaxed mb-8">
              O endereço que você acessou pode ter sido movido ou não está mais disponível. Você pode continuar sua jornada por um dos caminhos abaixo:
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button asChild className="flex-1 bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] h-11 font-semibold">
                <Link to="/">
                  <Home className="w-4 h-4 mr-2" />
                  Página Inicial
                </Link>
              </Button>
              <Button asChild variant="outline" className="flex-1 border-[#1b3c37] text-[#1b3c37] hover:bg-[#1b3c37] hover:text-[#f0ebe1] h-11 font-semibold">
                <Link to="/agendamento">
                  <Calendar className="w-4 h-4 mr-2" />
                  Agendar Consulta
                </Link>
              </Button>
            </div>

            <div className="mt-4 pt-4 border-t border-[#e4ded5]">
              <Link
                to="/area-do-paciente"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1b3c37] hover:underline"
              >
                <User className="w-4 h-4" />
                Ir para Área do Paciente
              </Link>
            </div>
          </div>
        </main>
      </div>
    </>
  );
};

export default NotFoundPage;

