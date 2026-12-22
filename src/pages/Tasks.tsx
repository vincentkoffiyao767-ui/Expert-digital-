import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Columns3,
  List,
  CalendarDays,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  X,
  FileSpreadsheet,
  FileDown,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
  Eye,
  Flag,
  FolderKanban,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  Task,
  TaskChecklistItem,
  TaskPriority,
  TaskStatus,
} from '../types';
import { Avatar } from '../components/ui/Avatar';
import { canMutateModule } from '../utils/permissions';
import { formatDateFr, todayIso } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';

const TASK_STATUSES: TaskStatus[] = ['À faire', 'En cours', 'En revue', 'Terminée'];
const TASK_PRIORITIES: TaskPriority[] = ['Urgente', 'Haute', 'Moyenne', 'Basse'];

const COLUMN_META: Record<
  TaskStatus,
  {
    headerText: string;
    ringActive: string;
    dropBg: string;
    countBg: string;
    emptyHint: string;
  }
> = {
  'À faire': {
    headerText: 'text-slate-700 dark:text-slate-200',
    ringActive: 'ring-2 ring-slate-400/60',
    dropBg: 'bg-slate-100/90 dark:bg-slate-800/70',
    countBg: 'text-slate-500 dark:text-slate-400',
    emptyHint: 'Déposez une tâche ici pour la planifier.',
  },
  'En cours': {
    headerText: 'text-[#2563EB] dark:text-blue-400',
    ringActive: 'ring-2 ring-[#2563EB]/50',
    dropBg: 'bg-blue-50/70 dark:bg-blue-950/35',
    countBg: 'text-[#2563EB] dark:text-blue-400',
    emptyHint: 'Aucune tâche en cours de réalisation.',
  },
  'En revue': {
    headerText: 'text-amber-700 dark:text-amber-400',
    ringActive: 'ring-2 ring-amber-500/50',
    dropBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    countBg: 'text-amber-700 dark:text-amber-400',
    emptyHint: 'Les livrables prêts à valider apparaîtront ici.',
  },
  Terminée: {
    headerText: 'text-emerald-700 dark:text-emerald-400',
    ringActive: 'ring-2 ring-emerald-500/50',
    dropBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    countBg: 'text-emerald-700 dark:text-emerald-400',
    emptyHint: 'Les tâches achevées s’affichent ici.',
  },
};

function priorityTextClass(priorite: TaskPriority): string {
  switch (priorite) {
    case 'Urgente':
      return 'text-rose-600 dark:text-rose-400 font-semibold';
    case 'Haute':
      return 'text-amber-600 dark:text-amber-400 font-semibold';
    case 'Moyenne':
      return 'text-[#2563EB] dark:text-blue-400 font-medium';
    default:
      return 'text-slate-500 dark:text-slate-400 font-medium';
  }
}

function statusTextClass(statut: TaskStatus): string {
  switch (statut) {
    case 'Terminée':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'En revue':
      return 'text-amber-700 dark:text-amber-400';
    case 'En cours':
      return 'text-[#2563EB] dark:text-blue-400';
    default:
      return 'text-slate-600 dark:text-slate-300';
  }
}

interface TaskFormState {
  titre: string;
  description: string;
  statut: TaskStatus;
  priorite: TaskPriority;
  assigneeId: string;
  clientId: string;
  projectId: string;
  dateEcheance: string;
  heuresEstimees: string;
  sousTaches: TaskChecklistItem[];
}

function makeEmptyForm(defaultStatus: TaskStatus, defaultAssigneeId: string): TaskFormState {
  const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  return {
    titre: '',
    description: '',
    statut: defaultStatus,
    priorite: 'Moyenne',
    assigneeId: defaultAssigneeId,
    clientId: '',
    projectId: '',
    dateEcheance: due,
    heuresEstimees: '',
    sousTaches: [],
  };
}

