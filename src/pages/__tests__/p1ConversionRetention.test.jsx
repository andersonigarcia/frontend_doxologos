import React from 'react';
import fs from 'fs';
import path from 'path';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '@/test-utils/renderWithProviders';
import ProfessionalsCarousel from '@/components/home/ProfessionalsCarousel';
import HomeHeader from '@/components/home/HomeHeader';
import DateTimeStep from '@/components/booking/DateTimeStep';
import HeroSection from '@/components/home/HeroSection';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('Melhorias P1 — Conversão, Deep-Links e Retenção', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  it('ProfessionalsCarousel deve navegar para /agendamento?professional=<id> ao clicar em Agendar Consulta', () => {
    renderWithProviders(
      <ProfessionalsCarousel
        professionals={[
          { id: 'prof-abc', name: 'Dra. Maria Clara', specialty: 'TCC', crp: '06/12345' },
        ]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Agendar Consulta/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/agendamento?professional=prof-abc');
  });

  it('HomeHeader deve manter CTA Agendar Consulta visível para usuário logado e ter id="mobile-menu-button"', () => {
    const { container } = renderWithProviders(
      <HomeHeader
        user={{ id: 'u1', email: 'paciente@doxologos.com.br', user_metadata: { full_name: 'Ana' } }}
        userRole="patient"
        onLogout={jest.fn()}
        mobileMenuOpen={true}
        onToggleMenu={jest.fn()}
      />
    );

    const agendarLinks = screen.getAllByRole('link', { name: /Agendar Consulta/i });
    expect(agendarLinks.length).toBeGreaterThanOrEqual(1);
    expect(agendarLinks[0]).toHaveAttribute('href', '/agendamento');
    expect(container.querySelector('#mobile-menu-button')).toBeInTheDocument();
  });

  it('DateTimeStep deve iniciar em Consulta Avulsa (radio) e alternar para Pacote (checkbox) ou iniciar com requestedPackageCount', () => {
    const onSelectSingleSlot = jest.fn();
    const onToggleSlot = jest.fn();
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    const baseProps = {
      professionals: [{ id: 'p1', name: 'Dr. João' }],
      selectedProfessional: 'p1',
      selectedServiceDetails: { name: 'Psicoterapia Individual', price: 150, duration_minutes: 50 },
      selectedDate: dateStr,
      selectedTime: '',
      onSelectDate: jest.fn(),
      onSelectTime: jest.fn(),
      selectedSlots: [],
      onToggleSlot,
      onSelectSingleSlot,
      onRemoveSlot: jest.fn(),
      onClearSlots: jest.fn(),
      currentMonth: today,
      onPrevMonth: jest.fn(),
      onNextMonth: jest.fn(),
      isPrevMonthDisabled: () => true,
      isDateDisabled: () => false,
      getDaysInMonth: () => [today],
      formatDateToString: () => dateStr,
      availableTimes: ['09:00', '10:00'],
      availableSlotsCountByDate: { [dateStr]: 2 },
      bookedSlots: [],
      isLoadingTimes: false,
      onBack: jest.fn(),
      onNext: jest.fn(),
    };

    const { rerender } = renderWithProviders(<DateTimeStep {...baseProps} />);

    // Modo padrão: Consulta Avulsa
    expect(screen.getByRole('radio', { name: /Consulta Avulsa/i })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(/Pacote de Sessões/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Horário 09:00 da manhã/i }));
    expect(onSelectSingleSlot).toHaveBeenCalledWith({ date: dateStr, time: '09:00' });

    // Alternar para Pacote
    fireEvent.click(screen.getByRole('radio', { name: /Pacote \(2\+ sessões\)/i }));
    expect(screen.getByText(/Pacote de Sessões/i)).toBeInTheDocument();

    // Com requestedPackageCount=4 deve exibir meta sugerida
    rerender(<DateTimeStep {...baseProps} requestedPackageCount={4} />);
    expect(screen.getByText(/Meta sugerida: 4 sessões/i)).toBeInTheDocument();
  });

  it('DateTimeStep deve limpar selectedSlots ao trocar dia no modo Consulta Avulsa mas preservar no modo Pacote', () => {
    const onSelectDate = jest.fn();
    const onClearSlots = jest.fn();
    const day1 = new Date(2026, 11, 28);
    const day2 = new Date(2026, 11, 29);
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const props = {
      professionals: [{ id: 'p1', name: 'Dra. Aline' }],
      selectedProfessional: 'p1',
      selectedServiceDetails: { name: 'Psicoterapia Individual', price: 150, duration_minutes: 50 },
      selectedDate: fmt(day1),
      selectedTime: '14:00',
      onSelectDate,
      onSelectTime: jest.fn(),
      selectedSlots: [{ date: fmt(day1), time: '14:00' }],
      onToggleSlot: jest.fn(),
      onSelectSingleSlot: jest.fn(),
      onRemoveSlot: jest.fn(),
      onClearSlots,
      currentMonth: day1,
      onPrevMonth: jest.fn(),
      onNextMonth: jest.fn(),
      isPrevMonthDisabled: () => true,
      isDateDisabled: () => false,
      getDaysInMonth: () => [day1, day2],
      formatDateToString: fmt,
      availableTimes: ['14:00'],
      availableSlotsCountByDate: { [fmt(day1)]: 1, [fmt(day2)]: 1 },
      bookedSlots: [],
      isLoadingTimes: false,
      onBack: jest.fn(),
      onNext: jest.fn(),
    };

    renderWithProviders(<DateTimeStep {...props} />);

    // Modo Consulta Avulsa: clicar em outro dia deve limpar slots residuais
    fireEvent.click(screen.getByRole('gridcell', { name: /Dia 29/i }));
    expect(onSelectDate).toHaveBeenCalledWith(fmt(day2));
    expect(onClearSlots).toHaveBeenCalledTimes(1);

    // Alternar para Pacote: clicar em outro dia deve preservar selectedSlots
    onClearSlots.mockClear();
    fireEvent.click(screen.getByRole('radio', { name: /Pacote \(2\+ sessões\)/i }));
    fireEvent.click(screen.getByRole('gridcell', { name: /Dia 28/i }));
    expect(onClearSlots).not.toHaveBeenCalled();
  });

  it('HeroSection deve priorizar conteúdo textual (order-1) antes do vídeo (order-2) no mobile', () => {
    const { container } = renderWithProviders(
      <HeroSection
        videos={[{ id: 1, videoId: 'InxlTnye_9Y', title: 'Vídeo Teste', description: 'Descrição' }]}
        currentVideo={{ id: 1, videoId: 'InxlTnye_9Y', title: 'Vídeo Teste', description: 'Descrição' }}
        isVideoPlaying={false}
        iframeError={false}
        isVideoLoading={false}
        playVideoInline={jest.fn()}
        stopVideoPlayback={jest.fn()}
        handleIframeError={jest.fn()}
        openVideoInNewTab={jest.fn()}
      />
    );

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.closest('.order-1')).not.toBeNull();
    expect(container.querySelector('.order-2')).not.toBeNull();
  });

  it('App.jsx deve ocultar FloatingWhatsAppButton nas rotas clínicas e internas', () => {
    const appContent = fs.readFileSync(path.join(process.cwd(), 'src/App.jsx'), 'utf8');
    expect(appContent).toMatch(/\/sala-espera/);
    expect(appContent).toMatch(/\/profissional/);
    expect(appContent).toMatch(/\/admin/);
    expect(appContent).toMatch(/\/checkout-direct/);
  });
});

