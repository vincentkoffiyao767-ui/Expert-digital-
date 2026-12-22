import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Download,
  FileSpreadsheet,
  CreditCard,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Invoice, InvoiceStatus, Payment, QuoteItem } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, generateNextId, todayIso } from '../utils/format';
import { computeLineNetHT, computeQuoteTotals } from '../utils/quotePdf';
import { exportInvoiceToPdf } from '../utils/invoicePdf';
import { exportToExcel } from '../utils/exports';

const INVOICE_STATUSES: InvoiceStatus[] = [
  'Brouillon',
  'Émise',
  'Partielle',
  'Payée',
  'En retard',
  'Annulée',
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function createEmptyItem(): QuoteItem {
  return {
    id: `II-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    designation: '',
    description: '',
    quantite: 1,
    prixUnitaire: 0,
    remisePourcent: 0,
  };
}

export const Invoices: React.FC = () => {
  const {
    data,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    recordInvoicePayment,
    notify,
  } = useApp();
  const currency = data.settings.devise || 'DH';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<Invoice | null>(null);
  const [deleting, setDeleting] = useState<Invoice | null>(null);
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);

  const [payForm, setPayForm] = useState<{
    montant: number;
    methode: Payment['methode'];
    datePaiement: string;
  }>({
    montant: 0,
    methode: 'Virement',
    datePaiement: todayIso(),
  });

  const [form, setForm] = useState<Omit<Invoice, 'id'>>({
    clientId: data.clients[0]?.id || '',
    contractId: '',
    objet: '',
    dateEmission: todayIso(),
    dateEcheance: addDaysIso(30),
    items: [createEmptyItem()],
    remiseGlobalePourcent: 0,
    tvaPourcent: data.settings.tvaPourcent ?? 20,
    montantPaye: 0,
    datePaiement: null,
    methodePaiement: 'Virement',
    statut: 'Émise',
    conditionsPaiement: 'Paiement par virement bancaire à 30 jours.',
    notes: '',
  });

  const nextInvoiceNumber = useMemo(
    () => generateNextId('FAC-2026-', data.invoices.map((f) => f.id), 3),
    [data.invoices]
  );

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c])),
    [data.clients]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.invoices.filter((inv) => {
      if (statusFilter !== 'Tous' && inv.statut !== statusFilter) return false;
      if (!q) return true;
      const clientName = clientMap[inv.clientId]?.entreprise || '';
      return (
        inv.id.toLowerCase().includes(q) ||
        inv.objet.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q) ||
        (inv.contractId || '').toLowerCase().includes(q) ||
        (inv.quoteId || '').toLowerCase().includes(q)
      );
    });
  }, [data.invoices, search, statusFilter, clientMap]);

  const stats = useMemo(() => {
    let billedTTC = 0;
    let collected = 0;
    let remaining = 0;
    let overdueCount = 0;
    let overdueAmount = 0;

    for (const inv of data.invoices) {
      if (inv.statut === 'Annulée' || inv.statut === 'Brouillon') continue;
      const totalTTC = computeQuoteTotals(inv).totalTTC;
      const paid = Math.min(totalTTC, inv.montantPaye || 0);
      const due = Math.max(0, totalTTC - paid);
      billedTTC += totalTTC;
      collected += paid;
      remaining += due;
      if (inv.statut === 'En retard') {
        overdueCount += 1;
        overdueAmount += due;
      }
    }
    return { billedTTC, collected, remaining, overdueCount, overdueAmount };
  }, [data.invoices]);

  const liveTotals = useMemo(() => computeQuoteTotals(form), [form]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      clientId: data.clients[0]?.id || '',
      contractId: '',
      objet: '',
      dateEmission: todayIso(),
      dateEcheance: addDaysIso(30),
      items: [createEmptyItem()],
      remiseGlobalePourcent: 0,
      tvaPourcent: data.settings.tvaPourcent ?? 20,
      montantPaye: 0,
      datePaiement: null,
      methodePaiement: 'Virement',
      statut: 'Émise',
      conditionsPaiement: 'Paiement par virement bancaire à 30 jours.',
      notes: '',
    });
    setEditorOpen(true);
  };

  const openEdit = (inv: Invoice) => {
    setEditingId(inv.id);
    const { id: _id, ...rest } = inv;
    setForm({
      ...rest,
      items: inv.items.map((item) => ({ ...item })),
    });
    setPreviewing(null);
    setEditorOpen(true);
  };

  const openRecordPayment = (inv: Invoice) => {
    const totalTTC = computeQuoteTotals(inv).totalTTC;
    const due = Math.max(0, Math.round(totalTTC - (inv.montantPaye || 0)));
    setPayForm({
      montant: due,
      methode: inv.methodePaiement || 'Virement',
      datePaiement: todayIso(),
    });
    setPreviewing(null);
    setPayingInvoice(inv);
  };

  const updateItem = (itemId: string, patch: Partial<QuoteItem>) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    }));
  };

  const removeItem = (itemId: string) => {
    setForm((prev) => {
      if (prev.items.length <= 1) return prev;
      return { ...prev, items: prev.items.filter((i) => i.id !== itemId) };
    });
  };

  const insertPack = (packId: string) => {
    const pack = data.packs.find((p) => p.id === packId);
    if (!pack) return;
    const newItem: QuoteItem = {
      id: `II-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      designation: pack.nom,
      description: pack.prestations.slice(0, 4).join(', ') + '.',
      quantite: 1,
      prixUnitaire: pack.prixMensuel,
      remisePourcent: 0,
    };
    setForm((prev) => {
      const hasOnlyBlank =
        prev.items.length === 1 && !prev.items[0].designation.trim() && prev.items[0].prixUnitaire === 0;
      return {
        ...prev,
        objet: prev.objet || `Facturation — ${pack.nom}`,
        items: hasOnlyBlank ? [newItem] : [...prev.items, newItem],
      };
    });
  };

  const handleSave = (e: React.FormEvent, exportAfter = false) => {
    e.preventDefault();
    const validItems = form.items.filter((i) => i.designation.trim().length > 0);
    if (!form.clientId || !form.objet.trim() || validItems.length === 0) {
      notify('Renseignez un client, un objet et au moins une ligne facturée.', 'error');
      return;
    }

    const payload: Omit<Invoice, 'id'> = {
      ...form,
      items: validItems,
      montantPaye: form.statut === 'Payée' ? computeQuoteTotals({ ...form, items: validItems }).totalTTC : form.montantPaye,
      datePaiement: form.statut === 'Payée' ? form.datePaiement || todayIso() : form.datePaiement,
    };

    let savedId = editingId || '';
    if (editingId) {
      updateInvoice(editingId, payload);
    } else {
      savedId = addInvoice(payload);
    }

    if (exportAfter) {
      exportInvoiceToPdf(
        { ...payload, id: savedId || nextInvoiceNumber },
        clientMap[payload.clientId],
        data.settings
      );
      notify('Facture PDF téléchargée');
    }

    setEditorOpen(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice || payForm.montant <= 0) return;
    recordInvoicePayment(
      payingInvoice.id,
      payForm.montant,
      payForm.methode,
      payForm.datePaiement
    );
    setPayingInvoice(null);
  };

  const handleExportPdf = (inv: Invoice) => {
    exportInvoiceToPdf(inv, clientMap[inv.clientId], data.settings);
    notify(`PDF ${inv.id} téléchargé`);
  };

  const handleExportExcel = () => {
    exportToExcel(
      'expert_digital_factures',
      'Facturation',
      filtered.map((inv) => {
        const totals = computeQuoteTotals(inv);
        return {
          'N° Facture': inv.id,
          Client: clientMap[inv.clientId]?.entreprise || '—',
          Objet: inv.objet,
          Émission: inv.dateEmission,
          Échéance: inv.dateEcheance,
          'Total HT': Math.round(totals.totalHT),
          TVA: Math.round(totals.montantTVA),
          'Total TTC': Math.round(totals.totalTTC),
          'Montant payé': Math.round(inv.montantPaye || 0),
          'Reste à payer': Math.max(0, Math.round(totals.totalTTC - (inv.montantPaye || 0))),
          Statut: inv.statut,
        };
      })
    );
    notify('Factures exportées en Excel');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Facturation
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Numérotation séquentielle automatique (prochaine :{' '}
            <span className="font-mono font-semibold text-[#101B35] dark:text-slate-200">
              {nextInvoiceNumber}
            </span>
            ), calcul TVA, suivi des règlements et export PDF.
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
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nouvelle facture
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total facturé TTC</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#101B35] dark:text-white tabular-nums">
            {formatCurrency(stats.billedTTC, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Hors brouillons et annulées</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Montant encaissé</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#16A34A] dark:text-emerald-400 tabular-nums">
            {formatCurrency(stats.collected, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.invoices.filter((f) => f.statut === 'Payée').length} facture(s) soldée(s)
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Reste à encaisser</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#D97706] dark:text-amber-400 tabular-nums">
            {formatCurrency(stats.remaining, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Soldes ouverts TTC</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Factures en retard</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#DC2626] dark:text-red-400 tabular-nums">
            {formatCurrency(stats.overdueAmount, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.overdueCount} facture(s) échue(s)
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par numéro, client, objet, contrat..."
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrer par statut"
          className="h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
        >
          <option value="Tous">Tous statuts</option>
          {INVOICE_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 whitespace-nowrap">N° Facture</th>
                <th className="py-3 px-4 whitespace-nowrap">Client</th>
                <th className="py-3 px-4 min-w-[200px]">Objet</th>
                <th className="py-3 px-4 whitespace-nowrap">Émission</th>
                <th className="py-3 px-4 whitespace-nowrap">Échéance</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Total TTC</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Réglé</th>
                <th className="py-3 px-4 whitespace-nowrap">Statut</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Aucune facture trouvée pour ces critères.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const totals = computeQuoteTotals(inv);
                  const remaining = Math.max(0, totals.totalTTC - (inv.montantPaye || 0));
                  const client = clientMap[inv.clientId];
                  return (
                    <tr
                      key={inv.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#101B35] dark:text-white whitespace-nowrap">
                        {inv.id}
                        {inv.quoteId && (
                          <div className="text-[10px] font-normal text-slate-400">
                            Devis {inv.quoteId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#101B35] dark:text-slate-100 whitespace-nowrap">
                        {client?.entreprise || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-[240px] truncate">
                        {inv.objet}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateFr(inv.dateEmission)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateFr(inv.dateEcheance)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-[#101B35] dark:text-white tabular-nums whitespace-nowrap">
                        {formatCurrency(totals.totalTTC, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap text-[#16A34A] dark:text-emerald-400">
                        {formatCurrency(inv.montantPaye || 0, currency)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={inv.statut} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewing(inv)}
                            title="Aperçu"
                            aria-label={`Aperçu ${inv.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportPdf(inv)}
                            title="Télécharger PDF"
                            aria-label={`PDF ${inv.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {remaining > 0.5 && inv.statut !== 'Annulée' && (
                            <button
                              type="button"
                              onClick={() => openRecordPayment(inv)}
                              title="Enregistrer un règlement"
                              aria-label={`Payer ${inv.id}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(inv)}
                            title="Modifier"
                            aria-label={`Modifier ${inv.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B35] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(inv)}
                            title="Supprimer"
                            aria-label={`Supprimer ${inv.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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
      </div>

      {/* Create / Edit Invoice Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? `Modifier la facture ${editingId}` : `Nouvelle facture · ${nextInvoiceNumber}`}
        subtitle="Numérotation automatique séquentielle avec calcul TVA et remises en direct."
        size="xl"
      >
        <form onSubmit={(e) => handleSave(e, false)} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Client *</span>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className={inputCls}
              >
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.entreprise}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Objet *</span>
              <input
                required
                value={form.objet}
                onChange={(e) => setForm({ ...form, objet: e.target.value })}
                placeholder="Ex : Accompagnement SEO — Janvier 2027"
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date d’émission</span>
              <input
                type="date"
                value={form.dateEmission}
                onChange={(e) => setForm({ ...form, dateEmission: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date d’échéance</span>
              <input
                type="date"
                value={form.dateEcheance}
                onChange={(e) => setForm({ ...form, dateEcheance: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Statut</span>
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as InvoiceStatus })}
                className={inputCls}
              >
                {INVOICE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Lines */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-[#101B35] dark:text-white">
                Prestations facturées
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      insertPack(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  aria-label="Insérer un pack"
                  className="h-9 px-3 rounded-lg text-xs font-semibold bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-300 dark:border-slate-700 text-[#101B35] dark:text-slate-100 cursor-pointer"
                >
                  <option value="">+ Insérer un pack...</option>
                  {data.packs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nom} ({formatCurrency(p.prixMensuel, currency)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, items: [...prev.items, createEmptyItem()] }))
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#101B35] dark:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter une ligne
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {form.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[11px] font-semibold text-slate-400">Ligne {idx + 1}</div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold text-[#101B35] dark:text-white tabular-nums">
                        {formatCurrency(
                          computeLineNetHT(item.quantite, item.prixUnitaire, item.remisePourcent),
                          currency
                        )}{' '}
                        HT
                      </span>
                      {form.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label="Supprimer cette ligne"
                          className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                    <input
                      required
                      value={item.designation}
                      onChange={(e) => updateItem(item.id, { designation: e.target.value })}
                      placeholder="Désignation *"
                      className={`${lineInputCls} md:col-span-5`}
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantite}
                      onChange={(e) => updateItem(item.id, { quantite: Number(e.target.value) })}
                      aria-label="Quantité"
                      className={`${lineInputCls} md:col-span-2 text-center font-mono tabular-nums`}
                    />
                    <input
                      type="number"
                      min={0}
                      value={item.prixUnitaire}
                      onChange={(e) => updateItem(item.id, { prixUnitaire: Number(e.target.value) })}
                      aria-label="Prix unitaire HT"
                      className={`${lineInputCls} md:col-span-3 text-right font-mono tabular-nums`}
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={item.remisePourcent}
                      onChange={(e) => updateItem(item.id, { remisePourcent: Number(e.target.value) })}
                      aria-label="Remise %"
                      className={`${lineInputCls} md:col-span-2 text-right font-mono tabular-nums`}
                    />
                  </div>
                  <input
                    value={item.description}
                    onChange={(e) => updateItem(item.id, { description: e.target.value })}
                    placeholder="Détails complémentaires..."
                    className="w-full h-9 px-3 rounded-md text-xs bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Totals & Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="lg:col-span-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Remise globale (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.remiseGlobalePourcent}
                    onChange={(e) => setForm({ ...form, remiseGlobalePourcent: Number(e.target.value) })}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">TVA (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={form.tvaPourcent}
                    onChange={(e) => setForm({ ...form, tvaPourcent: Number(e.target.value) })}
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Mode de règlement</span>
                  <select
                    value={form.methodePaiement}
                    onChange={(e) => setForm({ ...form, methodePaiement: e.target.value as Payment['methode'] })}
                    className={inputCls}
                  >
                    <option value="Virement">Virement</option>
                    <option value="Chèque">Chèque</option>
                    <option value="Carte bancaire">Carte bancaire</option>
                    <option value="Espèces">Espèces</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Conditions de règlement</span>
                <input
                  value={form.conditionsPaiement}
                  onChange={(e) => setForm({ ...form, conditionsPaiement: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Notes</span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full p-2.5 rounded-lg text-xs bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
                />
              </label>
            </div>

            <div className="lg:col-span-2 rounded-xl bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Sous-total brut HT</span>
                  <span className="font-mono tabular-nums">{formatCurrency(liveTotals.sousTotalBrut, currency)}</span>
                </div>
                {liveTotals.remiseLignes > 0 && (
                  <div className="flex justify-between text-[#16A34A] dark:text-emerald-400">
                    <span>Remises lignes</span>
                    <span className="font-mono tabular-nums">- {formatCurrency(liveTotals.remiseLignes, currency)}</span>
                  </div>
                )}
                {form.remiseGlobalePourcent > 0 && (
                  <div className="flex justify-between text-[#16A34A] dark:text-emerald-400">
                    <span>Remise globale ({form.remiseGlobalePourcent}%)</span>
                    <span className="font-mono tabular-nums">- {formatCurrency(liveTotals.remiseGlobale, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-semibold text-[#101B35] dark:text-white">
                  <span>Total HT</span>
                  <span className="font-mono tabular-nums">{formatCurrency(liveTotals.totalHT, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>TVA ({form.tvaPourcent}%)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(liveTotals.montantTVA, currency)}</span>
                </div>
              </div>
              <div className="flex items-center justify-between px-3.5 py-3 rounded-lg bg-[#101B35] text-white">
                <span className="text-xs font-bold tracking-wide">TOTAL TTC</span>
                <span className="text-lg font-display font-bold font-mono tabular-nums">
                  {formatCurrency(liveTotals.totalTTC, currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={(e) => handleSave(e, true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-[#2563EB] text-[#2563EB] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Enregistrer & Exporter PDF
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingId ? 'Enregistrer' : 'Créer la facture'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        title={`Encaisser · ${payingInvoice?.id || ''}`}
        subtitle="Le règlement met à jour automatiquement le statut de la facture et la trésorerie."
        size="md"
      >
        {payingInvoice && (() => {
          const totalTTC = computeQuoteTotals(payingInvoice).totalTTC;
          const rest = Math.max(0, totalTTC - (payingInvoice.montantPaye || 0));
          return (
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total TTC</span>
                  <span className="font-mono font-semibold tabular-nums">{formatCurrency(totalTTC, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Déjà réglé</span>
                  <span className="font-mono font-semibold text-[#16A34A] tabular-nums">{formatCurrency(payingInvoice.montantPaye || 0, currency)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 font-bold">
                  <span>Reste à payer</span>
                  <span className="font-mono text-[#DC2626] dark:text-red-400 tabular-nums">{formatCurrency(rest, currency)}</span>
                </div>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Montant du versement ({currency})
                </span>
                <input
                  type="number"
                  min={1}
                  max={Math.ceil(rest)}
                  required
                  value={payForm.montant}
                  onChange={(e) => setPayForm({ ...payForm, montant: Number(e.target.value) })}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Méthode</span>
                  <select
                    value={payForm.methode}
                    onChange={(e) => setPayForm({ ...payForm, methode: e.target.value as Payment['methode'] })}
                    className={inputCls}
                  >
                    <option value="Virement">Virement</option>
                    <option value="Chèque">Chèque</option>
                    <option value="Carte bancaire">Carte bancaire</option>
                    <option value="Espèces">Espèces</option>
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date du paiement</span>
                  <input
                    type="date"
                    required
                    value={payForm.datePaiement}
                    onChange={(e) => setPayForm({ ...payForm, datePaiement: e.target.value })}
                    className={inputCls}
                  />
                </label>
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPayingInvoice(null)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white cursor-pointer"
                >
                  Valider le paiement
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Preview A4 Modal */}
      <Modal
        open={Boolean(previewing)}
        onClose={() => setPreviewing(null)}
        title={`Aperçu · ${previewing?.id || ''}`}
        size="xl"
      >
        {previewing && (() => {
          const client = clientMap[previewing.clientId];
          const totals = computeQuoteTotals(previewing);
          const rest = Math.max(0, totals.totalTTC - (previewing.montantPaye || 0));
          return (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white text-[#101B35]">
                <div className="bg-[#101B35] text-white px-7 py-6 border-b-4 border-[#2563EB] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="font-display font-bold text-xl">{data.settings.nomEntreprise}</div>
                    <div className="text-xs text-slate-300 mt-1">{data.settings.slogan}</div>
                    <div className="text-[11px] text-slate-400 mt-2">
                      {data.settings.adresse}, {data.settings.ville} · ICE : {data.settings.ice}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="font-display font-bold text-2xl tracking-tight">FACTURE</div>
                    <div className="font-mono text-sm text-blue-300 mt-0.5">{previewing.id}</div>
                    <div className="text-[11px] text-slate-300 mt-1.5 tabular-nums">
                      Émise le {formatDateFr(previewing.dateEmission)} · Échéance {formatDateFr(previewing.dateEcheance)}
                    </div>
                  </div>
                </div>

                <div className="p-7 space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Facturé à</div>
                      <div className="text-sm font-bold text-[#101B35] mt-1">{client?.entreprise || '—'}</div>
                      {client && (
                        <div className="text-slate-600 mt-1 space-y-0.5">
                          <div>{client.prenomResponsable} {client.nomResponsable}</div>
                          <div>{client.adresse}, {client.ville}</div>
                          <div>{client.telephone} · {client.email}</div>
                        </div>
                      )}
                    </div>
                    <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Objet</div>
                      <div className="text-sm font-semibold text-[#101B35] mt-1">{previewing.objet}</div>
                      <div className="mt-2">
                        <StatusLabel status={previewing.statut} />
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-[#101B35] text-white">
                          <th className="py-2.5 px-3">Désignation</th>
                          <th className="py-2.5 px-3 text-center">Qté</th>
                          <th className="py-2.5 px-3 text-right">P.U. HT</th>
                          <th className="py-2.5 px-3 text-right">Remise</th>
                          <th className="py-2.5 px-3 text-right">Total HT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {previewing.items.map((item) => (
                          <tr key={item.id}>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-[#101B35]">{item.designation}</div>
                              {item.description && (
                                <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums">{item.quantite}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">{formatCurrency(item.prixUnitaire, currency)}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">{item.remisePourcent > 0 ? `${item.remisePourcent}%` : '—'}</td>
                            <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                              {formatCurrency(computeLineNetHT(item.quantite, item.prixUnitaire, item.remisePourcent), currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col sm:flex-row justify-between gap-6 pt-2">
                    <div className="text-xs text-slate-600 max-w-sm space-y-2">
                      <div>
                        <span className="font-bold text-[#101B35]">Conditions de règlement :</span>{' '}
                        {previewing.conditionsPaiement}
                      </div>
                      {previewing.notes && (
                        <div>
                          <span className="font-bold text-[#101B35]">Notes :</span>{' '}
                          {previewing.notes}
                        </div>
                      )}
                    </div>
                    <div className="w-full sm:w-64 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Total HT</span>
                        <span className="font-mono font-semibold tabular-nums">{formatCurrency(totals.totalHT, currency)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>TVA ({previewing.tvaPourcent}%)</span>
                        <span className="font-mono font-semibold tabular-nums">{formatCurrency(totals.montantTVA, currency)}</span>
                      </div>
                      <div className="flex justify-between items-center px-3 py-2.5 rounded-lg bg-[#101B35] text-white font-bold mt-2">
                        <span>TOTAL TTC</span>
                        <span className="font-mono text-sm tabular-nums">{formatCurrency(totals.totalTTC, currency)}</span>
                      </div>
                      <div className="flex justify-between text-[#16A34A] pt-1">
                        <span>Déjà réglé</span>
                        <span className="font-mono font-semibold tabular-nums">{formatCurrency(previewing.montantPaye || 0, currency)}</span>
                      </div>
                      <div className={`flex justify-between font-bold ${rest > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                        <span>Reste à payer</span>
                        <span className="font-mono tabular-nums">{formatCurrency(rest, currency)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {rest > 0.5 && previewing.statut !== 'Annulée' && (
                  <button
                    type="button"
                    onClick={() => openRecordPayment(previewing)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#16A34A] hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    Enregistrer un paiement
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(previewing)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPdf(previewing)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Télécharger PDF
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteInvoice(deleting.id)}
        title="Supprimer cette facture ?"
        description={
          deleting
            ? `Voulez-vous vraiment supprimer la facture ${deleting.id} (${deleting.objet}) ?`
            : ''
        }
      />
    </div>
  );
};

const inputCls =
  'w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]';

const lineInputCls =
  'w-full h-9 px-3 rounded-md text-xs bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]';
