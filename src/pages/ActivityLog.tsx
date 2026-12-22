import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  History,
  Search,
  Download,
  FileText,
  Trash2,
  List,
  Clock,
  RotateCcw,
  ExternalLink,
  X,
  PlusCircle,
  Pencil,
  RefreshCw,
  CreditCard,
  Upload,
  LogIn,
  Settings,
  ShieldCheck,
  Calendar,
  Users,
  Activity,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ActivityActionType, ActivityLogEntry, UserRole } from '../types';
import { Avatar } from '../components/ui/Avatar';
import {
  ACTIVITY_ACTION_TYPES,
  canViewActivityEntry,
  getActionTypeMeta,
  getModuleRoute,
  inferActionType,
} from '../utils/activity';
import {
  MODULE_ROUTES,
  canAccessModule,
  getRoleTextColor,
} from '../utils/permissions';
import { exportToExcel, exportToPdf } from '../utils/exports';
import { todayIso } from '../utils/format';
import { AppModule } from '../types';

const ACTION_ICONS: Record<ActivityActionType, React.ComponentType<{ className?: string }>> = {
  create: PlusCircle,
  update: Pencil,
  delete: Trash2,
  status: RefreshCw,
  payment: CreditCard,
  import: Upload,
  export: Download,
  session: LogIn,
  settings: Settings,
};

function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function formatTimeOnlyFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function formatDayHeadingFr(dateKey: string): string {
  const today = todayIso();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dateKey === today) return 'Aujourd’hui';
  if (dateKey === yesterday) return 'Hier';
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  const label = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function resolveRouteToModule(route: string): AppModule | null {
  const entries = Object.entries(MODULE_ROUTES) as [AppModule, string][];
  const found = entries.find(([, r]) => r === route);
  return found ? found[0] : null;
}

