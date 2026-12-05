import React from 'react';
import fs from 'fs';
import path from 'path';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test-utils/renderWithProviders';
import NotFoundPage from '../NotFoundPage';
import CheckoutTcleCard from '@/components/checkout/CheckoutTcleCard';
import CheckoutStickyCtaMobile from '@/components/checkout/CheckoutStickyCtaMobile';
import CheckoutPixDisplay from '@/components/checkout/CheckoutPixDisplay';

describe('Correções P0 — Rotas, Checkout TCLE/PIX/Débito e Fallback 404', () => {
  it('NotFoundPage deve exibir links de recuperação válidos', () => {
    renderWithProviders(<NotFoundPage />);

    expect(screen.getByText(/Não encontramos esta página/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Página Inicial$/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Agendar Consulta/i })).toHaveAttribute('href', '/agendamento');
    expect(screen.getByRole('link', { name: /Ir para Área do Paciente/i })).toHaveAttribute('href', '/area-do-paciente');
  });

  it('CheckoutTcleCard deve alertar visualmente quando highlightWarning=true e TCLE não aceito', () => {
    renderWithProviders(
      <CheckoutTcleCard acceptedTcle={false} setAcceptedTcle={jest.fn()} highlightWarning={true} />
    );

    const checkbox = screen.getByTestId('tcle-checkbox');
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/Confirme esta caixa de consentimento/i);
  });

  it('CheckoutStickyCtaMobile deve exibir rótulo correto para Cartão de Débito vs Crédito', () => {
    const { rerender } = renderWithProviders(
      <CheckoutStickyCtaMobile
        bookingTotal={150}
        creditCoversTotal={false}
        selectedMethod="debit_card"
        processing={false}
        onPay={jest.fn()}
        onPayDirectCard={jest.fn()}
        formatCurrency={(v) => `R$ ${Number(v).toFixed(2)}`}
      />
    );
    expect(screen.getByRole('button', { name: /Pagar com Débito/i })).toBeInTheDocument();

    rerender(
      <CheckoutStickyCtaMobile
        bookingTotal={150}
        creditCoversTotal={false}
        selectedMethod="credit_card"
        processing={false}
        onPay={jest.fn()}
        onPayDirectCard={jest.fn()}
        formatCurrency={(v) => `R$ ${Number(v).toFixed(2)}`}
      />
    );
    expect(screen.getByRole('button', { name: /Pagar com Cartão/i })).toBeInTheDocument();
  });

  it('CheckoutPixDisplay deve renderizar QR Code quando restaurado com propriedade qrCode', () => {
    renderWithProviders(
      <CheckoutPixDisplay
        pixPayment={{ paymentId: '123', qrCode: '00020126360014BR.GOV.BCB.PIX', success: true }}
        paymentStatus={{ status: 'pending' }}
        onCopyPix={jest.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Copiar Código PIX Copia e Cola/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('00020126360014BR.GOV.BCB.PIX')).toBeInTheDocument();
  });

  it('Não deve haver links quebrados para /paciente ou /privacidade nas páginas críticas', () => {
    const root = process.cwd();
    const filesToCheck = [
      'src/pages/SalaEsperaPage.jsx',
      'src/pages/CheckoutPage.jsx',
      'src/pages/CheckoutPendingPage.jsx',
      'src/components/common/LgpdCookieBanner.jsx',
    ];

    for (const relPath of filesToCheck) {
      const content = fs.readFileSync(path.join(root, relPath), 'utf8');
      expect(content).not.toMatch(/['"]\/paciente['"]/);
      expect(content).not.toMatch(/['"]\/privacidade['"]/);
    }

    const appContent = fs.readFileSync(path.join(root, 'src/App.jsx'), 'utf8');
    expect(appContent).toMatch(/path="\/paciente"/);
    expect(appContent).toMatch(/path="\/privacidade"/);
    expect(appContent).toMatch(/path="\*"/);
  });
});

