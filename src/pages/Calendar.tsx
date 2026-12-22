import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Search,
  MapPin,
  Clock,
  Building2,
  User,
  Pencil,
  Trash2,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  ExternalLink,
  CalendarDays,
  CreditCard,
  FileSignature,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CalendarEvent, EventStatus, EventType } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';

type ViewMode = 'month' | 'week' | 'agenda';

interface UnifiedCalendarItem {
  id: string;
  source: 'event' | 'payment' | 'contract';
  titre: string;
  type: EventType;
  date: string;
  heureDebut: string;
  heureFin: string;
  statut: string;
  clientId?: string;
  responsableId?: string;
  lieu: string;
  description: string;
  montant?: number;
  rawEvent?: CalendarEvent;
}

const WEEKDAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const TODAY_ISO = new Date().toISOString().slice(0, 10);

const TYPE_COLORS: Record<EventType, { bg: string; text: string; bar: string }> = {
  'Rendez-vous': {
    bg: 'bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60',
    text: 'text-[#2563EB] dark:text-blue-300',
    bar: '#2563EB',
  },
  Réunion: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60',
    text: 'text-[#16A34A] dark:text-emerald-300',
    bar: '#16A34A',
  },
  Échéance: {
    bg: 'bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60',
    text: 'text-[#D97706] dark:text-amber-300',
    bar: '#F59E0B',
  },
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getMonthGrid(year: number, month: number): { date: Date; inMonth: boolean }[] {
  const firstDay = new Date(year, month, 1);
  const start = getMonday(firstDay);
  const cells: { date: Date; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({ date: d, inMonth: d.getMonth() === month });
  }
  return cells;
}

