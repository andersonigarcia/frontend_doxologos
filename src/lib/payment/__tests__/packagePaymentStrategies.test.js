import { CardPaymentStrategy } from '../strategies/CardPaymentStrategy';
import { PixPaymentStrategy } from '../strategies/PixPaymentStrategy';
import { PaymentOrchestrator } from '../PaymentOrchestrator';
import { supabase } from '@/lib/customSupabaseClient';

jest.mock('@/lib/customSupabaseClient', () => ({
  supabase: {
    from: jest.fn(),
    functions: {
      invoke: jest.fn().mockResolvedValue({ data: { success: true }, error: null }),
    },
  },
}));

describe('Package Payment Strategies & Orchestrator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('CardPaymentStrategy.confirm deve confirmar pacote e disparar post-payment-orchestrator para cada sessão filha', async () => {
    const pkgUpdateEq = jest.fn().mockResolvedValue({ error: null });
    const bookingUpdateSelect = jest.fn().mockResolvedValue({
      data: [
        { id: 'child-1', notification_sent_at: null },
        { id: 'child-2', notification_sent_at: null },
      ],
      error: null,
    });
    const bookingSelectIs = jest.fn().mockResolvedValue({
      data: [
        { id: 'child-1', notification_sent_at: null },
        { id: 'child-2', notification_sent_at: null },
      ],
      error: null,
    });

    supabase.from.mockImplementation((table) => {
      if (table === 'payments') {
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ error: null }),
          }),
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        };
      }
      if (table === 'packages') {
        return {
          update: jest.fn().mockReturnValue({ eq: pkgUpdateEq }),
        };
      }
      if (table === 'bookings') {
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              in: jest.fn().mockReturnValue({ select: bookingUpdateSelect }),
            }),
          }),
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({ is: bookingSelectIs }),
            }),
          }),
        };
      }
      return {};
    });

    const strategy = new CardPaymentStrategy();
    const ok = await strategy.confirm('192005298573', { packageId: 'pkg-4dc2' });

    expect(ok).toBe(true);
    expect(pkgUpdateEq).toHaveBeenCalledWith('id', 'pkg-4dc2');
    expect(supabase.functions.invoke).toHaveBeenCalledWith('post-payment-orchestrator', {
      body: { booking_id: 'child-1' },
    });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('post-payment-orchestrator', {
      body: { booking_id: 'child-2' },
    });
  });

  it('PixPaymentStrategy.confirm deve resolver PACOTE_ via external_reference e notificar sessões filhas', async () => {
    const pkgUpdateEq = jest.fn().mockResolvedValue({ error: null });
    const bookingUpdateSelect = jest.fn().mockResolvedValue({
      data: [{ id: 'child-pix-1', notification_sent_at: null }],
      error: null,
    });
    const bookingSelectIs = jest.fn().mockResolvedValue({
      data: [{ id: 'child-pix-1', notification_sent_at: null }],
      error: null,
    });

    supabase.from.mockImplementation((table) => {
      if (table === 'payments') {
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ error: null }),
          }),
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              maybeSingle: jest.fn().mockResolvedValue({
                data: {
                  booking_id: null,
                  inscricao_id: null,
                  external_reference: 'PACOTE_pkg-999',
                  metadata: null,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'packages') {
        return {
          update: jest.fn().mockReturnValue({ eq: pkgUpdateEq }),
        };
      }
      if (table === 'bookings') {
        return {
          update: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              in: jest.fn().mockReturnValue({ select: bookingUpdateSelect }),
            }),
          }),
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({ is: bookingSelectIs }),
            }),
          }),
        };
      }
      return {};
    });

    const strategy = new PixPaymentStrategy();
    const ok = await strategy.confirm('999111222');

    expect(ok).toBe(true);
    expect(pkgUpdateEq).toHaveBeenCalledWith('id', 'pkg-999');
    expect(supabase.functions.invoke).toHaveBeenCalledWith('post-payment-orchestrator', {
      body: { booking_id: 'child-pix-1' },
    });
  });

  it('PaymentOrchestrator deve acionar strategy.confirm com createResult quando status for authorized', async () => {
    const orchestrator = new PaymentOrchestrator();
    const mockStrategy = {
      create: jest.fn().mockResolvedValue({ paymentId: 'pay-1', status: 'in_process', packageId: 'pkg-1' }),
      startMonitoring: jest.fn(async (_id, cb) => {
        await cb({ status: 'authorized', statusDetail: 'accredited' });
        return jest.fn();
      }),
      confirm: jest.fn().mockResolvedValue(true),
      getUIConfig: jest.fn().mockReturnValue({}),
    };

    orchestrator.registerStrategy('credit_card', mockStrategy);
    const onSuccess = jest.fn();
    await orchestrator.processPayment('credit_card', { amount: 300, package_id: 'pkg-1' }, { onSuccess });

    expect(mockStrategy.confirm).toHaveBeenCalledWith('pay-1', {
      paymentId: 'pay-1',
      status: 'in_process',
      packageId: 'pkg-1',
    });
    expect(onSuccess).toHaveBeenCalled();
  });
});

