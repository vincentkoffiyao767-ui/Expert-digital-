import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CalendarDays,
  CheckSquare,
  Receipt,
  Info,
  CheckCheck,
  Check,
  Trash2,
  RefreshCw,
  Search,
  ArrowUpRight,
  SlidersHorizontal,
  RotateCcw,
  MailOpen,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AgencyNotification, NotificationCategory } from '../types';
import { formatDateFr } from '../utils/format';
import { canAccessModule } from '../utils/permissions';
import {
  canViewNotification,
  getCategoryLabel,
  getEffectiveNotificationPrefs,
  inferNotificationCategory,
  inferNotificationLink,
} from '../utils/notificationEngine';

function categoryIcon(cat: NotificationCategory) {
  switch (cat) {
    case 'client':
      return { Icon: Building2, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/50' };
    case 'echeance':
      return { Icon: CalendarDays, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/50' };
    case 'tache':
      return { Icon: CheckSquare, color: 'text-[#2563EB] dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/50' };
    case 'facture':
      return { Icon: Receipt, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/50' };
    default:
      return { Icon: Info, color: 'text-slate-600 dark:text-slate-300', bg: 'bg-slate-100 dark:bg-slate-800' };
  }
}

function typeLabel(type: AgencyNotification['type']): { text: string; cls: string } {
  switch (type) {
    case 'warning':
      return { text: 'Action requise', cls: 'text-rose-600 dark:text-rose-400' };
    case 'success':
      return { text: 'Confirmé', cls: 'text-emerald-600 dark:text-emerald-400' };
    default:
      return { text: 'Information', cls: 'text-[#2563EB] dark:text-blue-400' };
  }
}

function linkActionLabel(link: string): string {
  switch (link) {
    case '/clients':
      return 'Voir les clients';
    case '/facturation':
      return 'Ouvrir Facturation';
    case '/paiements':
      return 'Ouvrir Paiements';
    case '/taches':
      return 'Ouvrir Tâches';
    case '/calendrier':
      return 'Ouvrir Calendrier';
    case '/projets':
      return 'Ouvrir Projets';
    case '/contrats':
      return 'Ouvrir Contrats';
    default:
      return 'Consulter';
  }
}

export const Notifications: React.FC = () => {
  const {
    data,
    currentUser,
    markNotificationRead,
    markNotificationUnread,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
    updateNotificationPreferences,
    syncSmartNotifications,
    resetDismissedNotifications,
  } = useApp();
  const navigate = useNavigate();

  const prefs = useMemo(() => getEffectiveNotificationPrefs(data), [data]);
  const canSeeInvoices =
    canAccessModule(currentUser.role, 'invoices') ||
    canAccessModule(currentUser.role, 'payments');

  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [search, setSearch] = useState('');
  const [showPrefs, setShowPrefs] = useState(false);

  const visibleAll = useMemo(
    () =>
      data.notifications.filter((n) => canViewNotification(n, currentUser.role, prefs)),
    [data.notifications, currentUser.role, prefs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleAll.filter((n) => {
      const cat = inferNotificationCategory(n);
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (readFilter === 'unread' && n.lu) return false;
      if (readFilter === 'read' && !n.lu) return false;
      if (!q) return true;
      return (
        n.titre.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        getCategoryLabel(cat).toLowerCase().includes(q)
      );
    });
  }, [visibleAll, categoryFilter, readFilter, search]);

  const stats = useMemo(() => {
    const unread = visibleAll.filter((n) => !n.lu).length;
    const invoices = visibleAll.filter(
      (n) => inferNotificationCategory(n) === 'facture' && !n.lu
    ).length;
    const tasks = visibleAll.filter(
      (n) => inferNotificationCategory(n) === 'tache' && !n.lu
    ).length;
    const deadlines = visibleAll.filter(
      (n) => inferNotificationCategory(n) === 'echeance' && !n.lu
    ).length;
    const clients = visibleAll.filter(
      (n) => inferNotificationCategory(n) === 'client' && !n.lu
    ).length;
    const readCount = visibleAll.filter((n) => n.lu).length;
    return { unread, invoices, tasks, deadlines, clients, readCount };
  }, [visibleAll]);

  const categoryTabs: { key: 'all' | NotificationCategory; label: string }[] = [
    { key: 'all', label: 'Toutes' },
    { key: 'client', label: 'Nouveaux clients' },
    { key: 'echeance', label: 'Échéances' },
    { key: 'tache', label: 'Tâches' },
    ...(canSeeInvoices ? [{ key: 'facture' as const, label: 'Factures impayées' }] : []),
    { key: 'systeme', label: 'Système' },
  ];

  const dismissedCount = data.dismissedNotificationKeys?.length || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight text-[#101B35] dark:text-white">
            Notifications
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Alertes automatiques pour vos nouveaux clients, échéances, tâches et factures impayées.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => syncSmartNotifications()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4 text-[#2563EB]" />
            Analyser les alertes
          </button>
          <button
            type="button"
            onClick={() => setShowPrefs((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showPrefs
                ? 'border-[#2563EB] bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Préférences
          </button>
          {stats.unread > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-4 h-4" />
              Tout marquer comme lu
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Alertes non lues',
            value: String(stats.unread),
            sub: `${visibleAll.length} notification(s) au total`,
            icon: Bell,
            accent: 'text-[#2563EB] dark:text-blue-400',
            bg: 'bg-blue-50 dark:bg-blue-950/50',
          },
          canSeeInvoices
            ? {
                label: 'Factures impayées',
                value: String(stats.invoices),
                sub: stats.invoices > 0 ? 'Relance paiement recommandée' : 'Aucune alerte active',
                icon: Receipt,
                accent: 'text-rose-600 dark:text-rose-400',
                bg: 'bg-rose-50 dark:bg-rose-950/50',
              }
            : {
                label: 'Échéances à venir',
                value: String(stats.deadlines),
                sub: `Horizon : ${prefs.delaiAlerteJours} jour(s)`,
                icon: CalendarDays,
                accent: 'text-amber-600 dark:text-amber-400',
                bg: 'bg-amber-50 dark:bg-amber-950/50',
              },
          {
            label: 'Tâches à suivre',
            value: String(stats.tasks),
            sub: 'Retards, urgences et échéances',
            icon: CheckSquare,
            accent: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-50 dark:bg-amber-950/50',
          },
          {
            label: 'Nouveaux clients',
            value: String(stats.clients),
            sub: 'Inscriptions récentes non lues',
            icon: Building2,
            accent: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="font-display font-bold text-xl text-[#101B35] dark:text-white mt-1 tabular-nums">
                  {card.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {card.sub}
                </p>
              </div>
              <div className={`p-2.5 rounded-lg shrink-0 ${card.bg}`}>
                <Icon className={`w-4.5 h-4.5 ${card.accent}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Preferences Panel */}
      {showPrefs && (
        <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display font-bold text-sm text-[#101B35] dark:text-white">
                Préférences de détection automatique
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choisissez les catégories actives et le délai d’anticipation des échéances.
              </p>
            </div>
            {dismissedCount > 0 && (
              <button
                type="button"
                onClick={resetDismissedNotifications}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Réactiver les alertes masquées ({dismissedCount})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-center">
            {[
              { key: 'nouveauxClients' as const, label: 'Nouveaux clients' },
              { key: 'echeances' as const, label: 'Échéances & contrats' },
              { key: 'taches' as const, label: 'Tâches & retards' },
              ...(canSeeInvoices
                ? [{ key: 'facturesImpayees' as const, label: 'Factures impayées' }]
                : []),
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) =>
                    updateNotificationPreferences({ [item.key]: e.target.checked })
                  }
                  className="accent-[#2563EB] w-4 h-4 cursor-pointer"
                />
                <span>{item.label}</span>
              </label>
            ))}

            <div className="flex items-center gap-2">
              <label
                htmlFor="horizon-days"
                className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Anticipation
              </label>
              <select
                id="horizon-days"
                value={prefs.delaiAlerteJours}
                onChange={(e) =>
                  updateNotificationPreferences({ delaiAlerteJours: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                <option value={3}>3 jours</option>
                <option value={7}>7 jours</option>
                <option value={14}>14 jours</option>
                <option value={30}>30 jours</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher dans les alertes (client, facture, tâche, échéance)…"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { key: 'all', label: 'Toutes' },
                  { key: 'unread', label: 'Non lues' },
                  { key: 'read', label: 'Lues' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setReadFilter(opt.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    readFilter === opt.key
                      ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {stats.readCount > 0 && (
              <button
                type="button"
                onClick={clearReadNotifications}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-200 dark:hover:border-rose-900/60 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Purger les lues ({stats.readCount})
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {categoryTabs.map((tab) => {
            const active = categoryFilter === tab.key;
            const count =
              tab.key === 'all'
                ? visibleAll.length
                : visibleAll.filter((n) => inferNotificationCategory(n) === tab.key).length;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#101B35] text-white dark:bg-[#2563EB]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
                <span className={`font-mono tabular-nums ${active ? 'text-slate-300 dark:text-blue-100' : 'text-slate-400'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notifications List */}
      <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Aucune notification à afficher pour ces critères
            </p>
            <button
              type="button"
              onClick={() => syncSmartNotifications()}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-blue-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Lancer une analyse
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((n) => {
              const cat = inferNotificationCategory(n);
              const link = inferNotificationLink(n);
              const { Icon, color, bg } = categoryIcon(cat);
              const sev = typeLabel(n.type);

              return (
                <li
                  key={n.id}
                  className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                    !n.lu
                      ? 'bg-blue-50/40 dark:bg-blue-950/20'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className={`p-2.5 rounded-lg shrink-0 ${bg}`}>
                      <Icon className={`w-4.5 h-4.5 ${color}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          {getCategoryLabel(cat)}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className={`font-semibold ${sev.cls}`}>{sev.text}</span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          {formatDateFr(n.date)}
                        </span>
                        {!n.lu && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                              Non lue
                            </span>
                          </>
                        )}
                      </div>

                      <h3
                        className={`text-sm mt-1 ${
                          !n.lu
                            ? 'font-display font-bold text-[#101B35] dark:text-white'
                            : 'font-medium text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {n.titre}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {n.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 sm:pl-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.lu) markNotificationRead(n.id);
                        navigate(link);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-[#2563EB] dark:hover:bg-blue-950/60 dark:hover:text-blue-300 cursor-pointer whitespace-nowrap"
                    >
                      {linkActionLabel(link)}
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    {!n.lu ? (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        title="Marquer comme lue"
                        aria-label="Marquer comme lue"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => markNotificationUnread(n.id)}
                        title="Marquer comme non lue"
                        aria-label="Marquer comme non lue"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                      >
                        <MailOpen className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteNotification(n.id)}
                      title="Supprimer cette alerte"
                      aria-label="Supprimer cette alerte"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
