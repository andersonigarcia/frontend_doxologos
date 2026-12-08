
import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import analytics from '@/lib/analytics';

import { CLINIC_CONTACT } from '@/constants/contact';

const FloatingWhatsAppButton = ({
  isHidden = false,
  phoneNumber = CLINIC_CONTACT.whatsappNumber,
  message = CLINIC_CONTACT.defaultWhatsAppMessage
}) => {
  const [cookieBannerVisible, setCookieBannerVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !window.localStorage.getItem('doxologos_cookie_consent');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onBannerChange = (event) => {
      setCookieBannerVisible(Boolean(event?.detail?.visible));
    };
    window.addEventListener('doxologos:cookie-banner-change', onBannerChange);
    return () => window.removeEventListener('doxologos:cookie-banner-change', onBannerChange);
  }, []);

  const cleanPhone = (phoneNumber || CLINIC_CONTACT.whatsappNumber).replace(/\D/g, '');
  const whatsappLink = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

  const handleClick = () => {
    analytics.trackEvent('whatsapp_click', {
      event_category: 'booking',
      event_label: 'floating_button'
    });
  };

  if (isHidden) return null;

  const positionClass = cookieBannerVisible
    ? 'bottom-[215px] right-4 md:bottom-36 md:right-6'
    : 'bottom-[88px] right-4 md:bottom-8 md:right-6';

  return (
    <motion.a
      href={whatsappLink}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className={`fixed ${positionClass} bg-[#1b3c37] text-[#f0ebe1] p-3.5 md:p-4 rounded-full shadow-xl flex items-center justify-center z-40 cursor-pointer focus:outline-none focus:ring-4 focus:ring-[#9bab9b]/40 touch-manipulation transition-[bottom] duration-300`}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.9 }}
      aria-label="Fale conosco pelo WhatsApp - Abre em nova aba"
      title="Clique para conversar conosco no WhatsApp"
      role="button"
    >
      <MessageCircle className="w-7 h-7" aria-hidden="true" />
      <span className="sr-only">Conversar no WhatsApp</span>
    </motion.a>
  );
};

export default FloatingWhatsAppButton;
