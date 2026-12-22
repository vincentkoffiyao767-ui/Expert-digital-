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
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ContractType, Gender, StaffMember, StaffStatus } from '../types';
import { Avatar } from '../components/ui/Avatar';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, todayIso } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';

const EMPTY_FORM: Omit<StaffMember, 'id'> = {
  photo: '',
  nom: '',
  prenom: '',
  sexe: 'Homme',
  dateNaissance: '1994-01-01',
  telephone: '',
  email: '',
  adresse: '',
  ville: 'Casablanca',
  poste: '',
  departement: 'Social Media',
  dateEmbauche: todayIso(),
  typeContrat: 'CDI',
  salaireMensuel: 12000,
  statut: 'Actif',
};

const DEPARTEMENTS = [
  'Social Media',
  'Développement Web',
  'SEO & Contenu',
  'Acquisition Payante',
  'Création & Design',
  'Commercial',
  'Direction',
];

type SortKey = 'nom' | 'poste' | 'departement' | 'dateEmbauche' | 'salaireMensuel';

export const Staff: React.FC = () => {
  const { data, addStaff, updateStaff, deleteStaff, notify } = useApp();
  const currency = data.settings.devise || 'DH';

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('Tous');
  const [posteFilter, setPosteFilter] = useState('Tous');
  const [statusFilter, setStatusFilter] = useState('Tous');
  const [sortKey, setSortKey] = useState<SortKey>('nom');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<StaffMember, 'id'>>(EMPTY_FORM);
  const [viewing, setViewing] = useState<StaffMember | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);

  const uniquePostes = useMemo(
    () => Array.from(new Set(data.staff.map((s) => s.poste))).sort(),
    [data.staff]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.staff
      .filter((s) => {
        if (deptFilter !== 'Tous' && s.departement !== deptFilter) return false;
        if (posteFilter !== 'Tous' && s.poste !== posteFilter) return false;
        if (statusFilter !== 'Tous' && s.statut !== statusFilter) return false;
        if (!q) return true;
        return (
          `${s.prenom} ${s.nom}`.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.poste.toLowerCase().includes(q) ||
          s.departement.toLowerCase().includes(q) ||
          s.ville.toLowerCase().includes(q) ||
          s.telephone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let comp = 0;
        if (sortKey === 'salaireMensuel') {
          comp = a.salaireMensuel - b.salaireMensuel;
        } else {
          comp = String(a[sortKey]).localeCompare(String(b[sortKey]), 'fr');
        }
        return sortDir === 'asc' ? comp : -comp;
      });
  }, [data.staff, search, deptFilter, posteFilter, statusFilter, sortKey, sortDir]);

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
    setForm({ ...EMPTY_FORM, dateEmbauche: todayIso() });
    setFormOpen(true);
  };

  const openEdit = (member: StaffMember) => {
    setEditingId(member.id);
    const { id: _id, ...rest } = member;
    setForm(rest);
    setFormOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      notify('Image trop volumineuse (max 1,5 Mo)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, photo: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nom.trim() || !form.prenom.trim() || !form.email.trim()) {
      notify('Veuillez remplir le nom, le prénom et l’e-mail.', 'error');
      return;
    }
    if (editingId) {
      updateStaff(editingId, form);
    } else {
      addStaff(form);
    }
    setFormOpen(false);
    setPage(1);
  };

  const handleExportExcel = () => {
    exportToExcel(
      'expert_digital_personnel',
      'Personnel',
      filtered.map((s) => ({
        ID: s.id,
        Prénom: s.prenom,
        Nom: s.nom,
        Sexe: s.sexe,
        Poste: s.poste,
        Département: s.departement,
        Téléphone: s.telephone,
        'E-mail': s.email,
        Ville: s.ville,
        Contrat: s.typeContrat,
        'Salaire mensuel': s.salaireMensuel,
        'Date d’embauche': s.dateEmbauche,
        Statut: s.statut,
      }))
    );
    notify('Export Excel du personnel téléchargé');
  };

  const handleExportPdf = () => {
    exportToPdf(
      'Annuaire du Personnel',
      `${filtered.length} collaborateur(s)`,
      ['ID', 'Nom complet', 'Poste', 'Département', 'Téléphone', 'E-mail', 'Embauche', 'Statut'],
      filtered.map((s) => [
        s.id,
        `${s.prenom} ${s.nom}`,
        s.poste,
        s.departement,
        s.telephone,
        s.email,
        formatDateFr(s.dateEmbauche),
        s.statut,
      ]),
      'expert_digital_personnel',
      data.settings.nomEntreprise
    );
    notify('Export PDF du personnel téléchargé');
  };

  const totalPayroll = data.staff
    .filter((s) => s.statut === 'Actif')
    .reduce((acc, s) => acc + s.salaireMensuel, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Personnels Expert Digital
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {data.staff.length} collaborateurs · {data.staff.filter((s) => s.statut === 'Actif').length} actifs · Masse salariale active :{' '}
            <span className="font-mono font-semibold text-[#101B35] dark:text-slate-200 tabular-nums">
              {formatCurrency(totalPayroll, currency)}/mois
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
            Ajouter un membre
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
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
            placeholder="Rechercher par nom, poste, e-mail, ville..."
            className="w-full h-10 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:w-auto">
          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par département"
            className="h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="Tous">Tous départements</option>
            {DEPARTEMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={posteFilter}
            onChange={(e) => {
              setPosteFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par poste"
            className="h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
          >
            <option value="Tous">Tous les postes</option>
            {uniquePostes.map((p) => (
              <option key={p} value={p}>{p}</option>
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
            <option value="Actif">Actif</option>
            <option value="Inactif">Inactif</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4">
                  <button type="button" onClick={() => toggleSort('nom')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    Collaborateur <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button type="button" onClick={() => toggleSort('poste')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    Poste <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button type="button" onClick={() => toggleSort('departement')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    Département <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Téléphone</th>
                <th className="py-3 px-4 whitespace-nowrap">E-mail</th>
                <th className="py-3 px-4">
                  <button type="button" onClick={() => toggleSort('dateEmbauche')} className="inline-flex items-center gap-1 hover:text-[#101B35] dark:hover:text-white cursor-pointer whitespace-nowrap">
                    Embauche <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Statut</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Aucun collaborateur ne correspond à vos critères.
                  </td>
                </tr>
              ) : (
                paginated.map((member) => (
                  <tr
                    key={member.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[180px]">
                        <Avatar src={member.photo} firstName={member.prenom} lastName={member.nom} size="md" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#101B35] dark:text-white truncate">
                            {member.prenom} {member.nom}
                          </div>
                          <div className="text-xs font-mono text-slate-400 tabular-nums">
                            {member.id} · {member.typeContrat}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {member.poste}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {member.departement}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {member.telephone}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {member.email}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {formatDateFr(member.dateEmbauche)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={member.statut} />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(member)}
                          title="Voir la fiche"
                          aria-label={`Voir ${member.prenom} ${member.nom}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(member)}
                          title="Modifier"
                          aria-label={`Modifier ${member.prenom} ${member.nom}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B35] hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(member)}
                          title="Supprimer"
                          aria-label={`Supprimer ${member.prenom} ${member.nom}`}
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

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {filtered.length} résultat(s) · Page {page} sur {totalPages}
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
        title={editingId ? 'Modifier le collaborateur' : 'Nouveau membre du personnel'}
        subtitle="Renseignez l’ensemble des informations administratives et contractuelles."
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Photo upload row */}
          <div className="flex items-center gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <Avatar src={form.photo} firstName={form.prenom || 'N'} lastName={form.nom || 'P'} size="xl" />
            <div className="space-y-2">
              <div className="text-sm font-semibold text-[#101B35] dark:text-white">Photo de profil</div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-slate-700 dark:text-slate-200">
                  <Upload className="w-3.5 h-3.5" />
                  Importer une image
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {form.photo && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, photo: '' }))}
                    className="text-xs text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Retirer
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Field label="Nom *">
              <input
                required
                value={form.nom}
                onChange={(e) => setForm({ ...form, nom: e.target.value })}
                className={inputCls}
                placeholder="Ex : Berrada"
              />
            </Field>
            <Field label="Prénom *">
              <input
                required
                value={form.prenom}
                onChange={(e) => setForm({ ...form, prenom: e.target.value })}
                className={inputCls}
                placeholder="Ex : Salma"
              />
            </Field>
            <Field label="Sexe">
              <select
                value={form.sexe}
                onChange={(e) => setForm({ ...form, sexe: e.target.value as Gender })}
                className={inputCls}
              >
                <option value="Homme">Homme</option>
                <option value="Femme">Femme</option>
              </select>
            </Field>
            <Field label="Date de naissance">
              <input
                type="date"
                value={form.dateNaissance}
                onChange={(e) => setForm({ ...form, dateNaissance: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Téléphone *">
              <input
                required
                value={form.telephone}
                onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                className={inputCls}
                placeholder="+212 6..."
              />
            </Field>
            <Field label="E-mail *">
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
                placeholder="prenom@expertdigital.ma"
              />
            </Field>
            <Field label="Adresse" className="sm:col-span-2">
              <input
                value={form.adresse}
                onChange={(e) => setForm({ ...form, adresse: e.target.value })}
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
            <Field label="Poste occupé *">
              <input
                required
                value={form.poste}
                onChange={(e) => setForm({ ...form, poste: e.target.value })}
                className={inputCls}
                placeholder="Ex : Consultante SEO"
              />
            </Field>
            <Field label="Département">
              <select
                value={form.departement}
                onChange={(e) => setForm({ ...form, departement: e.target.value })}
                className={inputCls}
              >
                {DEPARTEMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </Field>
            <Field label="Date d’embauche">
              <input
                type="date"
                value={form.dateEmbauche}
                onChange={(e) => setForm({ ...form, dateEmbauche: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Type de contrat">
              <select
                value={form.typeContrat}
                onChange={(e) => setForm({ ...form, typeContrat: e.target.value as ContractType })}
                className={inputCls}
              >
                <option value="CDI">CDI</option>
                <option value="CDD">CDD</option>
                <option value="Freelance">Freelance</option>
                <option value="Stage">Stage</option>
              </select>
            </Field>
            <Field label={`Salaire mensuel (${currency})`}>
              <input
                type="number"
                min={0}
                value={form.salaireMensuel}
                onChange={(e) => setForm({ ...form, salaireMensuel: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
            <Field label="Statut">
              <select
                value={form.statut}
                onChange={(e) => setForm({ ...form, statut: e.target.value as StaffStatus })}
                className={inputCls}
              >
                <option value="Actif">Actif</option>
                <option value="Inactif">Inactif</option>
              </select>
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
              {editingId ? 'Enregistrer les modifications' : 'Ajouter le collaborateur'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title="Fiche collaborateur"
        size="lg"
      >
        {viewing && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <Avatar src={viewing.photo} firstName={viewing.prenom} lastName={viewing.nom} size="xl" />
              <div>
                <h3 className="text-xl font-display font-bold text-[#101B35] dark:text-white">
                  {viewing.prenom} {viewing.nom}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {viewing.poste} · {viewing.departement}
                </p>
                <div className="mt-2">
                  <StatusLabel status={viewing.statut} />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
              <DetailItem label="Matricule" value={viewing.id} mono />
              <DetailItem label="Type de contrat" value={viewing.typeContrat} />
              <DetailItem label="Sexe" value={viewing.sexe} />
              <DetailItem label="Date de naissance" value={formatDateFr(viewing.dateNaissance)} />
              <DetailItem label="Téléphone" value={viewing.telephone} mono />
              <DetailItem label="E-mail" value={viewing.email} />
              <DetailItem label="Adresse" value={`${viewing.adresse}, ${viewing.ville}`} />
              <DetailItem label="Date d’embauche" value={formatDateFr(viewing.dateEmbauche)} />
              <DetailItem
                label="Salaire mensuel"
                value={formatCurrency(viewing.salaireMensuel, currency)}
                mono
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteStaff(deleting.id)}
        title="Supprimer ce collaborateur ?"
        description={
          deleting
            ? `Êtes-vous sûr de vouloir retirer ${deleting.prenom} ${deleting.nom} (${deleting.poste}) de l’effectif d’EXPERT DIGITAL ? Cette action est irréversible.`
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
