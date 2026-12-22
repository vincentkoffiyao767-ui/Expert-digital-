import { AppModule, UserRole } from '../types';

export type AccessLevel = 'full' | 'read' | 'none';

export const USER_ROLES: UserRole[] = ['Administrateur', 'Manager', 'Employé'];

export const MODULE_ORDER: AppModule[] = [
  'dashboard',
  'staff',
  'clients',
  'packs',
  'quotes',
  'invoices',
  'payments',
  'finances',
  'contracts',
  'projects',
  'tasks',
  'documents',
  'calendar',
  'reports',
  'assistant',
  'studio',
  'data',
  'notifications',
  'activity',
  'security',
  'users',
  'settings',
];

export const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: 'Tableau de bord',
  staff: 'Personnels',
  clients: 'Clients',
  packs: 'Nos Packs',
  quotes: 'Devis',
  invoices: 'Facturation',
  payments: 'Paiements',
  finances: 'Finances',
  contracts: 'Contrats',
  projects: 'Projets',
  tasks: 'Tâches',
  documents: 'Documents',
  calendar: 'Calendrier',
  reports: 'Rapports',
  assistant: 'Assistant IA',
  studio: 'Studio Marketing IA',
  data: 'Import / Export',
  notifications: 'Notifications',
  activity: 'Journal d’activité',
  security: 'Sécurité & Sauvegardes',
  users: 'Utilisateurs & Rôles',
  settings: 'Paramètres',
};

export const MODULE_ROUTES: Record<AppModule, string> = {
  dashboard: '/',
  staff: '/personnel',
  clients: '/clients',
  packs: '/packs',
  quotes: '/devis',
  invoices: '/facturation',
  payments: '/paiements',
  finances: '/finances',
  contracts: '/contrats',
  projects: '/projets',
  tasks: '/taches',
  documents: '/documents',
  calendar: '/calendrier',
  reports: '/rapports',
  assistant: '/assistant',
  studio: '/studio-ia',
  data: '/donnees',
  notifications: '/notifications',
  activity: '/activite',
  security: '/securite',
  users: '/utilisateurs',
  settings: '/parametres',
};

export const ROLE_PERMISSIONS: Record<UserRole, Record<AppModule, AccessLevel>> = {
  Administrateur: {
    dashboard: 'full',
    staff: 'full',
    clients: 'full',
    packs: 'full',
    quotes: 'full',
    invoices: 'full',
    payments: 'full',
    finances: 'full',
    contracts: 'full',
    projects: 'full',
    tasks: 'full',
    documents: 'full',
    calendar: 'full',
    reports: 'full',
    assistant: 'full',
    studio: 'full',
    data: 'full',
    notifications: 'full',
    activity: 'full',
    security: 'full',
    users: 'full',
    settings: 'full',
  },
  Manager: {
    dashboard: 'full',
    staff: 'read',
    clients: 'full',
    packs: 'full',
    quotes: 'full',
    invoices: 'full',
    payments: 'full',
    finances: 'none',
    contracts: 'full',
    projects: 'full',
    tasks: 'full',
    documents: 'full',
    calendar: 'full',
    reports: 'read',
    assistant: 'full',
    studio: 'full',
    data: 'full',
    notifications: 'full',
    activity: 'read',
    security: 'none',
    users: 'none',
    settings: 'none',
  },
  Employé: {
    dashboard: 'read',
    staff: 'none',
    clients: 'read',
    packs: 'read',
    quotes: 'full',
    invoices: 'none',
    payments: 'none',
    finances: 'none',
    contracts: 'read',
    projects: 'read',
    tasks: 'full',
    documents: 'full',
    calendar: 'full',
    reports: 'none',
    assistant: 'read',
    studio: 'full',
    data: 'full',
    notifications: 'full',
    activity: 'read',
    security: 'none',
    users: 'none',
    settings: 'none',
  },
};

export function getAccessLevel(role: UserRole | undefined, module: AppModule): AccessLevel {
  if (!role) return 'none';
  return ROLE_PERMISSIONS[role]?.[module] ?? 'none';
}

export function canAccessModule(role: UserRole | undefined, module: AppModule): boolean {
  return getAccessLevel(role, module) !== 'none';
}

export function canMutateModule(role: UserRole | undefined, module: AppModule): boolean {
  return getAccessLevel(role, module) === 'full';
}

export function getRoleTextColor(role: UserRole): string {
  switch (role) {
    case 'Administrateur':
      return 'text-[#2563EB] dark:text-blue-400';
    case 'Manager':
      return 'text-[#16A34A] dark:text-emerald-400';
    default:
      return 'text-[#D97706] dark:text-amber-400';
  }
}

export function getRoleDescription(role: UserRole): string {
  switch (role) {
    case 'Administrateur':
      return 'Accès complet à tous les modules, finances, comptes utilisateurs et paramètres.';
    case 'Manager':
      return 'Pilotage commercial et opérationnel : clients, devis, factures, paiements, contrats et calendrier.';
    default:
      return 'Exécution opérationnelle : calendrier, fichiers clients, devis et consultation clients/contrats.';
  }
}
