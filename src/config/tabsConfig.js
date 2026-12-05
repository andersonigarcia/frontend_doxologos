import {
    Calendar,
    DollarSign,
    TrendingUp,
    Users,
    Briefcase,
    Clock,
    Star,
    Ticket,
    LayoutDashboard,
    UserCircle,
    FileText,
    Settings,
    Receipt,
    ClipboardList,
    Newspaper,
    Building2,
    BookOpen,
    Sparkles,
    Activity,
    HeartHandshake
} from 'lucide-react';

/**
 * Configuração de tabs do painel administrativo por role
 * Atualizado: 2026-08-15 com Leads & GAD-7
 */
export const tabsConfig = {
    admin: [
        { value: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard },
        { value: 'bookings', label: 'Agendamentos', icon: Calendar },
        { value: 'availability', label: 'Horários & Grades', icon: Clock },
        { value: 'retention-ops', label: 'Retenção & Faltas', icon: Activity },
        { value: 'patients', label: 'Pacientes', icon: UserCircle },
        { value: 'professionals', label: 'Profissionais', icon: Users },
        { value: 'reviews', label: 'Avaliações', icon: Star },
        { value: 'financial-control', label: 'DRE & Conciliação', icon: TrendingUp },
        { value: 'payments', label: 'Repasses', icon: DollarSign },
        { value: 'profit-loss', label: 'Lucro & Custos', icon: TrendingUp },
        { value: 'nfse', label: 'Notas Fiscais (NFS-e)', icon: Building2 },
        { value: 'refunds', label: 'Reembolsos', icon: Receipt },
        { value: 'ai-economics', label: 'Custos de IA', icon: Sparkles },
        { value: 'growth', label: 'Growth & Metas', icon: TrendingUp },
        { value: 'assessment-leads', label: 'Leads & Testes', icon: Sparkles },
        { value: 'events', label: 'Eventos', icon: Ticket },
        { value: 'event-registrations', label: 'Inscrições', icon: ClipboardList },
        { value: 'blog', label: 'Blog', icon: Newspaper },
        { value: 'book-resources', label: 'Materiais do Livro', icon: BookOpen },
        { value: 'services', label: 'Serviços & Preços', icon: Briefcase },
        { value: 'settings', label: 'Configurações', icon: Settings },
    ],
    professional: [
        { value: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { value: 'bookings', label: 'Agendamentos', icon: Calendar },
        { value: 'patients', label: 'Meus Pacientes', icon: UserCircle },
        { value: 'availability', label: 'Disponibilidade', icon: Clock },
        { value: 'financeiro', label: 'Faturamento', icon: DollarSign },
        { value: 'professionals', label: 'Perfil', icon: UserCircle },
    ]
};


export default tabsConfig;
