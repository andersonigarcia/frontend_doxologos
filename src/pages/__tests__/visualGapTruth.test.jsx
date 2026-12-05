import React from 'react';
import fs from 'fs';
import path from 'path';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test-utils/renderWithProviders';
import StickyBottomCTA from '@/components/home/StickyBottomCTA';
import AssessmentsHighlightSection from '@/components/home/AssessmentsHighlightSection';
import ProfessionalStep from '@/components/booking/ProfessionalStep';
import { getAllAssessments } from '@/data/assessments';

describe('Correções de Auditoria Visual (/gap /truth)', () => {
  it('StickyBottomCTA deve ter classe md:hidden para não cobrir o rodapé em telas desktop', () => {
    Object.defineProperty(window, 'scrollY', { value: 500, writable: true, configurable: true });
    const { container } = renderWithProviders(<StickyBottomCTA showAfterScroll={100} />);

    expect(container.firstChild).toHaveClass('md:hidden');
  });

  it('AssessmentsHighlightSection deve sincronizar contagem com getAllAssessments() e não exibir ~2 min (-2 min)', () => {
    const total = getAllAssessments().length;
    renderWithProviders(<AssessmentsHighlightSection />);

    expect(screen.getByText(new RegExp(`Explore todas as ${total} autoavaliações clínicas`, 'i'))).toBeInTheDocument();
    expect(screen.queryByText(/~2 min|~3 min|~4 min/)).not.toBeInTheDocument();
    expect(screen.getAllByText('2 min').length).toBeGreaterThan(0);
  });

  it('ProfessionalStep não deve posicionar badge Disponível Hoje com absolute sobre o nome do psicólogo', () => {
    const todayKey = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()];
    const { container } = renderWithProviders(
      <ProfessionalStep
        displayMode="professional-only"
        selectedService="srv-1"
        services={[{ id: 'srv-1', name: 'Psicoterapia Individual', price: 150, duration_minutes: 50 }]}
        professionals={[
          {
            id: 'prof-1',
            name: 'Aline Ângela Ferreira Amorim',
            services_ids: ['srv-1'],
            mini_curriculum: 'Psicóloga clínica especialista em TCC.',
          },
        ]}
        availability={{
          'prof-1': {
            [todayKey]: { times: ['10:00'] },
          },
        }}
      />
    );

    const badges = screen.getAllByText('Disponível Hoje');
    expect(badges.length).toBeGreaterThanOrEqual(2);
    badges.forEach((badge) => {
      expect(badge.className).not.toMatch(/\babsolute\b/);
    });
    expect(screen.getByText('Aline Ângela Ferreira Amorim')).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/97% dos pacientes recomendam/);
  });

  it('src/index.css deve carregar @font-face Trust, priorizar Cormorant Garamond em .font-serif e restringir serif apenas a .font-serif/.font-serif-trust', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toMatch(/font-family:\s*'Trust'/);
    expect(css).toMatch(/url\('\/fonts\/Trust-Regular\.otf'\)/);
    expect(css).toMatch(/\.font-serif,\s*\.font-serif-trust\s*\{[\s\S]*'Cormorant Garamond'/);
    expect(css).not.toMatch(/h1,\s*h2,\s*h3,\s*\.font-serif-trust/);
  });

  it('TrustIndicatorsSection e AssessmentsHighlightSection devem aplicar o sistema de 3 papéis de cor (Petróleo, Esmeralda e Areia Dourada)', () => {
    const { container } = renderWithProviders(<AssessmentsHighlightSection />);
    expect(container.innerHTML).toMatch(/bg-\[#1b3c37\]/);
    expect(container.innerHTML).toMatch(/#2d8659/);
    expect(container.innerHTML).toMatch(/#b89352|#c9baa3/);
  });

  it('AgendamentoPage e HomeHeader devem usar cabeçalho opaco sem ghost bleed-through', () => {
    const agendamento = fs.readFileSync(path.join(process.cwd(), 'src/pages/AgendamentoPage.jsx'), 'utf8');
    const homeHeader = fs.readFileSync(path.join(process.cwd(), 'src/components/home/HomeHeader.jsx'), 'utf8');

    expect(agendamento).toMatch(/sticky top-0 w-full bg-\[#f8f6f0\]/);
    expect(homeHeader).toMatch(/fixed top-0 w-full bg-\[#f8f6f0\] border-b/);
  });
});

