import React, { useMemo, useState } from 'react';
import {
  FolderKanban,
  Plus,
  Search,
  LayoutGrid,
  List,
  CalendarDays,
  Wallet,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Trash2,
  X,
  FileSpreadsheet,
  FileDown,
  Eye,
  Clock,
  Users,
  CalendarPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Project,
  ProjectMilestone,
  ProjectPriority,
  ProjectStatus,
} from '../types';
import { canMutateModule } from '../utils/permissions';
import { formatCurrency, formatDateFr, todayIso } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';

const PROJECT_STATUSES: ProjectStatus[] = [
  'Planifié',
  'En cours',
  'En pause',
  'Terminé',
  'Annulé',
];

const PROJECT_PRIORITIES: ProjectPriority[] = ['Haute', 'Moyenne', 'Basse'];

function statusClass(statut: ProjectStatus): string {
  switch (statut) {
    case 'Terminé':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/60';
    case 'En cours':
      return 'bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900/60';
    case 'En pause':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60';
    case 'Annulé':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function priorityClass(priorite: ProjectPriority): string {
  switch (priorite) {
    case 'Haute':
      return 'text-rose-600 dark:text-rose-400';
    case 'Moyenne':
      return 'text-amber-600 dark:text-amber-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

function progressBarClass(pct: number, overdue: boolean): string {
  if (pct >= 100) return 'bg-emerald-500';
  if (overdue) return 'bg-rose-500';
  if (pct >= 60) return 'bg-[#2563EB]';
  return 'bg-amber-500';
}

interface FormState {
  nom: string;
  clientId: string;
  packId: string;
  responsableId: string;
  description: string;
  dateDebut: string;
  dateFin: string;
  budget: string;
  budgetConsomme: string;
  avancement: string;
  statut: ProjectStatus;
  priorite: ProjectPriority;
  jalons: ProjectMilestone[];
}

function makeEmptyForm(defaultClientId: string, defaultStaffId: string): FormState {
  const start = todayIso();
  const end = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  return {
    nom: '',
    clientId: defaultClientId,
    packId: '',
    responsableId: defaultStaffId,
    description: '',
    dateDebut: start,
    dateFin: end,
    budget: '25000',
    budgetConsomme: '0',
    avancement: '0',
    statut: 'Planifié',
    priorite: 'Moyenne',
    jalons: [],
  };
}

export const Projects: React.FC = () => {
  const {
    data,
    currentUser,
    addProject,
    updateProject,
    deleteProject,
    toggleProjectMilestone,
    addEvent,
    notify,
  } = useApp();

  const canEdit = canMutateModule(currentUser.role, 'projects');
  const currency = data.settings.devise || 'DH';
  const today = todayIso();

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ProjectPriority>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() =>
    makeEmptyForm(data.clients[0]?.id || '', data.staff[0]?.id || '')
  );
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState(todayIso());

  // Details / Milestones drawer modal
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const [detailMilestoneTitle, setDetailMilestoneTitle] = useState('');
  const [detailMilestoneDate, setDetailMilestoneDate] = useState(todayIso());

  // Inline delete confirm modal (no window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise])),
    [data.clients]
  );
  const packMap = useMemo(
    () => Object.fromEntries(data.packs.map((p) => [p.id, p.nom])),
    [data.packs]
  );
  const staffMap = useMemo(
    () => Object.fromEntries(data.staff.map((s) => [s.id, `${s.prenom} ${s.nom}`])),
    [data.staff]
  );

  const detailProject = useMemo(
    () => data.projects.find((p) => p.id === detailProjectId) || null,
    [data.projects, detailProjectId]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (statusFilter !== 'all' && p.statut !== statusFilter) return false;
      if (priorityFilter !== 'all' && p.priorite !== priorityFilter) return false;
      if (clientFilter !== 'all' && p.clientId !== clientFilter) return false;
      if (!q) return true;
      const clientName = (clientMap[p.clientId] || '').toLowerCase();
      return (
        p.nom.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        clientName.includes(q)
      );
    });
  }, [data.projects, search, statusFilter, priorityFilter, clientFilter, clientMap]);

  const kpis = useMemo(() => {
    const list = data.projects;
    const active = list.filter((p) => p.statut === 'En cours' || p.statut === 'Planifié');
    const overdue = list.filter(
      (p) => p.statut !== 'Terminé' && p.statut !== 'Annulé' && p.dateFin < today
    );
    const totalBudget = list.reduce((acc, p) => acc + p.budget, 0);
    const totalConsumed = list.reduce((acc, p) => acc + p.budgetConsomme, 0);
    const avgProgress = list.length
      ? Math.round(list.reduce((acc, p) => acc + p.avancement, 0) / list.length)
      : 0;
    const completed = list.filter((p) => p.statut === 'Terminé').length;
    return {
      activeCount: active.length,
      overdueCount: overdue.length,
      totalBudget,
      totalConsumed,
      budgetRatio: totalBudget > 0 ? Math.round((totalConsumed / totalBudget) * 100) : 0,
      avgProgress,
      completed,
    };
  }, [data.projects, today]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(makeEmptyForm(data.clients[0]?.id || '', data.staff[0]?.id || ''));
    setNewMilestoneTitle('');
    setNewMilestoneDate(todayIso());
    setModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingId(project.id);
    setForm({
      nom: project.nom,
      clientId: project.clientId,
      packId: project.packId || '',
      responsableId: project.responsableId || '',
      description: project.description,
      dateDebut: project.dateDebut,
      dateFin: project.dateFin,
      budget: String(project.budget),
      budgetConsomme: String(project.budgetConsomme),
      avancement: String(project.avancement),
      statut: project.statut,
      priorite: project.priorite,
      jalons: [...project.jalons],
    });
    setNewMilestoneTitle('');
    setNewMilestoneDate(project.dateFin || todayIso());
    setModalOpen(true);
  };

  const handleAddFormMilestone = () => {
    const title = newMilestoneTitle.trim();
    if (!title) return;
    const next: ProjectMilestone = {
      id: `J-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      titre: title,
      echeance: newMilestoneDate || form.dateFin,
      termine: false,
    };
    setForm((prev) => ({ ...prev, jalons: [...prev.jalons, next] }));
    setNewMilestoneTitle('');
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nom.trim()) {
      notify('Veuillez saisir un nom de projet.', 'error');
      return;
    }
    const budget = Math.max(0, Math.round(Number(form.budget) || 0));
    const budgetConsomme = Math.max(0, Math.round(Number(form.budgetConsomme) || 0));
    const avancement = Math.min(100, Math.max(0, Math.round(Number(form.avancement) || 0)));

    const payload: Omit<Project, 'id'> = {
      nom: form.nom.trim(),
      clientId: form.clientId,
      packId: form.packId || undefined,
      responsableId: form.responsableId || undefined,
      description: form.description.trim(),
      dateDebut: form.dateDebut,
      dateFin: form.dateFin < form.dateDebut ? form.dateDebut : form.dateFin,
      budget,
      budgetConsomme,
      avancement,
      statut: form.statut,
      priorite: form.priorite,
      jalons: form.jalons,
    };

    if (editingId) {
      updateProject(editingId, payload);
    } else {
      addProject(payload);
    }
    setModalOpen(false);
  };

  const handleAddDetailMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !detailMilestoneTitle.trim()) return;
    const nextJalons: ProjectMilestone[] = [
      ...detailProject.jalons,
      {
        id: `J-${Date.now()}`,
        titre: detailMilestoneTitle.trim(),
        echeance: detailMilestoneDate || detailProject.dateFin,
        termine: false,
      },
    ];
    const done = nextJalons.filter((j) => j.termine).length;
    updateProject(detailProject.id, {
      jalons: nextJalons,
      avancement: Math.round((done / nextJalons.length) * 100),
    });
    setDetailMilestoneTitle('');
  };

  const handleScheduleMilestone = (project: Project, milestone: ProjectMilestone) => {
    addEvent({
      titre: `[Jalon] ${project.nom} — ${milestone.titre}`,
      type: 'Échéance',
      date: milestone.echeance,
      heureDebut: '10:00',
      heureFin: '11:00',
      clientId: project.clientId,
      responsableId: project.responsableId,
      lieu: 'Suivi projet',
      description: `Échéance du jalon pour le projet ${project.id}.`,
      statut: 'Planifié',
    });
  };

  const handleExportExcel = () => {
    exportToExcel(
      `expert_digital_projets_${today}`,
      'Projets',
      filteredProjects.map((p) => ({
        ID: p.id,
        Projet: p.nom,
        Client: clientMap[p.clientId] || p.clientId,
        Responsable: p.responsableId ? staffMap[p.responsableId] || '' : '',
        Début: p.dateDebut,
        Fin: p.dateFin,
        Budget: p.budget,
        Consommé: p.budgetConsomme,
        'Avancement %': p.avancement,
        Priorité: p.priorite,
        Statut: p.statut,
      }))
    );
    notify('Liste des projets exportée en Excel.');
  };

  const handleExportPdf = () => {
    exportToPdf(
      'Portefeuille Projets',
      `${filteredProjects.length} projet(s)`,
      ['ID', 'Projet', 'Client', 'Échéance', 'Budget', 'Consommé', 'Avancement', 'Statut'],
      filteredProjects.map((p) => [
        p.id,
        p.nom,
        clientMap[p.clientId] || '—',
        formatDateFr(p.dateFin),
        formatCurrency(p.budget, currency),
        formatCurrency(p.budgetConsomme, currency),
        `${p.avancement}%`,
        p.statut,
      ]),
      `expert_digital_projets_${today}`,
      data.settings.nomEntreprise
    );
    notify('Liste des projets exportée en PDF.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight text-[#101B35] dark:text-white">
            Projets
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Pilotez vos projets clients, budgets, jalons, échéances et taux d’avancement en temps réel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#2563EB]" />
            PDF
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nouveau projet
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Projets actifs',
            value: String(kpis.activeCount),
            sub: `${data.projects.length} projets au total`,
            icon: FolderKanban,
            accent: 'text-[#2563EB] dark:text-blue-400',
            bg: 'bg-blue-50 dark:bg-blue-950/50',
          },
          {
            label: 'Budget global',
            value: formatCurrency(kpis.totalBudget, currency),
            sub: `${formatCurrency(kpis.totalConsumed, currency)} consommés (${kpis.budgetRatio}%)`,
            icon: Wallet,
            accent: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          },
          {
            label: 'Avancement moyen',
            value: `${kpis.avgProgress}%`,
            sub: `${kpis.completed} projet(s) terminé(s)`,
            icon: TrendingUp,
            accent: 'text-indigo-600 dark:text-indigo-400',
            bg: 'bg-indigo-50 dark:bg-indigo-950/50',
          },
          {
            label: 'Échéances dépassées',
            value: String(kpis.overdueCount),
            sub: kpis.overdueCount > 0 ? 'Action prioritaire requise' : 'Tout est dans les délais',
            icon: kpis.overdueCount > 0 ? AlertTriangle : CheckCircle2,
            accent:
              kpis.overdueCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400',
            bg:
              kpis.overdueCount > 0
                ? 'bg-rose-50 dark:bg-rose-950/50'
                : 'bg-emerald-50 dark:bg-emerald-950/50',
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

      {/* Filters & View Toggle */}
      <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un projet, client, référence…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tous statuts</option>
            {PROJECT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | ProjectPriority)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Toutes priorités</option>
            {PROJECT_PRIORITIES.map((pr) => (
              <option key={pr} value={pr}>
                {pr}
              </option>
            ))}
          </select>

          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[180px]"
          >
            <option value="all">Tous clients</option>
            {data.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.entreprise}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-label="Vue cartes"
              className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                viewMode === 'cards'
                  ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Vue tableau"
              className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-12 text-center space-y-2">
          <FolderKanban className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Aucun projet ne correspond à vos filtres
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Créer un projet
            </button>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        /* Cards View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((project) => {
            const isOverdue =
              project.statut !== 'Terminé' &&
              project.statut !== 'Annulé' &&
              project.dateFin < today;
            const budgetPct =
              project.budget > 0
                ? Math.round((project.budgetConsomme / project.budget) * 100)
                : 0;
            const doneMilestones = project.jalons.filter((j) => j.termine).length;

            return (
              <div
                key={project.id}
                className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-blue-300 dark:hover:border-blue-800 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-mono text-slate-400">
                        {project.id} ·{' '}
                        <span className={`font-sans font-semibold ${priorityClass(project.priorite)}`}>
                          Priorité {project.priorite.toLowerCase()}
                        </span>
                      </span>
                      <h3 className="font-display font-bold text-base text-[#101B35] dark:text-white mt-0.5 leading-snug">
                        {project.nom}
                      </h3>
                      <p className="text-xs font-medium text-[#2563EB] dark:text-blue-400 mt-0.5 truncate">
                        {clientMap[project.clientId] || 'Client non défini'}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${statusClass(
                        project.statut
                      )}`}
                    >
                      {project.statut}
                    </span>
                  </div>

                  {project.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {project.description}
                    </p>
                  )}

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        Avancement
                      </span>
                      <span className="font-mono font-semibold text-[#101B35] dark:text-white tabular-nums">
                        {project.avancement}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${progressBarClass(
                          project.avancement,
                          isOverdue
                        )}`}
                        style={{ width: `${Math.min(100, Math.max(0, project.avancement))}%` }}
                      />
                    </div>
                  </div>

                  {/* Budget Strip */}
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Budget consommé</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          budgetPct > 100
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[#101B35] dark:text-white'
                        }`}
                      >
                        {formatCurrency(project.budgetConsomme, currency)} /{' '}
                        {formatCurrency(project.budget, currency)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          budgetPct > 100
                            ? 'bg-rose-500'
                            : budgetPct > 85
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, budgetPct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Dates & Meta */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                      }`}
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      {formatDateFr(project.dateDebut)} → {formatDateFr(project.dateFin)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      {doneMilestones}/{project.jalons.length} jalons
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    {project.responsableId
                      ? staffMap[project.responsableId] || '—'
                      : 'Non assigné'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailProjectId(project.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-[#2563EB] dark:hover:bg-blue-950/50 dark:hover:text-blue-300 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Jalons
                    </button>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(project)}
                          aria-label="Modifier"
                          className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(project)}
                          aria-label="Supprimer"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Projet</th>
                  <th className="px-4 py-3 font-semibold">Client</th>
                  <th className="px-4 py-3 font-semibold">Échéance</th>
                  <th className="px-4 py-3 font-semibold text-right">Budget</th>
                  <th className="px-4 py-3 font-semibold">Avancement</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProjects.map((p) => {
                  const isOverdue =
                    p.statut !== 'Terminé' && p.statut !== 'Annulé' && p.dateFin < today;
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#101B35] dark:text-white">
                          {p.nom}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {p.id} ·{' '}
                          <span className={`font-sans ${priorityClass(p.priorite)}`}>
                            {p.priorite}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
                        {clientMap[p.clientId] || '—'}
                      </td>
                      <td
                        className={`px-4 py-3 text-xs whitespace-nowrap ${
                          isOverdue
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatDateFr(p.dateFin)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[#101B35] dark:text-white">
                          {formatCurrency(p.budget, currency)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Cons. {formatCurrency(p.budgetConsomme, currency)}
                        </div>
                      </td>
                      <td className="px-4 py-3 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full ${progressBarClass(p.avancement, isOverdue)}`}
                              style={{ width: `${Math.min(100, Math.max(0, p.avancement))}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono font-semibold tabular-nums">
                            {p.avancement}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold border ${statusClass(
                            p.statut
                          )}`}
                        >
                          {p.statut}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailProjectId(p.id)}
                            title="Jalons & détails"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                title="Modifier"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                title="Supprimer"
                                className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSubmitForm}
            className="relative z-10 w-full max-w-2xl max-h-[90vh] bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h2 className="font-display font-bold text-lg text-[#101B35] dark:text-white">
                {editingId ? `Modifier le projet ${editingId}` : 'Nouveau projet'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Nom du projet *
                </label>
                <input
                  type="text"
                  required
                  value={form.nom}
                  onChange={(e) => setForm({ ...form, nom: e.target.value })}
                  placeholder="Ex. : Refonte e-commerce & SEO local"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Client associé *
                  </label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.entreprise}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Pack lié
                  </label>
                  <select
                    value={form.packId}
                    onChange={(e) => setForm({ ...form, packId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Aucun</option>
                    {data.packs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Responsable
                  </label>
                  <select
                    value={form.responsableId}
                    onChange={(e) => setForm({ ...form, responsableId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Non assigné</option>
                    {data.staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.prenom} {s.nom}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Description / Périmètre
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Date début
                  </label>
                  <input
                    type="date"
                    required
                    value={form.dateDebut}
                    onChange={(e) => setForm({ ...form, dateDebut: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Date fin
                  </label>
                  <input
                    type="date"
                    required
                    value={form.dateFin}
                    onChange={(e) => setForm({ ...form, dateFin: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Budget ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.budget}
                    onChange={(e) => setForm({ ...form, budget: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Consommé ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.budgetConsomme}
                    onChange={(e) => setForm({ ...form, budgetConsomme: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Statut
                  </label>
                  <select
                    value={form.statut}
                    onChange={(e) => setForm({ ...form, statut: e.target.value as ProjectStatus })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {PROJECT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Priorité
                  </label>
                  <select
                    value={form.priorite}
                    onChange={(e) =>
                      setForm({ ...form, priorite: e.target.value as ProjectPriority })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {PROJECT_PRIORITIES.map((pr) => (
                      <option key={pr} value={pr}>
                        {pr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Avancement ({form.avancement}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.avancement}
                    onChange={(e) => setForm({ ...form, avancement: e.target.value })}
                    className="w-full mt-2 accent-[#2563EB]"
                  />
                </div>
              </div>

              {/* Milestones editor */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <label className="block text-xs font-semibold text-[#101B35] dark:text-white">
                  Jalons du projet ({form.jalons.length})
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newMilestoneTitle}
                    onChange={(e) => setNewMilestoneTitle(e.target.value)}
                    placeholder="Ex. : Validation maquettes client"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="date"
                    value={newMilestoneDate}
                    onChange={(e) => setNewMilestoneDate(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddFormMilestone}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-[#2563EB] cursor-pointer"
                  >
                    + Ajouter
                  </button>
                </div>

                {form.jalons.length > 0 && (
                  <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
                    {form.jalons.map((j) => (
                      <div
                        key={j.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={j.termine}
                            onChange={() => {
                              const next = form.jalons.map((x) =>
                                x.id === j.id ? { ...x, termine: !x.termine } : x
                              );
                              const done = next.filter((x) => x.termine).length;
                              setForm({
                                ...form,
                                jalons: next,
                                avancement: String(Math.round((done / next.length) * 100)),
                              });
                            }}
                            className="accent-[#2563EB]"
                          />
                          <span className={j.termine ? 'line-through text-slate-400 truncate' : 'truncate'}>
                            {j.titre}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">
                            {formatDateFr(j.echeance)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                jalons: form.jalons.filter((x) => x.id !== j.id),
                              })
                            }
                            className="text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/30 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
              >
                {editingId ? 'Enregistrer les modifications' : 'Créer le projet'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detail / Milestones Modal */}
      {detailProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            onClick={() => setDetailProjectId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-xl max-h-[88vh] bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-slate-400">
                  {detailProject.id} · {clientMap[detailProject.clientId] || '—'}
                </div>
                <h2 className="font-display font-bold text-lg text-[#101B35] dark:text-white leading-snug">
                  {detailProject.nom}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailProjectId(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {detailProject.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {detailProject.description}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-slate-400">Avancement</div>
                  <div className="font-display font-bold text-lg text-[#2563EB] dark:text-blue-400 tabular-nums mt-0.5">
                    {detailProject.avancement}%
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-slate-400">Budget consommé</div>
                  <div className="font-mono font-semibold text-[#101B35] dark:text-white mt-1 tabular-nums">
                    {formatCurrency(detailProject.budgetConsomme, currency)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    sur {formatCurrency(detailProject.budget, currency)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 col-span-2 sm:col-span-1">
                  <div className="text-slate-400">Pack / Responsable</div>
                  <div className="font-medium text-[#101B35] dark:text-white mt-1 truncate">
                    {detailProject.packId ? packMap[detailProject.packId] || '—' : 'Sur mesure'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {detailProject.responsableId
                      ? staffMap[detailProject.responsableId] || '—'
                      : 'Non assigné'}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Suivi des jalons ({detailProject.jalons.filter((j) => j.termine).length}/
                  {detailProject.jalons.length})
                </h3>

                {detailProject.jalons.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                    Aucun jalon défini pour ce projet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailProject.jalons.map((j) => (
                      <div
                        key={j.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800"
                      >
                        <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={j.termine}
                            disabled={!canEdit}
                            onChange={() => toggleProjectMilestone(detailProject.id, j.id)}
                            className="w-4 h-4 accent-[#2563EB] shrink-0"
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium truncate ${
                                j.termine
                                  ? 'line-through text-slate-400'
                                  : 'text-[#101B35] dark:text-white'
                              }`}
                            >
                              {j.titre}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Échéance : {formatDateFr(j.echeance)}
                            </div>
                          </div>
                        </label>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleScheduleMilestone(detailProject, j)}
                            title="Ajouter au calendrier"
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 shrink-0 cursor-pointer"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canEdit && (
                  <form onSubmit={handleAddDetailMilestone} className="flex flex-col sm:flex-row gap-2 pt-2">
                    <input
                      type="text"
                      value={detailMilestoneTitle}
                      onChange={(e) => setDetailMilestoneTitle(e.target.value)}
                      placeholder="Ajouter un nouveau jalon…"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="date"
                      value={detailMilestoneDate}
                      onChange={(e) => setDetailMilestoneDate(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
                    >
                      Ajouter
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            onClick={() => setDeleteTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#101B35] dark:text-white">
              Supprimer ce projet ?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Le projet <strong>{deleteTarget.nom}</strong> ({deleteTarget.id}) et ses jalons seront définitivement supprimés de votre base de données.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteProject(deleteTarget.id);
                  if (detailProjectId === deleteTarget.id) setDetailProjectId(null);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
