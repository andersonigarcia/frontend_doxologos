import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Menu, X, Calendar, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import UserBadge from '@/components/UserBadge';
import DoxologosLogo from '@/components/brand/DoxologosLogo';
import { getAllAssessments } from '@/data/assessments';
import analytics from '@/lib/analytics';
import { ENEM_CAMPAIGN } from '@/config/enemCampaign';

const HomeHeader = ({ activeEventsCount = 0, user, userRole, onLogout, mobileMenuOpen, onToggleMenu }) => {
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('doxologos_enem_banner_dismissed') === 'true';
  });

  const handleDismissBanner = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setBannerDismissed(true);
    try {
      localStorage.setItem('doxologos_enem_banner_dismissed', 'true');
    } catch (err) {}
  };
  const assessmentsCount = getAllAssessments().length;
  const navigationItems = [
    { href: '/#inicio', label: 'Início' },
    ...(activeEventsCount > 0 ? [{ href: '/#eventos', label: 'Eventos' }] : []),
    { href: '/#profissionais', label: 'Profissionais' },
    { href: '/#depoimentos', label: 'Depoimentos' },
    { href: '/#contato', label: 'Contato' },
  ];

  const ferramentasNavItem = { to: '/ferramentas', label: 'Autoavaliações' };
  const blogNavItem = { to: '/artigos', label: 'Blog' };


  return (
    <header className="fixed top-0 w-full bg-[#f8f6f0] border-b border-[#e4ded5] shadow-xs z-50">
      {/* Top Announcement Bar - Especial ENEM */}
      {ENEM_CAMPAIGN.active && !bannerDismissed && (
        <div className="bg-[#1b3c37] text-white text-xs sm:text-sm py-2 px-3 border-b border-[#c9baa3]/25">
          <div className="container mx-auto flex items-center justify-between gap-2">
            <Link
              to={ENEM_CAMPAIGN.route}
              className="flex-1 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity text-center overflow-hidden"
              onClick={() => {
                try {
                  analytics.trackEvent('cta_click', {
                    event_category: 'Campaign',
                    event_label: 'enem_top_banner',
                    page_section: 'header_banner'
                  });
                } catch (e) {}
              }}
            >
              <span className="bg-[#2d8659] text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider hidden sm:inline-block">
                Especial ENEM
              </span>
              <span className="font-medium text-[#f0ebe1] text-xs sm:text-sm truncate">
                📘 Guia para Famílias: Como apoiar seu filho sem aumentar a pressão
              </span>
              <span className="text-[#c9baa3] font-bold text-xs shrink-0 flex items-center gap-1">
                Acessar Guia →
              </span>
            </Link>
            <button
              onClick={handleDismissBanner}
              aria-label="Fechar aviso do ENEM"
              className="text-[#c9baa3] hover:text-white p-1 rounded-sm transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <nav className="container mx-auto px-4 py-3.5" role="navigation" aria-label="Navegação principal">
        <div className="flex items-center justify-between gap-4 lg:gap-6">
          <Link to="/" className="flex items-center shrink-0" aria-label="Doxologos - Página inicial">
            <DoxologosLogo className="h-9 md:h-10 w-auto shrink-0" />
          </Link>

          <div className="hidden md:flex items-center gap-4 lg:gap-6 xl:gap-7 min-w-0">
            {navigationItems
              .filter((item) => !['Início', 'Depoimentos', 'Contato'].includes(item.label))
              .map((item) => (
                <a key={item.href} href={item.href} className="text-[#262624] hover:text-[#1b3c37] transition-colors font-medium text-sm whitespace-nowrap">
                  {item.label}
                </a>
            ))}
            <Link
              to={ferramentasNavItem.to}
              className="text-[#262624] hover:text-[#1b3c37] transition-colors font-medium text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{ferramentasNavItem.label}</span>
              <span className={`${user ? 'hidden xl:inline-flex' : 'inline-flex'} text-[10px] bg-[#2d8659]/10 text-[#1e6b44] border border-[#2d8659]/25 px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap`}>{assessmentsCount} Testes</span>
            </Link>

            <Link
              to={blogNavItem.to}
              className="text-[#262624] hover:text-[#1b3c37] transition-colors font-medium text-sm whitespace-nowrap"
            >
              {blogNavItem.label}
            </Link>

            {ENEM_CAMPAIGN.active && (
              <Link
                to={ENEM_CAMPAIGN.route}
                className="text-[#1b3c37] hover:text-[#132d29] transition-colors font-semibold text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Guia ENEM</span>
                <span className={`${user ? 'hidden xl:inline-flex' : 'inline-flex'} text-[10px] bg-[#f4efe6] text-[#8a6523] border border-[#c9baa3] px-1.5 py-0.5 rounded-full font-bold whitespace-nowrap`}>Novo</span>
              </Link>
            )}

            {!user && (
              <Link to="/area-do-paciente" className="text-[#262624] hover:text-[#1b3c37] transition-colors font-medium text-sm whitespace-nowrap">
                Área do Paciente
              </Link>
            )}
          </div>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            {user ? (
              <>
                <Link
                  to="/agendamento"
                  className="shrink-0"
                  onClick={() => {
                    try {
                      analytics.trackEvent('cta_click', {
                        event_category: 'Conversion',
                        event_label: 'agendar_consulta',
                        page_section: 'header_desktop_logged_in'
                      });
                    } catch (e) {}
                  }}
                >
                  <Button size="sm" className="bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] flex items-center gap-1.5 shadow-sm font-medium whitespace-nowrap">
                    <Calendar className="w-4 h-4 shrink-0" />
                    Agendar Consulta
                  </Button>
                </Link>
                <div className="h-6 w-px bg-[#e4ded5] shrink-0" />
                <UserBadge user={user} userRole={userRole} onLogout={onLogout} layout="row" showLogoutButton showEmail={false} />
              </>
            ) : (
              <Link
                to="/agendamento"
                className="shrink-0"
                onClick={() => {
                  try {
                    analytics.trackEvent('cta_click', {
                      event_category: 'Conversion',
                      event_label: 'agendar_consulta',
                      page_section: 'header_desktop'
                    });
                  } catch (e) {}
                }}
              >
                <Button className="bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] flex items-center gap-2 shadow-sm font-medium whitespace-nowrap">
                  <Calendar className="w-4 h-4 shrink-0" />
                  Agendar Consulta
                </Button>
              </Link>
            )}
          </div>

          <button
            id="mobile-menu-button"
            className="md:hidden p-2 rounded-lg text-[#1b3c37] hover:bg-[#e4ded5]/50"
            onClick={onToggleMenu}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="md:hidden mt-4 pb-4 space-y-4 border-t border-[#e4ded5] pt-4"
            id="mobile-menu"
            role="menu"
            aria-labelledby="mobile-menu-button"
          >
            {navigationItems.map((item) => (
              <a key={item.href} href={item.href} className="block text-[#262624] hover:text-[#1b3c37] font-medium" role="menuitem">
                {item.label}
              </a>
            ))}
            <Link to={ferramentasNavItem.to} className="block text-[#262624] hover:text-[#1b3c37] font-medium flex items-center justify-between" role="menuitem">
              <span>{ferramentasNavItem.label}</span>
              <span className="text-[10px] bg-[#2d8659]/10 text-[#1e6b44] border border-[#2d8659]/25 px-2 py-0.5 rounded-full font-bold">{assessmentsCount} Testes Gratuitos</span>
            </Link>

            <Link to={blogNavItem.to} className="block text-[#262624] hover:text-[#1b3c37] font-medium" role="menuitem">
              {blogNavItem.label}
            </Link>

            {ENEM_CAMPAIGN.active && (
              <Link
                to={ENEM_CAMPAIGN.route}
                className="block text-[#1b3c37] hover:text-[#132d29] font-semibold flex items-center justify-between"
                role="menuitem"
              >
                <span>Guia ENEM (Famílias)</span>
                <span className="text-[10px] bg-[#f4efe6] text-[#8a6523] border border-[#c9baa3] px-2 py-0.5 rounded-full font-bold">Novo</span>
              </Link>
            )}

            {!user && (
              <Link to="/area-do-paciente" className="block text-[#262624] hover:text-[#1b3c37] font-medium" role="menuitem">
                Área do Paciente
              </Link>
            )}
            {user ? (
              <div className="border-t border-[#e4ded5] pt-4 space-y-3">
                <Link
                  to="/agendamento"
                  className="block"
                  onClick={() => {
                    try {
                      analytics.trackEvent('cta_click', {
                        event_category: 'Conversion',
                        event_label: 'agendar_consulta',
                        page_section: 'header_mobile_logged_in'
                      });
                    } catch (e) {}
                  }}
                >
                  <Button className="w-full bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] flex items-center justify-center gap-2">
                    <Calendar className="w-4 h-4" />
                    Agendar Consulta
                  </Button>
                </Link>
                <UserBadge
                  user={user}
                  userRole={userRole}
                  onLogout={onLogout}
                  layout="column"
                  showLogoutButton
                  compact
                />
              </div>
            ) : (
              <Link
                to="/agendamento"
                className="block pt-2"
                onClick={() => {
                  try {
                    analytics.trackEvent('cta_click', {
                      event_category: 'Conversion',
                      event_label: 'agendar_consulta',
                      page_section: 'header_mobile'
                    });
                  } catch (e) {}
                }}
              >
                <Button className="w-full bg-[#1b3c37] hover:bg-[#132d29] text-[#f0ebe1] flex items-center justify-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Agendar Consulta
                </Button>
              </Link>
            )}
          </motion.div>
        )}
      </nav>
    </header>
  );
};

export default HomeHeader;
