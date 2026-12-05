import React from 'react';
import fs from 'fs';
import path from 'path';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test-utils/renderWithProviders';
import TrustIndicatorsSection from '@/components/home/TrustIndicatorsSection';
import ComoFuncionaSection from '@/components/home/ComoFuncionaSection';
import LgpdCookieBanner from '@/components/common/LgpdCookieBanner';
import PaymentSummaryStep from '@/components/booking/PaymentSummaryStep';

describe('Melhorias P2 — Coesão Visual, Confiança, Copy Unificada e Acessibilidade', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('TrustIndicatorsSection deve exibir indicadores factuais sem contradição de nota estática ou gradientes arco-íris', () => {
    const { container } = renderWithProviders(<TrustIndicatorsSection />);

    expect(screen.getAllByText('50 min').length).toBeGreaterThan(0);
    expect(screen.queryByText('4.9/5.0')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/from-purple-500|from-yellow-500|from-blue-500/);
  });

  it('ComoFuncionaSection deve usar paleta Doxologos sem gradientes arco-íris', () => {
    const { container } = renderWithProviders(<ComoFuncionaSection />);

    expect(screen.getByText('Como Funciona o Atendimento')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/from-purple-500|from-orange-500|from-blue-500/);
    expect(container.innerHTML).toMatch(/bg-\[#1b3c37\]/);
  });

  it('LgpdCookieBanner deve usar paleta oficial Doxologos (#1b3c37 / #c9baa3) e apontar para /termos-e-condicoes', () => {
    const { container } = renderWithProviders(<LgpdCookieBanner />);

    const link = screen.getByRole('link', { name: /Termos e Política de Privacidade/i });
    expect(link).toHaveAttribute('href', '/termos-e-condicoes');
    expect(container.innerHTML).not.toMatch(/bg-indigo-600|text-indigo-400/);
    expect(container.innerHTML).toMatch(/bg-\[#1b3c37\]/);
  });

  it('PaymentSummaryStep deve comunicar Sala Virtual Segura Doxologos (sem mencionar Google Meet)', () => {
    renderWithProviders(
      <PaymentSummaryStep
        professionals={[{ id: 'p1', name: 'Dra. Camila' }]}
        selectedProfessional="p1"
        serviceDetails={{ name: 'Psicoterapia Individual', price: 150, duration_minutes: 50 }}
        selectedDate="2026-12-10"
        selectedTime="14:00"
        selectedSlots={[{ date: '2026-12-10', time: '14:00' }]}
        onBack={jest.fn()}
        onSubmit={jest.fn()}
        isSubmitting={false}
        canSubmit={true}
      />
    );

    expect(screen.getByText(/Sala Virtual Segura Doxologos/i)).toBeInTheDocument();
    expect(screen.queryByText(/Google Meet/i)).not.toBeInTheDocument();
  });

  it('Guardrails P2: sem alert() nativo em SalaEsperaPage/AssessmentResultView, sem ThemeToggle enganoso e tipografia alinhada', () => {
    const root = process.cwd();
    const salaEspera = fs.readFileSync(path.join(root, 'src/pages/SalaEsperaPage.jsx'), 'utf8');
    const resultView = fs.readFileSync(path.join(root, 'src/components/assessment/AssessmentResultView.jsx'), 'utf8');
    const pacientePage = fs.readFileSync(path.join(root, 'src/pages/PacientePage.jsx'), 'utf8');
    const indexCss = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');

    expect(salaEspera).not.toMatch(/\balert\s*\(/);
    expect(resultView).not.toMatch(/\balert\s*\(/);
    expect(pacientePage).not.toMatch(/ThemeToggle/);
    expect(indexCss).toMatch(/Cormorant Garamond.*serif/);
  });
});

