import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  DatabaseBackup,
  Lock,
  KeyRound,
  Save,
  RotateCcw,
  Trash2,
  Download,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Clock,
  FileJson,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BackupSnapshot } from '../types';
import {
  downloadSignedBackupJson,
  formatBytesFr,
  getEffectiveSecuritySettings,
  verifyBackupIntegrity,
} from '../utils/backupEngine';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatDateFr } from '../utils/format';

function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateFr(iso);
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const Security: React.FC = () => {
  const {
    data,
    authStatus,
    backups,
    createManualBackup,
    restoreBackup,
    removeBackup,
    updateSecuritySettings,
    importJsonData,
    notify,
  } = useApp();

  const initialSec = useMemo(() => getEffectiveSecuritySettings(data), [data]);
  const [form, setForm] = useState(initialSec);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});
  const [restoringTarget, setRestoringTarget] = useState<BackupSnapshot | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<BackupSnapshot | null>(null);

  const configuredUsersCount = useMemo(() => {
    const configured = new Set(authStatus.configuredEmails.map((e) => e.toLowerCase()));
    return data.users.filter((u) => configured.has(u.email.toLowerCase())).length;
  }, [authStatus.configuredEmails, data.users]);

  const totalBackupSize = useMemo(
    () => backups.reduce((sum, b) => sum + (b.sizeBytes || 0), 0),
    [backups]
  );

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    updateSecuritySettings(form);
  };

  const handleManualBackup = async () => {
    setCreatingBackup(true);
    await createManualBackup();
    setCreatingBackup(false);
  };

  const handleVerify = async (snap: BackupSnapshot) => {
    setVerifyingId(snap.id);
    const ok = await verifyBackupIntegrity(snap);
    setVerifiedMap((prev) => ({ ...prev, [snap.id]: ok }));
    setVerifyingId(null);
    if (ok) {
      notify(`Intégrité SHA-256 confirmée pour ${snap.id}`);
    } else {
      notify(`Anomalie d’intégrité détectée sur ${snap.id}`, 'error');
    }
  };

  const handleDownloadSnapshot = (snap: BackupSnapshot) => {
    try {
      const parsed = JSON.parse(snap.payload);
      const envelope = {
        format: 'EXPERT_DIGITAL_BACKUP_V1',
        id: snap.id,
        exportedAt: snap.createdAt,
        checksum: snap.checksum,
        data: parsed,
      };
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `expert_digital_${snap.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Sauvegarde ${snap.id} exportée`);
    } catch {
      notify('Impossible d’exporter cette sauvegarde', 'error');
    }
  };

  const handleDownloadCurrent = async () => {
    await downloadSignedBackupJson(data, 'expert_digital');
    notify('Sauvegarde JSON signée (SHA-256) téléchargée');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      notify('Fichier trop volumineux (max 15 Mo)', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      importJsonData(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#101B35] dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#2563EB]" />
            Sécurité & Sauvegardes
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configurez la protection des sessions, les règles de mots de passe et les sauvegardes automatiques chiffrées par empreinte SHA-256.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCurrent}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#2563EB]" />
            Export signé JSON
          </button>
          <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-emerald-600" />
            Importer JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={handleManualBackup}
            disabled={creatingBackup}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-60 cursor-pointer"
          >
            {creatingBackup ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <DatabaseBackup className="w-3.5 h-3.5" />
            )}
            Sauvegarder maintenant
          </button>
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Protection serveur
            </span>
            <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-lg font-bold text-emerald-600 dark:text-emerald-400">
            Active
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {authStatus.envPasscodeActive
              ? 'Code Admin via variable serveur'
              : 'Hachage scrypt + session en mémoire'}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Comptes protégés
            </span>
            <KeyRound className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#101B35] dark:text-white tabular-nums">
            {configuredUsersCount}/{data.users.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Comptes avec mot de passe défini
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Sauvegardes locales
            </span>
            <DatabaseBackup className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#101B35] dark:text-white tabular-nums">
            {backups.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Volume total : {formatBytesFr(totalBackupSize)}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dernière sauvegarde
            </span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-sm font-semibold text-[#101B35] dark:text-white">
            {backups[0] ? formatDateTimeFr(backups[0].createdAt) : 'Aucune'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {backups[0] ? backups[0].reason : 'Créez un point de restauration'}
          </div>
        </div>
      </div>

      {/* Security Policy Form */}
      <form
        onSubmit={handleSavePolicy}
        className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#101B35] dark:text-white">
              Politique d’authentification et sauvegarde automatique
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appliquée immédiatement aux nouvelles connexions et au planificateur local.
            </p>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Enregistrer
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Expiration d’inactivité (minutes)
            </span>
            <input
              type="number"
              min={5}
              max={240}
              value={form.sessionTimeoutMinutes}
              onChange={(e) =>
                setForm((f) => ({ ...f, sessionTimeoutMinutes: Number(e.target.value) || 30 }))
              }
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white font-mono"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Tentatives max avant verrouillage
            </span>
            <input
              type="number"
              min={3}
              max={10}
              value={form.lockoutMaxAttempts}
              onChange={(e) =>
                setForm((f) => ({ ...f, lockoutMaxAttempts: Number(e.target.value) || 5 }))
              }
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white font-mono"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Durée du verrouillage (minutes)
            </span>
            <input
              type="number"
              min={1}
              max={60}
              value={form.lockoutDurationMinutes}
              onChange={(e) =>
                setForm((f) => ({ ...f, lockoutDurationMinutes: Number(e.target.value) || 5 }))
              }
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white font-mono"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Fréquence sauvegarde auto (min)
            </span>
            <select
              value={form.autoBackupIntervalMinutes}
              onChange={(e) =>
                setForm((f) => ({ ...f, autoBackupIntervalMinutes: Number(e.target.value) }))
              }
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white"
            >
              <option value={5}>Toutes les 5 minutes</option>
              <option value={15}>Toutes les 15 minutes</option>
              <option value={30}>Toutes les 30 minutes</option>
              <option value={60}>Toutes les heures</option>
              <option value={360}>Toutes les 6 heures</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Nombre max de sauvegardes conservées
            </span>
            <select
              value={form.maxBackups}
              onChange={(e) => setForm((f) => ({ ...f, maxBackups: Number(e.target.value) }))}
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white"
            >
              <option value={5}>5 points de restauration</option>
              <option value={10}>10 points de restauration</option>
              <option value={15}>15 points de restauration</option>
              <option value={20}>20 points de restauration</option>
            </select>
          </label>

          <div className="flex flex-col justify-center gap-3 pt-2">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoBackupEnabled}
                onChange={(e) =>
                  setForm((f) => ({ ...f, autoBackupEnabled: e.target.checked }))
                }
                className="w-4 h-4 rounded accent-[#2563EB]"
              />
              Activer les sauvegardes automatiques
            </label>
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requireStrongPasswords}
                onChange={(e) =>
                  setForm((f) => ({ ...f, requireStrongPasswords: e.target.checked }))
                }
                className="w-4 h-4 rounded accent-[#2563EB]"
              />
              Exiger des mots de passe robustes
            </label>
          </div>
        </div>
      </form>

      {/* Backup Snapshots Table */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-[#2563EB]" />
            <h2 className="font-display text-base font-bold text-[#101B35] dark:text-white">
              Historique des sauvegardes ({backups.length})
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Contrôle d’intégrité SHA-256 à chaque restauration
          </span>
        </div>

        {backups.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <DatabaseBackup className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
            <div className="text-sm font-semibold text-[#101B35] dark:text-white">
              Aucune sauvegarde enregistrée pour le moment
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Cliquez sur « Sauvegarder maintenant » ou attendez le prochain cycle automatique.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F5F7FB] dark:bg-[#0B1224]/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Identifiant & date</th>
                  <th className="px-4 py-3 whitespace-nowrap">Type</th>
                  <th className="px-4 py-3">Contenu</th>
                  <th className="px-4 py-3 whitespace-nowrap">Taille</th>
                  <th className="px-4 py-3 whitespace-nowrap">Intégrité</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {backups.map((snap) => {
                  const verified = verifiedMap[snap.id];
                  return (
                    <tr
                      key={snap.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-[#101B35] dark:text-white">
                          {snap.id}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {formatDateTimeFr(snap.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-xs font-semibold text-[#101B35] dark:text-slate-200">
                          {snap.reason}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                          {snap.createdBy}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {snap.counts.clients} clients · {snap.counts.projects} projets ·{' '}
                        {snap.counts.tasks} tâches · {snap.counts.invoices} factures
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {formatBytesFr(snap.sizeBytes)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {verified === true ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Vérifiée
                          </span>
                        ) : verified === false ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Altérée
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleVerify(snap)}
                            disabled={verifyingId === snap.id}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {verifyingId === snap.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5" />
                            )}
                            Vérifier
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRestoringTarget(snap)}
                            title="Restaurer ce point"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB] hover:text-white dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-[#2563EB] dark:hover:text-white transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restaurer
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSnapshot(snap)}
                            title="Télécharger JSON"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTarget(snap)}
                            title="Supprimer"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(restoringTarget)}
        onClose={() => setRestoringTarget(null)}
        onConfirm={() => {
          if (restoringTarget) {
            restoreBackup(restoringTarget.id);
          }
        }}
        title="Restaurer cette sauvegarde ?"
        description={
          restoringTarget
            ? `Les données actuelles seront remplacées par l’instantané ${restoringTarget.id} du ${formatDateTimeFr(
                restoringTarget.createdAt
              )}. Une sauvegarde automatique de l’état actuel sera créée au préalable.`
            : ''
        }
        confirmLabel="Restaurer"
      />

      <ConfirmModal
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={() => {
          if (deletingTarget) removeBackup(deletingTarget.id);
        }}
        title="Supprimer cette sauvegarde ?"
        description={
          deletingTarget
            ? `L’instantané ${deletingTarget.id} sera définitivement retiré de l’historique local.`
            : ''
        }
        confirmLabel="Supprimer"
      />
    </div>
  );
};
