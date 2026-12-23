import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ImmediateCareCard } from '../ImmediateCareCard';
import { ProfessionalScheduleCockpit } from '../ProfessionalScheduleCockpit';
import { AdminBookingsTab } from '@/components/admin/tabs/AdminBookingsTab';
import { updateBookingStatus } from '@/services/bookingService';

const mockToast = jest.fn();

jest.mock('@/components/ui/use-toast', () => ({
    useToast: () => ({
        toast: mockToast
    })
}));

jest.mock('@/services/bookingService', () => ({
    updateBookingStatus: jest.fn().mockResolvedValue({ id: 'bk-paid', status: 'completed' })
}));

const localDate = new Date().toLocaleDateString('en-CA');

const baseAppointment = {
    id: 'bk-100',
    booking_date: localDate,
    booking_time: '17:00',
    status: 'confirmed',
    patient_name: 'Mariana Medeiros',
    patient_phone: '31999990000',
    service: { name: 'Psicoterapia Individual' }
};

describe('Botões explícitos de conclusão de atendimento na Visão Geral e suporte a status paid', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('ImmediateCareCard deve exibir botão Confirmar Atendimento Concluído para consulta confirmada ou paga e chamar callback ao clicar', () => {
        const onComplete = jest.fn();
        const { rerender } = render(
            <ImmediateCareCard appointment={baseAppointment} onCompleteAppointment={onComplete} />
        );

        const completeBtn = screen.getByRole('button', { name: /Confirmar Atendimento Concluído/i });
        expect(completeBtn).toBeEnabled();
        fireEvent.click(completeBtn);
        expect(onComplete).toHaveBeenCalledWith(baseAppointment);

        const paidAppointment = { ...baseAppointment, id: 'bk-101', status: 'paid' };
        rerender(<ImmediateCareCard appointment={paidAppointment} onCompleteAppointment={onComplete} />);
        expect(screen.getByRole('button', { name: /Confirmar Atendimento Concluído/i })).toBeEnabled();

        rerender(<ImmediateCareCard appointment={paidAppointment} onCompleteAppointment={onComplete} isCompleting />);
        expect(screen.getByRole('button', { name: /Confirmar Atendimento Concluído/i })).toBeDisabled();

        rerender(
            <ImmediateCareCard
                appointment={{ ...baseAppointment, status: 'completed' }}
                onCompleteAppointment={onComplete}
            />
        );
        expect(screen.queryByRole('button', { name: /Confirmar Atendimento Concluído/i })).not.toBeInTheDocument();
    });

    it('ProfessionalScheduleCockpit deve exibir botão Concluir Atendimento apenas em consultas confirmadas/pagas', () => {
        const onComplete = jest.fn();
        const confirmedAppt = { ...baseAppointment, id: 'bk-conf', status: 'confirmed' };
        const paidAppt = { ...baseAppointment, id: 'bk-paid', booking_time: '18:00', patient_name: 'Carlos Silva', status: 'paid' };
        const completedAppt = { ...baseAppointment, id: 'bk-done', booking_time: '19:00', patient_name: 'Ana Souza', status: 'completed' };

        render(
            <ProfessionalScheduleCockpit
                bookings={[confirmedAppt, paidAppt, completedAppt]}
                currentProfessional={{ id: 'prof-1', name: 'Dayane Santos' }}
                onCompleteAppointment={onComplete}
            />
        );

        const buttons = screen.getAllByRole('button', { name: /Concluir Atendimento/i });
        expect(buttons).toHaveLength(2);

        fireEvent.click(buttons[0]);
        expect(onComplete).toHaveBeenCalledWith(confirmedAppt);

        fireEvent.click(buttons[1]);
        expect(onComplete).toHaveBeenCalledWith(paidAppt);
    });

    it('AdminBookingsTab deve permitir ao profissional concluir consulta com status paid sem bloquear transição', async () => {
        const onRefresh = jest.fn();
        const paidBooking = {
            ...baseAppointment,
            id: 'bk-paid',
            status: 'paid',
            valor_consulta: 150,
            valor_repasse_profissional: 90
        };

        render(
            <MemoryRouter>
                <AdminBookingsTab
                    bookings={[paidBooking]}
                    services={[{ id: 'srv-1', name: 'Psicoterapia Individual' }]}
                    professionals={[{ id: 'prof-1', name: 'Dayane Santos' }]}
                    userRole="professional"
                    currentProfessional={{ id: 'prof-1', name: 'Dayane Santos' }}
                    onRefresh={onRefresh}
                />
            </MemoryRouter>
        );

        const row = screen.getByText('Mariana Medeiros').closest('tr');
        const select = within(row).getByRole('combobox');
        fireEvent.change(select, { target: { value: 'completed' } });

        await waitFor(() => {
            expect(updateBookingStatus).toHaveBeenCalledWith(
                'bk-paid',
                'completed',
                expect.objectContaining({ notify: true, bookingData: paidBooking })
            );
        });
        expect(onRefresh).toHaveBeenCalled();
        expect(mockToast).not.toHaveBeenCalledWith(
            expect.objectContaining({ variant: 'destructive' })
        );
    });
});

