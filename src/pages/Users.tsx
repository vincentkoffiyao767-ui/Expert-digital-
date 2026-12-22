import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ShieldCheck,
  Users as UsersIcon,
  UserCheck,
  Briefcase,
  Pencil,
  Trash2,
  LogIn,
  Lock,
  KeyRound,
  Check,
  Eye,
  EyeOff,
  History,
  FileSpreadsheet,
  Loader2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppUser, UserRole, UserStatus } from '../types';
import { Avatar } from '../components/ui/Avatar';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { SwitchAccountModal } from '../components/auth/SwitchAccountModal';
import { evaluatePasswordStrength } from '../utils/validation';
import {
  USER_ROLES,
  MODULE_ORDER,
  MODULE_LABELS,
  ROLE_PERMISSIONS,
  getRoleDescription,
  getRoleTextColor,
} from '../utils/permissions';
import { formatDateFr } from '../utils/format';
import { exportToExcel } from '../utils/exports';

type TabKey = 'users' | 'permissions' | 'activity';

function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateFr(iso);
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const Users: React.FC = () => {
  const {
    data,
    currentUser,
    authStatus,
    setUserPassword,
    addUser,
    updateUser,
    deleteUser,
    notify,
  } = useApp();

  const [activeTab, setActiveTab] = useState<TabKey>('users');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'Tous' | UserRole>('Tous');
  const [statusFilter, setStatusFilter] = useState<'Tous' | UserStatus>('Tous');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<AppUser | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<AppUser | null>(null);

  const [form, setForm] = useState<{
    staffId: string;
    prenom: string;
    nom: string;
    email: string;
    telephone: string;
    photo: string;
    role: UserRole;
    statut: UserStatus;
  }>({
    staffId: '',
    prenom: '',
    nom: '',
    email: '',
    telephone: '',
    photo: '',
    role: 'Employé',
    statut: 'Actif',
  });

  const kpis = useMemo(() => {
    const total = data.users.length;
    const active = data.users.filter((u) => u.statut === 'Actif').length;
    const admins = data.users.filter((u) => u.role === 'Administrateur').length;
    const managers = data.users.filter((u) => u.role === 'Manager').length;
    const employees = data.users.filter((u) => u.role === 'Employé').length;
    return { total, active, admins, managers, employees };
  }, [data.users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.users.filter((u) => {
      if (roleFilter !== 'Tous' && u.role !== roleFilter) return false;
      if (statusFilter !== 'Tous' && u.statut !== statusFilter) return false;
      if (!q) return true;
      return (
        `${u.prenom} ${u.nom}`.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [data.users, search, roleFilter, statusFilter]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.activityLog || []).filter((log) => {
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.module.toLowerCase().includes(q) ||
        log.userRole.toLowerCase().includes(q)
      );
    });
  }, [data.activityLog, search]);

  const unlinkedStaff = useMemo(() => {
    const usedIds = new Set(data.users.map((u) => u.staffId).filter(Boolean));
    return data.staff.filter((s) => !usedIds.has(s.id));
  }, [data.staff, data.users]);

  const openAddModal = () => {
    setEditingUser(null);
    setForm({
      staffId: '',
      prenom: '',
      nom: '',
      email: '',
      telephone: '',
      photo: '',
      role: 'Employé',
      statut: 'Actif',
    });
    setModalOpen(true);
  };

  const openEditModal = (u: AppUser) => {
    setEditingUser(u);
    setForm({
      staffId: u.staffId || '',
      prenom: u.prenom,
      nom: u.nom,
      email: u.email,
      telephone: u.telephone,
      photo: u.photo,
      role: u.role,
      statut: u.statut,
    });
    setModalOpen(true);
  };

  const handleSelectStaffTemplate = (staffId: string) => {
    if (!staffId) {
      setForm((f) => ({ ...f, staffId: '' }));
      return;
    }
    const member = data.staff.find((s) => s.id === staffId);
    if (!member) return;
    setForm((f) => ({
      ...f,
      staffId: member.id,
      prenom: member.prenom,
      nom: member.nom,
      email: member.email,
      telephone: member.telephone,
      photo: member.photo,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.prenom.trim() || !form.nom.trim() || !form.email.trim()) {
      notify('Veuillez remplir le nom, le prénom et l’e-mail', 'error');
      return;
    }
    const payload = {
      staffId: form.staffId || undefined,
      prenom: form.prenom.trim(),
      nom: form.nom.trim(),
      email: form.email.trim(),
      telephone: form.telephone.trim(),
      photo: form.photo,
      role: form.role,
      statut: form.statut,
    };
    const ok = editingUser ? updateUser(editingUser.id, payload) : addUser(payload);
    if (ok) setModalOpen(false);
  };

  const handleExportExcel = () => {
    exportToExcel(
      'Utilisateurs_Roles_ExpertDigital',
      'Utilisateurs',
      filteredUsers.map((u) => ({
        ID: u.id,
        Nom: `${u.prenom} ${u.nom}`,
        Email: u.email,
        Téléphone: u.telephone,
        Rôle: u.role,
        Statut: u.statut,
        'Créé le': formatDateFr(u.dateCreation),
        'Dernier accès': formatDateTimeFr(u.dernierAcces),
      }))
    );
    notify('Export Excel des utilisateurs téléchargé');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Utilisateurs & Rôles
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gérez les comptes Administrateur, Manager et Employé ainsi que leurs droits d’accès.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nouvel utilisateur
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Comptes utilisateurs
            </span>
            <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#101B35] dark:text-slate-200 flex items-center justify-center shrink-0">
              <UsersIcon className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {kpis.total}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.active} compte(s) actif(s)
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Administrateurs
            </span>
            <span className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#2563EB] dark:text-blue-400 tabular-nums">
            {kpis.admins}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Accès intégral & sécurité
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Managers
            </span>
            <span className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Briefcase className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#16A34A] dark:text-emerald-400 tabular-nums">
            {kpis.managers}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Commercial & opérations
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Employés
            </span>
            <span className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-[#D97706] dark:text-amber-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#D97706] dark:text-amber-400 tabular-nums">
            {kpis.employees}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Exécution & collaboration
          </div>
        </div>
      </div>

      {/* Tabs Container */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center gap-1 px-5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'users', label: 'Comptes utilisateurs', icon: UsersIcon, count: data.users.length },
              { id: 'permissions', label: 'Matrice des rôles', icon: ShieldCheck },
              { id: 'activity', label: 'Journal d’activité', icon: History, count: data.activityLog?.length || 0 },
            ] as { id: TabKey; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#2563EB] text-[#2563EB] dark:text-blue-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span className="text-xs font-mono tabular-nums opacity-75">({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Filters for Users / Activity */}
        {activeTab !== 'permissions' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/70">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeTab === 'users'
                    ? 'Rechercher un nom, e-mail, rôle...'
                    : 'Filtrer le journal par utilisateur, module ou action...'
                }
                className="w-full h-9 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {activeTab === 'users' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
                  className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
                >
                  <option value="Tous">Tous les rôles</option>
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
                >
                  <option value="Tous">Tous statuts</option>
                  <option value="Actif">Actif</option>
                  <option value="Inactif">Inactif</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* TAB 1: USERS LIST */}
        {activeTab === 'users' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Utilisateur</th>
                  <th className="py-3 px-4">Rôle</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4">Dernier accès</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-500">
                      Aucun compte utilisateur ne correspond à votre filtre.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isCurrent = u.id === currentUser.id;
                    return (
                      <tr
                        key={u.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={u.photo}
                              firstName={u.prenom}
                              lastName={u.nom}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 font-semibold text-[#101B35] dark:text-white">
                                <span className="truncate">
                                  {u.prenom} {u.nom}
                                </span>
                                {isCurrent && (
                                  <span className="text-[11px] font-medium text-[#2563EB] dark:text-blue-400 whitespace-nowrap">
                                    (Session active)
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {u.email}
                                {u.staffId ? ` · Fiche ${u.staffId}` : ''}
                                {' · '}
                                <span
                                  className={
                                    authStatus.configuredEmails.includes(u.email.toLowerCase())
                                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                      : 'text-amber-600 dark:text-amber-400 font-medium'
                                  }
                                >
                                  {authStatus.configuredEmails.includes(u.email.toLowerCase())
                                    ? 'Mot de passe actif'
                                    : 'Mot de passe non défini'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={u.role}
                            onChange={(e) =>
                              updateUser(u.id, { role: e.target.value as UserRole })
                            }
                            aria-label={`Rôle de ${u.prenom} ${u.nom}`}
                            className={`h-8 px-2.5 rounded-lg text-xs font-semibold bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 cursor-pointer ${getRoleTextColor(u.role)}`}
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r} value={r} className="text-[#101B35] dark:text-white">
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              updateUser(u.id, {
                                statut: u.statut === 'Actif' ? 'Inactif' : 'Actif',
                              })
                            }
                            title="Basculer le statut"
                            className="cursor-pointer hover:opacity-80 transition-opacity"
                          >
                            <StatusLabel status={u.statut} />
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateTimeFr(u.dernierAcces)}
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {!isCurrent && u.statut === 'Actif' && (
                              <button
                                type="button"
                                onClick={() => setSwitchTarget(u)}
                                title="Ouvrir la session avec mot de passe"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB] hover:text-white dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-[#2563EB] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                Ouvrir
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setPasswordTarget(u);
                                setNewUserPassword('');
                                setPwdError('');
                              }}
                              title="Définir / réinitialiser le mot de passe"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Modifier"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingUser(u)}
                              disabled={isCurrent}
                              title={isCurrent ? 'Session active non supprimable' : 'Supprimer'}
                              className={`p-1.5 rounded-lg ${
                                isCurrent
                                  ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                                  : 'text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer'
                              }`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: ROLE PERMISSIONS MATRIX */}
        {activeTab === 'permissions' && (
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {USER_ROLES.map((role) => (
                <div
                  key={role}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/50 dark:bg-[#0B1224]/40 p-4"
                >
                  <div className={`text-sm font-display font-bold ${getRoleTextColor(role)}`}>
                    {role}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {getRoleDescription(role)}
                  </p>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#101B35] text-white text-xs font-semibold">
                    <th className="py-3 px-5">Module</th>
                    {USER_ROLES.map((r) => (
                      <th key={r} className="py-3 px-4 text-center">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {MODULE_ORDER.map((mod) => (
                    <tr key={mod} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-5 font-medium text-[#101B35] dark:text-white">
                        {MODULE_LABELS[mod]}
                      </td>
                      {USER_ROLES.map((r) => {
                        const level = ROLE_PERMISSIONS[r][mod];
                        return (
                          <td key={`${mod}-${r}`} className="py-3 px-4 text-center">
                            {level === 'full' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] dark:text-emerald-400">
                                <Check className="w-3.5 h-3.5" />
                                Complet
                              </span>
                            ) : level === 'read' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                                <Eye className="w-3.5 h-3.5" />
                                Lecture
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                                <Lock className="w-3.5 h-3.5" />
                                Restreint
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ACTIVITY LOG */}
        {activeTab === 'activity' && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLogs.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Aucune activité enregistrée pour cette recherche.
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-[#101B35] dark:text-white">
                        {log.userName}
                      </span>
                      <span className={`text-xs font-semibold ${getRoleTextColor(log.userRole)}`}>
                        {log.userRole}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {log.module}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {log.action}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-400 whitespace-nowrap shrink-0">
                    {formatDateTimeFr(log.date)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Add / Edit User Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? 'Modifier le compte utilisateur' : 'Nouvel utilisateur'}
        subtitle="Créez un compte et attribuez-lui le rôle adapté à ses responsabilités."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editingUser && unlinkedStaff.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Importer depuis la fiche personnel (optionnel)
              </label>
              <select
                value={form.staffId}
                onChange={(e) => handleSelectStaffTemplate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                <option value="">Saisie manuelle d’un nouvel utilisateur</option>
                {unlinkedStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.prenom} {s.nom} — {s.poste} ({s.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Prénom *
              </label>
              <input
                type="text"
                required
                value={form.prenom}
                onChange={(e) => setForm((f) => ({ ...f, prenom: e.target.value }))}
                placeholder="Ex: Amina"
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Nom *
              </label>
              <input
                type="text"
                required
                value={form.nom}
                onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
                placeholder="Ex: Idrissi"
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Adresse e-mail *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="nom@expertdigital.ma"
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Téléphone
              </label>
              <input
                type="text"
                value={form.telephone}
                onChange={(e) => setForm((f) => ({ ...f, telephone: e.target.value }))}
                placeholder="+212 6..."
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Rôle attribué *
              </label>
              <select
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as UserRole }))}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Statut du compte
              </label>
              <select
                value={form.statut}
                onChange={(e) => setForm((f) => ({ ...f, statut: e.target.value as UserStatus }))}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                <option value="Actif">Actif</option>
                <option value="Inactif">Inactif</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
            <strong className={getRoleTextColor(form.role)}>{form.role} :</strong>{' '}
            {getRoleDescription(form.role)}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingUser ? 'Enregistrer' : 'Créer le compte'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        open={!!deletingUser}
        onClose={() => setDeletingUser(null)}
        onConfirm={() => deletingUser && deleteUser(deletingUser.id)}
        title="Supprimer ce compte ?"
        description={
          deletingUser
            ? `Le compte de ${deletingUser.prenom} ${deletingUser.nom} (${deletingUser.role}) sera définitivement supprimé.`
            : ''
        }
        confirmLabel="Supprimer"
      />

      {/* Admin Set/Reset Password Modal */}
      <Modal
        open={Boolean(passwordTarget)}
        onClose={() => setPasswordTarget(null)}
        title="Définir le mot de passe"
        subtitle={
          passwordTarget
            ? `${passwordTarget.prenom} ${passwordTarget.nom} (${passwordTarget.email})`
            : ''
        }
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!passwordTarget) return;
            setPwdError('');
            const strength = evaluatePasswordStrength(newUserPassword);
            const requireStrong = data.securitySettings?.requireStrongPasswords !== false;
            if (requireStrong && !strength.isStrong) {
              setPwdError('8 caractères min., avec majuscule, minuscule et chiffre.');
              return;
            }
            if (!requireStrong && newUserPassword.length < 8) {
              setPwdError('Le mot de passe doit contenir au moins 8 caractères.');
              return;
            }
            setPwdSaving(true);
            const res = await setUserPassword(passwordTarget, newUserPassword);
            setPwdSaving(false);
            if (!res.ok) {
              setPwdError(res.error || 'Échec de l’enregistrement.');
              return;
            }
            setNewUserPassword('');
            setPasswordTarget(null);
          }}
          className="space-y-4"
        >
          {pwdError && (
            <div className="flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pwdError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Nouveau mot de passe (haché côté serveur)
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Ex: Secure2026!"
                className="w-full h-10 pl-3 pr-10 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#101B35] dark:hover:text-white cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {newUserPassword && (
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Robustesse</span>
                <span className={`font-semibold ${evaluatePasswordStrength(newUserPassword).colorClass}`}>
                  {evaluatePasswordStrength(newUserPassword).label}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPasswordTarget(null)}
              className="h-9 px-3.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={pwdSaving}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60 cursor-pointer"
            >
              {pwdSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <SwitchAccountModal
        targetUser={switchTarget}
        onClose={() => setSwitchTarget(null)}
      />
    </div>
  );
};
