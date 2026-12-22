import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  CreditCard,
  History,
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Trash2,
  Wallet,
  TrendingUp,
  Receipt,
  Building2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Client, Invoice, Payment } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, formatPercent, todayIso } from '../utils/format';
import { computeQuoteTotals } from '../utils/quotePdf';
import { exportClientStatementPdf } from '../utils/paymentStatementPdf';
import { exportToExcel, exportToPdf } from '../utils/exports';

type TabKey = 'clients' | 'history' | 'pending';

const PAYMENT_METHODS: Payment['methode'][] = ['Virement', 'Chèque', 'Carte bancaire', 'Espèces'];

interface ClientLedgerRow {
  client: Client;
  activeInvoices: Invoice[];
  clientPayments: Payment[];
  totalFactureTTC: number;
  totalPayeFactures: number;
  totalEncaisseGlobal: number;
  soldeRestant: number;
  recoveryRate: number;
  openInvoicesCount: number;
  overdueInvoicesCount: number;
  lastPaymentDate: string | null;
  status: 'Soldé' | 'Partielle' | 'En retard' | 'En attente' | 'Actif';
}

export const Payments: React.FC = () => {
  const { data, recordClientPayment, markPaymentCollected, deletePayment, notify } = useApp();
  const currency = data.settings.devise || 'DH';

  const [activeTab, setActiveTab] = useState<TabKey>('clients');
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<'Tous' | 'Solde dû' | 'Soldé' | 'En retard'>('Tous');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'Tous' | Payment['statut']>('Tous');
  const [historyMethodFilter, setHistoryMethodFilter] = useState<'Toutes' | Payment['methode']>('Toutes');

  const [statementClient, setStatementClient] = useState<Client | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<Payment | null>(null);

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payForm, setPayForm] = useState<{
    clientId: string;
    invoiceId: string;
    montant: number;
    methode: Payment['methode'];
    datePaiement: string;
    reference: string;
    notes: string;
  }>({
    clientId: data.clients[0]?.id || '',
    invoiceId: '',
    montant: 0,
    methode: 'Virement',
    datePaiement: todayIso(),
    reference: '',
    notes: '',
  });

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c])),
    [data.clients]
  );

  const invoiceTotalsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inv of data.invoices) {
      map[inv.id] = computeQuoteTotals(inv).totalTTC;
    }
    return map;
  }, [data.invoices]);

  // Consolidated client ledger
  const clientLedgers = useMemo<ClientLedgerRow[]>(() => {
    return data.clients.map((client) => {
      const activeInvoices = data.invoices.filter(
        (f) => f.clientId === client.id && f.statut !== 'Annulée' && f.statut !== 'Brouillon'
      );
      const clientPayments = data.payments
        .filter((p) => p.clientId === client.id)
        .sort((a, b) => (b.datePaiement || b.dateEcheance).localeCompare(a.datePaiement || a.dateEcheance));

      const totalFactureTTC = activeInvoices.reduce(
        (acc, f) => acc + (invoiceTotalsMap[f.id] || 0),
        0
      );
      const totalPayeFactures = activeInvoices.reduce((acc, f) => acc + (f.montantPaye || 0), 0);
      const totalEncaisseGlobal = clientPayments
        .filter((p) => p.statut === 'Encaissé')
        .reduce((acc, p) => acc + p.montant, 0);
      const soldeRestant = Math.max(0, totalFactureTTC - totalPayeFactures);

      const openInvoices = activeInvoices.filter((f) => {
        const total = invoiceTotalsMap[f.id] || 0;
        return total - (f.montantPaye || 0) > 0.5;
      });
      const overdueInvoicesCount = openInvoices.filter((f) => f.statut === 'En retard').length;
      const hasPartial = openInvoices.some((f) => f.statut === 'Partielle' || (f.montantPaye || 0) > 0);

      const recoveryRate =
        totalFactureTTC > 0 ? Math.min(100, (totalPayeFactures / totalFactureTTC) * 100) : 100;

      const lastCollected = clientPayments.find((p) => p.statut === 'Encaissé' && p.datePaiement);

      let status: ClientLedgerRow['status'] = 'Actif';
      if (activeInvoices.length === 0) {
        status = 'Actif';
      } else if (soldeRestant <= 0.5) {
        status = 'Soldé';
      } else if (overdueInvoicesCount > 0) {
        status = 'En retard';
      } else if (hasPartial) {
        status = 'Partielle';
      } else {
        status = 'En attente';
      }

      return {
        client,
        activeInvoices,
        clientPayments,
        totalFactureTTC,
        totalPayeFactures,
        totalEncaisseGlobal,
        soldeRestant,
        recoveryRate,
        openInvoicesCount: openInvoices.length,
        overdueInvoicesCount,
        lastPaymentDate: lastCollected?.datePaiement || null,
        status,
      };
    });
  }, [data.clients, data.invoices, data.payments, invoiceTotalsMap]);

  // Global KPIs
  const kpis = useMemo(() => {
    const activeInvoices = data.invoices.filter(
      (f) => f.statut !== 'Annulée' && f.statut !== 'Brouillon'
    );
    const totalFactureTTC = activeInvoices.reduce(
      (acc, f) => acc + (invoiceTotalsMap[f.id] || 0),
      0
    );
    const totalPayeFactures = activeInvoices.reduce((acc, f) => acc + (f.montantPaye || 0), 0);
    const totalEncaisseGlobal = data.payments
      .filter((p) => p.statut === 'Encaissé')
      .reduce((acc, p) => acc + p.montant, 0);
    const totalSoldesRestants = Math.max(0, totalFactureTTC - totalPayeFactures);
    const tauxRecouvrement =
      totalFactureTTC > 0 ? Math.min(100, (totalPayeFactures / totalFactureTTC) * 100) : 100;
    const clientsAvecSolde = clientLedgers.filter((l) => l.soldeRestant > 0.5).length;
    const partialInvoicesCount = activeInvoices.filter((f) => {
      const total = invoiceTotalsMap[f.id] || 0;
      return f.statut === 'Partielle' || ((f.montantPaye || 0) > 0 && total - (f.montantPaye || 0) > 0.5);
    }).length;
    const overdueCount = activeInvoices.filter(
      (f) => f.statut === 'En retard' && (invoiceTotalsMap[f.id] || 0) - (f.montantPaye || 0) > 0.5
    ).length;

    return {
      totalFactureTTC,
      totalEncaisseGlobal,
      totalSoldesRestants,
      tauxRecouvrement,
      clientsAvecSolde,
      partialInvoicesCount,
      overdueCount,
      paymentsCount: data.payments.length,
    };
  }, [data.invoices, data.payments, invoiceTotalsMap, clientLedgers]);

  // Filtered client ledger rows
  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clientLedgers
      .filter((row) => {
        if (clientFilter === 'Solde dû' && row.soldeRestant <= 0.5) return false;
        if (clientFilter === 'Soldé' && (row.activeInvoices.length === 0 || row.soldeRestant > 0.5))
          return false;
        if (clientFilter === 'En retard' && row.overdueInvoicesCount === 0) return false;
        if (!q) return true;
        return (
          row.client.entreprise.toLowerCase().includes(q) ||
          row.client.ville.toLowerCase().includes(q) ||
          `${row.client.prenomResponsable} ${row.client.nomResponsable}`.toLowerCase().includes(q) ||
          row.client.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.soldeRestant - a.soldeRestant);
  }, [clientLedgers, search, clientFilter]);

  // Filtered global payment history
  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.payments]
      .filter((p) => {
        if (historyStatusFilter !== 'Tous' && p.statut !== historyStatusFilter) return false;
        if (historyMethodFilter !== 'Toutes' && p.methode !== historyMethodFilter) return false;
        if (!q) return true;
        const clientName = clientMap[p.clientId]?.entreprise || '';
        return (
          p.reference.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.invoiceId || '').toLowerCase().includes(q) ||
          (p.contractId || '').toLowerCase().includes(q) ||
          clientName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.datePaiement || b.dateEcheance).localeCompare(a.datePaiement || a.dateEcheance));
  }, [data.payments, search, historyStatusFilter, historyMethodFilter, clientMap]);

  // Pending / partial invoices queue
  const pendingInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.invoices
      .filter((f) => {
        if (!['Partielle', 'Émise', 'En retard'].includes(f.statut)) return false;
        const total = invoiceTotalsMap[f.id] || 0;
        if (total - (f.montantPaye || 0) <= 0.5) return false;
        if (!q) return true;
        const clientName = clientMap[f.clientId]?.entreprise || '';
        return (
          f.id.toLowerCase().includes(q) ||
          f.objet.toLowerCase().includes(q) ||
          clientName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.dateEcheance.localeCompare(b.dateEcheance));
  }, [data.invoices, invoiceTotalsMap, search, clientMap]);

  // Open invoices for currently selected client in payment modal
  const openInvoicesForFormClient = useMemo(() => {
    return data.invoices.filter((f) => {
      if (f.clientId !== payForm.clientId) return false;
      if (f.statut === 'Annulée' || f.statut === 'Brouillon' || f.statut === 'Payée') return false;
      return (invoiceTotalsMap[f.id] || 0) - (f.montantPaye || 0) > 0.5;
    });
  }, [data.invoices, payForm.clientId, invoiceTotalsMap]);

  const selectedFormInvoice = useMemo(
    () => openInvoicesForFormClient.find((f) => f.id === payForm.invoiceId) || null,
    [openInvoicesForFormClient, payForm.invoiceId]
  );

  const selectedFormRemaining = selectedFormInvoice
    ? Math.max(0, (invoiceTotalsMap[selectedFormInvoice.id] || 0) - (selectedFormInvoice.montantPaye || 0))
    : 0;

  const openPaymentModal = (clientId?: string, invoice?: Invoice) => {
    const targetClientId = invoice?.clientId || clientId || data.clients[0]?.id || '';
    const openForClient = data.invoices.filter((f) => {
      if (f.clientId !== targetClientId) return false;
      if (f.statut === 'Annulée' || f.statut === 'Brouillon' || f.statut === 'Payée') return false;
      return (invoiceTotalsMap[f.id] || 0) - (f.montantPaye || 0) > 0.5;
    });
    const chosenInvoice = invoice || openForClient[0];
    const remaining = chosenInvoice
      ? Math.max(0, Math.round((invoiceTotalsMap[chosenInvoice.id] || 0) - (chosenInvoice.montantPaye || 0)))
      : 0;

    setPayForm({
      clientId: targetClientId,
      invoiceId: chosenInvoice?.id || '',
      montant: remaining,
      methode: 'Virement',
      datePaiement: todayIso(),
      reference: '',
      notes: '',
    });
    setPayModalOpen(true);
  };

  const handlePaymentClientChange = (newClientId: string) => {
    const openForClient = data.invoices.filter((f) => {
      if (f.clientId !== newClientId) return false;
      if (f.statut === 'Annulée' || f.statut === 'Brouillon' || f.statut === 'Payée') return false;
      return (invoiceTotalsMap[f.id] || 0) - (f.montantPaye || 0) > 0.5;
    });
    const first = openForClient[0];
    const remaining = first
      ? Math.max(0, Math.round((invoiceTotalsMap[first.id] || 0) - (first.montantPaye || 0)))
      : 0;
    setPayForm((prev) => ({
      ...prev,
      clientId: newClientId,
      invoiceId: first?.id || '',
      montant: remaining,
    }));
  };

  const handlePaymentInvoiceChange = (invoiceId: string) => {
    const inv = openInvoicesForFormClient.find((f) => f.id === invoiceId);
    const remaining = inv
      ? Math.max(0, Math.round((invoiceTotalsMap[inv.id] || 0) - (inv.montantPaye || 0)))
      : 0;
    setPayForm((prev) => ({ ...prev, invoiceId, montant: remaining }));
  };

  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payForm.clientId) {
      notify('Veuillez sélectionner un client', 'error');
      return;
    }
    if (!payForm.montant || payForm.montant <= 0) {
      notify('Le montant doit être supérieur à 0', 'error');
      return;
    }
    recordClientPayment({
      clientId: payForm.clientId,
      invoiceId: payForm.invoiceId || undefined,
      montant: payForm.montant,
      methode: payForm.methode,
      datePaiement: payForm.datePaiement,
      reference: payForm.reference,
      notes: payForm.notes,
    });
    setPayModalOpen(false);
  };

  const handleExportExcel = () => {
    if (activeTab === 'clients') {
      exportToExcel(
        'Soldes_Clients_ExpertDigital',
        'Soldes clients',
        filteredLedgers.map((r) => ({
          Client: r.client.entreprise,
          'Facturé TTC': Math.round(r.totalFactureTTC),
          'Réglé (factures)': Math.round(r.totalPayeFactures),
          'Solde restant': Math.round(r.soldeRestant),
          'Taux recouvrement': `${Math.round(r.recoveryRate)}%`,
          'Dernier paiement': r.lastPaymentDate ? formatDateFr(r.lastPaymentDate) : '—',
          Statut: r.status,
        }))
      );
      notify('Export Excel des soldes clients téléchargé');
    } else if (activeTab === 'history') {
      exportToExcel(
        'Historique_Paiements_ExpertDigital',
        'Paiements',
        filteredPayments.map((p) => ({
          Référence: p.reference,
          Client: clientMap[p.clientId]?.entreprise || p.clientId,
          'Facture / Contrat': p.invoiceId || p.contractId || '—',
          Date: formatDateFr(p.datePaiement || p.dateEcheance),
          Méthode: p.methode,
          Montant: Math.round(p.montant),
          Statut: p.statut,
          Notes: p.notes || '',
        }))
      );
      notify('Export Excel de l’historique téléchargé');
    } else {
      exportToExcel(
        'Soldes_Partiels_Impayes_ExpertDigital',
        'Impayés',
        pendingInvoices.map((f) => {
          const total = invoiceTotalsMap[f.id] || 0;
          return {
            'N° Facture': f.id,
            Client: clientMap[f.clientId]?.entreprise || f.clientId,
            Objet: f.objet,
            Échéance: formatDateFr(f.dateEcheance),
            'Total TTC': Math.round(total),
            'Déjà réglé': Math.round(f.montantPaye || 0),
            'Reste à payer': Math.round(Math.max(0, total - (f.montantPaye || 0))),
            Statut: f.statut,
          };
        })
      );
      notify('Export Excel des soldes restants téléchargé');
    }
  };

  const handleExportPdf = () => {
    if (activeTab === 'history') {
      exportToPdf(
        'Historique des paiements clients',
        `${filteredPayments.length} transaction(s) enregistrée(s)`,
        ['Référence', 'Client', 'Document', 'Date', 'Méthode', 'Montant', 'Statut'],
        filteredPayments.map((p) => [
          p.reference,
          clientMap[p.clientId]?.entreprise || p.clientId,
          p.invoiceId || p.contractId || '—',
          formatDateFr(p.datePaiement || p.dateEcheance),
          p.methode,
          formatCurrency(p.montant, currency),
          p.statut,
        ]),
        'Historique_Paiements_ExpertDigital',
        data.settings.nomEntreprise
      );
      notify('Rapport PDF des paiements téléchargé');
    } else {
      exportToPdf(
        'Situation des soldes clients',
        `Total restant dû : ${formatCurrency(kpis.totalSoldesRestants, currency)}`,
        ['Client', 'Facturé TTC', 'Encaissé', 'Solde restant', 'Progression', 'Statut'],
        filteredLedgers.map((r) => [
          r.client.entreprise,
          formatCurrency(r.totalFactureTTC, currency),
          formatCurrency(r.totalPayeFactures, currency),
          formatCurrency(r.soldeRestant, currency),
          `${Math.round(r.recoveryRate)}%`,
          r.status,
        ]),
        'Soldes_Clients_ExpertDigital',
        data.settings.nomEntreprise
      );
      notify('Rapport PDF des soldes téléchargé');
    }
  };

  const statementLedger = statementClient
    ? clientLedgers.find((l) => l.client.id === statementClient.id) || null
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Suivi des paiements clients
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Historique des encaissements, règlements partiels et soldes restants en temps réel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#2563EB]" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => openPaymentModal()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Enregistrer un paiement
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total facturé TTC
            </span>
            <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#101B35] dark:text-slate-200 flex items-center justify-center shrink-0">
              <Receipt className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {formatCurrency(kpis.totalFactureTTC, currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Sur les factures émises actives
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total encaissé
            </span>
            <span className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#16A34A] dark:text-emerald-400 tabular-nums">
            {formatCurrency(kpis.totalEncaisseGlobal, currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.paymentsCount} paiement(s) dans l’historique
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Soldes restants à percevoir
            </span>
            <span className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 text-[#DC2626] dark:text-red-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#DC2626] dark:text-red-400 tabular-nums">
            {formatCurrency(kpis.totalSoldesRestants, currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.clientsAvecSolde} client(s) · {kpis.overdueCount} en retard
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Taux de recouvrement
            </span>
            <span className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {formatPercent(kpis.tauxRecouvrement, false)}
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, kpis.tauxRecouvrement))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main tabbed panel */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Tabs bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'clients', label: 'Soldes par client', icon: Building2, count: data.clients.length },
                { id: 'history', label: 'Historique des paiements', icon: History, count: data.payments.length },
                {
                  id: 'pending',
                  label: 'Soldes partiels & impayés',
                  icon: AlertCircle,
                  count: pendingInvoices.length,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'border-[#2563EB] text-[#2563EB] dark:text-blue-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  <span className="text-xs font-mono tabular-nums opacity-75">({tab.count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & contextual filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/70">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'clients'
                  ? 'Rechercher un client, ville, contact...'
                  : activeTab === 'history'
                  ? 'Rechercher une référence, client, facture...'
                  : 'Rechercher une facture ou un client...'
              }
              className="w-full h-9 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          {activeTab === 'clients' && (
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value as typeof clientFilter)}
                className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              >
                <option value="Tous">Tous les clients</option>
                <option value="Solde dû">Solde dû</option>
                <option value="En retard">En retard</option>
                <option value="Soldé">Soldés</option>
              </select>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value as typeof historyStatusFilter)}
                className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              >
                <option value="Tous">Tous statuts</option>
                <option value="Encaissé">Encaissé</option>
                <option value="En attente">En attente</option>
                <option value="En retard">En retard</option>
              </select>
              <select
                value={historyMethodFilter}
                onChange={(e) => setHistoryMethodFilter(e.target.value as typeof historyMethodFilter)}
                className="h-9 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              >
                <option value="Toutes">Toutes méthodes</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Tab 1: Client Balances */}
        {activeTab === 'clients' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Client</th>
                  <th className="py-3 px-4 text-right">Facturé TTC</th>
                  <th className="py-3 px-4 text-right">Encaissé (factures)</th>
                  <th className="py-3 px-4 text-right">Solde restant</th>
                  <th className="py-3 px-4 min-w-[150px]">Progression</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredLedgers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      Aucun client ne correspond à votre filtre.
                    </td>
                  </tr>
                ) : (
                  filteredLedgers.map((row) => (
                    <tr
                      key={row.client.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-[#101B35] dark:text-white">
                          {row.client.entreprise}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {row.client.ville} · {row.activeInvoices.length} facture(s)
                          {row.lastPaymentDate
                            ? ` · Dernier régl. ${formatDateFr(row.lastPaymentDate)}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums text-[#101B35] dark:text-slate-200 whitespace-nowrap">
                        {formatCurrency(row.totalFactureTTC, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums text-[#16A34A] dark:text-emerald-400 whitespace-nowrap">
                        {formatCurrency(row.totalPayeFactures, currency)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap ${
                          row.soldeRestant > 0.5
                            ? 'text-[#DC2626] dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatCurrency(row.soldeRestant, currency)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                row.soldeRestant <= 0.5
                                  ? 'bg-[#16A34A]'
                                  : row.overdueInvoicesCount > 0
                                  ? 'bg-[#DC2626]'
                                  : 'bg-[#2563EB]'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, row.recoveryRate))}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 w-9 text-right">
                            {Math.round(row.recoveryRate)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel status={row.status} />
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openPaymentModal(row.client.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB]/10 hover:bg-[#2563EB] text-[#2563EB] hover:text-white dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-[#2563EB] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Encaisser
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatementClient(row.client)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <History className="w-3.5 h-3.5" />
                            Historique
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Global Payment History */}
        {activeTab === 'history' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Référence</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Facture / Contrat</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Méthode</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      Aucun paiement trouvé pour ces critères.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p) => {
                    const client = clientMap[p.clientId];
                    return (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="font-mono text-xs font-semibold text-[#101B35] dark:text-white">
                            {p.reference}
                          </div>
                          {p.notes && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                              {p.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#101B35] dark:text-slate-100">
                          {client?.entreprise || p.clientId}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                          {p.invoiceId || p.contractId || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateFr(p.datePaiement || p.dateEcheance)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {p.methode}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-sm font-semibold tabular-nums text-[#101B35] dark:text-white whitespace-nowrap">
                          {formatCurrency(p.montant, currency)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={p.statut} />
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center justify-end gap-2">
                            {p.statut !== 'Encaissé' && (
                              <button
                                type="button"
                                onClick={() => markPaymentCollected(p.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-emerald-400 hover:bg-[#16A34A] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Encaisser
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingPayment(p)}
                              title="Supprimer ce paiement"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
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

        {/* Tab 3: Partial & Unpaid Invoices Queue */}
        {activeTab === 'pending' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Facture</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Échéance</th>
                  <th className="py-3 px-4 text-right">Total TTC</th>
                  <th className="py-3 px-4 text-right">Déjà réglé</th>
                  <th className="py-3 px-4 text-right">Reste à payer</th>
                  <th className="py-3 px-4 min-w-[140px]">Avancement</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {pendingInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      Toutes les factures actives sont intégralement réglées.
                    </td>
                  </tr>
                ) : (
                  pendingInvoices.map((inv) => {
                    const total = invoiceTotalsMap[inv.id] || 0;
                    const paid = inv.montantPaye || 0;
                    const rest = Math.max(0, total - paid);
                    const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
                    return (
                      <tr
                        key={inv.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="font-mono text-xs font-semibold text-[#101B35] dark:text-white">
                            {inv.id}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                            {inv.objet}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[#101B35] dark:text-slate-100">
                          {clientMap[inv.clientId]?.entreprise || inv.clientId}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateFr(inv.dateEcheance)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums text-[#101B35] dark:text-slate-200 whitespace-nowrap">
                          {formatCurrency(total, currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums text-[#16A34A] dark:text-emerald-400 whitespace-nowrap">
                          {formatCurrency(paid, currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#DC2626] dark:text-red-400 whitespace-nowrap">
                          {formatCurrency(rest, currency)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  inv.statut === 'En retard' ? 'bg-[#DC2626]' : 'bg-[#F59E0B]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono tabular-nums text-slate-500 w-8 text-right">
                              {Math.round(pct)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusLabel status={inv.statut} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => openPaymentModal(inv.clientId, inv)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Versement
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Modal (supports partial & full payments) */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Enregistrer un paiement client"
        subtitle="Enregistrez un règlement complet ou partiel lié à une facture ou un compte client."
        size="md"
      >
        <form onSubmit={handleSubmitPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Client *
            </label>
            <select
              required
              value={payForm.clientId}
              onChange={(e) => handlePaymentClientChange(e.target.value)}
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.entreprise} ({c.ville})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Facture à solder (optionnel)
            </label>
            <select
              value={payForm.invoiceId}
              onChange={(e) => handlePaymentInvoiceChange(e.target.value)}
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            >
              <option value="">Paiement libre / sans facture liée</option>
              {openInvoicesForFormClient.map((f) => {
                const rest = Math.max(
                  0,
                  (invoiceTotalsMap[f.id] || 0) - (f.montantPaye || 0)
                );
                return (
                  <option key={f.id} value={f.id}>
                    {f.id} — {f.objet} (Reste : {formatCurrency(rest, currency)})
                  </option>
                );
              })}
            </select>
            {selectedFormInvoice && (
              <div className="mt-2 flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
                <span className="text-slate-600 dark:text-slate-300">
                  Solde restant sur{' '}
                  <strong className="font-mono text-[#101B35] dark:text-white">
                    {selectedFormInvoice.id}
                  </strong>{' '}
                  :{' '}
                  <strong className="font-mono text-[#DC2626] dark:text-red-400">
                    {formatCurrency(selectedFormRemaining, currency)}
                  </strong>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setPayForm((p) => ({
                        ...p,
                        montant: Math.round(selectedFormRemaining * 0.5),
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 font-semibold text-[#2563EB] hover:bg-blue-50 cursor-pointer"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPayForm((p) => ({
                        ...p,
                        montant: Math.round(selectedFormRemaining),
                      }))
                    }
                    className="px-2 py-0.5 rounded bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 font-semibold text-[#16A34A] hover:bg-emerald-50 cursor-pointer"
                  >
                    Tout
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Montant encaissé ({currency}) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="1"
                value={payForm.montant || ''}
                onChange={(e) =>
                  setPayForm((p) => ({ ...p, montant: Math.max(0, Number(e.target.value)) }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm font-mono tabular-nums bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Date du paiement *
              </label>
              <input
                type="date"
                required
                value={payForm.datePaiement}
                onChange={(e) => setPayForm((p) => ({ ...p, datePaiement: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Méthode de paiement *
              </label>
              <select
                value={payForm.methode}
                onChange={(e) =>
                  setPayForm((p) => ({ ...p, methode: e.target.value as Payment['methode'] }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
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
                Référence (optionnel)
              </label>
              <input
                type="text"
                value={payForm.reference}
                onChange={(e) => setPayForm((p) => ({ ...p, reference: e.target.value }))}
                placeholder="Ex: VIR-2026-884"
                className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Note interne (optionnel)
            </label>
            <textarea
              rows={2}
              value={payForm.notes}
              onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Précisions sur l’acompte, le virement ou le reçu..."
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          {selectedFormInvoice && payForm.montant > 0 && (
            <div className="text-xs text-slate-600 dark:text-slate-300 px-3 py-2 rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800">
              {payForm.montant + 0.5 >= selectedFormRemaining ? (
                <span className="text-[#16A34A] dark:text-emerald-400 font-medium">
                  Cette facture passera au statut Payée (solde restant : 0 {currency}).
                </span>
              ) : (
                <span>
                  Paiement partiel — Nouveau solde restant sur {selectedFormInvoice.id} :{' '}
                  <strong className="font-mono text-[#101B35] dark:text-white">
                    {formatCurrency(Math.max(0, selectedFormRemaining - payForm.montant), currency)}
                  </strong>
                  .
                </span>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPayModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer"
            >
              Valider le paiement
            </button>
          </div>
        </form>
      </Modal>

      {/* Client Statement & History Modal */}
      <Modal
        open={!!statementClient}
        onClose={() => setStatementClient(null)}
        title={statementClient ? `Relevé — ${statementClient.entreprise}` : 'Relevé client'}
        subtitle={
          statementClient
            ? `${statementClient.prenomResponsable} ${statementClient.nomResponsable} · ${statementClient.email}`
            : undefined
        }
        size="xl"
      >
        {statementLedger && (
          <div className="space-y-6">
            {/* Summary row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total facturé TTC
                </div>
                <div className="mt-1 text-lg font-display font-bold text-[#101B35] dark:text-white tabular-nums">
                  {formatCurrency(statementLedger.totalFactureTTC, currency)}
                </div>
              </div>
              <div className="rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total encaissé (global)
                </div>
                <div className="mt-1 text-lg font-display font-bold text-[#16A34A] dark:text-emerald-400 tabular-nums">
                  {formatCurrency(
                    Math.max(statementLedger.totalPayeFactures, statementLedger.totalEncaisseGlobal),
                    currency
                  )}
                </div>
              </div>
              <div className="rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Solde restant dû
                </div>
                <div
                  className={`mt-1 text-lg font-display font-bold tabular-nums ${
                    statementLedger.soldeRestant > 0.5
                      ? 'text-[#DC2626] dark:text-red-400'
                      : 'text-[#16A34A] dark:text-emerald-400'
                  }`}
                >
                  {formatCurrency(statementLedger.soldeRestant, currency)}
                </div>
              </div>
            </div>

            {/* Invoices breakdown */}
            <div>
              <h3 className="text-sm font-display font-semibold text-[#101B35] dark:text-white mb-2.5">
                Factures & soldes ({statementLedger.activeInvoices.length})
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F5F7FB] dark:bg-[#0B1224] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2.5 px-3">Facture</th>
                      <th className="py-2.5 px-3">Échéance</th>
                      <th className="py-2.5 px-3 text-right">Total TTC</th>
                      <th className="py-2.5 px-3 text-right">Réglé</th>
                      <th className="py-2.5 px-3 text-right">Reste</th>
                      <th className="py-2.5 px-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {statementLedger.activeInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          Aucune facture active émise pour ce client.
                        </td>
                      </tr>
                    ) : (
                      statementLedger.activeInvoices.map((f) => {
                        const total = invoiceTotalsMap[f.id] || 0;
                        const paid = f.montantPaye || 0;
                        const rest = Math.max(0, total - paid);
                        return (
                          <tr key={f.id}>
                            <td className="py-2.5 px-3">
                              <div className="font-mono font-semibold text-[#101B35] dark:text-white">
                                {f.id}
                              </div>
                              <div className="text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                                {f.objet}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {formatDateFr(f.dateEcheance)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatCurrency(total, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#16A34A] dark:text-emerald-400">
                              {formatCurrency(paid, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[#DC2626] dark:text-red-400">
                              {formatCurrency(rest, currency)}
                            </td>
                            <td className="py-2.5 px-3">
                              <StatusLabel status={f.statut} />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Client payment history */}
            <div>
              <h3 className="text-sm font-display font-semibold text-[#101B35] dark:text-white mb-2.5">
                Historique des paiements ({statementLedger.clientPayments.length})
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F5F7FB] dark:bg-[#0B1224] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2.5 px-3">Référence</th>
                      <th className="py-2.5 px-3">Document</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Méthode</th>
                      <th className="py-2.5 px-3 text-right">Montant</th>
                      <th className="py-2.5 px-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {statementLedger.clientPayments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          Aucun paiement enregistré pour ce client.
                        </td>
                      </tr>
                    ) : (
                      statementLedger.clientPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#101B35] dark:text-white">
                            {p.reference}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                            {p.invoiceId || p.contractId || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatDateFr(p.datePaiement || p.dateEcheance)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            {p.methode}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                            {formatCurrency(p.montant, currency)}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusLabel status={p.statut} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  exportClientStatementPdf(
                    statementLedger.client,
                    data.invoices.filter((f) => f.clientId === statementLedger.client.id),
                    statementLedger.clientPayments,
                    data.settings
                  );
                  notify('Relevé PDF téléchargé');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-[#101B35] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#2563EB]" />
                Exporter relevé PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  const cid = statementLedger.client.id;
                  setStatementClient(null);
                  openPaymentModal(cid);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                Enregistrer un paiement
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Payment Confirmation Modal */}
      <ConfirmModal
        open={!!deletingPayment}
        onClose={() => setDeletingPayment(null)}
        onConfirm={() => {
          if (deletingPayment) {
            deletePayment(deletingPayment.id);
          }
        }}
        title="Supprimer ce paiement ?"
        description={
          deletingPayment
            ? deletingPayment.invoiceId && deletingPayment.statut === 'Encaissé'
              ? `Le paiement ${deletingPayment.reference} (${formatCurrency(deletingPayment.montant, currency)}) sera retiré et le solde de la facture ${deletingPayment.invoiceId} sera automatiquement réajusté.`
              : `Le paiement ${deletingPayment.reference} (${formatCurrency(deletingPayment.montant, currency)}) sera définitivement supprimé de l’historique.`
            : ''
        }
        confirmLabel="Supprimer"
      />
    </div>
  );
};
