import React from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AppModule } from '../../types';
import { useApp } from '../../context/AppContext';
import { canAccessModule, MODULE_LABELS } from '../../utils/permissions';

interface RoleRouteProps {
  module: AppModule;
  children: React.ReactNode;
}

export const RoleRoute: React.FC<RoleRouteProps> = ({ module, children }) => {
  const { currentUser } = useApp();
  const navigate = useNavigate();

  if (canAccessModule(currentUser.role, module)) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/50 text-[#DC2626] dark:text-red-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-display font-bold text-[#101B35] dark:text-white">
          Accès restreint
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Votre rôle actuel (<strong className="text-[#101B35] dark:text-white">{currentUser.role}</strong>) ne dispose pas de l’autorisation d’accéder au module{' '}
          <strong className="text-[#101B35] dark:text-white">{MODULE_LABELS[module]}</strong>.
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Contactez un Administrateur ou changez de compte actif depuis le menu profil en haut à droite.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour au tableau de bord
        </button>
      </div>
    </div>
  );
};
