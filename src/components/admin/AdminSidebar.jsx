import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Calendar,
  TrendingUp,
  Users,
  Settings,
  Briefcase,
  Clock,
  Star,
  Ticket,
  DollarSign,
  Building2,
  Receipt,
  ClipboardList,
  Newspaper,
  UserCircle,
  ChevronDown,
  ShieldCheck,
  BookOpen,
  Sparkles,
  KeyRound,
  Activity,
  Search,
  X
} from 'lucide-react';
import { tabsConfig } from '@/config/tabsConfig';

export const ADMIN_MODULES = [
  {
    id: 'operacao',
    title: 'Dia a Dia',
    description: 'Visão geral, agenda e retenção clínica',
    icon: LayoutDashboard,
    tabs: [
      { id: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard },
      { id: 'bookings', label: 'Agendamentos', icon: Calendar },
      { id: 'availability', label: 'Horários & Grades', icon: Clock },
      { id: 'retention-ops', label: 'Retenção & Faltas', icon: Activity },
    ]
  },
  {
    id: 'pessoas',
    title: 'Pacientes & Equipe',
    description: 'Prontuário administrativo, psicólogos e avaliações',
    icon: Users,
    tabs: [
      { id: 'patients', label: 'Pacientes', icon: UserCircle },
      { id: 'professionals', label: 'Profissionais', icon: Users },
      { id: 'reviews', label: 'Avaliações', icon: Star },
    ]
  },
  {
    id: 'financeiro',
    title: 'Financeiro',
    description: 'DRE, repasses, notas fiscais e reembolsos',
    icon: TrendingUp,
    tabs: [
      { id: 'financial-control', label: 'DRE & Conciliação', icon: TrendingUp },
      { id: 'payments', label: 'Repasses', icon: DollarSign },
      { id: 'profit-loss', label: 'Lucro & Custos', icon: TrendingUp },
      { id: 'nfse', label: 'Notas Fiscais (NFS-e)', icon: Building2 },
      { id: 'refunds', label: 'Reembolsos', icon: Receipt },
      { id: 'ai-economics', label: 'Custos de IA', icon: Sparkles },
      { id: 'financeiro', label: 'Meu Faturamento', icon: DollarSign },
    ]
  },
  {
    id: 'gestao',
    title: 'Conteúdo & Sistema',
    description: 'Crescimento, eventos, blog, serviços e ajustes',
    icon: Sparkles,
    tabs: [
      { id: 'growth', label: 'Growth & Metas', icon: TrendingUp },
      { id: 'assessment-leads', label: 'Leads & Testes', icon: Sparkles },
      { id: 'events', label: 'Eventos', icon: Ticket },
      { id: 'event-registrations', label: 'Inscrições', icon: ClipboardList },
      { id: 'blog', label: 'Blog', icon: Newspaper },
      { id: 'book-resources', label: 'Materiais do Livro', icon: BookOpen },
      { id: 'services', label: 'Serviços & Preços', icon: Briefcase },
      { id: 'settings', label: 'Configurações', icon: Settings },
    ]
  }
];

