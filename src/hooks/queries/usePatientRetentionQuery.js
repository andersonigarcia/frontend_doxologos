/**
 * usePatientRetentionQuery — Hook Reativo Canônico para Acompanhamento e Retenção de Pacientes (TanStack Query)
 * 
 * Centraliza o monitoramento de pacientes em risco de abandono clínico e ausência de retorno,
 * integrando a camada de serviços canônica (bookingService), cache com invalidação atômica e
 * persistência local de status de acompanhamento pelo time administrativo.
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listBookings } from '@/services/bookingService';
import { computePatientFollowUpAndRetention } from '@/lib/adminMetrics';
import { supabase } from '@/lib/customSupabaseClient';

export const PATIENT_RETENTION_QUERY_KEY = 'patient-retention-radar';
const ADMIN_STATUS_STORAGE_KEY = 'doxologos_patient_retention_status_v1';

function getStoredAdminStatusMap() {
    try {
        const raw = localStorage.getItem(ADMIN_STATUS_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) {
        console.warn('[usePatientRetentionQuery] Erro ao carregar status local de retenção:', e);
    }
    return {};
}

function saveAdminStatusMap(map) {
    try {
        localStorage.setItem(ADMIN_STATUS_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {
        console.warn('[usePatientRetentionQuery] Erro ao salvar status local de retenção:', e);
    }
}

/**
 * Hook para radar de acompanhamento e retenção de pacientes
 * @param {Object} [options={}]
 * @param {Array} [options.initialBookings=null] - Bookings pré-carregados (opcional para evitar refetch)
 * @param {Date} [options.referenceDate=new Date()]
 * @param {Object} [options.queryOptions={}]
 */
export function usePatientRetentionQuery(options = {}) {
    const [adminStatusMap, setAdminStatusMap] = useState(getStoredAdminStatusMap);

    const {
        data: rawBookings = [],
        isLoading,
        error,
        refetch
    } = useQuery({
        queryKey: [PATIENT_RETENTION_QUERY_KEY, 'bookings'],
        queryFn: () => listBookings({}),
        staleTime: 2 * 60 * 1000, // 2 minutos de cache fresco
        gcTime: 10 * 60 * 1000,
        enabled: !options.initialBookings,
        ...options.queryOptions
    });

    const { data: remoteFollowUps } = useQuery({
        queryKey: [PATIENT_RETENTION_QUERY_KEY, 'followups'],
        queryFn: async () => {
            const { data, error: fqErr } = await supabase
                .from('patient_retention_followups')
                .select('patient_key, status, notes, updated_at');
            if (fqErr) throw fqErr;
            return data || [];
        },
        staleTime: 2 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
        enabled: !options.initialBookings,
    });

    useEffect(() => {
        if (!Array.isArray(remoteFollowUps) || remoteFollowUps.length === 0) return;
        setAdminStatusMap((prev) => {
            const merged = { ...prev };
            remoteFollowUps.forEach((row) => {
                if (!row?.patient_key) return;
                merged[row.patient_key] = {
                    status: row.status,
                    notes: row.notes || '',
                    updated_at: row.updated_at
                };
            });
            saveAdminStatusMap(merged);
            return merged;
        });
    }, [remoteFollowUps]);

    const activeBookings = options.initialBookings || rawBookings;

    const retentionData = useMemo(() => {
        return computePatientFollowUpAndRetention(activeBookings, {
            referenceDate: options.referenceDate || new Date(),
            adminStatusMap
        });
    }, [activeBookings, adminStatusMap, options.referenceDate]);

    const updatePatientStatus = useCallback((patientId, status, notes = '') => {
        if (!patientId) return;

        const updatedAt = new Date().toISOString();
        setAdminStatusMap((prev) => {
            const resolvedNotes = notes !== undefined ? notes : (prev[patientId]?.notes || '');
            const next = {
                ...prev,
                [patientId]: {
                    status,
                    notes: resolvedNotes,
                    updated_at: updatedAt
                }
            };
            saveAdminStatusMap(next);
            return next;
        });

        if (!options.initialBookings) {
            supabase
                .from('patient_retention_followups')
                .upsert(
                    [
                        {
                            patient_key: patientId,
                            patient_email: String(patientId).includes('@') ? patientId : null,
                            status,
                            notes: notes !== undefined ? notes : '',
                            updated_at: updatedAt
                        }
                    ],
                    { onConflict: 'patient_key' }
                )
                .then(({ error: upErr }) => {
                    if (upErr) {
                        console.warn('[usePatientRetentionQuery] Falha ao persistir follow-up no Supabase:', upErr.message);
                    }
                })
                .catch(() => {});
        }
    }, [options.initialBookings]);

    const resetPatientStatus = useCallback((patientId) => {
        if (!patientId) return;

        setAdminStatusMap((prev) => {
            const next = { ...prev };
            delete next[patientId];
            saveAdminStatusMap(next);
            return next;
        });

        if (!options.initialBookings) {
            supabase
                .from('patient_retention_followups')
                .delete()
                .eq('patient_key', patientId)
                .then(({ error: delErr }) => {
                    if (delErr) {
                        console.warn('[usePatientRetentionQuery] Falha ao remover follow-up no Supabase:', delErr.message);
                    }
                })
                .catch(() => {});
        }
    }, [options.initialBookings]);

    return {
        summary: retentionData.summary,
        patients: retentionData.patients,
        adminStatusMap,
        updatePatientStatus,
        resetPatientStatus,
        isLoading,
        error,
        refetch
    };
}

export default usePatientRetentionQuery;
