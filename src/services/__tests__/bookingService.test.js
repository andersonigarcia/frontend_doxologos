import {
  ALLOWED_BOOKING_FIELDS,
  VALID_BOOKING_STATUSES,
  sanitizeBookingPayload,
  getBookingById,
  createBooking,
  createChildBookings,
  updateBookingStatus,
  rescheduleBooking,
  listBookings,
  prepareBookingSlots
} from '../bookingService';
import { supabase } from '@/lib/customSupabaseClient';
import bookingEmailManager from '@/lib/bookingEmailManager';

// Mock Supabase
jest.mock('@/lib/customSupabaseClient', () => {
  return {
    supabase: {
      from: jest.fn()
    }
  };
});

// Mock bookingEmailManager
jest.mock('@/lib/bookingEmailManager', () => ({
  sendPaymentApproved: jest.fn().mockResolvedValue({ success: true }),
  sendThankYou: jest.fn().mockResolvedValue({ success: true }),
  sendCancellation: jest.fn().mockResolvedValue({ success: true })
}));

describe('bookingService — Domain Service Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sanitizeBookingPayload', () => {
    it('deve remover campos inexistentes no banco como meeting_platform e service_name', () => {
      const rawInput = {
        patient_name: '  João Silva  ',
        patient_email: '  joao@teste.com  ',
        patient_phone: '  (11) 99999-9999  ',
        booking_date: '2026-10-15',
        booking_time: '14:30',
        valor_consulta: '150',
        meeting_platform: 'meet', // Coluna que gerava erro no passado
        service_name: 'Terapia Individual',
        professional_name: 'Dr. Eric',
        unknown_metadata: 'invalid'
      };

      const sanitized = sanitizeBookingPayload(rawInput);

      expect(sanitized.patient_name).toBe('João Silva');
      expect(sanitized.patient_email).toBe('joao@teste.com');
      expect(sanitized.patient_phone).toBe('(11) 99999-9999');
      expect(sanitized.booking_date).toBe('2026-10-15');
      expect(sanitized.booking_time).toBe('14:30');
      expect(sanitized.valor_consulta).toBe(150);
      expect(sanitized.status).toBe('pending_payment');

      // Campos fantasmas removidos
      expect(sanitized.meeting_platform).toBeUndefined();
      expect(sanitized.service_name).toBeUndefined();
      expect(sanitized.professional_name).toBeUndefined();
      expect(sanitized.unknown_metadata).toBeUndefined();
    });

    it('deve formatar booking_time estritamente em HH:mm (VARCHAR 5) prevenindo estouro de schema', () => {
      // 8 caracteres com segundos
      expect(sanitizeBookingPayload({ booking_time: '21:00:00' }).booking_time).toBe('21:00');
      // 5 caracteres padrão
      expect(sanitizeBookingPayload({ booking_time: '21:00' }).booking_time).toBe('21:00');
      // 4 caracteres sem zero à esquerda
      expect(sanitizeBookingPayload({ booking_time: '9:00' }).booking_time).toBe('09:00');
      // Vazio ou omitido
      expect(sanitizeBookingPayload({}).booking_time).toBeUndefined();
    });

    it('deve preservar status válido quando fornecido', () => {
      const sanitized = sanitizeBookingPayload({ status: 'confirmed' });
      expect(sanitized.status).toBe('confirmed');
    });

    it('deve rejeitar booking_time vazio ou em formato inválido', () => {
      expect(() => sanitizeBookingPayload({ booking_time: '' })).toThrow('Horário do agendamento inválido ou vazio');
      expect(() => sanitizeBookingPayload({ booking_time: null })).toThrow('Horário do agendamento inválido ou vazio');
      expect(() => sanitizeBookingPayload({ booking_time: 'abc' })).toThrow('Horário do agendamento inválido ou vazio');
    });
  });

  describe('getBookingById', () => {
    it('deve lançar erro se id não for fornecido', async () => {
      await expect(getBookingById('')).rejects.toThrow('ID do agendamento é obrigatório.');
    });

    it('deve buscar agendamento com relações por padrão', async () => {
      const mockBooking = { id: 'booking-1', patient_name: 'Maria' };
      const selectMock = jest.fn().mockReturnThis();
      const eqMock = jest.fn().mockReturnThis();
      const singleMock = jest.fn().mockResolvedValue({ data: mockBooking, error: null });

      supabase.from.mockReturnValue({
        select: selectMock,
        eq: eqMock,
        single: singleMock
      });

      const result = await getBookingById('booking-1');

      expect(supabase.from).toHaveBeenCalledWith('bookings');
      expect(eqMock).toHaveBeenCalledWith('id', 'booking-1');
      expect(result).toEqual(mockBooking);
    });

    it('deve filtrar por user_id quando especificado', async () => {
      const mockBooking = { id: 'booking-2', user_id: 'user-99' };
      const selectMock = jest.fn().mockReturnThis();
      const eqMock = jest.fn().mockReturnThis();
      const singleMock = jest.fn().mockResolvedValue({ data: mockBooking, error: null });

      supabase.from.mockReturnValue({
        select: selectMock,
        eq: eqMock,
        single: singleMock
      });

      const result = await getBookingById('booking-2', { userId: 'user-99' });

      expect(eqMock).toHaveBeenCalledWith('id', 'booking-2');
      expect(eqMock).toHaveBeenCalledWith('user_id', 'user-99');
      expect(result).toEqual(mockBooking);
    });
  });

  describe('createBooking', () => {
    it('deve sanitizar e inserir agendamento', async () => {
      const mockCreated = { id: 'new-b-1', status: 'pending_payment' };
      const insertMock = jest.fn().mockReturnThis();
      const selectMock = jest.fn().mockReturnThis();
      const singleMock = jest.fn().mockResolvedValue({ data: mockCreated, error: null });

      supabase.from.mockReturnValue({
        insert: insertMock,
        select: selectMock,
        single: singleMock
      });

      const result = await createBooking({
        patient_name: 'Teste',
        meeting_platform: 'zoom'
      });

      expect(supabase.from).toHaveBeenCalledWith('bookings');
      expect(insertMock).toHaveBeenCalledWith([
        expect.objectContaining({ patient_name: 'Teste', status: 'pending_payment' })
      ]);
      expect(result).toEqual(mockCreated);
    });

    it('deve bloquear criação com booking_date presente e booking_time ausente', async () => {
      await expect(
        createBooking({
          patient_name: 'Marilia',
          booking_date: '2026-12-28'
        })
      ).rejects.toThrow('Horário do agendamento é obrigatório.');
      expect(supabase.from).not.toHaveBeenCalled();
    });
  });

  describe('createChildBookings', () => {
    it('deve retornar array vazio se lista for vazia', async () => {
      const result = await createChildBookings([]);
      expect(result).toEqual([]);
    });

    it('deve sanitizar e inserir múltiplos agendamentos em lote', async () => {
      const mockList = [{ id: 'child-1' }, { id: 'child-2' }];
      const insertMock = jest.fn().mockReturnThis();
      const selectMock = jest.fn().mockResolvedValue({ data: mockList, error: null });

      supabase.from.mockReturnValue({
        insert: insertMock,
        select: selectMock
      });

      const result = await createChildBookings([
        { patient_name: 'Filho 1' },
        { patient_name: 'Filho 2' }
      ]);

      expect(result).toHaveLength(2);
      expect(insertMock).toHaveBeenCalled();
    });

    it('deve bloquear criação em lote quando houver sessão com booking_date sem booking_time', async () => {
      await expect(
        createChildBookings([
          { patient_name: 'Marilia', booking_date: '2026-12-28' }
        ])
      ).rejects.toThrow('Horário do agendamento é obrigatório.');
      expect(supabase.from).not.toHaveBeenCalled();
    });
  });

  describe('updateBookingStatus', () => {
    it('deve rejeitar status inválido', async () => {
      await expect(
        updateBookingStatus('b-1', 'status_totalmente_invalido')
      ).rejects.toThrow('Status de agendamento inválido: status_totalmente_invalido');
    });

    it('deve atualizar status com sucesso e disparar notificação se notify=true', async () => {
      const mockUpdated = {
        id: 'b-1',
        status: 'confirmed',
        patient_name: 'Lucas',
        patient_email: 'lucas@teste.com'
      };

      const updateMock = jest.fn().mockReturnThis();
      const eqMock = jest.fn().mockReturnThis();
      const selectMock = jest.fn().mockReturnThis();
      const singleMock = jest.fn().mockResolvedValue({ data: mockUpdated, error: null });

      supabase.from.mockReturnValue({
        update: updateMock,
        eq: eqMock,
        select: selectMock,
        single: singleMock
      });

      const result = await updateBookingStatus('b-1', 'confirmed', { notify: true });

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'confirmed' })
      );
      expect(bookingEmailManager.sendPaymentApproved).toHaveBeenCalled();
      expect(result.status).toBe('confirmed');
    });
  });

  describe('rescheduleBooking', () => {
    it('deve exigir data e hora para reagendamento', async () => {
      await expect(
        rescheduleBooking('b-1', { newDate: '', newTime: '' })
      ).rejects.toThrow('Nova data e horário são obrigatórios.');
    });

    it('deve atualizar data, hora e registrar histórico', async () => {
      const mockRescheduled = {
        id: 'b-1',
        booking_date: '2026-11-01',
        booking_time: '10:00:00',
        reschedule_count: 1
      };

      const updateMock = jest.fn().mockReturnThis();
      const eqMock = jest.fn().mockReturnThis();
      const selectMock = jest.fn().mockReturnThis();
      const singleMock = jest.fn().mockResolvedValue({ data: mockRescheduled, error: null });
      const insertMock = jest.fn().mockResolvedValue({ data: null, error: null });

      supabase.from.mockImplementation((table) => {
        if (table === 'bookings') {
          return {
            update: updateMock,
            eq: eqMock,
            select: selectMock,
            single: singleMock
          };
        }
        if (table === 'booking_reschedule_history') {
          return { insert: insertMock };
        }
        return {};
      });

      const result = await rescheduleBooking('b-1', {
        newDate: '2026-11-01',
        newTime: '10:00',
        attemptsUsed: 0,
        userId: 'user-1'
      });

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          booking_date: '2026-11-01',
          booking_time: '10:00',
          reschedule_count: 1
        })
      );
      expect(insertMock).toHaveBeenCalled();
      expect(result.id).toBe('b-1');
    });
  });

  describe('listBookings', () => {
    it('deve aplicar filtros corretamente', async () => {
      const mockList = [{ id: 'b-1' }, { id: 'b-2' }];
      const selectMock = jest.fn().mockReturnThis();
      const orderMock = jest.fn().mockReturnThis();
      const eqMock = jest.fn().mockReturnThis();
      const inMock = jest.fn().mockReturnThis();
      const gteMock = jest.fn().mockReturnThis();
      const lteMock = jest.fn().mockReturnThis();
      const limitMock = jest.fn().mockResolvedValue({ data: mockList, error: null });

      supabase.from.mockReturnValue({
        select: selectMock,
        order: orderMock,
        eq: eqMock,
        in: inMock,
        gte: gteMock,
        lte: lteMock,
        limit: limitMock
      });

      const result = await listBookings({
        professionalId: 'prof-123',
        status: ['confirmed', 'paid'],
        startDate: '2026-10-01',
        endDate: '2026-10-31'
      });

      expect(supabase.from).toHaveBeenCalledWith('bookings');
      expect(eqMock).toHaveBeenCalledWith('professional_id', 'prof-123');
      expect(inMock).toHaveBeenCalledWith('status', ['confirmed', 'paid']);
      expect(gteMock).toHaveBeenCalledWith('booking_date', '2026-10-01');
      expect(lteMock).toHaveBeenCalledWith('booking_date', '2026-10-31');
      expect(result).toEqual(mockList);
    });
  });

  describe('prepareBookingSlots', () => {
    it('deve rejeitar com SLOT_CONFLICT quando o horário já estiver confirmado', async () => {
      const selectChain = {
        eq: jest.fn().mockReturnThis(),
        in: jest.fn()
      };
      selectChain.in
        .mockReturnValueOnce(selectChain)
        .mockResolvedValueOnce({
          data: [{
            id: 'b-confirmed',
            user_id: 'other-user',
            patient_email: 'other@test.com',
            booking_date: '2026-12-17',
            booking_time: '16:00',
            status: 'confirmed',
            payment_status: 'approved',
            created_at: new Date().toISOString()
          }],
          error: null
        });

      supabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue(selectChain)
      });

      await expect(
        prepareBookingSlots({
          professionalId: 'prof-thalita',
          slots: [{ date: '2026-12-17', time: '16:00' }],
          userId: 'claudia-id',
          patientEmail: 'claudia@test.com'
        })
      ).rejects.toMatchObject({ code: 'SLOT_CONFLICT' });
    });

    it('deve cancelar pendência anterior do mesmo paciente para evitar agendamento duplicado', async () => {
      const selectChain = {
        eq: jest.fn().mockReturnThis(),
        in: jest.fn()
      };
      selectChain.in
        .mockReturnValueOnce(selectChain)
        .mockResolvedValueOnce({
          data: [{
            id: 'b-pending-old',
            user_id: 'claudia-id',
            patient_email: 'claudia@test.com',
            booking_date: '2026-12-17',
            booking_time: '16:00',
            status: 'pending_payment',
            payment_status: null,
            created_at: '2026-12-01T21:42:47.000Z'
          }],
          error: null
        });

      const updateInMock = jest.fn().mockResolvedValue({ error: null });
      const updateMock = jest.fn().mockReturnValue({ in: updateInMock });

      let callCount = 0;
      supabase.from.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return { select: jest.fn().mockReturnValue(selectChain) };
        }
        return { update: updateMock };
      });

      await prepareBookingSlots({
        professionalId: 'prof-thalita',
        slots: [{ date: '2026-12-17', time: '16:00' }],
        userId: 'claudia-id',
        patientEmail: 'claudia@test.com'
      });

      expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ status: 'cancelled' }));
      expect(updateInMock).toHaveBeenCalledWith('id', ['b-pending-old']);
    });

    it('não deve quebrar o agendamento se ocorrer erro de rede inesperado ao consultar conflitos', async () => {
      const selectChain = {
        eq: jest.fn().mockReturnThis(),
        in: jest.fn()
      };
      selectChain.in
        .mockReturnValueOnce(selectChain)
        .mockRejectedValueOnce(new TypeError('Load failed'));

      supabase.from.mockReturnValue({
        select: jest.fn().mockReturnValue(selectChain)
      });

      await expect(
        prepareBookingSlots({
          professionalId: 'prof-rodrigo',
          slots: [{ date: '2027-01-08', time: '16:00' }],
          userId: 'user-1',
          patientEmail: 'paciente@test.com'
        })
      ).resolves.toBeUndefined();
    });
  });
});
