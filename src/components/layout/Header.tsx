import React, { useMemo, useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  Moon,
  Sun,
  Menu,
  ChevronDown,
  Settings,
  Building2,
  Users,
  FileSignature,
  FolderKanban,
  CheckSquare,
  FileText,
  Receipt,
  CreditCard,
  Wallet,
  FolderOpen,
  CalendarDays,
  CheckCheck,
  ShieldCheck,
  Check,
  Trash2,
  Info,
  ArrowRight,
  History,
  KeyRound,
  Lock,
  LogOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Avatar } from '../ui/Avatar';
import { AppUser, NotificationCategory } from '../../types';
import { PasswordChangeModal } from '../auth/PasswordChangeModal';
import { SwitchAccountModal } from '../auth/SwitchAccountModal';
import { formatDateFr } from '../../utils/format';
import { canAccessModule, getRoleTextColor } from '../../utils/permissions';
import {
  canViewNotification,
  getCategoryLabel,
  getEffectiveNotificationPrefs,
  inferNotificationCategory,
  inferNotificationLink,
} from '../../utils/notificationEngine';
import { canViewActivityEntry } from '../../utils/activity';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const {
    data,
    currentUser,
    logout,
    darkMode,
    toggleDarkMode,
    globalSearch,
    setGlobalSearch,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useApp();
  const navigate = useNavigate();

  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'unread' | NotificationCategory>('all');
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<AppUser | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const notificationPrefs = useMemo(() => getEffectiveNotificationPrefs(data), [data]);
  const visibleNotifications = useMemo(
    () =>
      data.notifications.filter((n) =>
        canViewNotification(n, currentUser.role, notificationPrefs)
      ),
    [data.notifications, currentUser.role, notificationPrefs]
  );
  const unreadCount = visibleNotifications.filter((n) => !n.lu).length;
  const dropdownNotifications = useMemo(() => {
    return visibleNotifications
      .filter((n) => {
        if (notifTab === 'all') return true;
        if (notifTab === 'unread') return !n.lu;
        return inferNotificationCategory(n) === notifTab;
      })
      .slice(0, 12);
  }, [visibleNotifications, notifTab]);
  const canSeeInvoiceAlerts =
    canAccessModule(currentUser.role, 'invoices') ||
    canAccessModule(currentUser.role, 'payments');

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q)
      return {
        clients: [],
        staff: [],
        contracts: [],
        projects: [],
        tasks: [],
        events: [],
        quotes: [],
        invoices: [],
        payments: [],
        finances: [] as { id: string; label: string; meta: string }[],
        documents: [],
        activity: [],
      };
    const role = currentUser.role;
    const expenseMatches = canAccessModule(role, 'finances')
      ? data.expenses
          .filter(
            (e) =>
              e.libelle.toLowerCase().includes(q) ||
              e.fournisseur.toLowerCase().includes(q) ||
              e.categorie.toLowerCase().includes(q) ||
              e.reference.toLowerCase().includes(q)
          )
          .slice(0, 2)
          .map((e) => ({ id: e.id, label: e.libelle, meta: `Dépense · ${e.categorie}` }))
      : [];
    const revenueMatches = canAccessModule(role, 'finances')
      ? data.otherRevenues
          .filter(
            (r) =>
              r.libelle.toLowerCase().includes(q) ||
              r.source.toLowerCase().includes(q) ||
              r.categorie.toLowerCase().includes(q) ||
              r.reference.toLowerCase().includes(q)
          )
          .slice(0, 2)
          .map((r) => ({ id: r.id, label: r.libelle, meta: `Revenu · ${r.categorie}` }))
      : [];

    return {
      clients: canAccessModule(role, 'clients')
        ? data.clients
            .filter(
              (c) =>
                c.entreprise.toLowerCase().includes(q) ||
                c.email.toLowerCase().includes(q) ||
                c.ville.toLowerCase().includes(q) ||
                c.id.toLowerCase().includes(q)
            )
            .slice(0, 4)
        : [],
      staff: canAccessModule(role, 'staff')
        ? data.staff
            .filter(
              (s) =>
                `${s.prenom} ${s.nom}`.toLowerCase().includes(q) ||
                s.poste.toLowerCase().includes(q) ||
                s.departement.toLowerCase().includes(q)
            )
            .slice(0, 4)
        : [],
      contracts: canAccessModule(role, 'contracts')
        ? data.contracts
            .filter((c) => c.id.toLowerCase().includes(q) || c.statut.toLowerCase().includes(q))
            .slice(0, 3)
        : [],
      projects: canAccessModule(role, 'projects')
        ? data.projects
            .filter(
              (p) =>
                p.nom.toLowerCase().includes(q) ||
                p.id.toLowerCase().includes(q) ||
                p.statut.toLowerCase().includes(q) ||
                p.description.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
      tasks: canAccessModule(role, 'tasks')
        ? data.tasks
            .filter(
              (t) =>
                t.titre.toLowerCase().includes(q) ||
                t.id.toLowerCase().includes(q) ||
                t.statut.toLowerCase().includes(q) ||
                t.priorite.toLowerCase().includes(q) ||
                t.description.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
      events: canAccessModule(role, 'calendar')
        ? data.events
            .filter(
              (ev) =>
                ev.titre.toLowerCase().includes(q) ||
                ev.type.toLowerCase().includes(q) ||
                ev.lieu.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
      quotes: canAccessModule(role, 'quotes')
        ? data.quotes
            .filter(
              (qt) =>
                qt.id.toLowerCase().includes(q) ||
                qt.objet.toLowerCase().includes(q) ||
                qt.statut.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
      invoices: canAccessModule(role, 'invoices')
        ? data.invoices
            .filter(
              (inv) =>
                inv.id.toLowerCase().includes(q) ||
                inv.objet.toLowerCase().includes(q) ||
                inv.statut.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
      payments: canAccessModule(role, 'payments')
        ? data.payments
            .filter(
              (p) =>
                p.reference.toLowerCase().includes(q) ||
                (p.invoiceId || '').toLowerCase().includes(q) ||
                (p.contractId || '').toLowerCase().includes(q) ||
                p.statut.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
      finances: [...expenseMatches, ...revenueMatches].slice(0, 4),
      documents: canAccessModule(role, 'documents')
        ? data.documents
            .filter(
              (d) =>
                d.titre.toLowerCase().includes(q) ||
                d.nomFichier.toLowerCase().includes(q) ||
                d.categorie.toLowerCase().includes(q) ||
                d.tags.some((t) => t.toLowerCase().includes(q))
            )
            .slice(0, 3)
        : [],
      activity: canAccessModule(role, 'activity')
        ? (data.activityLog || [])
            .filter(
              (entry) =>
                canViewActivityEntry(entry, currentUser) &&
                (entry.action.toLowerCase().includes(q) ||
                  entry.module.toLowerCase().includes(q) ||
                  entry.userName.toLowerCase().includes(q) ||
                  (entry.entityId || '').toLowerCase().includes(q))
            )
            .slice(0, 3)
        : [],
    };
  }, [
    globalSearch,
    currentUser,
    data.clients,
    data.staff,
    data.contracts,
    data.projects,
    data.tasks,
    data.events,
    data.quotes,
    data.invoices,
    data.payments,
    data.expenses,
    data.otherRevenues,
    data.documents,
    data.activityLog,
  ]);

  const hasResults =
    searchResults.clients.length > 0 ||
    searchResults.staff.length > 0 ||
    searchResults.contracts.length > 0 ||
    searchResults.projects.length > 0 ||
    searchResults.tasks.length > 0 ||
    searchResults.events.length > 0 ||
    searchResults.quotes.length > 0 ||
    searchResults.invoices.length > 0 ||
    searchResults.payments.length > 0 ||
    searchResults.finances.length > 0 ||
    searchResults.documents.length > 0 ||
    searchResults.activity.length > 0;

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#101B35]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: mobile menu + global search */}
      <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Ouvrir le menu de navigation"
          className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div ref={searchRef} className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={globalSearch}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Rechercher un client, collaborateur, contrat..."
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-colors"
          />

          {searchFocused && globalSearch.trim().length > 0 && (
            <div className="absolute left-0 right-0 mt-2 rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-40">
              {!hasResults ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Aucun résultat pour « {globalSearch} ».
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.clients.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Clients</div>
                      {searchResults.clients.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            navigate('/clients');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Building2 className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {c.entreprise}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {c.ville} · {c.statut}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.staff.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Personnel</div>
                      {searchResults.staff.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            navigate('/personnel');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Users className="w-4 h-4 text-[#16A34A] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {s.prenom} {s.nom}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {s.poste} · {s.departement}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.contracts.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Contrats</div>
                      {searchResults.contracts.map((ct) => (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => {
                            navigate('/contrats');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FileSignature className="w-4 h-4 text-[#F59E0B] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-semibold text-[#101B35] dark:text-white">
                              {ct.id}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {ct.statut}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.projects.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Projets</div>
                      {searchResults.projects.map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => {
                            navigate('/projets');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FolderKanban className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {pr.nom}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {pr.statut} · {pr.avancement}%
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.tasks.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Tâches</div>
                      {searchResults.tasks.map((tk) => (
                        <button
                          key={tk.id}
                          type="button"
                          onClick={() => {
                            navigate('/taches');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <CheckSquare className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {tk.titre}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {tk.statut} · {tk.priorite} · {formatDateFr(tk.dateEcheance)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.events.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Calendrier</div>
                      {searchResults.events.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            navigate('/calendrier');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <CalendarDays className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {ev.titre}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {ev.type} · {formatDateFr(ev.date)} à {ev.heureDebut}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.quotes.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Devis</div>
                      {searchResults.quotes.map((qt) => (
                        <button
                          key={qt.id}
                          type="button"
                          onClick={() => {
                            navigate('/devis');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {qt.id} · {qt.objet}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {qt.statut}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.invoices.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Facturation</div>
                      {searchResults.invoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => {
                            navigate('/facturation');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Receipt className="w-4 h-4 text-[#16A34A] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {inv.id} · {inv.objet}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {inv.statut}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.payments.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Paiements</div>
                      {searchResults.payments.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            navigate('/paiements');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <CreditCard className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-semibold text-[#101B35] dark:text-white truncate">
                              {p.reference}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {p.statut} · {p.methode}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.finances.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Finances</div>
                      {searchResults.finances.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            navigate('/finances');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Wallet className="w-4 h-4 text-[#16A34A] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {f.label}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {f.meta}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.documents.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">Documents</div>
                      {searchResults.documents.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => {
                            navigate('/documents');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FolderOpen className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {doc.titre}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {doc.categorie} · {doc.nomFichier}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.activity.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-slate-400">
                        Journal d’activité
                      </div>
                      {searchResults.activity.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => {
                            navigate('/activite');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <History className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#101B35] dark:text-white truncate">
                              {entry.action}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {entry.userName} · {entry.module} · {formatDateFr(entry.date)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={darkMode ? 'Activer le mode clair' : 'Activer le mode sombre'}
          title={darkMode ? 'Mode clair' : 'Mode sombre'}
          className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {darkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
        </button>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            className="relative h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Bell className="w-4.5 h-4.5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-96 max-w-[92vw] rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-40">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-display font-semibold text-[#101B35] dark:text-white">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 tabular-nums">
                      {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Tout lire
                  </button>
                )}
              </div>

              {/* Filter tabs */}
              <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-100 dark:border-slate-800 overflow-x-auto">
                {[
                  { key: 'all' as const, label: 'Toutes' },
                  { key: 'unread' as const, label: 'Non lues' },
                  ...(canSeeInvoiceAlerts ? [{ key: 'facture' as const, label: 'Factures' }] : []),
                  { key: 'tache' as const, label: 'Tâches' },
                  { key: 'echeance' as const, label: 'Échéances' },
                  { key: 'client' as const, label: 'Clients' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setNotifTab(tab.key)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      notifTab === tab.key
                        ? 'bg-[#101B35] text-white dark:bg-[#2563EB]'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {dropdownNotifications.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    Aucune notification dans ce filtre.
                  </div>
                ) : (
                  dropdownNotifications.map((n) => {
                    const cat = inferNotificationCategory(n);
                    const link = inferNotificationLink(n);
                    const CatIcon =
                      cat === 'client'
                        ? Building2
                        : cat === 'facture'
                        ? Receipt
                        : cat === 'tache'
                        ? CheckSquare
                        : cat === 'echeance'
                        ? CalendarDays
                        : Info;
                    const catColor =
                      cat === 'client'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : cat === 'facture'
                        ? 'text-rose-600 dark:text-rose-400'
                        : cat === 'tache'
                        ? 'text-[#2563EB] dark:text-blue-400'
                        : cat === 'echeance'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400';

                    return (
                      <div
                        key={n.id}
                        className={`group flex items-start gap-2.5 px-4 py-3 text-sm transition-colors ${
                          !n.lu
                            ? 'bg-blue-50/50 dark:bg-blue-950/25'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <CatIcon className={`w-4 h-4 mt-0.5 shrink-0 ${catColor}`} />
                        <button
                          type="button"
                          onClick={() => {
                            if (!n.lu) markNotificationRead(n.id);
                            setNotifOpen(false);
                            navigate(link);
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                !n.lu
                                  ? 'font-semibold text-[#101B35] dark:text-white'
                                  : 'font-medium text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {n.titre}
                            </span>
                            <span className="text-[10px] text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                              {formatDateFr(n.date)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {n.message}
                          </p>
                          <span className="mt-1 block text-[10px] text-slate-400">
                            {getCategoryLabel(cat)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotification(n.id);
                          }}
                          aria-label="Supprimer la notification"
                          title="Supprimer"
                          className="p-1 rounded text-slate-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0 opacity-70 group-hover:opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  navigate('/notifications');
                }}
                className="w-full px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                Voir toutes les notifications
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block" />

        {/* Profile dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Avatar
              src={currentUser.photo}
              firstName={currentUser.prenom}
              lastName={currentUser.nom}
              size="sm"
            />
            <div className="hidden md:block text-left leading-tight">
              <div className="text-xs font-semibold text-[#101B35] dark:text-white whitespace-nowrap">
                {currentUser.prenom} {currentUser.nom}
              </div>
              <div className={`text-[11px] font-medium whitespace-nowrap ${getRoleTextColor(currentUser.role)}`}>
                {currentUser.role}
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-40">
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm font-semibold text-[#101B35] dark:text-white truncate">
                  {currentUser.prenom} {currentUser.nom}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {currentUser.email}
                </div>
                <div className={`mt-1 text-[11px] font-semibold ${getRoleTextColor(currentUser.role)}`}>
                  Rôle : {currentUser.role}
                </div>
              </div>

              {/* Active user switcher */}
              <div className="py-1.5 border-b border-slate-100 dark:border-slate-800">
                <div className="px-4 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Changer de compte actif
                </div>
                <div className="max-h-48 overflow-y-auto">
                  {data.users
                    .filter((u) => u.statut === 'Actif')
                    .map((u) => {
                      const active = u.id === currentUser.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            if (!active) {
                              setSwitchTarget(u);
                            }
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-4 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                            active ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#101B35] dark:text-white truncate">
                              {u.prenom} {u.nom}
                            </div>
                            <div className={`text-[11px] ${getRoleTextColor(u.role)}`}>
                              {u.role}
                            </div>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                        </button>
                      );
                    })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setPasswordModalOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#2563EB]" />
                Modifier mon mot de passe
              </button>
              {canAccessModule(currentUser.role, 'security') && (
                <button
                  type="button"
                  onClick={() => {
                    navigate('/securite');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Sécurité & Sauvegardes
                </button>
              )}
              {canAccessModule(currentUser.role, 'users') && (
                <button
                  type="button"
                  onClick={() => {
                    navigate('/utilisateurs');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                  Utilisateurs & Rôles
                </button>
              )}
              {canAccessModule(currentUser.role, 'settings') && (
                <button
                  type="button"
                  onClick={() => {
                    navigate('/parametres');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  Paramètres de l’agence
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  toggleDarkMode();
                  setProfileOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-slate-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-400" />
                )}
                {darkMode ? 'Passer en mode clair' : 'Passer en mode sombre'}
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Verrouiller / Déconnexion
              </button>
            </div>
          )}
        </div>
      </div>

      <PasswordChangeModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
      <SwitchAccountModal
        targetUser={switchTarget}
        onClose={() => setSwitchTarget(null)}
        onSuccess={() => navigate('/')}
      />
    </header>
  );
};
