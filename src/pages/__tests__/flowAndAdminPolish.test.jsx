import React from 'react';
import fs from 'fs';
import path from 'path';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '@/test-utils/renderWithProviders';
import AdminSidebar, { ADMIN_MODULES } from '@/components/admin/AdminSidebar';
import CheckoutHeader from '@/components/checkout/CheckoutHeader';
import CheckoutTcleCard from '@/components/checkout/CheckoutTcleCard';
import CheckoutPaymentMethodSelector from '@/components/checkout/CheckoutPaymentMethodSelector';
import PatientAccountStep from '@/components/booking/PatientAccountStep';
import { DashboardCard } from '@/components/shared/DashboardCard';

describe('Polimento Agendamento / Checkout / Área do Paciente & Navegação Admin', () => {
  it('AdminSidebar deve consolidar navegação em 4 módulos visíveis, usar busca rápida e paleta #1b3c37', () => {
    const setActiveModule = jest.fn();
    const setActiveTab = jest.fn();

    const { container } = renderWithProviders(
      <AdminSidebar
        activeModule="operacao"
        setActiveModule={setActiveModule}
        activeTab="dashboard"
        setActiveTab={setActiveTab}
        userRole="admin"
        userName="Anderson"
        pendingAlertsCount={3}
      />
    );

    expect(ADMIN_MODULES).toHaveLength(4);
    expect(screen.getByText('Dia a Dia')).toBeInTheDocument();
    expect(screen.getByText('Pacientes & Equipe')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.getByText('Conteúdo & Sistema')).toBeInTheDocument();

    // Todos os grupos visíveis sem precisar expandir acordeões para descobrir telas
    expect(screen.getByText('Notas Fiscais (NFS-e)')).toBeInTheDocument();
    expect(screen.getByText('Agendamentos')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(container.innerHTML).toMatch(/bg-\[#1b3c37\]/);
    expect(container.innerHTML).not.toMatch(/bg-slate-900/);

    // Busca rápida filtra instantaneamente as telas
    const searchInput = screen.getByLabelText('Buscar tela no painel administrativo');
    fireEvent.change(searchInput, { target: { value: 'Notas' } });
    expect(screen.getByText('Notas Fiscais (NFS-e)')).toBeInTheDocument();
    expect(screen.queryByText('Agendamentos')).not.toBeInTheDocument();
  });

  it('Checkout deve exibir Ambiente Seguro, TCLE em Areia Dourada e seletor sem emojis ou cores conflitantes', () => {
    const { container: headerContainer } = renderWithProviders(<CheckoutHeader onBack={jest.fn()} />);
    expect(screen.getByText('Ambiente Seguro')).toBeInTheDocument();
    expect(headerContainer.innerHTML).toMatch(/bg-\[#f8f6f0\]/);

    const { container: tcleContainer } = renderWithProviders(
      <CheckoutTcleCard acceptedTcle={false} setAcceptedTcle={jest.fn()} highlightWarning={false} />
    );
    expect(tcleContainer.innerHTML).toMatch(/bg-\[#f4efe6\]/);

    const { container: methodContainer } = renderWithProviders(
      <CheckoutPaymentMethodSelector
        paymentMethods={[
          { id: 'pix', name: 'PIX', description: 'Aprovação instantânea', badge: 'Mais rápido', available: true, icon: <span>pix</span> },
        ]}
        selectedMethod="pix"
        onSelectMethod={jest.fn()}
        processing={false}
        creditCoversTotal={false}
      />
    );
    expect(methodContainer.innerHTML).not.toMatch(/bg-blue-50/);
    expect(methodContainer.innerHTML).toMatch(/border-\[#1b3c37\]/);
  });

  it('PatientAccountStep e DashboardCard devem usar paleta oficial Doxologos sem azul/verde genérico', () => {
    const { container: accountContainer } = renderWithProviders(
      <PatientAccountStep
        authUser={null}
        patientData={{ email: 'paciente@doxologos.com.br', password: '' }}
        isExistingPatient={false}
        emailExists={false}
      />
    );
    expect(accountContainer.innerHTML).toMatch(/font-serif/);
    expect(accountContainer.innerHTML).not.toMatch(/bg-blue-50|text-blue-800/);

    const { container: cardContainer } = renderWithProviders(
      <DashboardCard title="Total de Consultas" value={5} icon={<span>cal</span>} description="Realizadas" />
    );
    expect(cardContainer.innerHTML).toMatch(/bg-\[#edf0ed\]/);
    expect(cardContainer.innerHTML).not.toMatch(/bg-blue-100|text-blue-600/);
  });

  it('PacientePage deve usar formatDateSafe na listagem de consultas e AdminPage deve usar barra superior branca com .admin-shell e fonte Inter legível', () => {
    const root = process.cwd();
    const paciente = fs.readFileSync(path.join(root, 'src/pages/PacientePage.jsx'), 'utf8');
    const admin = fs.readFileSync(path.join(root, 'src/pages/AdminPage.jsx'), 'utf8');
    const profStep = fs.readFileSync(path.join(root, 'src/components/booking/ProfessionalStep.jsx'), 'utf8');
    const indexCss = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
    const tailwindCfg = fs.readFileSync(path.join(root, 'tailwind.config.js'), 'utf8');

    expect(paciente).not.toMatch(/new Date\(booking\.booking_date\)\.toLocaleDateString/);
    expect(admin).toMatch(/border-b border-slate-200\/80/);
    expect(admin).toMatch(/bg-slate-50/);
    expect(admin).toMatch(/admin-shell/);
    expect(admin).not.toMatch(/bg-slate-900/);
    expect(admin).not.toMatch(/\bantialiased\b/);
    expect(indexCss).toMatch(/\.admin-shell[\s\S]*'Inter'/);
    expect(tailwindCfg).not.toMatch(/Neue Haas Grotesk/);
    expect(profStep).not.toMatch(/Sem Agenda<\/div>/);
  });

  it('HomeHeader deve proteger a logo contra colisão (shrink-0) mesmo com usuário admin logado', () => {
    const root = process.cwd();
    const homeHeader = fs.readFileSync(path.join(root, 'src/components/home/HomeHeader.jsx'), 'utf8');

    expect(homeHeader).toMatch(/aria-label="Doxologos - Página inicial"[\s\S]{0,120}shrink-0/);
    expect(homeHeader).toMatch(/showEmail=\{false\}/);
  });
});

