import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  CheckCircle2,
  FileSpreadsheet,
  Download,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Contract, ContractStatus, Payment, PaymentFrequency } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, todayIso } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';

const CONTRACT_STATUSES: ContractStatus[] = [
  'En attente',
  'Actif',
  'Suspendu',
  'Terminé',
  'Résilié',
];

const FREQUENCIES: PaymentFrequency[] = [
  'Mensuel',
  'Trimestriel',
  'Semestriel',
  'Annuel',
  'Forfait unique',
];

export const Contracts: React.FC = () => {
  const {
    data,
    addContract,
    updateContract,
    deleteContract,
    addPayment,
    markPaymentCollected,
    deletePayment,
    notify,
  } = useApp();
  const currency = data.settings.devise || 'DH';

  const [tab, setTab] = useState<'contracts' | 'payments'>('contracts');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Tous');

  const [contractModal, setContractModal] = useState(false);
  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [deletingContract, setDeletingContract] = useState<Contract | null>(null);

  const [paymentModal, setPaymentModal] = useState(false);
  const [deletingPayment, setDeletingPayment] = useState<Payment | null>(null);

  const [cForm, setCForm] = useState<Omit<Contract, 'id'>>({
    clientId: data.clients[0]?.id || '',
    packId: data.packs[0]?.id || '',
    dateSouscription: todayIso(),
    dateDebut: todayIso(),
    dateFin: '2027-12-21',
    montantContrat: 36000,
    frequencePaiement: 'Trimestriel',
    statut: 'Actif',
    responsableId: data.staff[0]?.id || '',
  });

  const [pForm, setPForm] = useState<Omit<Payment, 'id'>>({
    contractId: data.contracts[0]?.id || '',
    clientId: data.contracts[0]?.clientId || '',
    montant: 15000,
    dateEcheance: todayIso(),
    datePaiement: todayIso(),
    statut: 'Encaissé',
    methode: 'Virement',
    reference: '',
  });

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

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.contracts.filter((c) => {
      if (statusFilter !== 'Tous' && c.statut !== statusFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        (clientMap[c.clientId] || '').toLowerCase().includes(q) ||
        (packMap[c.packId] || '').toLowerCase().includes(q) ||
        (staffMap[c.responsableId] || '').toLowerCase().includes(q)
      );
    });
  }, [data.contracts, search, statusFilter, clientMap, packMap, staffMap]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.payments.filter((p) => {
      if (statusFilter !== 'Tous' && p.statut !== statusFilter) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q) ||
        (clientMap[p.clientId] || '').toLowerCase().includes(q) ||
        p.contractId.toLowerCase().includes(q)
      );
    });
  }, [data.payments, search, statusFilter, clientMap]);

  const openCreateContract = () => {
    setEditingContractId(null);
    setCForm({
      clientId: data.clients[0]?.id || '',
      packId: data.packs[0]?.id || '',
      dateSouscription: todayIso(),
      dateDebut: todayIso(),
      dateFin: '2027-12-21',
      montantContrat: 36000,
      frequencePaiement: 'Trimestriel',
      statut: 'Actif',
      responsableId: data.staff[0]?.id || '',
    });
    setContractModal(true);
  };

  const openEditContract = (c: Contract) => {
    setEditingContractId(c.id);
    const { id: _id, ...rest } = c;
    setCForm(rest);
    setContractModal(true);
  };

  const handleSaveContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingContractId) {
      updateContract(editingContractId, cForm);
    } else {
      addContract(cForm);
    }
    setContractModal(false);
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    const contract = data.contracts.find((c) => c.id === pForm.contractId);
    addPayment({
      ...pForm,
      clientId: contract?.clientId || pForm.clientId,
      datePaiement: pForm.statut === 'Encaissé' ? pForm.datePaiement || todayIso() : null,
      reference: pForm.reference || `REF-${Date.now().toString().slice(-5)}`,
    });
    setPaymentModal(false);
  };

  const handleExportExcel = () => {
    if (tab === 'contracts') {
      exportToExcel(
        'expert_digital_contrats',
        'Contrats',
        filteredContracts.map((c) => ({
          ID: c.id,
          Client: clientMap[c.clientId] || '—',
          Pack: packMap[c.packId] || '—',
          Souscription: c.dateSouscription,
          Début: c.dateDebut,
          Fin: c.dateFin,
          Montant: c.montantContrat,
          Fréquence: c.frequencePaiement,
          Responsable: staffMap[c.responsableId] || '—',
          Statut: c.statut,
        }))
      );
    } else {
      exportToExcel(
        'expert_digital_paiements',
        'Paiements',
        filteredPayments.map((p) => ({
          ID: p.id,
          Référence: p.reference,
          Contrat: p.contractId,
          Client: clientMap[p.clientId] || '—',
          Montant: p.montant,
          Échéance: p.dateEcheance,
          'Date paiement': p.datePaiement || '—',
          Méthode: p.methode,
          Statut: p.statut,
        }))
      );
    }
    notify('Export Excel téléchargé');
  };

  const handleExportPdf = () => {
    if (tab === 'contracts') {
      exportToPdf(
        'Suivi des Contrats',
        `${filteredContracts.length} contrat(s)`,
        ['ID', 'Client', 'Pack', 'Période', 'Montant', 'Fréquence', 'Responsable', 'Statut'],
        filteredContracts.map((c) => [
          c.id,
          clientMap[c.clientId] || '—',
          packMap[c.packId] || '—',
          `${formatDateFr(c.dateDebut)} - ${formatDateFr(c.dateFin)}`,
          formatCurrency(c.montantContrat, currency),
          c.frequencePaiement,
          staffMap[c.responsableId] || '—',
          c.statut,
        ]),
        'expert_digital_contrats',
        data.settings.nomEntreprise
      );
    } else {
      exportToPdf(
        'Suivi des Paiements',
        `${filteredPayments.length} échéance(s)`,
        ['ID', 'Référence', 'Client', 'Contrat', 'Montant', 'Échéance', 'Méthode', 'Statut'],
        filteredPayments.map((p) => [
          p.id,
          p.reference,
          clientMap[p.clientId] || '—',
          p.contractId,
          formatCurrency(p.montant, currency),
          formatDateFr(p.dateEcheance),
          p.methode,
          p.statut,
        ]),
        'expert_digital_paiements',
        data.settings.nomEntreprise
      );
    }
    notify('Export PDF téléchargé');
  };

  const activeCount = data.contracts.filter((c) => c.statut === 'Actif').length;
  const activeValue = data.contracts
    .filter((c) => c.statut === 'Actif')
    .reduce((acc, c) => acc + c.montantContrat, 0);
  const collectedTotal = data.payments
    .filter((p) => p.statut === 'Encaissé')
    .reduce((acc, p) => acc + p.montant, 0);
  const pendingTotal = data.payments
    .filter((p) => p.statut !== 'Encaissé')
    .reduce((acc, p) => acc + p.montant, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Contrats & Abonnements
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {activeCount} contrats actifs ({formatCurrency(activeValue, currency)}) · Encaissé :{' '}
            <span className="font-mono font-semibold text-[#16A34A] dark:text-emerald-400 tabular-nums">
              {formatCurrency(collectedTotal, currency)}
            </span>{' '}
            · En attente :{' '}
            <span className="font-mono font-semibold text-[#D97706] dark:text-amber-400 tabular-nums">
              {formatCurrency(pendingTotal, currency)}
            </span>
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
          {tab === 'contracts' ? (
            <button
              type="button"
              onClick={openCreateContract}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nouveau contrat
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPaymentModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Enregistrer un paiement
            </button>
          )}
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => {
              setTab('contracts');
              setStatusFilter('Tous');
            }}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'contracts'
                ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Contrats ({data.contracts.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('payments');
              setStatusFilter('Tous');
            }}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'payments'
                ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Paiements ({data.payments.length})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'contracts' ? 'Rechercher un contrat, client, pack...' : 'Rechercher une référence, client...'}
              className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrer par statut"
            className="h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="Tous">Tous statuts</option>
            {tab === 'contracts'
              ? CONTRACT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))
              : ['Encaissé', 'En attente', 'En retard'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
          </select>
        </div>
      </div>

      {/* Tables */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'contracts' ? (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Contrat</th>
                  <th className="py-3 px-4 whitespace-nowrap">Client</th>
                  <th className="py-3 px-4 whitespace-nowrap">Pack</th>
                  <th className="py-3 px-4 whitespace-nowrap">Période</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Montant</th>
                  <th className="py-3 px-4 whitespace-nowrap">Fréquence</th>
                  <th className="py-3 px-4 whitespace-nowrap">Responsable</th>
                  <th className="py-3 px-4 whitespace-nowrap">Statut</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredContracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#101B35] dark:text-white whitespace-nowrap">
                      {c.id}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#101B35] dark:text-slate-100 whitespace-nowrap">
                      {clientMap[c.clientId] || 'Client supprimé'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {packMap[c.packId] || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {formatDateFr(c.dateDebut)} → {formatDateFr(c.dateFin)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#101B35] dark:text-white tabular-nums whitespace-nowrap">
                      {formatCurrency(c.montantContrat, currency)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {c.frequencePaiement}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {staffMap[c.responsableId] || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={c.statut} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditContract(c)}
                          title="Modifier"
                          aria-label={`Modifier ${c.id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B35] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingContract(c)}
                          title="Supprimer"
                          aria-label={`Supprimer ${c.id}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Référence</th>
                  <th className="py-3 px-4 whitespace-nowrap">Client</th>
                  <th className="py-3 px-4 whitespace-nowrap">Contrat</th>
                  <th className="py-3 px-4 whitespace-nowrap">Échéance</th>
                  <th className="py-3 px-4 whitespace-nowrap">Date paiement</th>
                  <th className="py-3 px-4 whitespace-nowrap">Méthode</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Montant</th>
                  <th className="py-3 px-4 whitespace-nowrap">Statut</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#101B35] dark:text-white whitespace-nowrap">
                      {p.reference}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#101B35] dark:text-slate-100 whitespace-nowrap">
                      {clientMap[p.clientId] || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {p.contractId}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {formatDateFr(p.dateEcheance)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {formatDateFr(p.datePaiement)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {p.methode}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#101B35] dark:text-white tabular-nums whitespace-nowrap">
                      {formatCurrency(p.montant, currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={p.statut} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {p.statut !== 'Encaissé' && (
                          <button
                            type="button"
                            onClick={() => markPaymentCollected(p.id)}
                            title="Marquer comme encaissé"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Encaisser
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingPayment(p)}
                          title="Supprimer"
                          aria-label={`Supprimer ${p.reference}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add/Edit Contract Modal */}
      <Modal
        open={contractModal}
        onClose={() => setContractModal(false)}
        title={editingContractId ? 'Modifier le contrat' : 'Nouveau contrat'}
        size="lg"
      >
        <form onSubmit={handleSaveContract} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Client</span>
              <select
                value={cForm.clientId}
                onChange={(e) => setCForm({ ...cForm, clientId: e.target.value })}
                className={inputCls}
              >
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.entreprise}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Pack choisi</span>
              <select
                value={cForm.packId}
                onChange={(e) => setCForm({ ...cForm, packId: e.target.value })}
                className={inputCls}
              >
                {data.packs.map((p) => (
                  <option key={p.id} value={p.id}>{p.nom}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date de souscription</span>
              <input
                type="date"
                value={cForm.dateSouscription}
                onChange={(e) => setCForm({ ...cForm, dateSouscription: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Montant ({currency})</span>
              <input
                type="number"
                min={0}
                value={cForm.montantContrat}
                onChange={(e) => setCForm({ ...cForm, montantContrat: Number(e.target.value) })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date de début</span>
              <input
                type="date"
                value={cForm.dateDebut}
                onChange={(e) => setCForm({ ...cForm, dateDebut: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Date de fin</span>
              <input
                type="date"
                value={cForm.dateFin}
                onChange={(e) => setCForm({ ...cForm, dateFin: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fréquence de paiement</span>
              <select
                value={cForm.frequencePaiement}
                onChange={(e) => setCForm({ ...cForm, frequencePaiement: e.target.value as PaymentFrequency })}
                className={inputCls}
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Statut du contrat</span>
              <select
                value={cForm.statut}
                onChange={(e) => setCForm({ ...cForm, statut: e.target.value as ContractStatus })}
                className={inputCls}
              >
                {CONTRACT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Responsable du suivi</span>
              <select
                value={cForm.responsableId}
                onChange={(e) => setCForm({ ...cForm, responsableId: e.target.value })}
                className={inputCls}
              >
                {data.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.prenom} {s.nom} — {s.poste}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setContractModal(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Payment Modal */}
      <Modal
        open={paymentModal}
        onClose={() => setPaymentModal(false)}
        title="Enregistrer un paiement"
        size="md"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Contrat associé</span>
            <select
              value={pForm.contractId}
              onChange={(e) => setPForm({ ...pForm, contractId: e.target.value })}
              className={inputCls}
            >
              {data.contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} — {clientMap[c.clientId] || ''}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Montant ({currency})</span>
              <input
                type="number"
                min={0}
                required
                value={pForm.montant}
                onChange={(e) => setPForm({ ...pForm, montant: Number(e.target.value) })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Méthode</span>
              <select
                value={pForm.methode}
                onChange={(e) => setPForm({ ...pForm, methode: e.target.value as Payment['methode'] })}
                className={inputCls}
              >
                <option value="Virement">Virement</option>
                <option value="Chèque">Chèque</option>
                <option value="Carte bancaire">Carte bancaire</option>
                <option value="Espèces">Espèces</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Échéance</span>
              <input
                type="date"
                value={pForm.dateEcheance}
                onChange={(e) => setPForm({ ...pForm, dateEcheance: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Statut</span>
              <select
                value={pForm.statut}
                onChange={(e) => setPForm({ ...pForm, statut: e.target.value as Payment['statut'] })}
                className={inputCls}
              >
                <option value="Encaissé">Encaissé</option>
                <option value="En attente">En attente</option>
                <option value="En retard">En retard</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Référence bancaire</span>
            <input
              value={pForm.reference}
              onChange={(e) => setPForm({ ...pForm, reference: e.target.value })}
              placeholder="Ex : VIR-2612-104"
              className={inputCls}
            />
          </label>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setPaymentModal(false)} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingContract)}
        onClose={() => setDeletingContract(null)}
        onConfirm={() => deletingContract && deleteContract(deletingContract.id)}
        title="Supprimer ce contrat ?"
        description={
          deletingContract
            ? `La suppression du contrat ${deletingContract.id} retirera également ses paiements liés.`
            : ''
        }
      />

      <ConfirmModal
        open={Boolean(deletingPayment)}
        onClose={() => setDeletingPayment(null)}
        onConfirm={() => deletingPayment && deletePayment(deletingPayment.id)}
        title="Supprimer ce paiement ?"
        description={
          deletingPayment
            ? `Voulez-vous vraiment supprimer l’écriture de paiement ${deletingPayment.reference} ?`
            : ''
        }
      />
    </div>
  );
};

const inputCls =
  'w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]';
