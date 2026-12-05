import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Calendar, Clock, AlertCircle } from 'lucide-react';
import { getPatientHomeworkTasks } from '@/services/patientService';
import { useAuth } from '@/contexts/SupabaseAuthContext';

export const PatientAcompanhamento = ({ compactEmpty = false }) => {
    const { user } = useAuth();
    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!user?.email) return;

        const loadTasks = async () => {
            setLoading(true);
            try {
                const data = await getPatientHomeworkTasks(user.email);
                setTasks(data || []);
            } catch (err) {
                console.error('Erro ao carregar tarefas:', err);
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        loadTasks();
    }, [user?.email]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <div className="w-8 h-8 border-4 border-[#1b3c37] border-t-transparent rounded-full animate-spin"></div>
                <p className="text-[#262624]/70">Buscando seu acompanhamento...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-4 bg-red-50 text-red-600 rounded-xl flex items-start space-x-3">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <div>
                    <h3 className="font-medium">Não foi possível carregar as informações</h3>
                    <p className="text-sm opacity-90 mt-1">{error}</p>
                </div>
            </div>
        );
    }

    if (tasks.length === 0) {
        if (compactEmpty) {
            return (
                <div className="bg-white rounded-2xl border border-[#e4ded5] px-5 py-3.5 shadow-xs flex items-center gap-3">
                    <div className="w-9 h-9 bg-[#edf0ed] border border-[#9bab9b]/35 rounded-full flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4 text-[#2d8659]" />
                    </div>
                    <div className="text-xs sm:text-sm text-[#262624]/80">
                        <strong className="text-[#1b3c37]">Meu Acompanhamento:</strong>{' '}
                        tarefas e orientações liberadas pelo seu psicólogo entre sessões aparecerão aqui.
                    </div>
                </div>
            );
        }
        return (
            <div className="text-center py-12 bg-white rounded-2xl border border-[#e4ded5] shadow-xs">
                <div className="w-16 h-16 bg-[#edf0ed] rounded-full flex items-center justify-center mx-auto mb-4">
                    <BookOpen className="w-8 h-8 text-[#2d8659]" />
                </div>
                <h3 className="text-lg font-semibold text-[#1b3c37]">Nenhum acompanhamento liberado</h3>
                <p className="text-[#262624]/75 mt-2 max-w-md mx-auto">
                    As tarefas e notas de acompanhamento que o seu profissional de saúde liberar para você aparecerão aqui.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="bg-[#1b3c37] text-[#f0ebe1] p-6 rounded-2xl shadow-sm">
                <h2 className="text-2xl font-bold flex items-center space-x-2 text-white">
                    <BookOpen className="w-6 h-6 text-[#c9baa3]" />
                    <span>Meu Acompanhamento</span>
                </h2>
                <p className="mt-2 text-[#f0ebe1]/85 max-w-2xl">
                    Revise as tarefas e recomendações deixadas pelo seu profissional para dar continuidade ao seu desenvolvimento entre as sessões.
                </p>
            </div>

            <div className="space-y-4">
                {tasks.map((task, index) => {
                    const dateObj = new Date(task.session_date);
                    const formattedDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(dateObj.getTime() + dateObj.getTimezoneOffset() * 60000));
                    
                    return (
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                            key={task.id}
                            className="bg-white p-6 rounded-2xl border border-[#e4ded5] shadow-xs hover:shadow-md transition-shadow relative overflow-hidden"
                        >
                            <div className="absolute top-0 left-0 w-1 h-full bg-[#2d8659]"></div>
                            
                            <div className="flex items-center space-x-2 text-sm font-medium text-[#1b3c37] mb-4 bg-[#edf0ed] border border-[#9bab9b]/35 inline-flex px-3 py-1.5 rounded-lg">
                                <Calendar className="w-4 h-4 text-[#2d8659]" />
                                <span>Sessão de {formattedDate}</span>
                            </div>
                            
                            <div className="prose prose-emerald max-w-none text-gray-700 whitespace-pre-wrap">
                                {task.homework || 'Nenhuma tarefa descrita para esta sessão.'}
                            </div>
                        </motion.div>
                    );
                })}
            </div>
        </div>
    );
};