export function AdminSidebar({
  activeModule,
  setActiveModule,
  activeTab,
  setActiveTab,
  userRole = 'admin',
  userName = 'Administrador',
  pendingAlertsCount = 0,
  onOpenChangePassword,
  onClose,
  isMobile = false
}) {
  const isProfessional = userRole === 'professional';
  const [searchTerm, setSearchTerm] = useState('');
  const [collapsedModules, setCollapsedModules] = useState({});

  const availableModules = useMemo(() => {
    const currentTabs = tabsConfig[userRole] || tabsConfig.admin;
    const allowedTabIds = currentTabs.map(t => t.value);
    const normalizedQuery = searchTerm.trim().toLowerCase();

    return ADMIN_MODULES.map(module => {
      const filteredTabs = module.tabs
        .filter(tab => allowedTabIds.includes(tab.id))
        .filter(tab =>
          !normalizedQuery ||
          tab.label.toLowerCase().includes(normalizedQuery) ||
          module.title.toLowerCase().includes(normalizedQuery)
        );

      return {
        ...module,
        tabs: filteredTabs
      };
    }).filter(module => module.tabs.length > 0);
  }, [userRole, searchTerm]);

  const totalVisibleTabs = useMemo(
    () => availableModules.reduce((acc, mod) => acc + mod.tabs.length, 0),
    [availableModules]
  );

  const handleSelectTab = (moduleId, tabId) => {
    setActiveModule(moduleId);
    setActiveTab(tabId);
    if (onClose) {
      onClose();
    }
  };

  const toggleModuleCollapse = (moduleId) => {
    setCollapsedModules(prev => ({
      ...prev,
      [moduleId]: !prev[moduleId]
    }));
  };

  return (
    <aside
      aria-label="Navegação administrativa"
      className={`w-full ${
        isMobile
          ? 'h-full bg-white'
          : 'w-[256px] bg-white border-r border-slate-200/80 shadow-xs sticky top-16 h-[calc(100vh-4rem)]'
      } text-slate-800 flex flex-col flex-shrink-0 select-none font-sans`}
    >
      {/* Header compacto no Drawer Mobile (evita duplicação da marca no Desktop) */}
      {isMobile && (
        <div className="p-4 border-b border-slate-200/80 bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1b3c37] text-[#f0ebe1] flex items-center justify-center font-bold text-base shadow-xs">
              D
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-sm tracking-tight">Doxologos</h2>
              <p className="text-xs text-slate-600 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2d8659]" />
                {isProfessional ? 'Painel do Psicólogo' : 'Painel Executivo'}
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Filtro rápido para encontrar qualquer tela instantaneamente */}
      {!isProfessional && (
        <div className="px-3 pt-3 pb-2.5 border-b border-slate-200/80 bg-white">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar tela no painel..."
              aria-label="Buscar tela no painel administrativo"
              className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1b3c37]/20 focus:border-[#1b3c37]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca do menu"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Grupos de Navegação (todos visíveis para acesso direto sem caça em acordeões) */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar">
        {totalVisibleTabs === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-600">
            Nenhuma tela encontrada para "{searchTerm}".
          </div>
        ) : (
          availableModules.map((module) => {
            const isModuleActive = activeModule === module.id || module.tabs.some(t => t.id === activeTab);
            const isExpanded = Boolean(searchTerm.trim()) || !collapsedModules[module.id] || isModuleActive;

            return (
              <div key={module.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleModuleCollapse(module.id)}
                  aria-expanded={isExpanded}
                  className="w-full flex items-center justify-between px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800 transition-colors"
                >
                  <span>{module.title}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? '' : '-rotate-90'}`} aria-hidden="true" />
                </button>

                {isExpanded && (
                  <div className="space-y-0.5">
                    {module.tabs.map((tab) => {
                      const TabIcon = tab.icon;
                      const isTabActive = activeTab === tab.id;

                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => handleSelectTab(module.id, tab.id)}
                          aria-current={isTabActive ? 'page' : undefined}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg font-medium transition-all min-h-[38px] ${
                            isTabActive
                              ? 'bg-[#1b3c37] text-white font-semibold shadow-xs'
                              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 text-left truncate">
                            <TabIcon className={`w-4 h-4 shrink-0 ${isTabActive ? 'text-white' : 'text-slate-500'}`} aria-hidden="true" />
                            <span className="truncate">{tab.label}</span>
                          </div>

                          {tab.id === 'bookings' && pendingAlertsCount > 0 && (
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ml-1.5 ${
                              isTabActive
                                ? 'bg-white/20 text-white'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                            }`}>
                              {pendingAlertsCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>

      {/* Rodapé do Usuário */}
      <div className="p-3 border-t border-slate-200/80 bg-slate-50/70 flex flex-col gap-2 text-xs">
        <div className="flex items-center gap-2.5 truncate">
          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-800 border border-slate-300 flex items-center justify-center font-bold shrink-0 text-xs">
            {userName.charAt(0).toUpperCase()}
          </div>
          <div className="truncate">
            <p className="font-semibold text-slate-800 truncate">{userName}</p>
            <p className="text-xs text-slate-600 capitalize">{userRole}</p>
          </div>
        </div>

        {onOpenChangePassword && (
          <button
            type="button"
            onClick={() => {
              if (onClose) onClose();
              onOpenChangePassword();
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors border border-slate-200 bg-white shadow-xs min-h-[36px]"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-600" />
            Alterar Minha Senha
          </button>
        )}
      </div>
    </aside>
  );
}

export default AdminSidebar;
