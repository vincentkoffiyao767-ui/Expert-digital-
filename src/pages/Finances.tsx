import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  Clock,
  Receipt,
  PieChart as PieChartIcon,
  FileSpreadsheet,
  Download,
  Pencil,
  Trash2,
  CheckCircle2,
  Users,
  Repeat,
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  FileText,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  OtherRevenue,
  OtherRevenueCategory,
  Payment,
} from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, formatPercent, formatShortMonth, todayIso } from '../utils/format';
import { exportToExcel } from '../utils/exports';
import { exportFinanceReportPdf } from '../utils/financeReportPdf';

type TabKey = 'overview' | 'expenses' | 'revenues' | 'pnl';
type PeriodFilter = 'year' | 'q1' | 'q2' | 'q3' | 'q4' | 'month';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Salaires',
  'Logiciels & SaaS',
  'Publicité & Marketing',
  'Loyer & Charges',
  'Freelances & Sous-traitance',
  'Équipement & Matériel',
  'Déplacements & Missions',
  'Impôts & Taxes',
  'Autres',
];

const EXPENSE_STATUSES: ExpenseStatus[] = ['Payée', 'En attente', 'Planifiée'];

const OTHER_REVENUE_CATEGORIES: OtherRevenueCategory[] = [
  'Audit & Conseil',
  'Formation',
  'Commission partenaire',
  'Maintenance',
  'Licence & Outils',
  'Autres',
];

const PAYMENT_METHODS: Payment['methode'][] = ['Virement', 'Chèque', 'Carte bancaire', 'Espèces'];

const CATEGORY_COLORS = [
  '#2563EB',
  '#101B35',
  '#16A34A',
  '#F59E0B',
  '#DC2626',
  '#6366F1',
  '#0EA5E9',
  '#14B8A6',
  '#64748B',
];

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  year: 'Année 2026',
  q1: 'Trimestre 1 (Jan–Mar)',
  q2: 'Trimestre 2 (Avr–Jun)',
  q3: 'Trimestre 3 (Jul–Sep)',
  q4: 'Trimestre 4 (Oct–Déc)',
  month: 'Décembre 2026',
};

