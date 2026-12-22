import React, { useState } from 'react';
import {
  Save,
  Upload,
  Download,
  RotateCcw,
  Sun,
  Moon,
  FileJson,
  Lock,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { INITIAL_SEED_DATA } from '../data/seedData';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { downloadSignedBackupJson } from '../utils/backupEngine';

export const Settings: React.FC = () => {
  const {
    data,
    darkMode,
    toggleDarkMode,
    updateSettings,
    resetAllData,
    importJsonData,
    notify,
  } = useApp();

  const [form, setForm] = useState(data.settings);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
  };

  const handleImageUpload = (field: 'logo' | 'adminPhoto') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      notify('Image trop volumineuse (max 1,5 Mo)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      setForm((prev) => ({ ...prev, [field]: result }));
    };
    reader.readAsDataURL(file);
  };

  const handleExportBackup = async () => {
    await downloadSignedBackupJson(data, 'expert_digital');
    notify('Sauvegarde JSON signée (SHA-256) téléchargée');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importJsonData(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
          Paramètres
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Personnalisez l’identité d’EXPERT DIGITAL, votre profil administrateur et la sauvegarde de vos données.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identity */}
        <section className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
            Informations de l’entreprise
          </h2>

          <div className="flex flex-wrap items-center gap-4">
            {form.logo ? (
              <img
                src={form.logo}
                alt="Logo de l'entreprise"
                className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-[#2563EB] text-white font-display font-bold text-xl flex items-center justify-center">
                ED
              </div>
            )}
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-[#101B35] dark:text-white">Logo de l’agence</div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-slate-700 dark:text-slate-200">
                  <Upload className="w-3.5 h-3.5" />
                  Importer un logo
                  <input type="file" accept="image/*" onChange={handleImageUpload('logo')} className="hidden" />
                </label>
                {form.logo && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, logo: '' }))}
                    className="text-xs text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nom de l’entreprise</span>
              <input
                value={form.nomEntreprise}
                onChange={(e) => setForm({ ...form, nomEntreprise: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Slogan</span>
              <input
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Téléphone</span>
              <input
                value={form.telephone}
                onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">E-mail de contact</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Adresse</span>
              <input
                value={form.adresse}
                onChange={(e) => setForm({ ...form, adresse: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Ville</span>
              <input
                value={form.ville}
                onChange={(e) => setForm({ ...form, ville: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Site web</span>
              <input
                value={form.siteWeb}
                onChange={(e) => setForm({ ...form, siteWeb: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Identifiant ICE</span>
              <input
                value={form.ice}
                onChange={(e) => setForm({ ...form, ice: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Devise</span>
                <select
                  value={form.devise}
                  onChange={(e) => setForm({ ...form, devise: e.target.value })}
                  className={inputCls}
                >
                  <option value="DH">DH (MAD)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">TVA (%)</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={form.tvaPourcent}
                  onChange={(e) => setForm({ ...form, tvaPourcent: Number(e.target.value) })}
                  className={inputCls}
                />
              </label>
            </div>
          </div>
        </section>

        {/* Admin Profile */}
        <section className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
            Profil administrateur
          </h2>
          <div className="flex items-center gap-4">
            <Avatar
              src={form.adminPhoto}
              firstName={form.adminNom.split(' ')[0] || 'A'}
              lastName={form.adminNom.split(' ')[1] || 'D'}
              size="xl"
            />
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-slate-700 dark:text-slate-200">
              <Upload className="w-3.5 h-3.5" />
              Changer la photo
              <input type="file" accept="image/*" onChange={handleImageUpload('adminPhoto')} className="hidden" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nom complet</span>
              <input
                value={form.adminNom}
                onChange={(e) => setForm({ ...form, adminNom: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fonction</span>
              <input
                value={form.adminRole}
                onChange={(e) => setForm({ ...form, adminRole: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">E-mail</span>
              <input
                type="email"
                value={form.adminEmail}
                onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                className={inputCls}
              />
            </label>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Enregistrer les paramètres
            </button>
          </div>
        </section>
      </form>

      {/* Appearance & Data backup */}
      <section className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
          Apparence & Sauvegarde locale
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-[#101B35] dark:text-white">
              Thème de l’interface
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Basculez entre le mode clair et le mode sombre selon votre confort visuel.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#101B35] dark:text-slate-100 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            {darkMode ? 'Activer le mode clair' : 'Activer le mode sombre'}
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#2563EB]" />
            Exporter une sauvegarde JSON
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer">
            <FileJson className="w-4 h-4 text-[#16A34A]" />
            Restaurer un fichier JSON
            <input type="file" accept="application/json" onChange={handleImportBackup} className="hidden" />
          </label>
          <Link
            to="/securite"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-[#2563EB] dark:text-blue-400 hover:bg-blue-100/70 dark:hover:bg-blue-950/50"
          >
            <Lock className="w-4 h-4" />
            Sécurité & sauvegardes auto
          </Link>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-red-200 dark:border-red-900/60 text-[#DC2626] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer ml-auto"
          >
            <RotateCcw className="w-4 h-4" />
            Réinitialiser les données
          </button>
        </div>
      </section>

      <ConfirmModal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetAllData();
          setForm(INITIAL_SEED_DATA.settings);
        }}
        title="Réinitialiser toutes les données ?"
        description="Cette action remplacera l’ensemble des modifications locales par les données initiales d’EXPERT DIGITAL. Pensez à exporter une sauvegarde JSON avant de continuer."
        confirmLabel="Réinitialiser"
      />
    </div>
  );
};

const inputCls =
  'w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]';