function splitUserName(fullName: string): { firstName: string; lastName: string } {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'EX', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

const PAGE_SIZE = 25;

export const ActivityLog: React.FC = () => {
  const { data, currentUser, clearActivityLog, logActivityEvent } = useApp();
  const navigate = useNavigate();

  const isAdmin = currentUser.role === 'Administrateur';
  const isEmployee = currentUser.role === 'Employé';

  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [actionTypeFilter, setActionTypeFilter] = useState<'all' | ActivityActionType>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('timeline');
  const [page, setPage] = useState(1);

  const [selectedEntry, setSelectedEntry] = useState<ActivityLogEntry | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const usersById = useMemo(() => {
    const map = new Map<string, (typeof data.users)[number]>();
    for (const u of data.users) map.set(u.id, u);
    return map;
  }, [data.users]);

  // RBAC-scoped log entries
  const scopedEntries = useMemo(
    () => (data.activityLog || []).filter((entry) => canViewActivityEntry(entry, currentUser)),
    [data.activityLog, currentUser]
  );

  // Distinct filter options
  const moduleOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of scopedEntries) set.add(e.module);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [scopedEntries]);

  const userOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of scopedEntries) {
      if (!map.has(e.userId)) map.set(e.userId, e.userName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  }, [scopedEntries]);

  // Filtered entries
  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedEntries.filter((entry) => {
      const actionType = inferActionType(entry);
      if (userFilter !== 'all' && entry.userId !== userFilter) return false;
      if (roleFilter !== 'all' && entry.userRole !== roleFilter) return false;
      if (moduleFilter !== 'all' && entry.module !== moduleFilter) return false;
      if (actionTypeFilter !== 'all' && actionType !== actionTypeFilter) return false;
      const dateKey = (entry.date || '').slice(0, 10);
      if (dateFrom && dateKey < dateFrom) return false;
      if (dateTo && dateKey > dateTo) return false;
      if (q) {
        const haystack = [
          entry.id,
          entry.userName,
          entry.userRole,
          entry.module,
          entry.action,
          entry.entityId || '',
          entry.details || '',
          getActionTypeMeta(actionType).label,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [scopedEntries, search, userFilter, roleFilter, moduleFilter, actionTypeFilter, dateFrom, dateTo]);

  // KPIs based on RBAC-scoped entries
  const kpis = useMemo(() => {
    const today = todayIso();
    let todayCount = 0;
    let createPaymentCount = 0;
    const distinctUsers = new Set<string>();
    for (const e of scopedEntries) {
      if ((e.date || '').slice(0, 10) === today) todayCount++;
      const t = inferActionType(e);
      if (t === 'create' || t === 'payment') createPaymentCount++;
      distinctUsers.add(e.userId);
    }
    return {
      total: scopedEntries.length,
      todayCount,
      createPaymentCount,
      distinctUsers: distinctUsers.size,
    };
  }, [scopedEntries]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    userFilter !== 'all' ||
    roleFilter !== 'all' ||
    moduleFilter !== 'all' ||
    actionTypeFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const resetFilters = () => {
    setSearch('');
    setUserFilter('all');
    setRoleFilter('all');
    setModuleFilter('all');
    setActionTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedEntries = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, currentPage]);

  // Grouped by day for timeline view
  const groupedTimeline = useMemo(() => {
    const groups = new Map<string, ActivityLogEntry[]>();
    for (const entry of paginatedEntries) {
      const key = (entry.date || '').slice(0, 10) || 'inconnu';
      const list = groups.get(key) || [];
      list.push(entry);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [paginatedEntries]);

  const handleExportExcel = () => {
    const rows = filteredEntries.map((e) => {
      const type = inferActionType(e);
      return {
        ID: e.id,
        'Date et heure': formatDateTimeFr(e.date),
        Utilisateur: e.userName,
        Rôle: e.userRole,
        Module: e.module,
        Type: getActionTypeMeta(type).label,
        Opération: e.action,
        Référence: e.entityId || '—',
        Détails: e.details || '—',
      };
    });
    exportToExcel(`journal-activite-${todayIso()}`, 'Journal activite', rows);
    logActivityEvent('Journal d’activité', `Export Excel (${rows.length} opération(s))`, {
      actionType: 'export',
    });
  };

  const handleExportPdf = () => {
    const headers = ['Date', 'Utilisateur', 'Rôle', 'Module', 'Type', 'Opération', 'Réf.'];
    const rows = filteredEntries.map((e) => {
      const type = inferActionType(e);
      return [
        formatDateTimeFr(e.date),
        e.userName,
        e.userRole,
        e.module,
        getActionTypeMeta(type).label,
        e.action,
        e.entityId || '—',
      ];
    });
    exportToPdf(
      'Journal d’activité',
      `${rows.length} opération(s) tracée(s)`,
      headers,
      rows,
      `journal-activite-${todayIso()}`,
      data.settings.nomEntreprise
    );
    logActivityEvent('Journal d’activité', `Export PDF (${rows.length} opération(s))`, {
      actionType: 'export',
    });
  };

  const selectedRoute = selectedEntry ? getModuleRoute(selectedEntry.module) : null;
  const selectedRouteModule = selectedRoute ? resolveRouteToModule(selectedRoute) : null;
  const canOpenSelectedModule = Boolean(
    selectedRoute && selectedRouteModule && canAccessModule(currentUser.role, selectedRouteModule)
  );

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#101B35] dark:text-white flex items-center gap-2.5">
            <History className="w-6 h-6 text-[#2563EB]" />
            Journal d’activité
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isAdmin
              ? 'Traçabilité complète de toutes les opérations effectuées par l’équipe.'
              : isEmployee
              ? 'Historique personnel des opérations réalisées depuis votre compte.'
              : 'Suivi des opérations opérationnelles effectuées par l’équipe (hors données administratives sensibles).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Effacer le journal
            </button>
          )}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Opérations tracées
            </span>
            <Activity className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#101B35] dark:text-white tabular-nums">
            {kpis.total}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Rétention maximale : 500 entrées
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Aujourd’hui
            </span>
            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#101B35] dark:text-white tabular-nums">
            {kpis.todayCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Actions enregistrées ce jour
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Créations & paiements
            </span>
            <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#101B35] dark:text-white tabular-nums">
            {kpis.createPaymentCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Ajouts, conversions et règlements
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Utilisateurs distincts
            </span>
            <Users className="w-4 h-4 text-[#101B35] dark:text-slate-300" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#101B35] dark:text-white tabular-nums">
            {kpis.distinctUsers}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Comptes actifs dans l’historique
          </div>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher une action, utilisateur, module ou référence..."
              className="w-full h-9 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-[#101B35] text-white dark:bg-[#2563EB]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Chronologie
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#101B35] text-white dark:bg-[#2563EB]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Tableau
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {!isEmployee && (
            <select
              value={userFilter}
              onChange={(e) => {
                setUserFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrer par utilisateur"
              className="h-9 px-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            >
              <option value="all">Tous les utilisateurs</option>
              {userOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}

          {!isEmployee && (
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'all' | UserRole);
                setPage(1);
              }}
              aria-label="Filtrer par rôle"
              className="h-9 px-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            >
              <option value="all">Tous les rôles</option>
              <option value="Administrateur">Administrateur</option>
              <option value="Manager">Manager</option>
              <option value="Employé">Employé</option>
            </select>
          )}

          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par module"
            className="h-9 px-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="all">Tous les modules</option>
            {moduleOptions.map((mod) => (
              <option key={mod} value={mod}>
                {mod}
              </option>
            ))}
          </select>

          <select
            value={actionTypeFilter}
            onChange={(e) => {
              setActionTypeFilter(e.target.value as 'all' | ActivityActionType);
              setPage(1);
            }}
            aria-label="Filtrer par type d’action"
            className="h-9 px-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="all">Tous les types</option>
            {ACTIVITY_ACTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {getActionTypeMeta(t).label}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Date de début"
            title="Date de début"
            className="h-9 px-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="Date de fin"
            title="Date de fin"
            className="h-9 px-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {filteredEntries.length} résultat{filteredEntries.length > 1 ? 's' : ''}
            {hasActiveFilters ? ` sur ${scopedEntries.length}` : ''}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 font-medium text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser les filtres
            </button>
          )}
        </div>
      </div>

      {/* Main view */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 px-6 py-16 text-center">
          <History className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <div className="font-display text-base font-semibold text-[#101B35] dark:text-white">
            Aucune opération trouvée
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ajustez vos critères de recherche ou effectuez une action dans l’application.
          </p>
        </div>
      ) : viewMode === 'timeline' ? (
        <div className="space-y-5">
          {groupedTimeline.map(([dayKey, entries]) => (
            <section
              key={dayKey}
              className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F5F7FB]/60 dark:bg-[#0B1224]/40">
                <h2 className="font-display text-sm font-semibold text-[#101B35] dark:text-white">
                  {formatDayHeadingFr(dayKey)}
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {entries.length} opération{entries.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {entries.map((entry) => {
                  const type = inferActionType(entry);
                  const meta = getActionTypeMeta(type);
                  const ActionIcon = ACTION_ICONS[type];
                  const matchedUser = usersById.get(entry.userId);
                  const nameParts = splitUserName(entry.userName);

                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="w-full px-5 py-3.5 flex items-start gap-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <Avatar
                        src={matchedUser?.photo}
                        firstName={matchedUser?.prenom || nameParts.firstName}
                        lastName={matchedUser?.nom || nameParts.lastName}
                        size="sm"
                        className="mt-0.5"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                            <span className="text-sm font-semibold text-[#101B35] dark:text-white">
                              {entry.userName}
                            </span>
                            <span className={`text-xs font-medium ${getRoleTextColor(entry.userRole)}`}>
                              {entry.userRole}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                              {entry.module}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                            {formatTimeOnlyFr(entry.date)}
                          </span>
                        </div>

                        <div className="mt-1 flex items-start gap-2">
                          <ActionIcon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${meta.colorClass}`} />
                          <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                            {entry.action}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                          <span className={`font-semibold ${meta.colorClass}`}>{meta.label}</span>
                          {entry.entityId && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-slate-500 dark:text-slate-400">
                                {entry.entityId}
                              </span>
                            </>
                          )}
                          {entry.details && (
                            <>
                              <span>·</span>
                              <span className="text-slate-500 dark:text-slate-400 truncate max-w-md">
                                {entry.details}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F5F7FB] dark:bg-[#0B1224]/60 border-b border-slate-200 dark:border-slate-800">
                <tr className="text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">Date & heure</th>
                  <th className="px-4 py-3 whitespace-nowrap">Utilisateur</th>
                  <th className="px-4 py-3 whitespace-nowrap">Module</th>
                  <th className="px-4 py-3 whitespace-nowrap">Type</th>
                  <th className="px-4 py-3">Opération</th>
                  <th className="px-4 py-3 whitespace-nowrap">Référence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedEntries.map((entry) => {
                  const type = inferActionType(entry);
                  const meta = getActionTypeMeta(type);
                  const ActionIcon = ACTION_ICONS[type];
                  const matchedUser = usersById.get(entry.userId);
                  const nameParts = splitUserName(entry.userName);
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => setSelectedEntry(entry)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateTimeFr(entry.date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            src={matchedUser?.photo}
                            firstName={matchedUser?.prenom || nameParts.firstName}
                            lastName={matchedUser?.nom || nameParts.lastName}
                            size="sm"
                          />
                          <div>
                            <div className="text-xs font-semibold text-[#101B35] dark:text-white">
                              {entry.userName}
                            </div>
                            <div className={`text-[11px] font-medium ${getRoleTextColor(entry.userRole)}`}>
                              {entry.userRole}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {entry.module}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.colorClass}`}>
                          <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-200 max-w-md">
                        <div className="truncate font-medium">{entry.action}</div>
                        {entry.details && (
                          <div className="text-[11px] text-slate-400 truncate">{entry.details}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {entry.entityId || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Page {currentPage} / {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-200 font-medium disabled:opacity-40 cursor-pointer"
            >
              Précédent
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-200 font-medium disabled:opacity-40 cursor-pointer"
            >
              Suivant
            </button>
          </div>
        </div>
      )}

      {/* Detail modal */}
      {selectedEntry && (() => {
        const type = inferActionType(selectedEntry);
        const meta = getActionTypeMeta(type);
        const ActionIcon = ACTION_ICONS[type];
        const matchedUser = usersById.get(selectedEntry.userId);
        const nameParts = splitUserName(selectedEntry.userName);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101B35]/60 backdrop-blur-[2px]">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ActionIcon className={`w-5 h-5 shrink-0 ${meta.colorClass}`} />
                  <h3 className="font-display text-base font-bold text-[#101B35] dark:text-white truncate">
                    Détail de l’opération
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  aria-label="Fermer"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#101B35] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800">
                  <Avatar
                    src={matchedUser?.photo}
                    firstName={matchedUser?.prenom || nameParts.firstName}
                    lastName={matchedUser?.nom || nameParts.lastName}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#101B35] dark:text-white truncate">
                      {selectedEntry.userName}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className={`font-semibold ${getRoleTextColor(selectedEntry.userRole)}`}>
                        {selectedEntry.userRole}
                      </span>
                      {matchedUser?.email && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-slate-500 dark:text-slate-400 truncate">
                            {matchedUser.email}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Opération effectuée
                  </div>
                  <p className="mt-1 text-sm font-medium text-[#101B35] dark:text-white leading-relaxed">
                    {selectedEntry.action}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200/70 dark:border-slate-800">
                    <dt className="text-slate-400">Date et heure</dt>
                    <dd className="mt-1 font-mono font-semibold text-[#101B35] dark:text-white tabular-nums">
                      {formatDateTimeFr(selectedEntry.date)}
                    </dd>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200/70 dark:border-slate-800">
                    <dt className="text-slate-400">Identifiant trace</dt>
                    <dd className="mt-1 font-mono font-semibold text-[#101B35] dark:text-white truncate">
                      {selectedEntry.id}
                    </dd>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200/70 dark:border-slate-800">
                    <dt className="text-slate-400">Module</dt>
                    <dd className="mt-1 font-semibold text-[#101B35] dark:text-white">
                      {selectedEntry.module}
                    </dd>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200/70 dark:border-slate-800">
                    <dt className="text-slate-400">Type d’action</dt>
                    <dd className={`mt-1 font-semibold ${meta.colorClass}`}>
                      {meta.label}
                    </dd>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200/70 dark:border-slate-800 col-span-2">
                    <dt className="text-slate-400">Référence d’entité</dt>
                    <dd className="mt-1 font-mono font-semibold text-[#101B35] dark:text-white">
                      {selectedEntry.entityId || 'Non renseignée'}
                    </dd>
                  </div>
                  {selectedEntry.details && (
                    <div className="p-3 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200/70 dark:border-slate-800 col-span-2">
                      <dt className="text-slate-400">Informations complémentaires</dt>
                      <dd className="mt-1 text-[#101B35] dark:text-slate-200">
                        {selectedEntry.details}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-[#F5F7FB]/60 dark:bg-[#0B1224]/40">
                {canOpenSelectedModule && selectedRoute && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEntry(null);
                      navigate(selectedRoute);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-blue-700 cursor-pointer transition-colors"
                  >
                    Ouvrir le module
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  className="h-9 px-3.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Clear confirmation modal (Admin only) */}
      {confirmClearOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101B35]/60 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#101B35] dark:text-white">
                  Effacer le journal d’activité ?
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  Toutes les entrées précédentes seront définitivement supprimées. Une trace de réinitialisation signée par votre compte Administrateur sera conservée.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  clearActivityLog();
                  setConfirmClearOpen(false);
                  setPage(1);
                }}
                className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                Confirmer l’effacement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
