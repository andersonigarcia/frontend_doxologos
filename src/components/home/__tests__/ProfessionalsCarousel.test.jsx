import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test-utils/renderWithProviders';
import ProfessionalsCarousel from '../ProfessionalsCarousel';

const buildProfessionals = (count) =>
  Array.from({ length: count }, (_, idx) => ({
    id: `prof-${idx + 1}`,
    name: `Psicólogo ${idx + 1}`,
    specialty: 'Psicologia Clínica',
    mini_curriculum: 'Atendimento acolhedor.',
  }));

const mockViewport = (matchedQueries) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: matchedQueries.includes(query),
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
};

describe('ProfessionalsCarousel', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('deve paginar todos os profissionais em 2 linhas por 3 colunas no desktop', () => {
    mockViewport(['(min-width: 1024px)', '(min-width: 768px)']);
    const professionals = buildProfessionals(8);

    renderWithProviders(<ProfessionalsCarousel professionals={professionals} />);

    const carouselRegion = screen.getByRole('region', {
      name: /Profissionais disponíveis para agendamento/i,
    });
    expect(carouselRegion).toHaveAttribute('aria-roledescription', 'carrossel');

    for (const prof of professionals) {
      expect(screen.getByText(prof.name)).toBeInTheDocument();
    }

    const pages = screen.getAllByTestId('professionals-carousel-page');
    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveClass('grid-cols-3');

    expect(screen.getByRole('button', { name: /Ver página anterior de profissionais/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ver próxima página de profissionais/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Ir para a página \d+ de profissionais/i })).toHaveLength(2);
  });

  it('deve paginar em 2 linhas por 2 colunas no tablet', () => {
    mockViewport(['(min-width: 768px)']);
    const professionals = buildProfessionals(7);

    renderWithProviders(<ProfessionalsCarousel professionals={professionals} />);

    const pages = screen.getAllByTestId('professionals-carousel-page');
    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveClass('grid-cols-2');
    expect(screen.getAllByRole('button', { name: /Ir para a página \d+ de profissionais/i })).toHaveLength(2);
  });

  it('deve manter carrossel horizontal de 1 linha no mobile com todos os profissionais', () => {
    mockViewport([]);
    const professionals = buildProfessionals(8);

    renderWithProviders(<ProfessionalsCarousel professionals={professionals} />);

    expect(screen.queryAllByTestId('professionals-carousel-page')).toHaveLength(0);
    for (const prof of professionals) {
      expect(screen.getByText(prof.name)).toBeInTheDocument();
    }

    expect(screen.getByRole('button', { name: /Ver psicólogo anterior/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ver próximo psicólogo/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Ir para o profissional/i })).toHaveLength(8);
  });
});