export const Tasks: React.FC = () => {
  const {
    data,
    currentUser,
    addTask,
    updateTask,
    moveTaskStatus,
    toggleTaskSubtask,
    deleteTask,
    addEvent,
    notify,
  } = useApp();

  const canEdit = canMutateModule(currentUser.role, 'tasks');
  const today = todayIso();

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [onlyMine, setOnlyMine] = useState(false);

  // Drag and drop state
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TaskFormState>(() =>
    makeEmptyForm('À faire', data.staff.find((s) => s.statut === 'Actif')?.id || '')
  );
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  // Detail modal
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [detailSubtaskTitle, setDetailSubtaskTitle] = useState('');

  // Inline delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const staffById = useMemo(
    () => Object.fromEntries(data.staff.map((s) => [s.id, s])),
    [data.staff]
  );
  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise])),
    [data.clients]
  );
  const projectMap = useMemo(
    () => Object.fromEntries(data.projects.map((p) => [p.id, p.nom])),
    [data.projects]
  );

  const detailTask = useMemo(
    () => data.tasks.find((t) => t.id === detailTaskId) || null,
    [data.tasks, detailTaskId]
  );

  const priorityRank: Record<TaskPriority, number> = {
    Urgente: 0,
    Haute: 1,
    Moyenne: 2,
    Basse: 3,
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.tasks]
      .filter((t) => {
        if (onlyMine && currentUser.staffId && t.assigneeId !== currentUser.staffId) return false;
        if (!onlyMine && assigneeFilter !== 'all') {
          if (assigneeFilter === 'unassigned' && t.assigneeId) return false;
          if (assigneeFilter !== 'unassigned' && t.assigneeId !== assigneeFilter) return false;
        }
        if (priorityFilter !== 'all' && t.priorite !== priorityFilter) return false;
        if (projectFilter !== 'all' && t.projectId !== projectFilter) return false;
        if (!q) return true;
        const assignee = t.assigneeId ? staffById[t.assigneeId] : undefined;
        const assigneeName = assignee ? `${assignee.prenom} ${assignee.nom}`.toLowerCase() : '';
        const clientName = t.clientId ? (clientMap[t.clientId] || '').toLowerCase() : '';
        const projectName = t.projectId ? (projectMap[t.projectId] || '').toLowerCase() : '';
        return (
          t.titre.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          assigneeName.includes(q) ||
          clientName.includes(q) ||
          projectName.includes(q)
        );
      })
      .sort((a, b) => {
        const prDiff = priorityRank[a.priorite] - priorityRank[b.priorite];
        if (prDiff !== 0) return prDiff;
        return a.dateEcheance.localeCompare(b.dateEcheance);
      });
  }, [
    data.tasks,
    search,
    onlyMine,
    currentUser.staffId,
    assigneeFilter,
    priorityFilter,
    projectFilter,
    staffById,
    clientMap,
    projectMap,
  ]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      'À faire': [],
      'En cours': [],
      'En revue': [],
      Terminée: [],
    };
    for (const t of filteredTasks) {
      grouped[t.statut].push(t);
    }
    return grouped;
  }, [filteredTasks]);

  const kpis = useMemo(() => {
    const all = data.tasks;
    const active = all.filter((t) => t.statut !== 'Terminée');
    const inProgress = all.filter((t) => t.statut === 'En cours' || t.statut === 'En revue');
    const overdue = all.filter((t) => t.statut !== 'Terminée' && t.dateEcheance < today);
    const done = all.filter((t) => t.statut === 'Terminée');
    const completionPct = all.length ? Math.round((done.length / all.length) * 100) : 0;
    const urgentActive = active.filter((t) => t.priorite === 'Urgente').length;
    return {
      activeCount: active.length,
      urgentActive,
      inProgressCount: inProgress.length,
      overdueCount: overdue.length,
      doneCount: done.length,
      totalCount: all.length,
      completionPct,
    };
  }, [data.tasks, today]);

  const openCreateModal = (defaultStatus: TaskStatus = 'À faire') => {
    setEditingId(null);
    const defaultStaff =
      currentUser.staffId || data.staff.find((s) => s.statut === 'Actif')?.id || '';
    setForm(makeEmptyForm(defaultStatus, defaultStaff));
    setNewSubtaskTitle('');
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingId(task.id);
    setForm({
      titre: task.titre,
      description: task.description,
      statut: task.statut,
      priorite: task.priorite,
      assigneeId: task.assigneeId || '',
      clientId: task.clientId || '',
      projectId: task.projectId || '',
      dateEcheance: task.dateEcheance,
      heuresEstimees: task.heuresEstimees ? String(task.heuresEstimees) : '',
      sousTaches: [...task.sousTaches],
    });
    setNewSubtaskTitle('');
    setModalOpen(true);
  };

  const handleProjectSelect = (projectId: string) => {
    const project = data.projects.find((p) => p.id === projectId);
    setForm((prev) => ({
      ...prev,
      projectId,
      clientId: project ? project.clientId : prev.clientId,
    }));
  };

  const handleAddFormSubtask = () => {
    const title = newSubtaskTitle.trim();
    if (!title) return;
    setForm((prev) => ({
      ...prev,
      sousTaches: [
        ...prev.sousTaches,
        {
          id: `ST-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          titre: title,
          termine: false,
        },
      ],
    }));
    setNewSubtaskTitle('');
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titre.trim()) {
      notify('Veuillez saisir un intitulé de tâche.', 'error');
      return;
    }
    const hours = form.heuresEstimees.trim()
      ? Math.max(0, Number(form.heuresEstimees) || 0)
      : undefined;

    const payload: Omit<Task, 'id' | 'dateCreation'> = {
      titre: form.titre.trim(),
      description: form.description.trim(),
      statut: form.statut,
      priorite: form.priorite,
      assigneeId: form.assigneeId || undefined,
      clientId: form.clientId || undefined,
      projectId: form.projectId || undefined,
      dateEcheance: form.dateEcheance || today,
      heuresEstimees: hours,
      sousTaches: form.sousTaches,
    };

    if (editingId) {
      updateTask(editingId, payload);
    } else {
      addTask(payload);
    }
    setModalOpen(false);
  };

  const handleAddDetailSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask || !detailSubtaskTitle.trim()) return;
    const next: TaskChecklistItem[] = [
      ...detailTask.sousTaches,
      {
        id: `ST-${Date.now()}`,
        titre: detailSubtaskTitle.trim(),
        termine: false,
      },
    ];
    updateTask(detailTask.id, { sousTaches: next });
    setDetailSubtaskTitle('');
  };

  const handleScheduleTask = (task: Task) => {
    addEvent({
      titre: `[Tâche] ${task.titre}`,
      type: 'Échéance',
      date: task.dateEcheance,
      heureDebut: '10:00',
      heureFin: '11:00',
      clientId: task.clientId,
      responsableId: task.assigneeId,
      lieu: task.projectId ? projectMap[task.projectId] || 'Suivi tâches' : 'Suivi tâches',
      description: `Échéance de la tâche ${task.id} · Priorité : ${task.priorite}.`,
      statut: 'Planifié',
    });
  };

  const handleStepColumn = (task: Task, dir: -1 | 1) => {
    const idx = TASK_STATUSES.indexOf(task.statut);
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= TASK_STATUSES.length) return;
    moveTaskStatus(task.id, TASK_STATUSES[nextIdx]);
  };

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    if (!canEdit) return;
    setDraggedTaskId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, status: TaskStatus) => {
    if (!canEdit) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== status) {
      setDragOverColumn(status);
    }
  };

  const handleDragLeave = (status: TaskStatus) => {
    if (dragOverColumn === status) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = (e: React.DragEvent, status: TaskStatus) => {
    if (!canEdit) return;
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDragOverColumn(null);
    setDraggedTaskId(null);
    if (id) {
      moveTaskStatus(id, status);
    }
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverColumn(null);
  };

  const handleExportExcel = () => {
    exportToExcel(
      `expert_digital_taches_${today}`,
      'Tâches',
      filteredTasks.map((t) => {
        const assignee = t.assigneeId ? staffById[t.assigneeId] : undefined;
        return {
          ID: t.id,
          Tâche: t.titre,
          Assigné: assignee ? `${assignee.prenom} ${assignee.nom}` : 'Non assignée',
          Client: t.clientId ? clientMap[t.clientId] || t.clientId : '',
          Projet: t.projectId ? projectMap[t.projectId] || t.projectId : '',
          Priorité: t.priorite,
          Statut: t.statut,
          Échéance: t.dateEcheance,
          'Heures estimées': t.heuresEstimees ?? '',
          'Sous-tâches': `${t.sousTaches.filter((s) => s.termine).length}/${t.sousTaches.length}`,
        };
      })
    );
    notify('Liste des tâches exportée en Excel.');
  };

  const handleExportPdf = () => {
    exportToPdf(
      'Gestion des Tâches',
      `${filteredTasks.length} tâche(s)`,
      ['ID', 'Tâche', 'Assigné', 'Projet', 'Priorité', 'Échéance', 'Statut'],
      filteredTasks.map((t) => {
        const assignee = t.assigneeId ? staffById[t.assigneeId] : undefined;
        return [
          t.id,
          t.titre,
          assignee ? `${assignee.prenom} ${assignee.nom}` : 'Non assignée',
          t.projectId ? projectMap[t.projectId] || '—' : '—',
          t.priorite,
          formatDateFr(t.dateEcheance),
          t.statut,
        ];
      }),
      `expert_digital_taches_${today}`,
      data.settings.nomEntreprise
    );
    notify('Liste des tâches exportée en PDF.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight text-[#101B35] dark:text-white">
            Tâches
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Organisez le travail de l’équipe en vue Kanban, attribuez les missions et suivez chaque échéance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4 text-[#2563EB]" />
            PDF
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => openCreateModal('À faire')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nouvelle tâche
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Tâches actives',
            value: String(kpis.activeCount),
            sub:
              kpis.urgentActive > 0
                ? `${kpis.urgentActive} urgente(s) à traiter`
                : 'Aucune tâche urgente',
            icon: CheckSquare,
            accent: 'text-[#2563EB] dark:text-blue-400',
            bg: 'bg-blue-50 dark:bg-blue-950/50',
          },
          {
            label: 'En cours & en revue',
            value: String(kpis.inProgressCount),
            sub: `${data.tasks.filter((t) => t.statut === 'En revue').length} en attente de validation`,
            icon: Clock,
            accent: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-50 dark:bg-amber-950/50',
          },
          {
            label: 'Échéances dépassées',
            value: String(kpis.overdueCount),
            sub: kpis.overdueCount > 0 ? 'Relance immédiate requise' : 'Tout est dans les délais',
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
          {
            label: 'Taux d’achèvement',
            value: `${kpis.completionPct}%`,
            sub: `${kpis.doneCount} / ${kpis.totalCount} tâches terminées`,
            icon: CheckCircle2,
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

      {/* Filters & View Toggle */}
      <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm flex flex-col xl:flex-row xl:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une tâche, employé, client ou projet…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentUser.staffId && (
            <button
              type="button"
              onClick={() => setOnlyMine((v) => !v)}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                onlyMine
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-white dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              Mes tâches
            </button>
          )}

          <select
            value={assigneeFilter}
            disabled={onlyMine}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filtrer par employé"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            <option value="all">Tous employés</option>
            <option value="unassigned">Non assignées</option>
            {data.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.prenom} {s.nom}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            aria-label="Filtrer par priorité"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">Toutes priorités</option>
            {TASK_PRIORITIES.map((pr) => (
              <option key={pr} value={pr}>
                {pr}
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filtrer par projet"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[200px]"
          >
            <option value="all">Tous projets</option>
            {data.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </select>

          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0"
            role="group"
            aria-label="Mode d’affichage"
          >
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              aria-label="Vue Kanban"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Vue tableau"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Liste
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {TASK_STATUSES.map((status, colIndex) => {
            const meta = COLUMN_META[status];
            const items = tasksByStatus[status];
            const isDropTarget = dragOverColumn === status;

            return (
              <section
                key={status}
                onDragOver={(e) => handleDragOver(e, status)}
                onDragLeave={() => handleDragLeave(status)}
                onDrop={(e) => handleDrop(e, status)}
                aria-label={`Colonne ${status}`}
                className={`rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 min-h-[260px] transition-colors ${
                  isDropTarget
                    ? `${meta.dropBg} ${meta.ringActive}`
                    : 'bg-slate-50/80 dark:bg-[#0E172D]'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between gap-2 px-1 pb-3 mb-3 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className={`font-display font-bold text-sm truncate ${meta.headerText}`}>
                      {status}
                    </h2>
                    <span className={`font-mono text-xs font-semibold tabular-nums ${meta.countBg}`}>
                      {items.length}
                    </span>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(status)}
                      aria-label={`Ajouter une tâche dans ${status}`}
                      title={`Ajouter dans « ${status} »`}
                      className="p-1 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Cards */}
                <div className="space-y-3">
                  {items.length === 0 ? (
                    <div className="py-8 px-3 text-center text-xs text-slate-400 dark:text-slate-500">
                      {meta.emptyHint}
                    </div>
                  ) : (
                    items.map((task) => {
                      const assignee = task.assigneeId ? staffById[task.assigneeId] : undefined;
                      const isOverdue = task.statut !== 'Terminée' && task.dateEcheance < today;
                      const doneSub = task.sousTaches.filter((s) => s.termine).length;
                      const isDragging = draggedTaskId === task.id;

                      return (
                        <article
                          key={task.id}
                          draggable={canEdit}
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onDragEnd={handleDragEnd}
                          className={`bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 shadow-sm space-y-2.5 transition-all ${
                            canEdit ? 'cursor-grab active:cursor-grabbing' : ''
                          } ${
                            isDragging
                              ? 'opacity-40 scale-[0.98]'
                              : 'hover:border-blue-300 dark:hover:border-blue-800'
                          }`}
                        >
                          {/* Unboxed metadata line */}
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 min-w-0 truncate">
                              <span className="font-mono text-slate-400">{task.id}</span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 ${priorityTextClass(
                                  task.priorite
                                )}`}
                              >
                                <Flag className="w-3 h-3 shrink-0" />
                                {task.priorite}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDetailTaskId(task.id)}
                              aria-label="Voir les détails"
                              className="p-1 -m-1 rounded text-slate-400 hover:text-[#2563EB] cursor-pointer shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Title */}
                          <button
                            type="button"
                            onClick={() => setDetailTaskId(task.id)}
                            className="block w-full text-left font-display font-semibold text-sm text-[#101B35] dark:text-white leading-snug hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors cursor-pointer"
                          >
                            {task.titre}
                          </button>

                          {/* Client / Project context */}
                          {(task.projectId || task.clientId) && (
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              <FolderKanban className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                              <span className="truncate">
                                {task.clientId ? clientMap[task.clientId] || '' : ''}
                                {task.clientId && task.projectId ? ' · ' : ''}
                                {task.projectId ? projectMap[task.projectId] || '' : ''}
                              </span>
                            </div>
                          )}

                          {/* Deadline & Subtasks */}
                          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                            <span
                              className={`inline-flex items-center gap-1 ${
                                isOverdue
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {isOverdue ? (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                              )}
                              {formatDateFr(task.dateEcheance)}
                            </span>

                            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                              {task.heuresEstimees ? (
                                <span className="font-mono">{task.heuresEstimees}h</span>
                              ) : null}
                              {task.sousTaches.length > 0 && (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <CheckSquare
                                    className={`w-3.5 h-3.5 ${
                                      doneSub === task.sousTaches.length
                                        ? 'text-emerald-500'
                                        : 'text-slate-400'
                                    }`}
                                  />
                                  {doneSub}/{task.sousTaches.length}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Footer: Assignee + Column Move */}
                          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {assignee ? (
                                <>
                                  <Avatar
                                    src={assignee.photo}
                                    firstName={assignee.prenom}
                                    lastName={assignee.nom}
                                    size="sm"
                                  />
                                  <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                                    {assignee.prenom} {assignee.nom}
                                  </span>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                  <User className="w-3.5 h-3.5" />
                                  Non assignée
                                </span>
                              )}
                            </div>

                            {canEdit && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={colIndex === 0}
                                  onClick={() => handleStepColumn(task, -1)}
                                  aria-label="Déplacer vers la colonne précédente"
                                  title="Étape précédente"
                                  className="p-1 rounded text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={colIndex === TASK_STATUSES.length - 1}
                                  onClick={() => handleStepColumn(task, 1)}
                                  aria-label="Déplacer vers la colonne suivante"
                                  title="Étape suivante"
                                  className="p-1 rounded text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-12 text-center space-y-2">
          <CheckSquare className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Aucune tâche ne correspond à vos filtres
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={() => openCreateModal('À faire')}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Créer une tâche
            </button>
          )}
        </div>
      ) : (
        /* Table View */
        <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tâche</th>
                  <th className="px-4 py-3 font-semibold">Employé assigné</th>
                  <th className="px-4 py-3 font-semibold">Client / Projet</th>
                  <th className="px-4 py-3 font-semibold">Priorité</th>
                  <th className="px-4 py-3 font-semibold">Échéance</th>
                  <th className="px-4 py-3 font-semibold text-right">Sous-tâches</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTasks.map((t) => {
                  const assignee = t.assigneeId ? staffById[t.assigneeId] : undefined;
                  const isOverdue = t.statut !== 'Terminée' && t.dateEcheance < today;
                  const doneSub = t.sousTaches.filter((s) => s.termine).length;
                  return (
                    <tr
                      key={t.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="px-4 py-3 min-w-[220px]">
                        <button
                          type="button"
                          onClick={() => setDetailTaskId(t.id)}
                          className="text-left font-semibold text-[#101B35] dark:text-white hover:text-[#2563EB] dark:hover:text-blue-400 cursor-pointer"
                        >
                          {t.titre}
                        </button>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {t.id}
                          {t.heuresEstimees ? ` · ${t.heuresEstimees}h estim.` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {assignee ? (
                          <div className="flex items-center gap-2">
                            <Avatar
                              src={assignee.photo}
                              firstName={assignee.prenom}
                              lastName={assignee.nom}
                              size="sm"
                            />
                            <span className="text-xs text-slate-700 dark:text-slate-200">
                              {assignee.prenom} {assignee.nom}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Non assignée</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-[220px]">
                        <div className="truncate font-medium">
                          {t.clientId ? clientMap[t.clientId] || '—' : '—'}
                        </div>
                        {t.projectId && (
                          <div className="truncate text-[11px] text-slate-400">
                            {projectMap[t.projectId] || t.projectId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        <span className={`inline-flex items-center gap-1 ${priorityTextClass(t.priorite)}`}>
                          <Flag className="w-3.5 h-3.5" />
                          {t.priorite}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 text-xs whitespace-nowrap tabular-nums ${
                          isOverdue
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {isOverdue && <AlertTriangle className="w-3.5 h-3.5" />}
                          {formatDateFr(t.dateEcheance)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {t.sousTaches.length > 0 ? `${doneSub}/${t.sousTaches.length}` : '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {canEdit ? (
                          <select
                            value={t.statut}
                            onChange={(e) => moveTaskStatus(t.id, e.target.value as TaskStatus)}
                            aria-label={`Statut de ${t.titre}`}
                            className={`rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold cursor-pointer ${statusTextClass(
                              t.statut
                            )}`}
                          >
                            {TASK_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`text-xs font-semibold ${statusTextClass(t.statut)}`}>
                            {t.statut}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailTaskId(t.id)}
                            title="Détails & sous-tâches"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScheduleTask(t)}
                            title="Ajouter au calendrier"
                            className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(t)}
                                title="Modifier"
                                className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(t)}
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
                {editingId ? `Modifier la tâche ${editingId}` : 'Nouvelle tâche'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fermer"
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Intitulé de la tâche *
                </label>
                <input
                  type="text"
                  required
                  value={form.titre}
                  onChange={(e) => setForm({ ...form, titre: e.target.value })}
                  placeholder="Ex. : Préparer le reporting mensuel SEO"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Description / Consignes
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Précisez les livrables attendus et critères de validation…"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Statut
                  </label>
                  <select
                    value={form.statut}
                    onChange={(e) => setForm({ ...form, statut: e.target.value as TaskStatus })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {TASK_STATUSES.map((st) => (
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
                    onChange={(e) => setForm({ ...form, priorite: e.target.value as TaskPriority })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {TASK_PRIORITIES.map((pr) => (
                      <option key={pr} value={pr}>
                        {pr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Échéance *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.dateEcheance}
                    onChange={(e) => setForm({ ...form, dateEcheance: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Charge (heures)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={form.heuresEstimees}
                    onChange={(e) => setForm({ ...form, heuresEstimees: e.target.value })}
                    placeholder="Ex. : 4"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Employé assigné
                  </label>
                  <select
                    value={form.assigneeId}
                    onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Non assignée</option>
                    {data.staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.prenom} {s.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Projet associé
                  </label>
                  <select
                    value={form.projectId}
                    onChange={(e) => handleProjectSelect(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Aucun projet</option>
                    {data.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Client associé
                  </label>
                  <select
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Aucun client</option>
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.entreprise}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Subtasks builder */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                <label className="block text-xs font-semibold text-[#101B35] dark:text-white">
                  Sous-tâches ({form.sousTaches.length})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFormSubtask();
                      }
                    }}
                    placeholder="Ex. : Valider la maquette avec le client"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddFormSubtask}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-[#2563EB] cursor-pointer whitespace-nowrap"
                  >
                    Ajouter
                  </button>
                </div>
                {form.sousTaches.length > 0 && (
                  <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                    {form.sousTaches.map((st) => (
                      <li
                        key={st.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 text-xs"
                      >
                        <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={st.termine}
                            onChange={() =>
                              setForm((prev) => ({
                                ...prev,
                                sousTaches: prev.sousTaches.map((item) =>
                                  item.id === st.id ? { ...item, termine: !item.termine } : item
                                ),
                              }))
                            }
                            className="accent-[#2563EB]"
                          />
                          <span
                            className={`truncate ${
                              st.termine
                                ? 'line-through text-slate-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {st.titre}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              sousTaches: prev.sousTaches.filter((item) => item.id !== st.id),
                            }))
                          }
                          aria-label="Retirer la sous-tâche"
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
              >
                {editingId ? 'Enregistrer' : 'Créer la tâche'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detail Modal */}
      {detailTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            onClick={() => setDetailTaskId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-xl max-h-[90vh] bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-slate-400">{detailTask.id}</span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className={priorityTextClass(detailTask.priorite)}>
                    Priorité {detailTask.priorite.toLowerCase()}
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg text-[#101B35] dark:text-white mt-0.5 leading-snug">
                  {detailTask.titre}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailTaskId(null)}
                aria-label="Fermer"
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Status Switcher */}
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Colonne Kanban
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                  {TASK_STATUSES.map((st) => {
                    const active = detailTask.statut === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => moveTaskStatus(detailTask.id, st)}
                        className={`px-2 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:cursor-default ${
                          active
                            ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              {detailTask.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {detailTask.description}
                </p>
              )}

              {/* Metadata grid */}
              <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400 block">Assignée à</span>
                  {detailTask.assigneeId && staffById[detailTask.assigneeId] ? (
                    <div className="flex items-center gap-2 mt-1">
                      <Avatar
                        src={staffById[detailTask.assigneeId].photo}
                        firstName={staffById[detailTask.assigneeId].prenom}
                        lastName={staffById[detailTask.assigneeId].nom}
                        size="sm"
                      />
                      <span className="font-semibold text-[#101B35] dark:text-white">
                        {staffById[detailTask.assigneeId].prenom}{' '}
                        {staffById[detailTask.assigneeId].nom}
                      </span>
                    </div>
                  ) : (
                    <span className="font-medium text-slate-500 mt-1 block">Non assignée</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-400 block">Échéance</span>
                  <span
                    className={`font-semibold mt-1 inline-flex items-center gap-1 tabular-nums ${
                      detailTask.statut !== 'Terminée' && detailTask.dateEcheance < today
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#101B35] dark:text-white'
                    }`}
                  >
                    {formatDateFr(detailTask.dateEcheance)}
                    {detailTask.statut !== 'Terminée' && detailTask.dateEcheance < today
                      ? ' (en retard)'
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Client</span>
                  <span className="font-semibold text-[#101B35] dark:text-white mt-1 block">
                    {detailTask.clientId ? clientMap[detailTask.clientId] || '—' : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Projet lié</span>
                  <span className="font-semibold text-[#101B35] dark:text-white mt-1 block">
                    {detailTask.projectId ? projectMap[detailTask.projectId] || '—' : '—'}
                  </span>
                </div>
              </div>

              {/* Subtasks Checklist */}
              <div className="space-y-2.5">
                {(() => {
                  const done = detailTask.sousTaches.filter((s) => s.termine).length;
                  const total = detailTask.sousTaches.length;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  return (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#101B35] dark:text-white">
                          Sous-tâches
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {done}/{total} ({pct}%)
                        </span>
                      </div>
                      {total > 0 && (
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${
                              pct === 100 ? 'bg-emerald-500' : 'bg-[#2563EB]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </>
                  );
                })()}

                {detailTask.sousTaches.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">Aucune sous-tâche définie.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {detailTask.sousTaches.map((st) => (
                      <li
                        key={st.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 text-xs"
                      >
                        <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            disabled={!canEdit}
                            checked={st.termine}
                            onChange={() => toggleTaskSubtask(detailTask.id, st.id)}
                            className="accent-[#2563EB] cursor-pointer"
                          />
                          <span
                            className={
                              st.termine
                                ? 'line-through text-slate-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }
                          >
                            {st.titre}
                          </span>
                        </label>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              updateTask(detailTask.id, {
                                sousTaches: detailTask.sousTaches.filter((x) => x.id !== st.id),
                              })
                            }
                            aria-label="Supprimer la sous-tâche"
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {canEdit && (
                  <form onSubmit={handleAddDetailSubtask} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={detailSubtaskTitle}
                      onChange={(e) => setDetailSubtaskTitle(e.target.value)}
                      placeholder="Ajouter une sous-tâche…"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
                    >
                      Ajouter
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleScheduleTask(detailTask)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#2563EB]" />
                Ajouter au calendrier
              </button>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const t = detailTask;
                        setDetailTaskId(null);
                        openEditModal(t);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 hover:text-[#2563EB] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const t = detailTask;
                        setDetailTaskId(null);
                        setDeleteTarget(t);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Supprimer
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            onClick={() => setDeleteTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#101B35] dark:text-white">
              Supprimer cette tâche ?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              La tâche <strong>{deleteTarget.titre}</strong> ({deleteTarget.id}) sera définitivement
              supprimée.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTask(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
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
