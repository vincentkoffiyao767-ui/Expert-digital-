import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Download,
  FileSpreadsheet,
  Copy,
  FileCheck2,
  Receipt,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Quote, QuoteItem, QuoteStatus } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, formatPercent, todayIso } from '../utils/format';
import { computeLineNetHT, computeQuoteTotals, exportQuoteToPdf } from '../utils/quotePdf';
import { exportToExcel } from '../utils/exports';

const QUOTE_STATUSES: QuoteStatus[] = ['Brouillon', 'Envoyé', 'Accepté', 'Refusé', 'Expiré'];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function createEmptyItem(): QuoteItem {
  return {
    id: `QI-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    designation: '',
    description: '',
    quantite: 1,
    prixUnitaire: 0,
    remisePourcent: 0,
  };
}

export const Quotes: React.FC = () => {
  const {
    data,
    addQuote,
    updateQuote,
    deleteQuote,
    duplicateQuote,
    convertQuoteToContract,
    convertQuoteToInvoice,
    notify,
  } = useApp();
  const currency = data.settings.devise || 'DH';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<Quote | null>(null);
  const [deleting, setDeleting] = useState<Quote | null>(null);
  const [converting, setConverting] = useState<Quote | null>(null);

  const [form, setForm] = useState<Omit<Quote, 'id'>>({
    clientId: data.clients[0]?.id || '',
    objet: '',
    dateEmission: todayIso(),
    dateValidite: addDaysIso(30),
    items: [createEmptyItem()],
    remiseGlobalePourcent: 0,
    tvaPourcent: data.settings.tvaPourcent || 20,
    statut: 'Brouillon',
    conditionsPaiement: '50% à la commande, 50% à la livraison finale.',
    notes: '',
    responsableId: data.staff.find((s) => s.statut === 'Actif')?.id || '',
  });

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c])),
    [data.clients]
  );
  const staffMap = useMemo(
    () => Object.fromEntries(data.staff.map((s) => [s.id, s])),
    [data.staff]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.quotes.filter((quote) => {
      if (statusFilter !== 'Tous' && quote.statut !== statusFilter) return false;
      if (!q) return true;
      const clientName = clientMap[quote.clientId]?.entreprise || '';
      return (
        quote.id.toLowerCase().includes(q) ||
        quote.objet.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q)
      );
    });
  }, [data.quotes, search, statusFilter, clientMap]);

  const stats = useMemo(() => {
    const totalCount = data.quotes.length;
    const acceptedCount = data.quotes.filter((q) => q.statut === 'Accepté').length;
    const totalTTC = data.quotes.reduce((acc, q) => acc + computeQuoteTotals(q).totalTTC, 0);
    const acceptedTTC = data.quotes
      .filter((q) => q.statut === 'Accepté')
      .reduce((acc, q) => acc + computeQuoteTotals(q).totalTTC, 0);
    const sentOrDecided = data.quotes.filter(
      (q) => q.statut === 'Envoyé' || q.statut === 'Accepté' || q.statut === 'Refusé'
    ).length;
    const convRate = sentOrDecided > 0 ? (acceptedCount / sentOrDecided) * 100 : 0;
    return { totalCount, acceptedCount, totalTTC, acceptedTTC, convRate };
  }, [data.quotes]);

  const liveTotals = useMemo(() => computeQuoteTotals(form), [form]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      clientId: data.clients[0]?.id || '',
      objet: '',
      dateEmission: todayIso(),
      dateValidite: addDaysIso(30),
      items: [createEmptyItem()],
      remiseGlobalePourcent: 0,
      tvaPourcent: data.settings.tvaPourcent ?? 20,
      statut: 'Brouillon',
      conditionsPaiement: '50% à la commande, 50% à la livraison finale.',
      notes: '',
      responsableId: data.staff.find((s) => s.statut === 'Actif')?.id || '',
    });
    setEditorOpen(true);
  };

  const openEdit = (quote: Quote) => {
    setEditingId(quote.id);
    const { id: _id, ...rest } = quote;
    setForm({
      ...rest,
      items: quote.items.map((item) => ({ ...item })),
    });
    setPreviewing(null);
    setEditorOpen(true);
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
      id: `QI-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      designation: pack.nom,
      description: pack.prestations.slice(0, 5).join(', ') + '.',
      quantite: 1,
      prixUnitaire: pack.prixMensuel,
      remisePourcent: 0,
    };
    setForm((prev) => {
      const hasOnlyBlank =
        prev.items.length === 1 && !prev.items[0].designation.trim() && prev.items[0].prixUnitaire === 0;
      return {
        ...prev,
        objet: prev.objet || `Proposition commerciale — ${pack.nom}`,
        items: hasOnlyBlank ? [newItem] : [...prev.items, newItem],
      };
    });
  };

  const handleSave = (e: React.FormEvent, exportAfter = false) => {
    e.preventDefault();
    const validItems = form.items.filter((i) => i.designation.trim().length > 0);
    if (!form.clientId || !form.objet.trim() || validItems.length === 0) {
      notify('Renseignez un client, un objet et au moins une ligne de prestation.', 'error');
      return;
    }

    const payload: Omit<Quote, 'id'> = { ...form, items: validItems };
    let savedId = editingId || '';
    if (editingId) {
      updateQuote(editingId, payload);
    } else {
      savedId = addQuote(payload);
    }

    if (exportAfter) {
      exportQuoteToPdf(
        { ...payload, id: savedId || 'DEV-NOUVEAU' },
        clientMap[payload.clientId],
        data.settings,
        payload.responsableId ? staffMap[payload.responsableId] : undefined
      );
      notify('Devis PDF téléchargé');
    }

    setEditorOpen(false);
  };

  const handleExportPdf = (quote: Quote) => {
    exportQuoteToPdf(
      quote,
      clientMap[quote.clientId],
      data.settings,
      quote.responsableId ? staffMap[quote.responsableId] : undefined
    );
    notify(`PDF ${quote.id} téléchargé`);
  };

  const handleExportExcel = () => {
    exportToExcel(
      'expert_digital_devis',
      'Devis',
      filtered.map((q) => {
        const totals = computeQuoteTotals(q);
        return {
          'N° Devis': q.id,
          Client: clientMap[q.clientId]?.entreprise || '—',
          Objet: q.objet,
          Émission: q.dateEmission,
          Validité: q.dateValidite,
          'Total HT': Math.round(totals.totalHT),
          TVA: Math.round(totals.montantTVA),
          'Total TTC': Math.round(totals.totalTTC),
          Statut: q.statut,
          'Contrat lié': q.convertedContractId || '—',
        };
      })
    );
    notify('Liste des devis exportée en Excel');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Devis professionnels
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Créez des devis chiffrés automatiquement (remises, HT, TVA, TTC) et exportez-les en PDF prêt à signer.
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
            Nouveau devis
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Devis émis</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#101B35] dark:text-white tabular-nums">
            {stats.totalCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.quotes.filter((q) => q.statut === 'Envoyé').length} en attente de réponse
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Volume total devisé</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#101B35] dark:text-white tabular-nums">
            {formatCurrency(stats.totalTTC, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Montant TTC cumulé</div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Devis acceptés</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#16A34A] dark:text-emerald-400 tabular-nums">
            {formatCurrency(stats.acceptedTTC, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.acceptedCount} devis signé(s)
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Taux de conversion</div>
          <div className="mt-1 text-xl font-display font-bold font-mono text-[#2563EB] dark:text-blue-400 tabular-nums">
            {formatPercent(stats.convRate, false)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sur devis envoyés / clôturés</div>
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
            placeholder="Rechercher par numéro, client ou objet..."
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
          {QUOTE_STATUSES.map((s) => (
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
                <th className="py-3 px-4 whitespace-nowrap">N° Devis</th>
                <th className="py-3 px-4 whitespace-nowrap">Client</th>
                <th className="py-3 px-4 min-w-[200px]">Objet</th>
                <th className="py-3 px-4 whitespace-nowrap">Émission</th>
                <th className="py-3 px-4 whitespace-nowrap">Validité</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Total TTC</th>
                <th className="py-3 px-4 whitespace-nowrap">Statut</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Aucun devis trouvé pour ces critères.
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const totals = computeQuoteTotals(q);
                  const client = clientMap[q.clientId];
                  return (
                    <tr
                      key={q.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#101B35] dark:text-white whitespace-nowrap">
                        {q.id}
                        {q.convertedContractId && (
                          <div className="text-[10px] font-normal text-[#16A34A] dark:text-emerald-400">
                            → {q.convertedContractId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#101B35] dark:text-slate-100 whitespace-nowrap">
                        {client?.entreprise || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-[260px] truncate">
                        {q.objet}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateFr(q.dateEmission)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatDateFr(q.dateValidite)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-[#101B35] dark:text-white tabular-nums whitespace-nowrap">
                        {formatCurrency(totals.totalTTC, currency)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={q.statut} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewing(q)}
                            title="Aperçu du devis"
                            aria-label={`Aperçu ${q.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportPdf(q)}
                            title="Télécharger PDF"
                            aria-label={`Exporter ${q.id} en PDF`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {!q.convertedContractId && q.statut !== 'Refusé' && (
                            <button
                              type="button"
                              onClick={() => setConverting(q)}
                              title="Convertir en contrat actif"
                              aria-label={`Convertir ${q.id} en contrat`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                            >
                              <FileCheck2 className="w-4 h-4" />
                            </button>
                          )}
                          {q.statut !== 'Refusé' && (
                            <button
                              type="button"
                              onClick={() => convertQuoteToInvoice(q.id)}
                              title="Générer une facture"
                              aria-label={`Facturer ${q.id}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                            >
                              <Receipt className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => duplicateQuote(q.id)}
                            title="Dupliquer"
                            aria-label={`Dupliquer ${q.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B35] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(q)}
                            title="Modifier"
                            aria-label={`Modifier ${q.id}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B35] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(q)}
                            title="Supprimer"
                            aria-label={`Supprimer ${q.id}`}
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

      {/* Create / Edit Quote Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? `Modifier le devis ${editingId}` : 'Créer un devis professionnel'}
        subtitle="Les totaux HT, remises, TVA et TTC sont calculés automatiquement."
        size="xl"
      >
        <form onSubmit={(e) => handleSave(e, false)} className="space-y-6">
          {/* Header fields */}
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
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Objet du devis *</span>
              <input
                required
                value={form.objet}
                onChange={(e) => setForm({ ...form, objet: e.target.value })}
                placeholder="Ex : Refonte site vitrine et accompagnement SEO 6 mois"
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
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Valable jusqu’au</span>
              <input
                type="date"
                value={form.dateValidite}
                onChange={(e) => setForm({ ...form, dateValidite: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Statut</span>
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as QuoteStatus })}
                className={inputCls}
              >
                {QUOTE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Line items section */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-display font-bold text-[#101B35] dark:text-white">
                Lignes de prestations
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
                  aria-label="Insérer un pack existant"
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
              {form.items.map((item, idx) => {
                const netLine = computeLineNetHT(
                  item.quantite,
                  item.prixUnitaire,
                  item.remisePourcent
                );
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[11px] font-semibold text-slate-400">
                        Ligne {idx + 1}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-[#101B35] dark:text-white tabular-nums">
                          {formatCurrency(netLine, currency)} HT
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
                        placeholder="Désignation de la prestation *"
                        className={`${lineInputCls} md:col-span-5`}
                      />
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={item.quantite}
                        onChange={(e) => updateItem(item.id, { quantite: Number(e.target.value) })}
                        placeholder="Qté"
                        aria-label="Quantité"
                        className={`${lineInputCls} md:col-span-2 text-center font-mono tabular-nums`}
                      />
                      <input
                        type="number"
                        min={0}
                        value={item.prixUnitaire}
                        onChange={(e) => updateItem(item.id, { prixUnitaire: Number(e.target.value) })}
                        placeholder={`P.U. HT (${currency})`}
                        aria-label="Prix unitaire HT"
                        className={`${lineInputCls} md:col-span-3 text-right font-mono tabular-nums`}
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={item.remisePourcent}
                        onChange={(e) => updateItem(item.id, { remisePourcent: Number(e.target.value) })}
                        placeholder="Rem. %"
                        aria-label="Remise pourcentage"
                        className={`${lineInputCls} md:col-span-2 text-right font-mono tabular-nums`}
                      />
                    </div>
                    <input
                      value={item.description}
                      onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      placeholder="Description détaillée (livrables, durée, options)..."
                      className="w-full h-9 px-3 rounded-md text-xs bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Conditions + Live Calculation Panel */}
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
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Responsable</span>
                  <select
                    value={form.responsableId || ''}
                    onChange={(e) => setForm({ ...form, responsableId: e.target.value })}
                    className={inputCls}
                  >
                    {data.staff.map((s) => (
                      <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Conditions de paiement</span>
                <input
                  value={form.conditionsPaiement}
                  onChange={(e) => setForm({ ...form, conditionsPaiement: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Notes complémentaires</span>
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
              <div className="flex items-center justify-between px-3.5 py-3 rounded-lg bg-[#2563EB] text-white">
                <span className="text-xs font-bold tracking-wide">TOTAL TTC</span>
                <span className="text-lg font-display font-bold font-mono tabular-nums">
                  {formatCurrency(liveTotals.totalTTC, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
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
              {editingId ? 'Enregistrer' : 'Créer le devis'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Executive Preview Modal */}
      <Modal
        open={Boolean(previewing)}
        onClose={() => setPreviewing(null)}
        title={`Aperçu · ${previewing?.id || ''}`}
        size="xl"
      >
        {previewing && (() => {
          const client = clientMap[previewing.clientId];
          const totals = computeQuoteTotals(previewing);
          return (
            <div className="space-y-5">
              {/* Simulated A4 document sheet */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white text-[#101B35]">
                <div className="bg-[#101B35] text-white px-7 py-6 border-b-4 border-[#2563EB] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="font-display font-bold text-xl">{data.settings.nomEntreprise}</div>
                    <div className="text-xs text-slate-300 mt-1">{data.settings.slogan}</div>
                    <div className="text-[11px] text-slate-400 mt-2">
                      {data.settings.adresse}, {data.settings.ville} · {data.settings.telephone}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="font-display font-bold text-2xl tracking-tight">DEVIS</div>
                    <div className="font-mono text-sm text-blue-300 mt-0.5">{previewing.id}</div>
                    <div className="text-[11px] text-slate-300 mt-1.5 tabular-nums">
                      Émis le {formatDateFr(previewing.dateEmission)} · Valable jusqu’au {formatDateFr(previewing.dateValidite)}
                    </div>
                  </div>
                </div>

                <div className="p-7 space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-lg bg-[#F5F7FB] border border-slate-200/80">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Client</div>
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
                        <span className="font-bold text-[#101B35]">Conditions de paiement :</span>{' '}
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
                      <div className="flex justify-between items-center px-3 py-2.5 rounded-lg bg-[#2563EB] text-white font-bold mt-2">
                        <span>TOTAL TTC</span>
                        <span className="font-mono text-sm tabular-nums">{formatCurrency(totals.totalTTC, currency)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {!previewing.convertedContractId && previewing.statut !== 'Refusé' && (
                  <button
                    type="button"
                    onClick={() => {
                      setConverting(previewing);
                      setPreviewing(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-[#16A34A] border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    Convertir en contrat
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
        open={Boolean(converting)}
        onClose={() => setConverting(null)}
        onConfirm={() => converting && convertQuoteToContract(converting.id)}
        title="Convertir ce devis en contrat actif ?"
        description={
          converting
            ? `Le devis ${converting.id} sera marqué comme Accepté et un nouveau contrat actif sera créé automatiquement dans le module Contrats.`
            : ''
        }
        confirmLabel="Convertir en contrat"
      />

      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteQuote(deleting.id)}
        title="Supprimer ce devis ?"
        description={
          deleting
            ? `Voulez-vous vraiment supprimer le devis ${deleting.id} (${deleting.objet}) ?`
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
