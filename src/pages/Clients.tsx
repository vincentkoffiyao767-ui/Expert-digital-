import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Download,
  FileSpreadsheet,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Client, ClientStatus } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, todayIso } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';

type SortKey = 'id' | 'entreprise' | 'montantContrat' | 'dateInscription';

export const Clients: React.FC = () => {
  const { data, addClient, updateClient, deleteClient, notify } = useApp();
  const currency = data.settings.devise || 'DH';

  const defaultPackId = data.packs[0]?.id || 'pack-social';

  const emptyForm: Omit<Client, 'id'> = {
    entreprise: '',
    nomResponsable: '',
    prenomResponsable: '',
    telephone: '',
    email: '',
    adresse: '',
    ville: 'Casablanca',
    pays: 'Maroc',
    secteur: '',
    dateInscription: todayIso(),
    packId: defaultPackId,
    montantContrat: data.packs[0]?.prixMensuel * 6 || 30000,
    dateDebut: todayIso(),
    dateFin: '2027-12-21',
    statut: 'Actif',
    notes: '',
  };

  const [search, setSearch] = useState('');
  const [packFilter, setPackFilter] = useState('Tous');
  const [statusFilter, setStatusFilter] = useState('Tous');
  const [sortKey, setSortKey] = useState<SortKey>('dateInscription');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 7;

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Client, 'id'>>(emptyForm);
  const [viewing, setViewing] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState<Client | null>(null);

  const packNameById = useMemo(() => {
    const map: Record<string, string> = {};
    data.packs.forEach((p) => {
      map[p.id] = p.nom;
    });
    return map;
  }, [data.packs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.clients
      .filter((c) => {
        if (packFilter !== 'Tous' && c.packId !== packFilter) return false;
        if (statusFilter !== 'Tous' && c.statut !== statusFilter) return false;
        if (!q) return true;
        return (
          c.id.toLowerCase().includes(q) ||
          c.entreprise.toLowerCase().includes(q) ||
          `${c.prenomResponsable} ${c.nomResponsable}`.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.ville.toLowerCase().includes(q) ||
          c.secteur.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let comp = 0;
        if (sortKey === 'montantContrat') {
          comp = a.montantContrat - b.montantContrat;
        } else {
          comp = String(a[sortKey]).localeCompare(String(b[sortKey]), 'fr');
        }
        return sortDir === 'asc' ? comp : -comp;
      });
  }, [data.clients, search, packFilter, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditingId(client.id);
    const { id: _id, ...rest } = client;
    setForm(rest);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.entreprise.trim() || !form.email.trim()) {
      notify('Veuillez saisir le nom du client et son e-mail.', 'error');
      return;
    }
    if (editingId) {
      updateClient(editingId, form);
    } else {
      addClient(form);
    }
    setFormOpen(false);
    setPage(1);
  };

  const handleExportExcel = () => {
    exportToExcel(
      'expert_digital_clients',
      'Clients',
      filtered.map((c) => ({
        ID: c.id,
        Client: c.entreprise,
        Responsable: `${c.prenomResponsable} ${c.nomResponsable}`,
        Téléphone: c.telephone,
        'E-mail': c.email,
        Ville: c.ville,
        Pays: c.pays,
        Secteur: c.secteur,
        Pack: packNameById[c.packId] || '—',
        'Montant contrat': c.montantContrat,
        'Date début': c.dateDebut,
        'Date fin': c.dateFin,
        Statut: c.statut,
      }))
    );
    notify('Export Excel des clients téléchargé');
  };

  const handleExportPdf = () => {
    exportToPdf(
      'Portefeuille Clients',
      `${filtered.length} client(s)`,
      ['ID', 'Client', 'Responsable', 'Téléphone', 'E-mail', 'Pack', 'Montant', 'Statut'],
      filtered.map((c) => [
        c.id,
        c.entreprise,
        `${c.prenomResponsable} ${c.nomResponsable}`,
        c.telephone,
        c.email,
        packNameById[c.packId] || '—',
        formatCurrency(c.montantContrat, currency),
        c.statut,
      ]),
      'expert_digital_clients',
      data.settings.nomEntreprise
    );
    notify('Export PDF des clients téléchargé');
  };

  const portfolioTotal = filtered.reduce((acc, c) => acc + c.montantContrat, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Clients
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {data.clients.length} comptes · {data.clients.filter((c) => c.statut === 'Actif').length} actifs · Valeur filtrée :{' '}
            <span className="font-mono font-semibold text-[#101B35] dark:text-slate-200 tabular-nums">
              {formatCurrency(portfolioTotal, currency)}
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
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nouveau client
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Rechercher par ID, entreprise, responsable, e-mail, ville..."
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:w-auto">
          <select
            value={packFilter}
            onChange={(e) => {
              setPackFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par pack"
            className="h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="Tous">Tous les packs</option>
            {data.packs.map((p) => (
              <option key={p.id} value={p.id}>{p.nom}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par statut"
            className="h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="Tous">Tous statuts</option>
            <option value="Prospect">Prospect</option>
            <option value="Actif">Actif</option>
            <option value="En attente">En attente</option>
            <option value="Inactif">Inactif</option>
          </select>
        </div>
      </div>

      {/* Table: ID | Client | Responsable | Téléphone | E-mail | Pack | Montant | Statut | Actions */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">
                  <button type="button" onClick={() => toggleSort('id')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    ID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button type="button" onClick={() => toggleSort('entreprise')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    Client <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Responsable</th>
                <th className="py-3 px-4 whitespace-nowrap">Téléphone</th>
                <th className="py-3 px-4 whitespace-nowrap">E-mail</th>
                <th className="py-3 px-4 whitespace-nowrap">Pack</th>
                <th className="py-3 px-4 text-right">
                  <button type="button" onClick={() => toggleSort('montantContrat')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    Montant <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Statut</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Aucun client ne correspond à votre recherche.
                  </td>
                </tr>
              ) : (
                paginated.map((client) => (
                  <tr
                    key={client.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {client.id}
                    </td>
                    <td className="py-3 px-4 min-w-[180px]">
                      <div className="font-semibold text-[#101B35] dark:text-white truncate">
                        {client.entreprise}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {client.secteur || client.ville} · {client.ville}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {client.prenomResponsable} {client.nomResponsable}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {client.telephone}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {client.email}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {packNameById[client.packId] || 'Non défini'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#101B35] dark:text-white tabular-nums whitespace-nowrap">
                      {formatCurrency(client.montantContrat, currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={client.statut} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(client)}
                          title="Voir la fiche"
                          aria-label={`Voir ${client.entreprise}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(client)}
                          title="Modifier"
                          aria-label={`Modifier ${client.entreprise}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B35] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(client)}
                          title="Supprimer"
                          aria-label={`Supprimer ${client.entreprise}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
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

        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {filtered.length} client(s) · Page {page} sur {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Page précédente"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Page suivante"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Modifier la fiche client' : 'Enregistrer un nouveau client'}
        subtitle="Les statistiques du tableau de bord seront actualisées automatiquement."
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Entreprise / Client *" className="sm:col-span-2">
              <input
                required
                value={form.entreprise}
                onChange={(e) => setForm({ ...form, entreprise: e.target.value })}
                className={inputCls}
                placeholder="Ex : Atlas Immobilier Prestige"
              />
            </Field>
            <Field label="Secteur d’activité">
              <input
                value={form.secteur}
                onChange={(e) => setForm({ ...form, secteur: e.target.value })}
                className={inputCls}
                placeholder="Ex : Immobilier"
              />
            </Field>
            <Field label="Nom du responsable">
              <input
                value={form.nomResponsable}
                onChange={(e) => setForm({ ...form, nomResponsable: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Prénom du responsable">
              <input
                value={form.prenomResponsable}
                onChange={(e) => setForm({ ...form, prenomResponsable: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Téléphone *">
              <input
                required
                value={form.telephone}
                onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                className={inputCls}
                placeholder="+212 5..."
              />
            </Field>
            <Field label="Adresse e-mail *">
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Ville">
              <input
                value={form.ville}
                onChange={(e) => setForm({ ...form, ville: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Pays">
              <input
                value={form.pays}
                onChange={(e) => setForm({ ...form, pays: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Adresse" className="sm:col-span-2">
              <input
                value={form.adresse}
                onChange={(e) => setForm({ ...form, adresse: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Date d’inscription">
              <input
                type="date"
                value={form.dateInscription}
                onChange={(e) => setForm({ ...form, dateInscription: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Pack souscrit">
              <select
                value={form.packId}
                onChange={(e) => setForm({ ...form, packId: e.target.value })}
                className={inputCls}
              >
                {data.packs.map((p) => (
                  <option key={p.id} value={p.id}>{p.nom}</option>
                ))}
              </select>
            </Field>
            <Field label={`Montant du contrat (${currency})`}>
              <input
                type="number"
                min={0}
                value={form.montantContrat}
                onChange={(e) => setForm({ ...form, montantContrat: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
            <Field label="Statut">
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as ClientStatus })}
                className={inputCls}
              >
                <option value="Prospect">Prospect</option>
                <option value="Actif">Actif</option>
                <option value="En attente">En attente</option>
                <option value="Inactif">Inactif</option>
              </select>
            </Field>
            <Field label="Date de début">
              <input
                type="date"
                value={form.dateDebut}
                onChange={(e) => setForm({ ...form, dateDebut: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Date de fin">
              <input
                type="date"
                value={form.dateFin}
                onChange={(e) => setForm({ ...form, dateFin: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Notes complémentaires" className="sm:col-span-2 lg:col-span-3">
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full p-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                placeholder="Contexte, objectifs, échéances clés..."
              />
            </Field>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingId ? 'Enregistrer' : 'Créer le client'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title="Fiche client"
        size="lg"
      >
        {viewing && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-slate-400">{viewing.id}</div>
                <h3 className="text-xl font-display font-bold text-[#101B35] dark:text-white mt-0.5">
                  {viewing.entreprise}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {viewing.secteur} · {viewing.ville}, {viewing.pays}
                </p>
              </div>
              <StatusLabel status={viewing.statut} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
              <DetailItem label="Responsable" value={`${viewing.prenomResponsable} ${viewing.nomResponsable}`} />
              <DetailItem label="Pack souscrit" value={packNameById[viewing.packId] || '—'} />
              <DetailItem label="Téléphone" value={viewing.telephone} mono />
              <DetailItem label="E-mail" value={viewing.email} />
              <DetailItem label="Adresse" value={viewing.adresse} />
              <DetailItem label="Montant du contrat" value={formatCurrency(viewing.montantContrat, currency)} mono />
              <DetailItem label="Inscription" value={formatDateFr(viewing.dateInscription)} />
              <DetailItem label="Période du contrat" value={`${formatDateFr(viewing.dateDebut)} → ${formatDateFr(viewing.dateFin)}`} />
            </div>

            {viewing.notes && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Notes complémentaires
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {viewing.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteClient(deleting.id)}
        title="Supprimer ce client ?"
        description={
          deleting
            ? `La suppression de ${deleting.entreprise} retirera également ses contrats et paiements associés. Souhaitez-vous continuer ?`
            : ''
        }
      />
    </div>
  );
};

const inputCls =
  'w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]';

const Field: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({
  label,
  className = '',
  children,
}) => (
  <label className={`block space-y-1.5 ${className}`}>
    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>
    {children}
  </label>
);

const DetailItem: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => (
  <div>
    <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
    <div className={`mt-0.5 font-medium text-[#101B35] dark:text-white ${mono ? 'font-mono tabular-nums' : ''}`}>
      {value || '—'}
    </div>
  </div>
);
