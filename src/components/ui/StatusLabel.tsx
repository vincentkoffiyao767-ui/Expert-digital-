import React from 'react';
import { CheckCircle2, Clock, PauseCircle, XCircle, AlertCircle, UserCheck } from 'lucide-react';

interface StatusLabelProps {
  status: string;
}

const STATUS_STYLES: Record<string, { text: string; icon: React.ReactNode }> = {
  Actif: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  Encaissé: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  Terminé: {
    text: 'text-blue-600 dark:text-blue-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  'En attente': {
    text: 'text-[#D97706] dark:text-amber-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  Prospect: {
    text: 'text-blue-600 dark:text-blue-400',
    icon: <UserCheck className="w-3.5 h-3.5 shrink-0" />,
  },
  Brouillon: {
    text: 'text-slate-600 dark:text-slate-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  Suspendu: {
    text: 'text-[#D97706] dark:text-amber-400',
    icon: <PauseCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  'En retard': {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Inactif: {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Résilié: {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Annulé: {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Confirmé: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  Planifié: {
    text: 'text-blue-600 dark:text-blue-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  Envoyé: {
    text: 'text-blue-600 dark:text-blue-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  Accepté: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  Refusé: {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Expiré: {
    text: 'text-[#D97706] dark:text-amber-400',
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Émise: {
    text: 'text-blue-600 dark:text-blue-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  Payée: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  Partielle: {
    text: 'text-[#D97706] dark:text-amber-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  Annulée: {
    text: 'text-[#DC2626] dark:text-red-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Archivé: {
    text: 'text-slate-500 dark:text-slate-400',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
  },
  Soldé: {
    text: 'text-[#16A34A] dark:text-emerald-400',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  Planifiée: {
    text: 'text-blue-600 dark:text-blue-400',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
};

export const StatusLabel: React.FC<StatusLabelProps> = ({ status }) => {
  const style = STATUS_STYLES[status] || {
    text: 'text-slate-600 dark:text-slate-300',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${style.text}`}>
      {style.icon}
      {status}
    </span>
  );
};
