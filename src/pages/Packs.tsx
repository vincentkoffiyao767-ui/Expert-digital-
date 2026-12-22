import React, { useState } from 'react';
import {
  Share2,
  Globe,
  SearchCheck,
  Megaphone,
  Layers,
  Check,
  Eye,
  Pencil,
  UserPlus,
  Trash2,
  Plus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Pack, PackStatus } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, todayIso } from '../utils/format';

function getPackIcon(slug: Pack['slug']) {
  if (slug === 'social') return Share2;
  if (slug === 'web') return Globe;
  if (slug === 'seo') return SearchCheck;
  if (slug === 'sea') return Megaphone;
  return Layers;
}

const COLORS = ['#2563EB', '#101B35', '#16A34A', '#F59E0B', '#6366F1', '#DC2626'];

export const Packs: React.FC = () => {
  const { data, addPack, updatePack, deletePack, assignPackToClient, notify } = useApp();
  const currency = data.settings.devise || 'DH';

  const [viewing, setViewing] = useState<Pack | null>(null);
  const [editing, setEditing] = useState<Pack | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Pack | null>(null);
  const [assigning, setAssigning] = useState<Pack | null>(null);

  const [form, setForm] = useState({
    nom: '',
    description: '',
    prestationsText: '',
    prixMensuel: 10000,
    statut: 'Actif' as PackStatus,
    couleur: '#2563EB',
  });

  const [assignForm, setAssignForm] = useState({
    clientId: '',
    montantContrat: 0,
    dateDebut: todayIso(),
    dateFin: '2027-12-21',
    responsableId: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      nom: '',
      description: '',
      prestationsText: '',
      prixMensuel: 9000,
      statut: 'Actif',
      couleur: '#2563EB',
    });
    setCreating(true);
  };

  const openEdit = (pack: Pack) => {
    setCreating(false);
    setEditing(pack);
    setForm({
      nom: pack.nom,
      description: pack.description,
      prestationsText: pack.prestations.join('\n'),
      prixMensuel: pack.prixMensuel,
      statut: pack.statut,
      couleur: pack.couleur,
    });
  };

  const openAssign = (pack: Pack) => {
    setAssigning(pack);
    setAssignForm({
      clientId: data.clients[0]?.id || '',
      montantContrat: pack.prixMensuel * 6,
      dateDebut: todayIso(),
      dateFin: '2027-06-21',
      responsableId: data.staff.find((s) => s.statut === 'Actif')?.id || '',
    });
  };

  const handleSavePack = (e: React.FormEvent) => {
    e.preventDefault();
    const prestations = form.prestationsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (!form.nom.trim()) {
      notify('Le nom du pack est obligatoire.', 'error');
      return;
    }

    if (editing) {
      updatePack(editing.id, {
        nom: form.nom,
        description: form.description,
        prestations,
        prixMensuel: form.prixMensuel,
        statut: form.statut,
        couleur: form.couleur,
      });
      setEditing(null);
    } else {
      addPack({
        nom: form.nom,
        slug: 'custom',
        description: form.description,
        prestations,
        prixMensuel: form.prixMensuel,
        statut: form.statut,
        couleur: form.couleur,
      });
      setCreating(false);
    }
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigning || !assignForm.clientId) return;
    assignPackToClient(
      assigning.id,
      assignForm.clientId,
      assignForm.montantContrat,
      assignForm.dateDebut,
      assignForm.dateFin,
      assignForm.responsableId
    );
    setAssigning(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Nos Packs
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configurez les offres, tarifs et prestations d’EXPERT DIGITAL · {data.packs.length} pack(s) au catalogue
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Nouveau pack
        </button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {data.packs.map((pack) => {
          const Icon = getPackIcon(pack.slug);
          const clientsCount = data.clients.filter((c) => c.packId === pack.id).length;
          const totalRev = data.contracts
            .filter((c) => c.packId === pack.id && c.statut !== 'Résilié')
            .reduce((acc, c) => acc + c.montantContrat, 0);

          return (
            <article
              key={pack.id}
              className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center text-white"
                      style={{ backgroundColor: pack.couleur }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-display font-bold text-[#101B35] dark:text-white leading-tight">
                        {pack.nom}
                      </h2>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums font-medium">{clientsCount} client(s)</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatCurrency(totalRev, currency)} CA</span>
                      </div>
                    </div>
                  </div>
                  <StatusLabel status={pack.statut} />
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pack.description}
                </p>

                <div className="flex items-baseline gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-2xl font-display font-bold text-[#101B35] dark:text-white font-mono tabular-nums">
                    {formatCurrency(pack.prixMensuel, currency)}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {pack.slug === 'web' ? 'à partir de / projet' : '/ mois HT'}
                  </span>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-1">
                  {pack.prestations.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: pack.couleur }}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openAssign(pack)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Attribuer à un client
                </button>
                <button
                  type="button"
                  onClick={() => setViewing(pack)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Détails
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(pack)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(pack)}
                  aria-label={`Supprimer ${pack.nom}`}
                  className="ml-auto p-2 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create / Edit Pack Modal */}
      <Modal
        open={creating || Boolean(editing)}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        title={editing ? 'Modifier le pack' : 'Créer un nouveau pack'}
        size="lg"
      >
        <form onSubmit={handleSavePack} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nom du pack *</span>
            <input
              required
              value={form.nom}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full p-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tarif ({currency})
              </span>
              <input
                type="number"
                min={0}
                value={form.prixMensuel}
                onChange={(e) => setForm({ ...form, prixMensuel: Number(e.target.value) })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Statut</span>
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as PackStatus })}
                className={inputCls}
              >
                <option value="Actif">Actif</option>
                <option value="Brouillon">Brouillon</option>
                <option value="Archivé">Archivé</option>
              </select>
            </label>
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Couleur d’accent</span>
            <div className="flex items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm({ ...form, couleur: c })}
                  aria-label={`Choisir la couleur ${c}`}
                  className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                    form.couleur === c ? 'ring-2 ring-offset-2 ring-[#2563EB] scale-105' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Prestations incluses (une par ligne)
            </span>
            <textarea
              rows={6}
              value={form.prestationsText}
              onChange={(e) => setForm({ ...form, prestationsText: e.target.value })}
              className="w-full p-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
              placeholder="Audit initial&#10;Stratégie digitale&#10;Reporting mensuel"
            />
          </label>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditing(null);
              }}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Pack to Client Modal */}
      <Modal
        open={Boolean(assigning)}
        onClose={() => setAssigning(null)}
        title={`Attribuer « ${assigning?.nom || ''} »`}
        subtitle="Cette action met à jour le client et crée un nouveau contrat actif."
        size="md"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Client</span>
            <select
              required
              value={assignForm.clientId}
              onChange={(e) => setAssignForm({ ...assignForm, clientId: e.target.value })}
              className={inputCls}
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>{c.entreprise} ({c.id})</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Montant total du contrat ({currency})
            </span>
            <input
              type="number"
              min={0}
              required
              value={assignForm.montantContrat}
              onChange={(e) => setAssignForm({ ...assignForm, montantContrat: Number(e.target.value) })}
              className={inputCls}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Début</span>
              <input
                type="date"
                required
                value={assignForm.dateDebut}
                onChange={(e) => setAssignForm({ ...assignForm, dateDebut: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fin</span>
              <input
                type="date"
                required
                value={assignForm.dateFin}
                onChange={(e) => setAssignForm({ ...assignForm, dateFin: e.target.value })}
                className={inputCls}
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Responsable du suivi</span>
            <select
              value={assignForm.responsableId}
              onChange={(e) => setAssignForm({ ...assignForm, responsableId: e.target.value })}
              className={inputCls}
            >
              {data.staff.map((s) => (
                <option key={s.id} value={s.id}>{s.prenom} {s.nom} — {s.poste}</option>
              ))}
            </select>
          </label>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setAssigning(null)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              Confirmer l’attribution
            </button>
          </div>
        </form>
      </Modal>

      {/* View Pack Details Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.nom || 'Détails du pack'}
        size="md"
      >
        {viewing && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <StatusLabel status={viewing.statut} />
              <span className="font-mono text-lg font-bold text-[#101B35] dark:text-white tabular-nums">
                {formatCurrency(viewing.prixMensuel, currency)}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {viewing.description}
            </p>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                Prestations incluses ({viewing.prestations.length})
              </div>
              <ul className="space-y-2">
                {viewing.prestations.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-sm text-[#101B35] dark:text-slate-100">
                    <Check className="w-4 h-4 shrink-0" style={{ color: viewing.couleur }} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Clients associés
              </div>
              {data.clients.filter((c) => c.packId === viewing.id).length === 0 ? (
                <p className="text-xs text-slate-400">Aucun client associé pour le moment.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {data.clients
                    .filter((c) => c.packId === viewing.id)
                    .map((c) => (
                      <li key={c.id} className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                        <span>{c.entreprise}</span>
                        <StatusLabel status={c.statut} />
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deletePack(deleting.id)}
        title="Supprimer ce pack ?"
        description={
          deleting
            ? `Voulez-vous vraiment supprimer le pack « ${deleting.nom} » du catalogue ?`
            : ''
        }
      />
    </div>
  );
};

const inputCls =
  'w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]';