function getPeriodRange(period: PeriodFilter): { start: string; end: string; months: string[] } {
  const year = '2026';
  switch (period) {
    case 'q1':
      return { start: `${year}-01-01`, end: `${year}-03-31`, months: ['2026-01', '2026-02', '2026-03'] };
    case 'q2':
      return { start: `${year}-04-01`, end: `${year}-06-30`, months: ['2026-04', '2026-05', '2026-06'] };
    case 'q3':
      return { start: `${year}-07-01`, end: `${year}-09-30`, months: ['2026-07', '2026-08', '2026-09'] };
    case 'q4':
      return { start: `${year}-10-01`, end: `${year}-12-31`, months: ['2026-10', '2026-11', '2026-12'] };
    case 'month':
      return { start: `${year}-12-01`, end: `${year}-12-31`, months: ['2026-12'] };
    default:
      return {
        start: `${year}-01-01`,
        end: `${year}-12-31`,
        months: Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`),
      };
  }
}

export const Finances: React.FC = () => {
  const {
    data,
    darkMode,
    addExpense,
    updateExpense,
    deleteExpense,
    markExpensePaid,
    addOtherRevenue,
    updateOtherRevenue,
    deleteOtherRevenue,
    markOtherRevenueCollected,
    notify,
  } = useApp();
  const currency = data.settings.devise || 'DH';

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [period, setPeriod] = useState<PeriodFilter>('year');
  const [search, setSearch] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<'Toutes' | ExpenseCategory>('Toutes');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<'Tous' | ExpenseStatus>('Tous');
  const [revenueSourceFilter, setRevenueSourceFilter] = useState<'Tous' | 'Clients' | 'Autres'>('Tous');

  // Interactive chart toggles
  const [chartSeries, setChartSeries] = useState({
    revenus: true,
    depenses: true,
    benefice: true,
  });

  // Expense modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [expenseForm, setExpenseForm] = useState<Omit<Expense, 'id'>>({
    libelle: '',
    categorie: 'Logiciels & SaaS',
    fournisseur: '',
    montant: 0,
    date: todayIso(),
    methode: 'Virement',
    statut: 'Payée',
    reference: '',
    recurrente: false,
    notes: '',
  });

  // Other Revenue modal state
  const [revenueModalOpen, setRevenueModalOpen] = useState(false);
  const [editingRevenueId, setEditingRevenueId] = useState<string | null>(null);
  const [deletingRevenue, setDeletingRevenue] = useState<OtherRevenue | null>(null);
  const [revenueForm, setRevenueForm] = useState<Omit<OtherRevenue, 'id'>>({
    libelle: '',
    categorie: 'Audit & Conseil',
    source: '',
    montant: 0,
    date: todayIso(),
    methode: 'Virement',
    statut: 'Encaissé',
    reference: '',
    notes: '',
  });

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c])),
    [data.clients]
  );

  const range = useMemo(() => getPeriodRange(period), [period]);

  const inPeriod = (dateStr: string | null | undefined) => {
    if (!dateStr) return false;
    const iso = dateStr.slice(0, 10);
    return iso >= range.start && iso <= range.end;
  };

  // Period-filtered datasets
  const periodPayments = useMemo(
    () => data.payments.filter((p) => inPeriod(p.datePaiement || p.dateEcheance)),
    [data.payments, range]
  );
  const periodOtherRevenues = useMemo(
    () => data.otherRevenues.filter((r) => inPeriod(r.date)),
    [data.otherRevenues, range]
  );
  const periodExpenses = useMemo(
    () => data.expenses.filter((e) => inPeriod(e.date)),
    [data.expenses, range]
  );

  // Core KPIs
  const metrics = useMemo(() => {
    const clientRevCollected = periodPayments
      .filter((p) => p.statut === 'Encaissé')
      .reduce((acc, p) => acc + p.montant, 0);
    const otherRevCollected = periodOtherRevenues
      .filter((r) => r.statut === 'Encaissé')
      .reduce((acc, r) => acc + r.montant, 0);
    const totalRevenues = clientRevCollected + otherRevCollected;

    const totalExpenses = periodExpenses
      .filter((e) => e.statut === 'Payée')
      .reduce((acc, e) => acc + e.montant, 0);

    const netProfit = totalRevenues - totalExpenses;
    const netMargin = totalRevenues > 0 ? (netProfit / totalRevenues) * 100 : 0;

    const pendingClientRev = periodPayments
      .filter((p) => p.statut !== 'Encaissé')
      .reduce((acc, p) => acc + p.montant, 0);
    const pendingOtherRev = periodOtherRevenues
      .filter((r) => r.statut !== 'Encaissé')
      .reduce((acc, r) => acc + r.montant, 0);
    const pendingRevenues = pendingClientRev + pendingOtherRev;

    const pendingExpenses = periodExpenses
      .filter((e) => e.statut !== 'Payée')
      .reduce((acc, e) => acc + e.montant, 0);

    const projectedProfit = netProfit + pendingRevenues - pendingExpenses;

    const activeMonthlyPayroll = data.staff
      .filter((s) => s.statut === 'Actif')
      .reduce((acc, s) => acc + s.salaireMensuel, 0);

    return {
      clientRevCollected,
      otherRevCollected,
      totalRevenues,
      totalExpenses,
      netProfit,
      netMargin,
      pendingRevenues,
      pendingExpenses,
      projectedProfit,
      activeMonthlyPayroll,
    };
  }, [periodPayments, periodOtherRevenues, periodExpenses, data.staff]);

  // Monthly series for charts & P&L detail
  const monthlySeries = useMemo(() => {
    return range.months.map((monthKey) => {
      const clientRev = periodPayments
        .filter((p) => p.statut === 'Encaissé' && (p.datePaiement || p.dateEcheance).startsWith(monthKey))
        .reduce((acc, p) => acc + p.montant, 0);
      const otherRev = periodOtherRevenues
        .filter((r) => r.statut === 'Encaissé' && r.date.startsWith(monthKey))
        .reduce((acc, r) => acc + r.montant, 0);
      const expenses = periodExpenses
        .filter((e) => e.statut === 'Payée' && e.date.startsWith(monthKey))
        .reduce((acc, e) => acc + e.montant, 0);
      const totalRev = clientRev + otherRev;
      const profit = totalRev - expenses;
      const margin = totalRev > 0 ? (profit / totalRev) * 100 : 0;
      return {
        monthKey,
        month: formatShortMonth(monthKey),
        clientRev,
        otherRev,
        totalRev,
        expenses,
        profit,
        margin,
      };
    });
  }, [range.months, periodPayments, periodOtherRevenues, periodExpenses]);

  // Category breakdowns
  const expenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of periodExpenses.filter((x) => x.statut === 'Payée')) {
      map[e.categorie] = (map[e.categorie] || 0) + e.montant;
    }
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [periodExpenses]);

  const revenueByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of periodOtherRevenues.filter((x) => x.statut === 'Encaissé')) {
      map[r.categorie] = (map[r.categorie] || 0) + r.montant;
    }
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [periodOtherRevenues]);

  // Filtered expense table
  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...periodExpenses]
      .filter((e) => {
        if (expenseCategoryFilter !== 'Toutes' && e.categorie !== expenseCategoryFilter) return false;
        if (expenseStatusFilter !== 'Tous' && e.statut !== expenseStatusFilter) return false;
        if (!q) return true;
        return (
          e.libelle.toLowerCase().includes(q) ||
          e.fournisseur.toLowerCase().includes(q) ||
          e.reference.toLowerCase().includes(q) ||
          e.categorie.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [periodExpenses, search, expenseCategoryFilter, expenseStatusFilter]);

  // Unified revenue entries for Revenues tab
  const unifiedRevenues = useMemo(() => {
    const q = search.trim().toLowerCase();
    const clientEntries = periodPayments.map((p) => ({
      kind: 'client' as const,
      id: p.id,
      date: p.datePaiement || p.dateEcheance,
      libelle: p.invoiceId ? `Règlement facture ${p.invoiceId}` : `Paiement contrat ${p.contractId}`,
      categorie: 'Prestations clients',
      source: clientMap[p.clientId]?.entreprise || p.clientId,
      montant: p.montant,
      methode: p.methode,
      statut: p.statut,
      reference: p.reference,
      rawOther: null as OtherRevenue | null,
    }));

    const otherEntries = periodOtherRevenues.map((r) => ({
      kind: 'other' as const,
      id: r.id,
      date: r.date,
      libelle: r.libelle,
      categorie: r.categorie,
      source: r.source,
      montant: r.montant,
      methode: r.methode,
      statut: r.statut,
      reference: r.reference,
      rawOther: r,
    }));

    return [...clientEntries, ...otherEntries]
      .filter((item) => {
        if (revenueSourceFilter === 'Clients' && item.kind !== 'client') return false;
        if (revenueSourceFilter === 'Autres' && item.kind !== 'other') return false;
        if (!q) return true;
        return (
          item.libelle.toLowerCase().includes(q) ||
          item.source.toLowerCase().includes(q) ||
          item.reference.toLowerCase().includes(q) ||
          item.categorie.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [periodPayments, periodOtherRevenues, clientMap, revenueSourceFilter, search]);

  // Modal helpers
  const openAddExpense = () => {
    setEditingExpenseId(null);
    setExpenseForm({
      libelle: '',
      categorie: 'Logiciels & SaaS',
      fournisseur: '',
      montant: 0,
      date: todayIso(),
      methode: 'Virement',
      statut: 'Payée',
      reference: '',
      recurrente: false,
      notes: '',
    });
    setExpenseModalOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpenseId(expense.id);
    setExpenseForm({
      libelle: expense.libelle,
      categorie: expense.categorie,
      fournisseur: expense.fournisseur,
      montant: expense.montant,
      date: expense.date,
      methode: expense.methode,
      statut: expense.statut,
      reference: expense.reference,
      recurrente: expense.recurrente,
      notes: expense.notes,
    });
    setExpenseModalOpen(true);
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.libelle.trim()) {
      notify('Veuillez saisir un libellé', 'error');
      return;
    }
    if (!expenseForm.montant || expenseForm.montant <= 0) {
      notify('Le montant doit être supérieur à 0', 'error');
      return;
    }
    if (editingExpenseId) {
      updateExpense(editingExpenseId, expenseForm);
    } else {
      addExpense(expenseForm);
    }
    setExpenseModalOpen(false);
  };

  const handleImportPayroll = () => {
    if (metrics.activeMonthlyPayroll <= 0) {
      notify('Aucun collaborateur actif avec un salaire renseigné', 'error');
      return;
    }
    const today = todayIso();
    const monthPrefix = today.slice(0, 7);
    const alreadyExists = data.expenses.some(
      (e) => e.categorie === 'Salaires' && e.date.startsWith(monthPrefix)
    );
    if (alreadyExists) {
      notify('Une écriture de masse salariale existe déjà pour ce mois', 'info');
      return;
    }
    addExpense({
      libelle: `Masse salariale agence — ${formatShortMonth(monthPrefix)} 2026`,
      categorie: 'Salaires',
      fournisseur: 'Équipe Expert Digital',
      montant: Math.round(metrics.activeMonthlyPayroll),
      date: today,
      methode: 'Virement',
      statut: 'Payée',
      reference: `SAL-${monthPrefix}`,
      recurrente: true,
      notes: `Calculée automatiquement depuis ${data.staff.filter((s) => s.statut === 'Actif').length} collaborateur(s) actif(s).`,
    });
  };

  const openAddRevenue = () => {
    setEditingRevenueId(null);
    setRevenueForm({
      libelle: '',
      categorie: 'Audit & Conseil',
      source: '',
      montant: 0,
      date: todayIso(),
      methode: 'Virement',
      statut: 'Encaissé',
      reference: '',
      notes: '',
    });
    setRevenueModalOpen(true);
  };

  const openEditRevenue = (rev: OtherRevenue) => {
    setEditingRevenueId(rev.id);
    setRevenueForm({
      libelle: rev.libelle,
      categorie: rev.categorie,
      source: rev.source,
      montant: rev.montant,
      date: rev.date,
      methode: rev.methode,
      statut: rev.statut,
      reference: rev.reference,
      notes: rev.notes,
    });
    setRevenueModalOpen(true);
  };

  const handleSubmitRevenue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revenueForm.libelle.trim()) {
      notify('Veuillez saisir un libellé', 'error');
      return;
    }
    if (!revenueForm.montant || revenueForm.montant <= 0) {
      notify('Le montant doit être supérieur à 0', 'error');
      return;
    }
    if (editingRevenueId) {
      updateOtherRevenue(editingRevenueId, revenueForm);
    } else {
      addOtherRevenue(revenueForm);
    }
    setRevenueModalOpen(false);
  };

  const handleExportExcel = () => {
    if (activeTab === 'expenses') {
      exportToExcel(
        `Depenses_${PERIOD_LABELS[period].replace(/\s+/g, '_')}`,
        'Dépenses',
        filteredExpenses.map((e) => ({
          ID: e.id,
          Date: formatDateFr(e.date),
          Libellé: e.libelle,
          Catégorie: e.categorie,
          Fournisseur: e.fournisseur,
          Méthode: e.methode,
          Référence: e.reference,
          Récurrente: e.recurrente ? 'Oui' : 'Non',
          Montant: Math.round(e.montant),
          Statut: e.statut,
        }))
      );
      notify('Export Excel des dépenses téléchargé');
    } else if (activeTab === 'revenues') {
      exportToExcel(
        `Revenus_${PERIOD_LABELS[period].replace(/\s+/g, '_')}`,
        'Revenus',
        unifiedRevenues.map((r) => ({
          Date: formatDateFr(r.date),
          Source: r.source,
          Libellé: r.libelle,
          Catégorie: r.categorie,
          Méthode: r.methode,
          Référence: r.reference,
          Montant: Math.round(r.montant),
          Statut: r.statut,
        }))
      );
      notify('Export Excel des revenus téléchargé');
    } else {
      exportToExcel(
        `Bilan_Financier_${PERIOD_LABELS[period].replace(/\s+/g, '_')}`,
        'Synthèse mensuelle',
        monthlySeries.map((m) => ({
          Mois: m.month,
          'Revenus clients': Math.round(m.clientRev),
          'Autres revenus': Math.round(m.otherRev),
          'Total revenus': Math.round(m.totalRev),
          Dépenses: Math.round(m.expenses),
          'Bénéfice net': Math.round(m.profit),
          'Marge (%)': Number(m.margin.toFixed(1)),
        }))
      );
      notify('Export Excel du bilan financier téléchargé');
    }
  };

  const handleExportPdf = () => {
    exportFinanceReportPdf({
      periodLabel: PERIOD_LABELS[period],
      totalClientRevenues: metrics.clientRevCollected,
      totalOtherRevenues: metrics.otherRevCollected,
      totalRevenues: metrics.totalRevenues,
      totalExpenses: metrics.totalExpenses,
      netProfit: metrics.netProfit,
      netMargin: metrics.netMargin,
      pendingRevenues: metrics.pendingRevenues,
      pendingExpenses: metrics.pendingExpenses,
      revenueByCategory,
      expenseByCategory,
      monthlyRows: monthlySeries,
      settings: data.settings,
    });
    notify('Rapport financier PDF téléchargé');
  };

  const gridColor = darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';
  const axisTextColor = darkMode ? '#94A3B8' : '#64748B';
  const tooltipBg = darkMode ? '#131F3B' : '#FFFFFF';
  const tooltipColor = darkMode ? '#F1F5F9' : '#101B35';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Finances & Rentabilité
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pilotage des revenus, dépenses d’exploitation, bénéfices nets et compte de résultat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
            aria-label="Filtrer par période"
            className="h-9 px-3 rounded-lg text-sm font-medium bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            {(Object.keys(PERIOD_LABELS) as PeriodFilter[]).map((k) => (
              <option key={k} value={k}>
                {PERIOD_LABELS[k]}
              </option>
            ))}
          </select>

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
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#2563EB]" />
            PDF
          </button>
          <button
            type="button"
            onClick={openAddExpense}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-sm font-semibold border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-[#DC2626] dark:text-red-400 hover:bg-[#DC2626] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Dépense
          </button>
          <button
            type="button"
            onClick={openAddRevenue}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Revenu
          </button>
        </div>
      </div>

      {/* 6 KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Revenus encaissés
            </span>
            <ArrowUpRight className="w-4 h-4 text-[#16A34A] shrink-0" />
          </div>
          <div className="mt-2.5 text-xl font-display font-bold text-[#16A34A] dark:text-emerald-400 tabular-nums">
            {formatCurrency(metrics.totalRevenues, currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Clients + autres sources
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dépenses payées
            </span>
            <ArrowDownRight className="w-4 h-4 text-[#DC2626] shrink-0" />
          </div>
          <div className="mt-2.5 text-xl font-display font-bold text-[#DC2626] dark:text-red-400 tabular-nums">
            {formatCurrency(metrics.totalExpenses, currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Charges décaissées
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Bénéfice net
            </span>
            {metrics.netProfit >= 0 ? (
              <TrendingUp className="w-4 h-4 text-[#2563EB] shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 text-[#DC2626] shrink-0" />
            )}
          </div>
          <div
            className={`mt-2.5 text-xl font-display font-bold tabular-nums ${
              metrics.netProfit >= 0
                ? 'text-[#2563EB] dark:text-blue-400'
                : 'text-[#DC2626] dark:text-red-400'
            }`}
          >
            {formatCurrency(metrics.netProfit, currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Revenus − Dépenses
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Marge nette
            </span>
            <Percent className="w-4 h-4 text-[#101B35] dark:text-slate-300 shrink-0" />
          </div>
          <div className="mt-2.5 text-xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {formatPercent(metrics.netMargin, false)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Rentabilité nette
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Revenus en attente
            </span>
            <Clock className="w-4 h-4 text-[#F59E0B] shrink-0" />
          </div>
          <div className="mt-2.5 text-xl font-display font-bold text-[#D97706] dark:text-amber-400 tabular-nums">
            {formatCurrency(metrics.pendingRevenues, currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            À encaisser
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dépenses engagées
            </span>
            <Wallet className="w-4 h-4 text-slate-500 shrink-0" />
          </div>
          <div className="mt-2.5 text-xl font-display font-bold text-[#101B35] dark:text-slate-200 tabular-nums">
            {formatCurrency(metrics.pendingExpenses, currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            En attente / planifiées
          </div>
        </div>
      </div>

      {/* Tabs Container */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center gap-1 px-5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Statistiques & Graphiques', icon: BarChart3 },
              { id: 'expenses', label: 'Dépenses', icon: ArrowDownRight, count: periodExpenses.length },
              { id: 'revenues', label: 'Revenus', icon: ArrowUpRight, count: periodPayments.length + periodOtherRevenues.length },
              { id: 'pnl', label: 'Compte de résultat', icon: FileText },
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

        {/* TAB 1: OVERVIEW & CHARTS */}
        {activeTab === 'overview' && (
          <div className="p-5 space-y-6">
            {/* Main composed chart: Revenues vs Expenses vs Profit */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
                    Évolution des revenus, dépenses et bénéfice net
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Comparaison mensuelle sur {PERIOD_LABELS[period]}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'revenus' as const, label: 'Revenus', color: '#16A34A' },
                    { key: 'depenses' as const, label: 'Dépenses', color: '#DC2626' },
                    { key: 'benefice' as const, label: 'Bénéfice net', color: '#2563EB' },
                  ].map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setChartSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-opacity cursor-pointer ${
                        chartSeries[s.key]
                          ? 'border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100'
                          : 'border-slate-200/50 dark:border-slate-800 text-slate-400 opacity-50'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="month" stroke={axisTextColor} fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke={axisTextColor}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        color: tooltipColor,
                        borderRadius: '10px',
                        border: '1px solid rgba(148,163,184,0.28)',
                        fontSize: '12px',
                      }}
                      formatter={(value, name) => [formatCurrency(Number(value ?? 0), currency), String(name ?? '')]}
                    />
                    {chartSeries.revenus && (
                      <Bar dataKey="totalRev" name="Revenus encaissés" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    )}
                    {chartSeries.depenses && (
                      <Bar dataKey="expenses" name="Dépenses payées" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    )}
                    {chartSeries.benefice && (
                      <Line
                        type="monotone"
                        dataKey="profit"
                        name="Bénéfice net"
                        stroke="#2563EB"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#2563EB' }}
                        activeDot={{ r: 5 }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Secondary charts grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Expense Breakdown Donut */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <PieChartIcon className="w-4 h-4 text-[#2563EB]" />
                  <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
                    Répartition des dépenses par catégorie
                  </h2>
                </div>
                {expenseByCategory.length === 0 ? (
                  <div className="h-[240px] flex items-center justify-center text-sm text-slate-500">
                    Aucune dépense payée sur cette période.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div className="h-[220px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={expenseByCategory}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={54}
                            outerRadius={84}
                            paddingAngle={2}
                          >
                            {expenseByCategory.map((entry, idx) => (
                              <Cell key={entry.name} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: tooltipBg,
                              color: tooltipColor,
                              borderRadius: '10px',
                              border: '1px solid rgba(148,163,184,0.28)',
                              fontSize: '12px',
                            }}
                            formatter={(val) => formatCurrency(Number(val ?? 0), currency)}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                      {expenseByCategory.map((cat, idx) => {
                        const pct = metrics.totalExpenses > 0 ? (cat.value / metrics.totalExpenses) * 100 : 0;
                        return (
                          <div key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                              />
                              <span className="text-slate-700 dark:text-slate-300 truncate">{cat.name}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                              <span className="text-slate-500">{Math.round(pct)}%</span>
                              <span className="font-semibold text-[#101B35] dark:text-white">
                                {formatCurrency(cat.value, currency)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Revenue Structure Stacked Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Receipt className="w-4 h-4 text-[#16A34A]" />
                  <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
                    Structure des revenus encaissés
                  </h2>
                </div>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis dataKey="month" stroke={axisTextColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke={axisTextColor}
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: tooltipBg,
                          color: tooltipColor,
                          borderRadius: '10px',
                          border: '1px solid rgba(148,163,184,0.28)',
                          fontSize: '12px',
                        }}
                        formatter={(val, name) => [formatCurrency(Number(val ?? 0), currency), String(name ?? '')]}
                      />
                      <Bar dataKey="clientRev" name="Paiements clients" stackId="rev" fill="#2563EB" maxBarSize={28} />
                      <Bar
                        dataKey="otherRev"
                        name="Autres revenus"
                        stackId="rev"
                        fill="#16A34A"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 flex items-center justify-center gap-5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" />
                    Clients ({formatCurrency(metrics.clientRevCollected, currency)})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A]" />
                    Autres ({formatCurrency(metrics.otherRevCollected, currency)})
                  </span>
                </div>
              </div>
            </div>

            {/* Monthly recap table */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50">
                <h3 className="text-sm font-display font-semibold text-[#101B35] dark:text-white">
                  Synthèse mensuelle de rentabilité
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-5">Mois</th>
                      <th className="py-3 px-4 text-right">Paiements clients</th>
                      <th className="py-3 px-4 text-right">Autres revenus</th>
                      <th className="py-3 px-4 text-right">Total revenus</th>
                      <th className="py-3 px-4 text-right">Dépenses</th>
                      <th className="py-3 px-4 text-right">Bénéfice net</th>
                      <th className="py-3 px-5 text-right">Marge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {monthlySeries.map((m) => (
                      <tr key={m.monthKey} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-5 font-medium text-[#101B35] dark:text-white">{m.month}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {formatCurrency(m.clientRev, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {formatCurrency(m.otherRev, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400">
                          {formatCurrency(m.totalRev, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#DC2626] dark:text-red-400">
                          {formatCurrency(m.expenses, currency)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono text-xs font-bold tabular-nums ${
                            m.profit >= 0
                              ? 'text-[#2563EB] dark:text-blue-400'
                              : 'text-[#DC2626] dark:text-red-400'
                          }`}
                        >
                          {formatCurrency(m.profit, currency)}
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {m.totalRev > 0 ? formatPercent(m.margin, false) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: EXPENSES CRUD */}
        {activeTab === 'expenses' && (
          <div>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/70">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher une dépense, fournisseur, référence..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={expenseCategoryFilter}
                  onChange={(e) => setExpenseCategoryFilter(e.target.value as typeof expenseCategoryFilter)}
                  className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
                >
                  <option value="Toutes">Toutes catégories</option>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={expenseStatusFilter}
                  onChange={(e) => setExpenseStatusFilter(e.target.value as typeof expenseStatusFilter)}
                  className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
                >
                  <option value="Tous">Tous statuts</option>
                  {EXPENSE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleImportPayroll}
                  title={`Créer la dépense salariale du mois (${formatCurrency(metrics.activeMonthlyPayroll, currency)})`}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400 hover:bg-[#2563EB] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5" />
                  Importer masse salariale
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Dépense</th>
                    <th className="py-3 px-4">Catégorie</th>
                    <th className="py-3 px-4">Fournisseur</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Méthode</th>
                    <th className="py-3 px-4 text-right">Montant</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        Aucune dépense enregistrée pour ces critères.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-1.5 font-semibold text-[#101B35] dark:text-white">
                            <span>{exp.libelle}</span>
                            {exp.recurrente && (
                              <span title="Charge récurrente">
                                <Repeat className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {exp.reference || exp.id}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {exp.categorie}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200">{exp.fournisseur || '—'}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateFr(exp.date)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">{exp.methode}</td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#DC2626] dark:text-red-400 whitespace-nowrap">
                          {formatCurrency(exp.montant, currency)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={exp.statut} />
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {exp.statut !== 'Payée' && (
                              <button
                                type="button"
                                onClick={() => markExpensePaid(exp.id)}
                                title="Marquer comme payée"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-emerald-400 hover:bg-[#16A34A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Payer
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditExpense(exp)}
                              title="Modifier"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingExpense(exp)}
                              title="Supprimer"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: REVENUES (Unified Clients + Other Revenues) */}
        {activeTab === 'revenues' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/70">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un revenu, client, source, référence..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={revenueSourceFilter}
                  onChange={(e) => setRevenueSourceFilter(e.target.value as typeof revenueSourceFilter)}
                  className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
                >
                  <option value="Tous">Toutes les sources</option>
                  <option value="Clients">Paiements clients</option>
                  <option value="Autres">Autres revenus</option>
                </select>
                <Link
                  to="/paiements"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Gérer les paiements clients
                </Link>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Libellé</th>
                    <th className="py-3 px-4">Source / Client</th>
                    <th className="py-3 px-4">Catégorie</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Méthode</th>
                    <th className="py-3 px-4 text-right">Montant</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unifiedRevenues.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500">
                        Aucun revenu trouvé pour cette période.
                      </td>
                    </tr>
                  ) : (
                    unifiedRevenues.map((item) => (
                      <tr
                        key={`${item.kind}-${item.id}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-[#101B35] dark:text-white">{item.libelle}</div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {item.reference}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-200">{item.source}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {item.categorie}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateFr(item.date)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {item.methode}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400 whitespace-nowrap">
                          {formatCurrency(item.montant, currency)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={item.statut} />
                        </td>
                        <td className="py-3.5 px-5">
                          {item.kind === 'other' && item.rawOther ? (
                            <div className="flex items-center justify-end gap-1.5">
                              {item.statut !== 'Encaissé' && (
                                <button
                                  type="button"
                                  onClick={() => markOtherRevenueCollected(item.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-emerald-400 hover:bg-[#16A34A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Encaisser
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditRevenue(item.rawOther!)}
                                title="Modifier"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingRevenue(item.rawOther!)}
                                title="Supprimer"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex justify-end">
                              <Link
                                to="/paiements"
                                className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                              >
                                Voir paiements
                              </Link>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: PROFIT & LOSS STATEMENT (Compte de résultat) */}
        {activeTab === 'pnl' && (
          <div className="p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
                  Compte de résultat — {PERIOD_LABELS[period]}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Synthèse comptable opérationnelle des produits encaissés et des charges payées.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#101B35] hover:bg-slate-800 dark:bg-[#2563EB] dark:hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Exporter Compte de résultat PDF
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#101B35] text-white text-xs font-semibold">
                    <th className="py-3 px-5">Poste financier</th>
                    <th className="py-3 px-4 text-right">Montant ({currency})</th>
                    <th className="py-3 px-5 text-right">Part / Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {/* PRODUITS */}
                  <tr className="bg-slate-50 dark:bg-[#0B1224] font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <td colSpan={3} className="py-2.5 px-5">
                      Produits d’exploitation (encaissés)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 pl-8 text-slate-700 dark:text-slate-200">
                      Paiements clients encaissés
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#101B35] dark:text-white">
                      {formatCurrency(metrics.clientRevCollected, currency)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-slate-500">
                      {metrics.totalRevenues > 0
                        ? formatPercent((metrics.clientRevCollected / metrics.totalRevenues) * 100, false)
                        : '0,0%'}
                    </td>
                  </tr>
                  {revenueByCategory.map((cat) => (
                    <tr key={`rev-${cat.name}`}>
                      <td className="py-3 px-5 pl-8 text-slate-700 dark:text-slate-200">{cat.name}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#101B35] dark:text-white">
                        {formatCurrency(cat.value, currency)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-slate-500">
                        {metrics.totalRevenues > 0
                          ? formatPercent((cat.value / metrics.totalRevenues) * 100, false)
                          : '0,0%'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50/70 dark:bg-emerald-950/25 font-bold">
                    <td className="py-3 px-5 text-[#101B35] dark:text-white">Total des revenus</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#16A34A] dark:text-emerald-400">
                      {formatCurrency(metrics.totalRevenues, currency)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-[#16A34A] dark:text-emerald-400">
                      100,0%
                    </td>
                  </tr>

                  {/* CHARGES */}
                  <tr className="bg-slate-50 dark:bg-[#0B1224] font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <td colSpan={3} className="py-2.5 px-5">
                      Charges d’exploitation (payées)
                    </td>
                  </tr>
                  {expenseByCategory.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-3 px-8 text-slate-500 text-xs">
                        Aucune charge payée sur cette période.
                      </td>
                    </tr>
                  ) : (
                    expenseByCategory.map((cat) => (
                      <tr key={`exp-${cat.name}`}>
                        <td className="py-3 px-5 pl-8 text-slate-700 dark:text-slate-200">{cat.name}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#101B35] dark:text-white">
                          {formatCurrency(cat.value, currency)}
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-slate-500">
                          {metrics.totalExpenses > 0
                            ? formatPercent((cat.value / metrics.totalExpenses) * 100, false)
                            : '0,0%'}
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-red-50/70 dark:bg-red-950/25 font-bold">
                    <td className="py-3 px-5 text-[#101B35] dark:text-white">Total des dépenses</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#DC2626] dark:text-red-400">
                      {formatCurrency(metrics.totalExpenses, currency)}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-[#DC2626] dark:text-red-400">
                      100,0%
                    </td>
                  </tr>

                  {/* RÉSULTAT */}
                  <tr className="bg-blue-50/80 dark:bg-blue-950/35 font-bold text-base">
                    <td className="py-4 px-5 text-[#101B35] dark:text-white">
                      Résultat net (Bénéfice / Perte)
                    </td>
                    <td
                      className={`py-4 px-4 text-right font-mono tabular-nums ${
                        metrics.netProfit >= 0
                          ? 'text-[#2563EB] dark:text-blue-400'
                          : 'text-[#DC2626] dark:text-red-400'
                      }`}
                    >
                      {formatCurrency(metrics.netProfit, currency)}
                    </td>
                    <td
                      className={`py-4 px-5 text-right font-mono text-sm tabular-nums ${
                        metrics.netProfit >= 0
                          ? 'text-[#2563EB] dark:text-blue-400'
                          : 'text-[#DC2626] dark:text-red-400'
                      }`}
                    >
                      {formatPercent(metrics.netMargin, false)}
                    </td>
                  </tr>

                  {/* PROJECTION */}
                  <tr>
                    <td className="py-3 px-5 text-slate-600 dark:text-slate-300">
                      Trésorerie prévisionnelle (bénéfice net + {formatCurrency(metrics.pendingRevenues, currency)} à encaisser − {formatCurrency(metrics.pendingExpenses, currency)} engagés)
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#101B35] dark:text-white">
                      {formatCurrency(metrics.projectedProfit, currency)}
                    </td>
                    <td className="py-3 px-5 text-right text-xs text-slate-400">Projection</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Expense Add/Edit Modal */}
      <Modal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={editingExpenseId ? 'Modifier la dépense' : 'Nouvelle dépense'}
        subtitle="Renseignez les détails de la charge pour mettre à jour le bénéfice net et les graphiques."
        size="md"
      >
        <form onSubmit={handleSubmitExpense} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Libellé de la dépense *
            </label>
            <input
              type="text"
              required
              value={expenseForm.libelle}
              onChange={(e) => setExpenseForm((f) => ({ ...f, libelle: e.target.value }))}
              placeholder="Ex: Abonnement Semrush Pro, Loyer bureau..."
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Catégorie *
              </label>
              <select
                value={expenseForm.categorie}
                onChange={(e) =>
                  setExpenseForm((f) => ({ ...f, categorie: e.target.value as ExpenseCategory }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Fournisseur / Bénéficiaire
              </label>
              <input
                type="text"
                value={expenseForm.fournisseur}
                onChange={(e) => setExpenseForm((f) => ({ ...f, fournisseur: e.target.value }))}
                placeholder="Ex: Adobe, Meta, Bailleur..."
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Montant ({currency}) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="1"
                value={expenseForm.montant || ''}
                onChange={(e) =>
                  setExpenseForm((f) => ({ ...f, montant: Math.max(0, Number(e.target.value)) }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm font-mono tabular-nums bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                value={expenseForm.date}
                onChange={(e) => setExpenseForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Statut
              </label>
              <select
                value={expenseForm.statut}
                onChange={(e) =>
                  setExpenseForm((f) => ({ ...f, statut: e.target.value as ExpenseStatus }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {EXPENSE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Méthode
              </label>
              <select
                value={expenseForm.methode}
                onChange={(e) =>
                  setExpenseForm((f) => ({ ...f, methode: e.target.value as Payment['methode'] }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Référence
              </label>
              <input
                type="text"
                value={expenseForm.reference}
                onChange={(e) => setExpenseForm((f) => ({ ...f, reference: e.target.value }))}
                placeholder="Ex: FAC-FRN-01"
                className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={expenseForm.recurrente}
              onChange={(e) => setExpenseForm((f) => ({ ...f, recurrente: e.target.checked }))}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            Charge récurrente (mensuelle ou trimestrielle)
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Notes
            </label>
            <textarea
              rows={2}
              value={expenseForm.notes}
              onChange={(e) => setExpenseForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Informations complémentaires..."
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setExpenseModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#DC2626] hover:bg-red-700 text-white cursor-pointer"
            >
              {editingExpenseId ? 'Mettre à jour' : 'Enregistrer la dépense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Other Revenue Add/Edit Modal */}
      <Modal
        open={revenueModalOpen}
        onClose={() => setRevenueModalOpen(false)}
        title={editingRevenueId ? 'Modifier le revenu' : 'Nouveau revenu complémentaire'}
        subtitle="Enregistrez un revenu hors facturation client standard (formation, conseil, commission, maintenance)."
        size="md"
      >
        <form onSubmit={handleSubmitRevenue} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Libellé du revenu *
            </label>
            <input
              type="text"
              required
              value={revenueForm.libelle}
              onChange={(e) => setRevenueForm((f) => ({ ...f, libelle: e.target.value }))}
              placeholder="Ex: Formation SEO équipe interne, Commission SaaS..."
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Catégorie *
              </label>
              <select
                value={revenueForm.categorie}
                onChange={(e) =>
                  setRevenueForm((f) => ({
                    ...f,
                    categorie: e.target.value as OtherRevenueCategory,
                  }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {OTHER_REVENUE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Source / Partenaire
              </label>
              <input
                type="text"
                value={revenueForm.source}
                onChange={(e) => setRevenueForm((f) => ({ ...f, source: e.target.value }))}
                placeholder="Ex: Nom de l’entreprise ou partenaire"
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Montant ({currency}) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="1"
                value={revenueForm.montant || ''}
                onChange={(e) =>
                  setRevenueForm((f) => ({ ...f, montant: Math.max(0, Number(e.target.value)) }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm font-mono tabular-nums bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                value={revenueForm.date}
                onChange={(e) => setRevenueForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Statut
              </label>
              <select
                value={revenueForm.statut}
                onChange={(e) =>
                  setRevenueForm((f) => ({
                    ...f,
                    statut: e.target.value as OtherRevenue['statut'],
                  }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                <option value="Encaissé">Encaissé</option>
                <option value="En attente">En attente</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Méthode
              </label>
              <select
                value={revenueForm.methode}
                onChange={(e) =>
                  setRevenueForm((f) => ({ ...f, methode: e.target.value as Payment['methode'] }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Référence
              </label>
              <input
                type="text"
                value={revenueForm.reference}
                onChange={(e) => setRevenueForm((f) => ({ ...f, reference: e.target.value }))}
                placeholder="Ex: REV-2026-10"
                className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Notes
            </label>
            <textarea
              rows={2}
              value={revenueForm.notes}
              onChange={(e) => setRevenueForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Précisions sur l’encaissement..."
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRevenueModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingRevenueId ? 'Mettre à jour' : 'Enregistrer le revenu'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Expense Confirm */}
      <ConfirmModal
        open={!!deletingExpense}
        onClose={() => setDeletingExpense(null)}
        onConfirm={() => deletingExpense && deleteExpense(deletingExpense.id)}
        title="Supprimer cette dépense ?"
        description={
          deletingExpense
            ? `La dépense « ${deletingExpense.libelle} » (${formatCurrency(deletingExpense.montant, currency)}) sera supprimée définitivement et les statistiques financières seront recalculées.`
            : ''
        }
        confirmLabel="Supprimer"
      />

      {/* Delete Other Revenue Confirm */}
      <ConfirmModal
        open={!!deletingRevenue}
        onClose={() => setDeletingRevenue(null)}
        onConfirm={() => deletingRevenue && deleteOtherRevenue(deletingRevenue.id)}
        title="Supprimer ce revenu ?"
        description={
          deletingRevenue
            ? `Le revenu « ${deletingRevenue.libelle} » (${formatCurrency(deletingRevenue.montant, currency)}) sera supprimé définitivement et les statistiques financières seront recalculées.`
            : ''
        }
        confirmLabel="Supprimer"
      />
    </div>
  );
};
