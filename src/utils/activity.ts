import { ActivityActionType, ActivityLogEntry, AppUser, UserRole } from '../types';
import { canAccessModule } from './permissions';

export const ACTIVITY_ACTION_TYPES: ActivityActionType[] = [
  'create',
  'update',
  'delete',
  'status',
  'payment',
  'import',
  'export',
  'session',
  'settings',
];

export function inferActionType(entry: ActivityLogEntry): ActivityActionType {
  if (entry.actionType) return entry.actionType;
  const text = `${entry.module} ${entry.action}`.toLowerCase();
  if (text.includes('suppression') || text.includes('supprimé') || text.includes('purge')) {
    return 'delete';
  }
  if (text.includes('paiement') || text.includes('encaissement') || text.includes('règlement')) {
    return 'payment';
  }
  if (text.includes('import')) return 'import';
  if (text.includes('export')) return 'export';
  if (text.includes('bascule') || text.includes('connexion') || entry.module === 'Session') {
    return 'session';
  }
  if (entry.module === 'Paramètres' || text.includes('paramètre') || text.includes('préférence')) {
    return 'settings';
  }
  if (text.includes('statut') || text.includes('→') || text.includes('terminé') || text.includes('jalon')) {
    return 'status';
  }
  if (
    text.includes('création') ||
    text.includes('ajout') ||
    text.includes('conversion') ||
    text.includes('duplication') ||
    text.includes('planification') ||
    text.includes('archivage')
  ) {
    return 'create';
  }
  return 'update';
}

export function getActionTypeMeta(type: ActivityActionType): { label: string; colorClass: string } {
  switch (type) {
    case 'create':
      return { label: 'Création', colorClass: 'text-emerald-600 dark:text-emerald-400' };
    case 'update':
      return { label: 'Modification', colorClass: 'text-[#2563EB] dark:text-blue-400' };
    case 'delete':
      return { label: 'Suppression', colorClass: 'text-rose-600 dark:text-rose-400' };
    case 'status':
      return { label: 'Statut', colorClass: 'text-amber-600 dark:text-amber-400' };
    case 'payment':
      return { label: 'Paiement', colorClass: 'text-emerald-700 dark:text-emerald-300' };
    case 'import':
      return { label: 'Import', colorClass: 'text-indigo-600 dark:text-indigo-400' };
    case 'export':
      return { label: 'Export', colorClass: 'text-slate-600 dark:text-slate-300' };
    case 'session':
      return { label: 'Session', colorClass: 'text-slate-600 dark:text-slate-300' };
    case 'settings':
      return { label: 'Paramètres', colorClass: 'text-amber-700 dark:text-amber-300' };
  }
}

export function getModuleRoute(moduleName: string): string | null {
  const m = moduleName.toLowerCase();
  if (m.includes('client')) return '/clients';
  if (m.includes('personnel') || m.includes('équipe')) return '/personnel';
  if (m.includes('pack')) return '/packs';
  if (m.includes('devis')) return '/devis';
  if (m.includes('factur')) return '/facturation';
  if (m.includes('paiement')) return '/paiements';
  if (m.includes('finance') || m.includes('dépense') || m.includes('revenu')) return '/finances';
  if (m.includes('contrat')) return '/contrats';
  if (m.includes('projet')) return '/projets';
  if (m.includes('tâche') || m.includes('tache')) return '/taches';
  if (m.includes('document')) return '/documents';
  if (m.includes('calendrier')) return '/calendrier';
  if (m.includes('studio') || m.includes('marketing')) return '/studio-ia';
  if (m.includes('import') || m.includes('export') || m.includes('donnée')) return '/donnees';
  if (m.includes('notification')) return '/notifications';
  if (m.includes('utilisateur')) return '/utilisateurs';
  if (m.includes('paramètre')) return '/parametres';
  return null;
}

export function canViewActivityEntry(
  entry: ActivityLogEntry,
  currentUser: AppUser
): boolean {
  const role: UserRole = currentUser.role;
  if (role === 'Administrateur') return true;
  if (role === 'Employé') {
    // Employees strictly view their own activity entries
    return entry.userId === currentUser.id;
  }
  // Manager: exclude sensitive finance, user-admin & settings audit logs
  const m = entry.module.toLowerCase();
  if (m.includes('finance') || m.includes('dépense') || m.includes('revenu')) {
    return canAccessModule(role, 'finances');
  }
  if (m.includes('utilisateur')) {
    return canAccessModule(role, 'users');
  }
  if (m.includes('paramètre')) {
    return canAccessModule(role, 'settings');
  }
  return true;
}
