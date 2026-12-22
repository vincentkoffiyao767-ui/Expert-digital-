import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Building2,
  Package,
  FileSignature,
  FolderKanban,
  CheckSquare,
  FileText,
  Receipt,
  CreditCard,
  Wallet,
  FolderOpen,
  CalendarDays,
  BarChart3,
  Sparkles,
  Wand2,
  ArrowLeftRight,
  Bell,
  History,
  Lock,
  ShieldCheck,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AppModule } from '../../types';
import { canAccessModule } from '../../utils/permissions';
import {
  canViewNotification,
  getEffectiveNotificationPrefs,
} from '../../utils/notificationEngine';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  module: AppModule;
  end?: boolean;
}[] = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard, module: 'dashboard', end: true },
  { to: '/personnel', label: 'Personnels', icon: Users, module: 'staff' },
  { to: '/clients', label: 'Clients', icon: Building2, module: 'clients' },
  { to: '/packs', label: 'Nos Packs', icon: Package, module: 'packs' },
  { to: '/devis', label: 'Devis', icon: FileText, module: 'quotes' },
  { to: '/facturation', label: 'Facturation', icon: Receipt, module: 'invoices' },
  { to: '/paiements', label: 'Paiements', icon: CreditCard, module: 'payments' },
  { to: '/finances', label: 'Finances', icon: Wallet, module: 'finances' },
  { to: '/contrats', label: 'Contrats', icon: FileSignature, module: 'contracts' },
  { to: '/projets', label: 'Projets', icon: FolderKanban, module: 'projects' },
  { to: '/taches', label: 'Tâches', icon: CheckSquare, module: 'tasks' },
  { to: '/documents', label: 'Documents', icon: FolderOpen, module: 'documents' },
  { to: '/calendrier', label: 'Calendrier', icon: CalendarDays, module: 'calendar' },
  { to: '/rapports', label: 'Rapports', icon: BarChart3, module: 'reports' },
  { to: '/assistant', label: 'Assistant IA', icon: Sparkles, module: 'assistant' },
  { to: '/studio-ia', label: 'Studio IA', icon: Wand2, module: 'studio' },
  { to: '/donnees', label: 'Import / Export', icon: ArrowLeftRight, module: 'data' },
  { to: '/notifications', label: 'Notifications', icon: Bell, module: 'notifications' },
  { to: '/activite', label: 'Journal', icon: History, module: 'activity' },
  { to: '/securite', label: 'Sécurité', icon: Lock, module: 'security' },
  { to: '/utilisateurs', label: 'Utilisateurs', icon: ShieldCheck, module: 'users' },
  { to: '/parametres', label: 'Paramètres', icon: Settings, module: 'settings' },
];

const BrandMark: React.FC<{ logo?: string }> = ({ logo }) => {
  if (logo) {
    return (
      <img
        src={logo}
        alt="Logo"
        className="w-8 h-8 rounded-lg object-cover shrink-0 border border-white/15"
      />
    );
  }
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#2563EB" />
      <path d="M9 11h14v3H12.5v2H20v2.8h-7.5v2.2H23v3H9V11Z" fill="white" />
      <circle cx="23.5" cy="17.4" r="2.1" fill="#93C5FD" />
    </svg>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { data, currentUser } = useApp();
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    canAccessModule(currentUser.role, item.module)
  );
  const notifPrefs = getEffectiveNotificationPrefs(data);
  const unreadNotifCount = data.notifications.filter(
    (n) => !n.lu && canViewNotification(n, currentUser.role, notifPrefs)
  ).length;

  const navContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#101B35] text-slate-200 border-r border-white/10">
      {/* Brand header */}
      <div
        className={`flex items-center h-16 px-4 border-b border-white/10 shrink-0 ${
          collapsed && !isMobile ? 'justify-center' : 'justify-between gap-3'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark logo={data.settings.logo} />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-display font-bold text-sm tracking-tight text-white truncate">
                {data.settings.nomEntreprise}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Gestion d’agence
              </div>
            </div>
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fermer le menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Navigation principale">
        {visibleNavItems.map(({ to, label, icon: Icon, module, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => isMobile && onCloseMobile()}
            title={collapsed && !isMobile ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                collapsed && !isMobile ? 'justify-center' : ''
              } ${
                isActive
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`
            }
          >
            <Icon className="w-4.5 h-4.5 shrink-0" />
            {(!collapsed || isMobile) && (
              <span className="flex items-center justify-between gap-2 flex-1 min-w-0">
                <span className="truncate">{label}</span>
                {module === 'notifications' && unreadNotifCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-blue-200">
                    {unreadNotifCount}
                  </span>
                )}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Collapse button (desktop) */}
      {!isMobile && (
        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Agrandir la barre latérale' : 'Réduire la barre latérale'}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span>Réduire le menu</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[268px] max-w-[85vw] h-full shadow-2xl">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
