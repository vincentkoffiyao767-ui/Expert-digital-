import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, LogIn, XCircle, AlertCircle } from 'lucide-react';
import { AppUser } from '../../types';
import { Modal } from '../ui/Modal';
import { useApp } from '../../context/AppContext';
import { getRoleTextColor } from '../../utils/permissions';

interface SwitchAccountModalProps {
  targetUser: AppUser | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const SwitchAccountModal: React.FC<SwitchAccountModalProps> = ({
  targetUser,
  onClose,
  onSuccess,
}) => {
  const { loginWithPassword, authStatus } = useApp();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!targetUser) return null;

  const isConfigured = authStatus.configuredEmails.includes(targetUser.email.toLowerCase());

  const handleClose = () => {
    setPassword('');
    setError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await loginWithPassword(targetUser.email, password);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Mot de passe incorrect.');
      return;
    }
    setPassword('');
    onClose();
    if (onSuccess) onSuccess();
  };

  return (
    <Modal
      open={Boolean(targetUser)}
      onClose={handleClose}
      title="Authentification pour changer de compte"
      subtitle={`${targetUser.prenom} ${targetUser.nom} · ${targetUser.email}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between text-xs rounded-lg bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 px-3 py-2">
          <span className="text-slate-500 dark:text-slate-400">Rôle demandé</span>
          <span className={`font-semibold ${getRoleTextColor(targetUser.role)}`}>
            {targetUser.role}
          </span>
        </div>

        {!isConfigured && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Aucun mot de passe n’est encore défini pour ce compte. Un Administrateur doit d’abord en configurer un depuis Utilisateurs & Rôles.
            </span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Mot de passe du compte
          </label>
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              required
              disabled={!isConfigured}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-10 pl-3 pr-10 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-white disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#101B35] dark:hover:text-white cursor-pointer"
            >
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={handleClose}
            className="h-9 px-3.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading || !isConfigured}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
            Ouvrir la session
          </button>
        </div>
      </form>
    </Modal>
  );
};