function formatMonthTitle(d: Date): string {
  const label = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(d);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export const Calendar: React.FC = () => {
  const { data, addEvent, updateEvent, deleteEvent, notify } = useApp();
  const navigate = useNavigate();
  const currency = data.settings.devise || 'DH';

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(TODAY_ISO);
  const [search, setSearch] = useState('');
  const [activeTypes, setActiveTypes] = useState<Record<EventType, boolean>>({
    'Rendez-vous': true,
    Réunion: true,
    Échéance: true,
  });
  const [showLinkedPayments, setShowLinkedPayments] = useState(true);
  const [showLinkedContracts, setShowLinkedContracts] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<UnifiedCalendarItem | null>(null);
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null);

  const [form, setForm] = useState<Omit<CalendarEvent, 'id'>>({
    titre: '',
    type: 'Rendez-vous',
    date: TODAY_ISO,
    heureDebut: '10:00',
    heureFin: '11:00',
    clientId: '',
    responsableId: data.staff[0]?.id || '',
    lieu: '',
    description: '',
    statut: 'Planifié',
  });

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise])),
    [data.clients]
  );
  const staffMap = useMemo(
    () => Object.fromEntries(data.staff.map((s) => [s.id, `${s.prenom} ${s.nom}`])),
    [data.staff]
  );

  // Merge manual events + live linked payment due dates + contract end dates
  const unifiedItems = useMemo<UnifiedCalendarItem[]>(() => {
    const items: UnifiedCalendarItem[] = data.events.map((e) => ({
      id: e.id,
      source: 'event',
      titre: e.titre,
      type: e.type,
      date: e.date,
      heureDebut: e.heureDebut,
      heureFin: e.heureFin,
      statut: e.statut,
      clientId: e.clientId,
      responsableId: e.responsableId,
      lieu: e.lieu,
      description: e.description,
      rawEvent: e,
    }));

    if (showLinkedPayments) {
      data.payments
        .filter((p) => p.statut !== 'Encaissé')
        .forEach((p) => {
          items.push({
            id: `PAY-LINK-${p.id}`,
            source: 'payment',
            titre: `Échéance paiement · ${clientMap[p.clientId] || p.reference}`,
            type: 'Échéance',
            date: p.dateEcheance,
            heureDebut: '09:00',
            heureFin: '18:00',
            statut: p.statut,
            clientId: p.clientId,
            lieu: `Réf. ${p.reference} (${p.methode})`,
            description: `Paiement de ${formatCurrency(p.montant, currency)} attendu pour le contrat ${p.contractId}.`,
            montant: p.montant,
          });
        });
    }

    if (showLinkedContracts) {
      data.contracts
        .filter((c) => c.statut === 'Actif')
        .forEach((c) => {
          items.push({
            id: `CTR-LINK-${c.id}`,
            source: 'contract',
            titre: `Fin contrat · ${clientMap[c.clientId] || c.id}`,
            type: 'Échéance',
            date: c.dateFin,
            heureDebut: '18:00',
            heureFin: '18:30',
            statut: c.statut,
            clientId: c.clientId,
            responsableId: c.responsableId,
            lieu: c.id,
            description: `Arrivée à échéance du contrat ${c.id} (${formatCurrency(c.montantContrat, currency)}). Penser à anticiper le renouvellement.`,
            montant: c.montantContrat,
          });
        });
    }

    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (!activeTypes[item.type]) return false;
        if (!q) return true;
        return (
          item.titre.toLowerCase().includes(q) ||
          item.lieu.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.clientId && (clientMap[item.clientId] || '').toLowerCase().includes(q)) ||
          (item.responsableId && (staffMap[item.responsableId] || '').toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.heureDebut.localeCompare(b.heureDebut);
      });
  }, [
    data.events,
    data.payments,
    data.contracts,
    showLinkedPayments,
    showLinkedContracts,
    activeTypes,
    search,
    clientMap,
    staffMap,
    currency,
  ]);

  const itemsByDate = useMemo(() => {
    const map: Record<string, UnifiedCalendarItem[]> = {};
    for (const item of unifiedItems) {
      if (!map[item.date]) map[item.date] = [];
      map[item.date].push(item);
    }
    return map;
  }, [unifiedItems]);

  const monthCells = useMemo(
    () => getMonthGrid(cursorDate.getFullYear(), cursorDate.getMonth()),
    [cursorDate]
  );

  const weekDays = useMemo(() => {
    const monday = getMonday(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const selectedDayItems = itemsByDate[selectedDate] || [];

  const upcomingItems = useMemo(
    () =>
      unifiedItems
        .filter((i) => i.date >= TODAY_ISO && i.statut !== 'Terminé' && i.statut !== 'Annulé')
        .slice(0, 6),
    [unifiedItems]
  );

  const monthStats = useMemo(() => {
    const prefix = `${cursorDate.getFullYear()}-${String(cursorDate.getMonth() + 1).padStart(2, '0')}`;
    const inMonth = unifiedItems.filter((i) => i.date.startsWith(prefix));
    return {
      rdv: inMonth.filter((i) => i.type === 'Rendez-vous').length,
      reunions: inMonth.filter((i) => i.type === 'Réunion').length,
      echeances: inMonth.filter((i) => i.type === 'Échéance').length,
      total: inMonth.length,
    };
  }, [unifiedItems, cursorDate]);

  const navigatePeriod = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === 'week') {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setCursorDate(next);
  };

  const jumpToday = () => {
    const now = new Date();
    setCursorDate(now);
    setSelectedDate(toIsoDate(now));
  };

  const openCreate = (dateOverride?: string) => {
    setEditingId(null);
    setForm({
      titre: '',
      type: 'Rendez-vous',
      date: dateOverride || selectedDate || TODAY_ISO,
      heureDebut: '10:00',
      heureFin: '11:00',
      clientId: '',
      responsableId: data.staff.find((s) => s.statut === 'Actif')?.id || '',
      lieu: '',
      description: '',
      statut: 'Planifié',
    });
    setFormOpen(true);
  };

  const openEdit = (event: CalendarEvent) => {
    setEditingId(event.id);
    const { id: _id, ...rest } = event;
    setForm(rest);
    setViewing(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titre.trim() || !form.date) {
      notify('Veuillez saisir un titre et une date.', 'error');
      return;
    }
    if (editingId) {
      updateEvent(editingId, form);
    } else {
      addEvent(form);
    }
    setSelectedDate(form.date);
    setFormOpen(false);
  };

  const handleExportExcel = () => {
    exportToExcel(
      'expert_digital_calendrier',
      'Agenda',
      unifiedItems.map((i) => ({
        Date: i.date,
        Début: i.heureDebut,
        Fin: i.heureFin,
        Type: i.type,
        Titre: i.titre,
        Client: i.clientId ? clientMap[i.clientId] || '—' : '—',
        Responsable: i.responsableId ? staffMap[i.responsableId] || '—' : '—',
        Lieu: i.lieu,
        Statut: i.statut,
      }))
    );
    notify('Agenda exporté en Excel');
  };

  const handleExportPdf = () => {
    exportToPdf(
      'Calendrier & Échéancier',
      `${unifiedItems.length} élément(s)`,
      ['Date', 'Horaire', 'Type', 'Titre', 'Client', 'Responsable', 'Statut'],
      unifiedItems.map((i) => [
        formatDateFr(i.date),
        `${i.heureDebut} - ${i.heureFin}`,
        i.type,
        i.titre,
        i.clientId ? clientMap[i.clientId] || '—' : '—',
        i.responsableId ? staffMap[i.responsableId] || '—' : '—',
        i.statut,
      ]),
      'expert_digital_calendrier',
      data.settings.nomEntreprise
    );
    notify('Agenda exporté en PDF');
  };

  const periodTitle =
    viewMode === 'week'
      ? `Semaine du ${formatDateFr(toIsoDate(weekDays[0]))} au ${formatDateFr(toIsoDate(weekDays[6]))}`
      : formatMonthTitle(cursorDate);

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Calendrier
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {monthStats.rdv} rendez-vous · {monthStats.reunions} réunions · {monthStats.echeances} échéances ce mois-ci
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#DC2626]" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nouvel événement
          </button>
        </div>
      </div>

      {/* Controls toolbar */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Period navigation */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => navigatePeriod(-1)}
                aria-label="Période précédente"
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={jumpToday}
                className="px-3 py-2 text-xs font-semibold border-x border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#101B35] dark:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                Aujourd’hui
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(1)}
                aria-label="Période suivante"
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white ml-1">
              {periodTitle}
            </h2>
          </div>

          {/* Search + View switch */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer l’agenda..."
                className="w-full h-9 pl-9 pr-3 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 w-fit">
              {(
                [
                  { id: 'month', label: 'Mois' },
                  { id: 'week', label: 'Semaine' },
                  { id: 'agenda', label: 'Agenda' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === v.id
                      ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive type & linked data filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            {(['Rendez-vous', 'Réunion', 'Échéance'] as EventType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() =>
                  setActiveTypes((prev) => ({ ...prev, [type]: !prev[type] }))
                }
                className={`inline-flex items-center gap-2 font-medium transition-opacity cursor-pointer whitespace-nowrap ${
                  activeTypes[type]
                    ? 'opacity-100 text-slate-700 dark:text-slate-200'
                    : 'opacity-40 line-through text-slate-400'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: TYPE_COLORS[type].bar }}
                />
                {type}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={showLinkedPayments}
                onChange={(e) => setShowLinkedPayments(e.target.checked)}
                className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
              />
              Échéances paiements
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={showLinkedContracts}
                onChange={(e) => setShowLinkedContracts(e.target.checked)}
                className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
              />
              Fins de contrat
            </label>
          </div>
        </div>
      </div>

      {/* Main Grid + Side Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
        {/* Calendar Main Area */}
        <div className="xl:col-span-3 rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
          {viewMode === 'month' && (
            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-7 bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800">
                  {WEEKDAYS_FR.map((day) => (
                    <div
                      key={day}
                      className="py-2.5 px-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"
                    >
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
                  {monthCells.map(({ date, inMonth }) => {
                    const iso = toIsoDate(date);
                    const isToday = iso === TODAY_ISO;
                    const isSelected = iso === selectedDate;
                    const dayItems = itemsByDate[iso] || [];
                    return (
                      <div
                        key={iso}
                        onClick={() => setSelectedDate(iso)}
                        onDoubleClick={() => openCreate(iso)}
                        className={`min-h-[112px] p-2 transition-colors cursor-pointer ${
                          inMonth
                            ? 'bg-white dark:bg-[#131F3B]'
                            : 'bg-slate-50/70 dark:bg-[#0E172E]/50'
                        } ${
                          isSelected
                            ? 'ring-2 ring-inset ring-[#2563EB]/60 bg-blue-50/30 dark:bg-blue-950/20'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className={`text-xs font-semibold tabular-nums w-6 h-6 rounded-md flex items-center justify-center ${
                              isToday
                                ? 'bg-[#2563EB] text-white'
                                : inMonth
                                ? 'text-[#101B35] dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-600'
                            }`}
                          >
                            {date.getDate()}
                          </span>
                          {dayItems.length > 0 && (
                            <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                              {dayItems.length}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1">
                          {dayItems.slice(0, 3).map((item) => {
                            const palette = TYPE_COLORS[item.type];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setViewing(item);
                                }}
                                title={`${item.heureDebut} · ${item.titre}`}
                                className={`w-full text-left px-1.5 py-1 rounded text-[11px] font-medium truncate transition-colors cursor-pointer flex items-center gap-1 ${palette.bg} ${palette.text} ${
                                  item.statut === 'Terminé' || item.statut === 'Annulé'
                                    ? 'opacity-55 line-through'
                                    : ''
                                }`}
                              >
                                <span className="font-mono text-[10px] shrink-0">
                                  {item.heureDebut}
                                </span>
                                <span className="truncate">{item.titre}</span>
                              </button>
                            );
                          })}
                          {dayItems.length > 3 && (
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 pl-1">
                              +{dayItems.length - 3} autre(s)
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="overflow-x-auto">
              <div className="min-w-[700px] grid grid-cols-7 divide-x divide-slate-200 dark:divide-slate-800">
                {weekDays.map((d, idx) => {
                  const iso = toIsoDate(d);
                  const isToday = iso === TODAY_ISO;
                  const isSelected = iso === selectedDate;
                  const dayItems = itemsByDate[iso] || [];
                  return (
                    <div
                      key={iso}
                      onClick={() => setSelectedDate(iso)}
                      className={`min-h-[420px] flex flex-col cursor-pointer ${
                        isSelected ? 'bg-blue-50/25 dark:bg-blue-950/15' : ''
                      }`}
                    >
                      <div className="p-3 text-center border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E172E]">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {WEEKDAYS_FR[idx]}
                        </div>
                        <div
                          className={`mx-auto mt-1 w-8 h-8 rounded-lg flex items-center justify-center text-sm font-display font-bold tabular-nums ${
                            isToday
                              ? 'bg-[#2563EB] text-white'
                              : 'text-[#101B35] dark:text-white'
                          }`}
                        >
                          {d.getDate()}
                        </div>
                      </div>
                      <div className="p-2 space-y-2 flex-1">
                        {dayItems.length === 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreate(iso);
                            }}
                            className="w-full py-2 text-[11px] text-slate-400 hover:text-[#2563EB] hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-md cursor-pointer"
                          >
                            + Ajouter
                          </button>
                        ) : (
                          dayItems.map((item) => {
                            const palette = TYPE_COLORS[item.type];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setViewing(item);
                                }}
                                className={`w-full text-left p-2 rounded-lg text-xs transition-colors cursor-pointer ${palette.bg} ${palette.text}`}
                              >
                                <div className="font-mono text-[10px] opacity-80">
                                  {item.heureDebut} – {item.heureFin}
                                </div>
                                <div className="font-semibold mt-0.5 leading-snug">
                                  {item.titre}
                                </div>
                                {item.clientId && (
                                  <div className="text-[11px] opacity-80 truncate mt-1">
                                    {clientMap[item.clientId]}
                                  </div>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'agenda' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {unifiedItems.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                  Aucun événement ne correspond aux filtres actifs.
                </div>
              ) : (
                unifiedItems.map((item) => {
                  const palette = TYPE_COLORS[item.type];
                  return (
                    <div
                      key={item.id}
                      onClick={() => setViewing(item)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="w-24 shrink-0 text-xs">
                          <div className="font-semibold text-[#101B35] dark:text-white tabular-nums">
                            {formatDateFr(item.date)}
                          </div>
                          <div className="font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {item.heureDebut}–{item.heureFin}
                          </div>
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: palette.bar }}
                            />
                            <span className="font-semibold text-sm text-[#101B35] dark:text-white">
                              {item.titre}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              · {item.type}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {item.clientId && (
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5" />
                                {clientMap[item.clientId]}
                              </span>
                            )}
                            {item.lieu && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5" />
                                {item.lieu}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 sm:text-right">
                        <StatusLabel status={item.statut} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Side Panel: Selected day + Upcoming */}
        <aside className="space-y-5">
          {/* Selected Day Panel */}
          <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Journée sélectionnée
                </div>
                <h3 className="text-sm font-display font-bold text-[#101B35] dark:text-white mt-0.5">
                  {formatDateFr(selectedDate)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openCreate(selectedDate)}
                aria-label="Ajouter un événement à cette date"
                className="p-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {selectedDayItems.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <CalendarDays className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucun événement prévu ce jour-là.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayItems.map((item) => {
                  const palette = TYPE_COLORS[item.type];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setViewing(item)}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className={`font-semibold ${palette.text}`}>{item.type}</span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {item.heureDebut}–{item.heureFin}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-[#101B35] dark:text-white leading-snug">
                        {item.titre}
                      </div>
                      {item.lieu && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.lieu}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Deadlines */}
          <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-display font-bold text-[#101B35] dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              Prochaines échéances
            </h3>
            {upcomingItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucune échéance à venir.
              </p>
            ) : (
              <div className="space-y-3">
                {upcomingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedDate(item.date);
                      setViewing(item);
                    }}
                    className="w-full text-left flex items-start gap-2.5 group cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-xs shrink-0 mt-1.5"
                      style={{ backgroundColor: TYPE_COLORS[item.type].bar }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#101B35] dark:text-slate-100 group-hover:text-[#2563EB] truncate transition-colors">
                        {item.titre}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {formatDateFr(item.date)} · {item.heureDebut}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Create / Edit Event Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Modifier l’événement' : 'Planifier un événement'}
        subtitle="Rendez-vous client, réunion interne ou échéance projet."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Titre *</span>
              <input
                required
                value={form.titre}
                onChange={(e) => setForm({ ...form, titre: e.target.value })}
                placeholder="Ex : Réunion de suivi SEO avec FinTrust"
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Type</span>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as EventType })}
                className={inputCls}
              >
                <option value="Rendez-vous">Rendez-vous</option>
                <option value="Réunion">Réunion</option>
                <option value="Échéance">Échéance</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Statut</span>
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as EventStatus })}
                className={inputCls}
              >
                <option value="Planifié">Planifié</option>
                <option value="Confirmé">Confirmé</option>
                <option value="Terminé">Terminé</option>
                <option value="Annulé">Annulé</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date *</span>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Début</span>
                <input
                  type="time"
                  value={form.heureDebut}
                  onChange={(e) => setForm({ ...form, heureDebut: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fin</span>
                <input
                  type="time"
                  value={form.heureFin}
                  onChange={(e) => setForm({ ...form, heureFin: e.target.value })}
                  className={inputCls}
                />
              </label>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Client associé (optionnel)</span>
              <select
                value={form.clientId || ''}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className={inputCls}
              >
                <option value="">Aucun client spécifique</option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.entreprise}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Responsable</span>
              <select
                value={form.responsableId || ''}
                onChange={(e) => setForm({ ...form, responsableId: e.target.value })}
                className={inputCls}
              >
                <option value="">Non assigné</option>
                {data.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Lieu / Lien de réunion</span>
              <input
                value={form.lieu}
                onChange={(e) => setForm({ ...form, lieu: e.target.value })}
                placeholder="Ex : Salle de réunion Anfa ou lien Google Meet"
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Description / Ordre du jour</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                placeholder="Points à aborder, livrables attendus..."
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingId ? 'Enregistrer' : 'Ajouter à l’agenda'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Event Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.titre || 'Détails de l’événement'}
        size="md"
      >
        {viewing && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {viewing.source === 'payment' ? (
                  <CreditCard className="w-4 h-4 text-[#F59E0B]" />
                ) : viewing.source === 'contract' ? (
                  <FileSignature className="w-4 h-4 text-[#2563EB]" />
                ) : (
                  <span
                    className="w-2.5 h-2.5 rounded-xs"
                    style={{ backgroundColor: TYPE_COLORS[viewing.type].bar }}
                  />
                )}
                {viewing.source === 'payment'
                  ? 'Échéance de paiement liée'
                  : viewing.source === 'contract'
                  ? 'Fin de contrat liée'
                  : viewing.type}
              </div>
              <StatusLabel status={viewing.statut} />
            </div>

            <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="tabular-nums">
                  {formatDateFr(viewing.date)} · {viewing.heureDebut} – {viewing.heureFin}
                </span>
              </div>
              {viewing.lieu && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{viewing.lieu}</span>
                </div>
              )}
              {viewing.clientId && (
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{clientMap[viewing.clientId] || '—'}</span>
                </div>
              )}
              {viewing.responsableId && (
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{staffMap[viewing.responsableId] || '—'}</span>
                </div>
              )}
            </div>

            {viewing.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-3 border-t border-slate-100 dark:border-slate-800">
                {viewing.description}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
              {viewing.source === 'event' && viewing.rawEvent ? (
                <>
                  {viewing.rawEvent.statut !== 'Terminé' && (
                    <button
                      type="button"
                      onClick={() => {
                        updateEvent(viewing.rawEvent!.id, { statut: 'Terminé' });
                        setViewing(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#16A34A] border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Marquer terminé
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(viewing.rawEvent!)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleting(viewing.rawEvent!);
                      setViewing(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setViewing(null);
                    navigate('/contrats');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Ouvrir Contrats & Paiements
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteEvent(deleting.id)}
        title="Supprimer cet événement ?"
        description={
          deleting
            ? `Voulez-vous vraiment supprimer « ${deleting.titre} » prévu le ${formatDateFr(deleting.date)} ?`
            : ''
        }
      />
    </div>
  );
};

const inputCls =
  'w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]';
