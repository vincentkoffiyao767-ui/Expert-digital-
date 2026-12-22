import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  AppData,
  StaffMember,
  Client,
  Pack,
  Contract,
  Payment,
  CalendarEvent,
  Quote,
  Invoice,
  Expense,
  OtherRevenue,
  ClientDocument,
  MarketingAsset,
  Project,
  Task,
  TaskStatus,
  AppUser,
  UserRole,
  ActivityActionType,
  ActivityLogEntry,
  AppModule,
  BackupSnapshot,
  CompanySettings,
  NotificationCategory,
  NotificationPreferences,
  PeriodPreset,
  SecuritySettings,
} from '../types';
import { INITIAL_SEED_DATA } from '../data/seedData';
import { generateNextId, todayIso } from '../utils/format';
import { computeQuoteTotals } from '../utils/quotePdf';
import { canMutateModule } from '../utils/permissions';
import {
  computeDerivedNotifications,
  DEFAULT_NOTIFICATION_PREFS,
} from '../utils/notificationEngine';
import {
  authFetch,
  clearAuthToken,
  getAuthToken,
  registerUnauthorizedHandler,
  setAuthToken,
} from '../utils/authClient';
import {
  computeSha256Hex,
  isDateRangeValid,
  isNonNegativeFinite,
  isPositiveFinite,
  isValidEmail,
  isValidPhone,
  isValidSafeImageSrc,
  isValidSafeUrl,
  validateBackupJson,
} from '../utils/validation';
import {
  createBackupSnapshot,
  DEFAULT_SECURITY_SETTINGS,
  deleteBackupSnapshot,
  getEffectiveSecuritySettings,
  loadBackupSnapshots,
} from '../utils/backupEngine';
import {
  ALLOWED_CLIENT_STATUSES,
  ALLOWED_CONTRACT_TYPES,
  ALLOWED_EVENT_STATUSES,
  ALLOWED_EVENT_TYPES,
  ALLOWED_EXPENSE_CATEGORIES,
  ALLOWED_EXPENSE_STATUSES,
  ALLOWED_GENDERS,
  ALLOWED_OTHER_REV_CATEGORIES,
  ALLOWED_PACK_STATUSES,
  ALLOWED_PAYMENT_METHODS,
  ALLOWED_STAFF_STATUSES,
  IMPORT_SCHEMAS,
  ImportableEntityKey,
  normalizeHeader,
  parseBooleanFr,
  parseFlexibleDate,
  parseFrenchNumber,
  pickEnum,
} from '../utils/dataExchange';

const STORAGE_KEY = 'expert_digital_saas_v1';
const THEME_KEY = 'expert_digital_theme_v1';

interface ToastMessage {
  id: string;
  title: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  data: AppData;
  isLoading: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  globalSearch: string;
  setGlobalSearch: (v: string) => void;
  periodPreset: PeriodPreset;
  setPeriodPreset: (p: PeriodPreset) => void;
  customStart: string;
  setCustomStart: (v: string) => void;
  customEnd: string;
  setCustomEnd: (v: string) => void;
  // CRUD Staff
  addStaff: (member: Omit<StaffMember, 'id'>) => void;
  updateStaff: (id: string, member: Partial<StaffMember>) => void;
  deleteStaff: (id: string) => void;
  // CRUD Clients
  addClient: (client: Omit<Client, 'id'>) => void;
  updateClient: (id: string, client: Partial<Client>) => void;
  deleteClient: (id: string) => void;
  // CRUD Packs
  addPack: (pack: Omit<Pack, 'id'>) => void;
  updatePack: (id: string, pack: Partial<Pack>) => void;
  deletePack: (id: string) => void;
  assignPackToClient: (packId: string, clientId: string, montantContrat: number, dateDebut: string, dateFin: string, responsableId: string) => void;
  // CRUD Contracts
  addContract: (contract: Omit<Contract, 'id'>) => void;
  updateContract: (id: string, contract: Partial<Contract>) => void;
  deleteContract: (id: string) => void;
  // CRUD Payments
  addPayment: (payment: Omit<Payment, 'id'>) => void;
  markPaymentCollected: (id: string) => void;
  deletePayment: (id: string) => void;
  // CRUD Calendar Events
  addEvent: (event: Omit<CalendarEvent, 'id'>) => void;
  updateEvent: (id: string, event: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;
  // CRUD Quotes
  addQuote: (quote: Omit<Quote, 'id'>) => string;
  updateQuote: (id: string, quote: Partial<Quote>) => void;
  deleteQuote: (id: string) => void;
  duplicateQuote: (id: string) => void;
  convertQuoteToContract: (id: string) => void;
  convertQuoteToInvoice: (id: string) => string;
  // CRUD Invoices
  addInvoice: (invoice: Omit<Invoice, 'id'>) => string;
  updateInvoice: (id: string, invoice: Partial<Invoice>) => void;
  deleteInvoice: (id: string) => void;
  recordInvoicePayment: (id: string, amount: number, methode: Payment['methode'], datePaiement: string) => void;
  recordClientPayment: (params: {
    clientId: string;
    invoiceId?: string;
    contractId?: string;
    montant: number;
    methode: Payment['methode'];
    datePaiement: string;
    reference?: string;
    notes?: string;
  }) => void;
  // CRUD Expenses & Other Revenues (Finances)
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, expense: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  markExpensePaid: (id: string) => void;
  addOtherRevenue: (revenue: Omit<OtherRevenue, 'id'>) => void;
  updateOtherRevenue: (id: string, revenue: Partial<OtherRevenue>) => void;
  deleteOtherRevenue: (id: string) => void;
  markOtherRevenueCollected: (id: string) => void;
  // CRUD Documents (GED)
  addDocument: (doc: Omit<ClientDocument, 'id'>) => boolean;
  updateDocument: (id: string, doc: Partial<ClientDocument>) => void;
  deleteDocument: (id: string) => void;
  // CRUD Marketing Studio IA
  addMarketingAsset: (asset: Omit<MarketingAsset, 'id'>) => string;
  updateMarketingAsset: (id: string, asset: Partial<MarketingAsset>) => void;
  deleteMarketingAsset: (id: string) => void;
  scheduleMarketingAsset: (assetId: string, date: string, heureDebut: string, heureFin: string) => void;
  // Bulk Import Excel/CSV
  bulkImportEntity: (
    entity: ImportableEntityKey,
    rows: Record<string, string>[],
    mode: 'skip' | 'update' | 'append'
  ) => { added: number; updated: number; skipped: number };
  // CRUD Projects
  addProject: (project: Omit<Project, 'id'>) => string;
  updateProject: (id: string, project: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  toggleProjectMilestone: (projectId: string, milestoneId: string) => void;
  // CRUD Tasks (Kanban)
  addTask: (task: Omit<Task, 'id' | 'dateCreation'>) => string;
  updateTask: (id: string, task: Partial<Task>) => void;
  moveTaskStatus: (id: string, statut: TaskStatus) => void;
  toggleTaskSubtask: (taskId: string, subtaskId: string) => void;
  deleteTask: (id: string) => void;
  // Multi-user & RBAC
  currentUser: AppUser;
  switchUser: (userId: string) => void;
  addUser: (user: Omit<AppUser, 'id' | 'dateCreation' | 'dernierAcces'>) => boolean;
  updateUser: (id: string, user: Partial<AppUser>) => boolean;
  deleteUser: (id: string) => boolean;
  // Settings & Notifications
  updateSettings: (settings: Partial<CompanySettings>) => void;
  markNotificationRead: (id: string) => void;
  markNotificationUnread: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  clearReadNotifications: () => void;
  updateNotificationPreferences: (prefs: Partial<NotificationPreferences>) => void;
  syncSmartNotifications: () => number;
  resetDismissedNotifications: () => void;
  // Activity Log
  logActivityEvent: (
    module: string,
    action: string,
    meta?: { actionType?: ActivityActionType; entityId?: string; details?: string }
  ) => void;
  clearActivityLog: () => void;
  // Security, Auth & Backups
  isAuthenticated: boolean;
  authChecking: boolean;
  authStatus: { initialized: boolean; envPasscodeActive: boolean; configuredEmails: string[] };
  authLockedReason: string;
  authSession: { userId: string; email: string; role: UserRole; expiresAt: number } | null;
  bootstrapAdmin: (userId: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: (reason?: string) => Promise<void>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  setUserPassword: (user: AppUser, password: string) => Promise<{ ok: boolean; error?: string }>;
  refreshAuthStatus: () => Promise<void>;
  updateSecuritySettings: (patch: Partial<SecuritySettings>) => void;
  backups: BackupSnapshot[];
  createManualBackup: () => Promise<boolean>;
  restoreBackup: (id: string) => Promise<boolean>;
  removeBackup: (id: string) => void;
  resetAllData: () => void;
  importJsonData: (raw: string) => boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (title: string, type?: ToastMessage['type']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_SEED_DATA;
    const parsed = JSON.parse(raw) as AppData;
    if (!parsed || !Array.isArray(parsed.clients) || !Array.isArray(parsed.packs)) {
      return INITIAL_SEED_DATA;
    }
    const mergedSettings = { ...INITIAL_SEED_DATA.settings, ...(parsed.settings || {}) };
    if (mergedSettings.adminNom === 'Mehdi Benjelloun') {
      mergedSettings.adminNom = 'KOFFI YAO VINCENT';
    }
    if (mergedSettings.adminEmail === 'm.benjelloun@expertdigital.ma') {
      mergedSettings.adminEmail = 'v.koffi@expertdigital.ma';
    }
    return {
      ...INITIAL_SEED_DATA,
      ...parsed,
      events: Array.isArray(parsed.events) ? parsed.events : INITIAL_SEED_DATA.events,
      quotes: Array.isArray(parsed.quotes) ? parsed.quotes : INITIAL_SEED_DATA.quotes,
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : INITIAL_SEED_DATA.invoices,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : INITIAL_SEED_DATA.expenses,
      otherRevenues: Array.isArray(parsed.otherRevenues)
        ? parsed.otherRevenues
        : INITIAL_SEED_DATA.otherRevenues,
      documents: Array.isArray(parsed.documents)
        ? parsed.documents
        : INITIAL_SEED_DATA.documents,
      marketingAssets: Array.isArray(parsed.marketingAssets)
        ? parsed.marketingAssets
        : INITIAL_SEED_DATA.marketingAssets,
      projects: Array.isArray(parsed.projects)
        ? parsed.projects
        : INITIAL_SEED_DATA.projects,
      tasks: Array.isArray(parsed.tasks)
        ? parsed.tasks
        : INITIAL_SEED_DATA.tasks,
      users:
        Array.isArray(parsed.users) && parsed.users.length > 0
          ? parsed.users
          : INITIAL_SEED_DATA.users,
      activeUserId:
        parsed.activeUserId &&
        Array.isArray(parsed.users) &&
        parsed.users.some((u) => u.id === parsed.activeUserId && u.statut === 'Actif')
          ? parsed.activeUserId
          : INITIAL_SEED_DATA.activeUserId,
      activityLog: Array.isArray(parsed.activityLog)
        ? parsed.activityLog
        : INITIAL_SEED_DATA.activityLog,
      settings: mergedSettings,
      notificationPrefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(parsed.notificationPrefs || {}),
      },
      dismissedNotificationKeys: Array.isArray(parsed.dismissedNotificationKeys)
        ? parsed.dismissedNotificationKeys
        : [],
      securitySettings: {
        ...DEFAULT_SECURITY_SETTINGS,
        ...(parsed.securitySettings || {}),
      },
    };
  } catch {
    return INITIAL_SEED_DATA;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(() => loadInitialData());
  const [isLoading, setIsLoading] = useState(true);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [globalSearch, setGlobalSearch] = useState('');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('year');
  const [customStart, setCustomStart] = useState('2026-01-01');
  const [customEnd, setCustomEnd] = useState('2026-12-21');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Auth & session state (Bearer token stays strictly in memory)
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLockedReason, setAuthLockedReason] = useState('');
  const [authStatus, setAuthStatus] = useState<{
    initialized: boolean;
    envPasscodeActive: boolean;
    configuredEmails: string[];
  }>({ initialized: false, envPasscodeActive: false, configuredEmails: [] });
  const [authSession, setAuthSession] = useState<{
    userId: string;
    email: string;
    role: UserRole;
    expiresAt: number;
  } | null>(null);
  const [backups, setBackups] = useState<BackupSnapshot[]>(() => loadBackupSnapshots());

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (!res.ok) return;
      const payload = await res.json();
      setAuthStatus({
        initialized: Boolean(payload.initialized),
        envPasscodeActive: Boolean(payload.envPasscodeActive),
        configuredEmails: Array.isArray(payload.configuredEmails) ? payload.configuredEmails : [],
      });
    } catch {
      // Ignore transient network errors
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  useEffect(() => {
    registerUnauthorizedHandler((msg) => {
      setIsAuthenticated(false);
      setAuthSession(null);
      setAuthLockedReason(msg || 'Votre session a expiré. Veuillez vous reconnecter.');
    });
    return () => registerUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 260);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((title: string, type: ToastMessage['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const pushNotification = useCallback(
    (
      titre: string,
      message: string,
      type: 'info' | 'success' | 'warning' = 'info',
      meta?: { categorie?: NotificationCategory; lien?: string; sourceKey?: string }
    ) => {
      setData((prev) => ({
        ...prev,
        notifications: [
          {
            id: `NOT-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            titre,
            message,
            date: new Date().toISOString(),
            type,
            lu: false,
            categorie: meta?.categorie,
            lien: meta?.lien,
            sourceKey: meta?.sourceKey,
          },
          ...prev.notifications.slice(0, 59),
        ],
      }));
    },
    []
  );

  // Automatic real-time sync of smart alerts (new clients, deadlines, tasks, unpaid invoices)
  useEffect(() => {
    const today = todayIso();
    setData((prev) => {
      const derived = computeDerivedNotifications(prev, today);
      if (!derived.length) return prev;
      const existingKeys = new Set(
        prev.notifications.map((n) => n.sourceKey).filter(Boolean) as string[]
      );
      const dismissedKeys = new Set(prev.dismissedNotificationKeys || []);
      const fresh = derived.filter(
        (d) => d.sourceKey && !existingKeys.has(d.sourceKey) && !dismissedKeys.has(d.sourceKey)
      );
      if (!fresh.length) return prev;
      const created = fresh.map((item, idx) => ({
        ...item,
        id: `NOT-AUTO-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      }));
      return {
        ...prev,
        notifications: [...created, ...prev.notifications].slice(0, 80),
      };
    });
  }, [
    data.clients,
    data.invoices,
    data.payments,
    data.tasks,
    data.events,
    data.projects,
    data.contracts,
    data.notificationPrefs,
  ]);

  const currentUser =
    data.users.find((u) => u.id === data.activeUserId) ||
    data.users.find((u) => u.role === 'Administrateur' && u.statut === 'Actif') ||
    data.users[0] ||
    INITIAL_SEED_DATA.users[0];

  const appendLog = useCallback(
    (
      module: string,
      action: string,
      actorOrMeta?:
        | AppUser
        | { actionType?: ActivityActionType; entityId?: string; details?: string; actor?: AppUser }
    ) => {
      const isActor =
        actorOrMeta && 'role' in actorOrMeta && 'email' in actorOrMeta;
      const actor = isActor
        ? (actorOrMeta as AppUser)
        : (actorOrMeta as { actor?: AppUser } | undefined)?.actor || currentUser;
      const meta = isActor
        ? undefined
        : (actorOrMeta as { actionType?: ActivityActionType; entityId?: string; details?: string } | undefined);
      const entry: ActivityLogEntry = {
        id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        userId: actor.id,
        userName: `${actor.prenom} ${actor.nom}`.trim(),
        userRole: actor.role,
        module,
        action,
        actionType: meta?.actionType,
        entityId: meta?.entityId,
        details: meta?.details,
        date: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        activityLog: [entry, ...(prev.activityLog || []).slice(0, 499)],
      }));
    },
    [currentUser]
  );

  const logActivityEvent = useCallback(
    (
      module: string,
      action: string,
      meta?: { actionType?: ActivityActionType; entityId?: string; details?: string }
    ) => {
      appendLog(module, action, meta);
    },
    [appendLog]
  );

  const clearActivityLog = useCallback(() => {
    if (currentUser.role !== 'Administrateur') {
      notify('Action réservée aux Administrateurs', 'error');
      return;
    }
    const resetEntry: ActivityLogEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      userId: currentUser.id,
      userName: `${currentUser.prenom} ${currentUser.nom}`.trim(),
      userRole: currentUser.role,
      module: 'Journal d’activité',
      action: 'Réinitialisation du journal d’activité',
      actionType: 'delete',
      date: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      activityLog: [resetEntry],
    }));
    notify('Journal d’activité réinitialisé', 'info');
  }, [currentUser, notify]);

  // Strict RBAC guard used across business mutations
  const ensureCanMutate = useCallback(
    (module: AppModule, operationLabel: string): boolean => {
      if (canMutateModule(currentUser.role, module)) return true;
      notify(
        `Permission refusée : votre rôle (${currentUser.role}) ne peut pas ${operationLabel}.`,
        'error'
      );
      appendLog('Sécurité', `Tentative refusée : ${operationLabel}`, {
        actionType: 'session',
        details: `Rôle : ${currentUser.role} · Module : ${module}`,
      });
      return false;
    },
    [appendLog, currentUser.role, notify]
  );

  // ---- AUTHENTICATION ACTIONS ----
  const bootstrapAdmin = useCallback(
    async (
      userId: string,
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const sec = getEffectiveSecuritySettings(data);
        const res = await fetch('/api/auth/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            email,
            password,
            sessionTimeoutMinutes: sec.sessionTimeoutMinutes,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.token) {
          return { ok: false, error: payload.error || 'Configuration impossible.' };
        }
        setAuthToken(payload.token);
        setAuthSession(payload.session);
        setIsAuthenticated(true);
        setAuthLockedReason('');
        await refreshAuthStatus();
        const now = new Date().toISOString();
        setData((prev) => ({
          ...prev,
          activeUserId: userId,
          users: prev.users.map((u) => (u.id === userId ? { ...u, dernierAcces: now } : u)),
          activityLog: [
            {
              id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              userId,
              userName: `${currentUser.prenom} ${currentUser.nom}`.trim(),
              userRole: 'Administrateur',
              module: 'Sécurité',
              action: 'Activation initiale de l’authentification Administrateur',
              actionType: 'settings',
              entityId: userId,
              date: now,
            },
            ...(prev.activityLog || []).slice(0, 499),
          ],
        }));
        notify('Authentification activée avec succès');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de contacter le serveur d’authentification.' };
      }
    },
    [currentUser.nom, currentUser.prenom, data, notify, refreshAuthStatus]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const normalized = email.trim().toLowerCase();
        const matchedUser = data.users.find((u) => u.email.trim().toLowerCase() === normalized);
        if (matchedUser && matchedUser.statut !== 'Actif') {
          return {
            ok: false,
            error: 'Ce compte utilisateur est désactivé. Contactez un Administrateur.',
          };
        }
        const sec = getEffectiveSecuritySettings(data);
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: normalized,
            password,
            sessionTimeoutMinutes: sec.sessionTimeoutMinutes,
            lockoutMaxAttempts: sec.lockoutMaxAttempts,
            lockoutDurationMinutes: sec.lockoutDurationMinutes,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.token) {
          return { ok: false, error: payload.error || 'Identifiants invalides.' };
        }
        setAuthToken(payload.token);
        setAuthSession(payload.session);
        setIsAuthenticated(true);
        setAuthLockedReason('');
        const target =
          matchedUser ||
          data.users.find((u) => u.id === payload.session?.userId) ||
          data.users.find((u) => u.role === 'Administrateur' && u.statut === 'Actif');
        const now = new Date().toISOString();
        if (target) {
          setData((prev) => ({
            ...prev,
            activeUserId: target.id,
            users: prev.users.map((u) => (u.id === target.id ? { ...u, dernierAcces: now } : u)),
            activityLog: [
              {
                id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                userId: target.id,
                userName: `${target.prenom} ${target.nom}`.trim(),
                userRole: target.role,
                module: 'Session',
                action: `Connexion authentifiée (${target.role})`,
                actionType: 'session',
                entityId: target.id,
                date: now,
              },
              ...(prev.activityLog || []).slice(0, 499),
            ],
          }));
          notify(`Connecté en tant que ${target.prenom} ${target.nom} (${target.role})`);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de contacter le serveur d’authentification.' };
      }
    },
    [data, notify]
  );

  const logout = useCallback(
    async (reason?: string) => {
      const token = getAuthToken();
      if (token) {
        try {
          await fetch('/api/auth/logout', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          });
        } catch {
          // Ignore network errors during logout
        }
      }
      clearAuthToken();
      appendLog('Session', reason ? `Session verrouillée : ${reason}` : 'Déconnexion manuelle', {
        actionType: 'session',
        entityId: currentUser.id,
      });
      setIsAuthenticated(false);
      setAuthSession(null);
      setAuthLockedReason(reason || '');
      refreshAuthStatus();
    },
    [appendLog, currentUser.id, refreshAuthStatus]
  );

  const changeOwnPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const sec = getEffectiveSecuritySettings(data);
        const res = await authFetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword,
            newPassword,
            requireStrong: sec.requireStrongPasswords,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: payload.error || 'Échec de la mise à jour.' };
        appendLog('Sécurité', 'Modification du mot de passe personnel', {
          actionType: 'settings',
          entityId: currentUser.id,
        });
        notify('Mot de passe mis à jour avec succès');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la modification.' };
      }
    },
    [appendLog, currentUser.id, data, notify]
  );

  const setUserPassword = useCallback(
    async (user: AppUser, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (currentUser.role !== 'Administrateur') {
        return { ok: false, error: 'Action réservée aux Administrateurs.' };
      }
      try {
        const sec = getEffectiveSecuritySettings(data);
        const res = await authFetch('/api/auth/users/set-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: user.id,
            email: user.email,
            role: user.role,
            password,
            requireStrong: sec.requireStrongPasswords,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: payload.error || 'Échec de l’enregistrement.' };
        await refreshAuthStatus();
        appendLog('Sécurité', `Mot de passe défini pour ${user.prenom} ${user.nom}`, {
          actionType: 'settings',
          entityId: user.id,
        });
        notify(`Mot de passe enregistré pour ${user.prenom} ${user.nom}`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la configuration.' };
      }
    },
    [appendLog, currentUser.role, data, notify, refreshAuthStatus]
  );

  // Inactivity auto-lock timer
  useEffect(() => {
    if (!isAuthenticated) return;
    const sec = getEffectiveSecuritySettings(data);
    const timeoutMs = Math.max(5, Math.min(240, sec.sessionTimeoutMinutes)) * 60 * 1000;
    let lastActivity = Date.now();

    const bump = () => {
      lastActivity = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));

    const interval = setInterval(() => {
      if (Date.now() - lastActivity >= timeoutMs) {
        logout('Inactivité prolongée — session verrouillée automatiquement.');
      }
    }, 30_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      clearInterval(interval);
    };
  }, [isAuthenticated, data.securitySettings, logout]);

  // Automatic & manual backups
  const createManualBackup = useCallback(async (): Promise<boolean> => {
    if (currentUser.role !== 'Administrateur') {
      notify('Action réservée aux Administrateurs', 'error');
      return false;
    }
    const sec = getEffectiveSecuritySettings(data);
    const result = await createBackupSnapshot(
      data,
      'Manuelle',
      `${currentUser.prenom} ${currentUser.nom} (${currentUser.role})`,
      sec.maxBackups,
      false
    );
    setBackups(result.list);
    if (result.snapshot) {
      appendLog('Sécurité', `Sauvegarde manuelle créée (${result.snapshot.id})`, {
        actionType: 'export',
        entityId: result.snapshot.id,
      });
      notify('Sauvegarde locale créée et vérifiée (SHA-256)');
      return true;
    }
    notify('Espace de stockage navigateur insuffisant pour la sauvegarde', 'error');
    return false;
  }, [appendLog, currentUser, data, notify]);

  const restoreBackup = useCallback(
    async (id: string): Promise<boolean> => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return false;
      }
      const target = backups.find((b) => b.id === id);
      if (!target) {
        notify('Sauvegarde introuvable', 'error');
        return false;
      }
      const checkHash = await computeSha256Hex(target.payload);
      if (checkHash !== target.checksum) {
        notify('Intégrité invalide : cette sauvegarde semble altérée', 'error');
        return false;
      }
      const validated = validateBackupJson(target.payload);
      if (!validated.valid || !validated.data) {
        notify(validated.error || 'Structure de sauvegarde invalide', 'error');
        return false;
      }

      // Automatic safety snapshot before restore
      const sec = getEffectiveSecuritySettings(data);
      const preRestore = await createBackupSnapshot(
        data,
        'Avant restauration',
        `${currentUser.prenom} ${currentUser.nom} (${currentUser.role})`,
        sec.maxBackups,
        false
      );
      setBackups(preRestore.list);

      const parsed = validated.data;
      setData({
        ...INITIAL_SEED_DATA,
        ...parsed,
        securitySettings: {
          ...DEFAULT_SECURITY_SETTINGS,
          ...(parsed.securitySettings || data.securitySettings || {}),
        },
        activityLog: [
          {
            id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            userId: currentUser.id,
            userName: `${currentUser.prenom} ${currentUser.nom}`.trim(),
            userRole: currentUser.role,
            module: 'Sécurité',
            action: `Restauration de la sauvegarde ${target.id}`,
            actionType: 'import',
            entityId: target.id,
            date: new Date().toISOString(),
          },
          ...(Array.isArray(parsed.activityLog) ? parsed.activityLog : []).slice(0, 499),
        ],
      });
      notify(`Sauvegarde ${target.id} restaurée avec succès`);
      return true;
    },
    [backups, currentUser, data, notify]
  );

  const removeBackup = useCallback(
    (id: string) => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return;
      }
      const next = deleteBackupSnapshot(id);
      setBackups(next);
      appendLog('Sécurité', `Suppression de la sauvegarde ${id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Sauvegarde supprimée', 'info');
    },
    [appendLog, currentUser.role, notify]
  );

  const updateSecuritySettings = useCallback(
    (patch: Partial<SecuritySettings>) => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return;
      }
      const clamped: Partial<SecuritySettings> = { ...patch };
      if (clamped.sessionTimeoutMinutes !== undefined) {
        clamped.sessionTimeoutMinutes = Math.max(5, Math.min(240, Math.round(clamped.sessionTimeoutMinutes)));
      }
      if (clamped.lockoutMaxAttempts !== undefined) {
        clamped.lockoutMaxAttempts = Math.max(3, Math.min(10, Math.round(clamped.lockoutMaxAttempts)));
      }
      if (clamped.lockoutDurationMinutes !== undefined) {
        clamped.lockoutDurationMinutes = Math.max(1, Math.min(60, Math.round(clamped.lockoutDurationMinutes)));
      }
      if (clamped.autoBackupIntervalMinutes !== undefined) {
        clamped.autoBackupIntervalMinutes = Math.max(
          5,
          Math.min(1440, Math.round(clamped.autoBackupIntervalMinutes))
        );
      }
      if (clamped.maxBackups !== undefined) {
        clamped.maxBackups = Math.max(3, Math.min(25, Math.round(clamped.maxBackups)));
      }
      setData((prev) => ({
        ...prev,
        securitySettings: {
          ...DEFAULT_SECURITY_SETTINGS,
          ...(prev.securitySettings || {}),
          ...clamped,
        },
      }));
      appendLog('Sécurité', 'Mise à jour de la politique de sécurité et sauvegardes', {
        actionType: 'settings',
      });
      notify('Paramètres de sécurité enregistrés');
    },
    [appendLog, currentUser.role, notify]
  );

  // Automatic backup scheduler (checks every 60s when signed in)
  useEffect(() => {
    if (!isAuthenticated) return;
    const sec = getEffectiveSecuritySettings(data);
    if (!sec.autoBackupEnabled) return;
    const intervalMs = Math.max(5, sec.autoBackupIntervalMinutes) * 60 * 1000;

    const tick = async () => {
      const existing = loadBackupSnapshots();
      const latestAt = existing[0] ? new Date(existing[0].createdAt).getTime() : 0;
      if (Date.now() - latestAt < intervalMs) return;
      const result = await createBackupSnapshot(
        data,
        'Automatique',
        'Système de sauvegarde automatique',
        sec.maxBackups,
        true
      );
      if (result.snapshot) {
        setBackups(result.list);
      }
    };

    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, [isAuthenticated, data]);

  // STAFF CRUD
  const addStaff = useCallback(
    (member: Omit<StaffMember, 'id'>) => {
      if (!ensureCanMutate('staff', 'ajouter un collaborateur')) return;
      if (member.email && !isValidEmail(member.email)) {
        notify('Adresse e-mail du collaborateur invalide', 'error');
        return;
      }
      if (!isValidPhone(member.telephone) || !isNonNegativeFinite(member.salaireMensuel)) {
        notify('Téléphone ou salaire invalide', 'error');
        return;
      }
      setData((prev) => {
        const id = generateNextId('EMP-', prev.staff.map((s) => s.id), 3);
        return { ...prev, staff: [{ ...member, id }, ...prev.staff] };
      });
      appendLog('Personnels', `Ajout du collaborateur ${member.prenom} ${member.nom}`, {
        actionType: 'create',
        details: `${member.poste} · ${member.departement}`,
      });
      pushNotification('Membre ajouté', `${member.prenom} ${member.nom} a rejoint l’équipe.`, 'success');
      notify('Collaborateur enregistré avec succès');
    },
    [appendLog, ensureCanMutate, notify, pushNotification]
  );

  const updateStaff = useCallback(
    (id: string, member: Partial<StaffMember>) => {
      if (!ensureCanMutate('staff', 'modifier un collaborateur')) return;
      if (member.email !== undefined && member.email && !isValidEmail(member.email)) {
        notify('Adresse e-mail du collaborateur invalide', 'error');
        return;
      }
      if (member.salaireMensuel !== undefined && !isNonNegativeFinite(member.salaireMensuel)) {
        notify('Salaire invalide', 'error');
        return;
      }
      setData((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === id ? { ...s, ...member } : s)),
      }));
      appendLog('Personnels', `Mise à jour du collaborateur ${id}`, {
        actionType: 'update',
        entityId: id,
      });
      notify('Fiche collaborateur mise à jour');
    },
    [appendLog, ensureCanMutate, notify]
  );

  const deleteStaff = useCallback(
    (id: string) => {
      if (!ensureCanMutate('staff', 'supprimer un collaborateur')) return;
      const target = data.staff.find((s) => s.id === id);
      setData((prev) => ({
        ...prev,
        staff: prev.staff.filter((s) => s.id !== id),
      }));
      appendLog(
        'Personnels',
        `Suppression du collaborateur ${target ? `${target.prenom} ${target.nom}` : id}`,
        { actionType: 'delete', entityId: id }
      );
      notify('Collaborateur supprimé', 'info');
    },
    [appendLog, data.staff, ensureCanMutate, notify]
  );

  // CLIENT CRUD
  const addClient = useCallback(
    (client: Omit<Client, 'id'>) => {
      if (!ensureCanMutate('clients', 'créer un client')) return;
      if (!client.entreprise.trim()) {
        notify('Le nom de l’entreprise cliente est obligatoire', 'error');
        return;
      }
      if (client.email && !isValidEmail(client.email)) {
        notify('Adresse e-mail client invalide', 'error');
        return;
      }
      if (!isValidPhone(client.telephone)) {
        notify('Numéro de téléphone client invalide', 'error');
        return;
      }
      if (!isNonNegativeFinite(client.montantContrat)) {
        notify('Montant du contrat invalide', 'error');
        return;
      }
      if (!isDateRangeValid(client.dateDebut, client.dateFin)) {
        notify('La date de fin doit être postérieure à la date de début', 'error');
        return;
      }
      setData((prev) => {
        const id = generateNextId('CL-', prev.clients.map((c) => c.id), 3);
        const contractId = generateNextId('CTR-2026-', prev.contracts.map((c) => c.id), 3);
        const responsableId = prev.staff.find((s) => s.statut === 'Actif')?.id || '';
        const newContract: Contract = {
          id: contractId,
          clientId: id,
          packId: client.packId,
          dateSouscription: client.dateInscription,
          dateDebut: client.dateDebut,
          dateFin: client.dateFin,
          montantContrat: client.montantContrat,
          frequencePaiement: 'Trimestriel',
          statut: client.statut === 'Actif' ? 'Actif' : 'En attente',
          responsableId,
        };
        const paymentId = generateNextId('PAY-', prev.payments.map((p) => p.id), 3);
        const newPayment: Payment = {
          id: paymentId,
          contractId,
          clientId: id,
          montant: Math.round(client.montantContrat * 0.5),
          dateEcheance: client.dateDebut,
          datePaiement: client.statut === 'Actif' ? client.dateInscription : null,
          statut: client.statut === 'Actif' ? 'Encaissé' : 'En attente',
          methode: 'Virement',
          reference: `VIR-${id}`,
        };
        return {
          ...prev,
          clients: [{ ...client, id }, ...prev.clients],
          contracts: [newContract, ...prev.contracts],
          payments: [newPayment, ...prev.payments],
        };
      });
      appendLog('Clients', `Création du client ${client.entreprise}`, {
        actionType: 'create',
        details: `Statut ${client.statut} · Contrat ${Math.round(client.montantContrat)} ${data.settings.devise}`,
      });
      pushNotification(
        'Nouveau client',
        `${client.entreprise} a été ajouté avec son contrat associé.`,
        'success',
        { categorie: 'client', lien: '/clients' }
      );
      notify('Client enregistré et tableau de bord mis à jour');
    },
    [appendLog, data.settings.devise, ensureCanMutate, notify, pushNotification]
  );

  const updateClient = useCallback(
    (id: string, client: Partial<Client>) => {
      if (!ensureCanMutate('clients', 'modifier un client')) return;
      if (client.email !== undefined && client.email && !isValidEmail(client.email)) {
        notify('Adresse e-mail client invalide', 'error');
        return;
      }
      if (client.montantContrat !== undefined && !isNonNegativeFinite(client.montantContrat)) {
        notify('Montant du contrat invalide', 'error');
        return;
      }
      setData((prev) => ({
        ...prev,
        clients: prev.clients.map((c) => (c.id === id ? { ...c, ...client } : c)),
      }));
      appendLog('Clients', `Mise à jour de la fiche client ${client.entreprise || id}`, {
        actionType: 'update',
        entityId: id,
      });
      notify('Fiche client mise à jour');
    },
    [appendLog, ensureCanMutate, notify]
  );

  const deleteClient = useCallback(
    (id: string) => {
      if (!ensureCanMutate('clients', 'supprimer un client')) return;
      const target = data.clients.find((c) => c.id === id);
      setData((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.id !== id),
        contracts: prev.contracts.filter((c) => c.clientId !== id),
        payments: prev.payments.filter((p) => p.clientId !== id),
      }));
      appendLog('Clients', `Suppression du client ${target?.entreprise || id}`, {
        actionType: 'delete',
        entityId: id,
        details: 'Contrats et paiements liés supprimés.',
      });
      notify('Client et contrats associés supprimés', 'info');
    },
    [appendLog, data.clients, ensureCanMutate, notify]
  );

  // PACK CRUD
  const addPack = useCallback(
    (pack: Omit<Pack, 'id'>) => {
      const id = `pack-${Date.now()}`;
      setData((prev) => ({ ...prev, packs: [...prev.packs, { ...pack, id }] }));
      appendLog('Nos Packs', `Création du pack ${pack.nom}`, {
        actionType: 'create',
        entityId: id,
      });
      notify('Nouveau pack créé');
    },
    [appendLog, notify]
  );

  const updatePack = useCallback(
    (id: string, pack: Partial<Pack>) => {
      setData((prev) => ({
        ...prev,
        packs: prev.packs.map((p) => (p.id === id ? { ...p, ...pack } : p)),
      }));
      appendLog('Nos Packs', `Mise à jour du pack ${pack.nom || id}`, {
        actionType: 'update',
        entityId: id,
      });
      notify('Pack mis à jour avec succès');
    },
    [appendLog, notify]
  );

  const deletePack = useCallback(
    (id: string) => {
      const target = data.packs.find((p) => p.id === id);
      setData((prev) => ({
        ...prev,
        packs: prev.packs.filter((p) => p.id !== id),
      }));
      appendLog('Nos Packs', `Suppression du pack ${target?.nom || id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Pack supprimé', 'info');
    },
    [appendLog, data.packs, notify]
  );

  const assignPackToClient = useCallback(
    (
      packId: string,
      clientId: string,
      montantContrat: number,
      dateDebut: string,
      dateFin: string,
      responsableId: string
    ) => {
      setData((prev) => {
        const contractId = generateNextId('CTR-2026-', prev.contracts.map((c) => c.id), 3);
        const newContract: Contract = {
          id: contractId,
          clientId,
          packId,
          dateSouscription: dateDebut,
          dateDebut,
          dateFin,
          montantContrat,
          frequencePaiement: 'Trimestriel',
          statut: 'Actif',
          responsableId,
        };
        const updatedClients = prev.clients.map((c) =>
          c.id === clientId
            ? { ...c, packId, montantContrat, dateDebut, dateFin, statut: 'Actif' as const }
            : c
        );
        return {
          ...prev,
          clients: updatedClients,
          contracts: [newContract, ...prev.contracts],
        };
      });
      const packName = data.packs.find((p) => p.id === packId)?.nom || packId;
      const clientName = data.clients.find((c) => c.id === clientId)?.entreprise || clientId;
      appendLog('Nos Packs', `Attribution du pack ${packName} à ${clientName}`, {
        actionType: 'create',
        entityId: clientId,
      });
      notify('Pack attribué et contrat activé');
    },
    [appendLog, data.clients, data.packs, notify]
  );

  // CONTRACT CRUD
  const addContract = useCallback(
    (contract: Omit<Contract, 'id'>) => {
      setData((prev) => {
        const id = generateNextId('CTR-2026-', prev.contracts.map((c) => c.id), 3);
        return { ...prev, contracts: [{ ...contract, id }, ...prev.contracts] };
      });
      const clientName = data.clients.find((c) => c.id === contract.clientId)?.entreprise || contract.clientId;
      appendLog('Contrats', `Création de contrat pour ${clientName}`, {
        actionType: 'create',
        details: `${Math.round(contract.montantContrat)} ${data.settings.devise} · ${contract.statut}`,
      });
      notify('Contrat enregistré');
    },
    [appendLog, data.clients, data.settings.devise, notify]
  );

  const updateContract = useCallback(
    (id: string, contract: Partial<Contract>) => {
      setData((prev) => ({
        ...prev,
        contracts: prev.contracts.map((c) => (c.id === id ? { ...c, ...contract } : c)),
      }));
      appendLog('Contrats', `Mise à jour du contrat ${id}`, {
        actionType: contract.statut ? 'status' : 'update',
        entityId: id,
        details: contract.statut ? `Statut → ${contract.statut}` : undefined,
      });
      notify('Contrat mis à jour');
    },
    [appendLog, notify]
  );

  const deleteContract = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        contracts: prev.contracts.filter((c) => c.id !== id),
        payments: prev.payments.filter((p) => p.contractId !== id),
      }));
      appendLog('Contrats', `Suppression du contrat ${id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Contrat supprimé', 'info');
    },
    [appendLog, notify]
  );

  // PAYMENTS
  const addPayment = useCallback(
    (payment: Omit<Payment, 'id'>) => {
      if (!ensureCanMutate('payments', 'enregistrer un paiement')) return;
      if (!isPositiveFinite(payment.montant)) {
        notify('Le montant du paiement doit être strictement positif', 'error');
        return;
      }
      setData((prev) => {
        const id = generateNextId('PAY-', prev.payments.map((p) => p.id), 3);
        return { ...prev, payments: [{ ...payment, id }, ...prev.payments] };
      });
      appendLog('Paiements', `Ajout du paiement ${payment.reference} (${Math.round(payment.montant)} ${data.settings.devise})`, {
        actionType: 'payment',
        details: `${payment.methode} · ${payment.statut}`,
      });
      notify('Paiement enregistré');
    },
    [appendLog, data.settings.devise, ensureCanMutate, notify]
  );

  const markPaymentCollected = useCallback(
    (id: string) => {
      const today = new Date().toISOString().slice(0, 10);
      setData((prev) => ({
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === id ? { ...p, statut: 'Encaissé', datePaiement: today } : p
        ),
      }));
      appendLog('Paiements', `Paiement ${id} marqué comme encaissé`, {
        actionType: 'payment',
        entityId: id,
      });
      notify('Paiement marqué comme encaissé');
    },
    [appendLog, notify]
  );

  const deletePayment = useCallback(
    (id: string) => {
      const targetRef = data.payments.find((p) => p.id === id)?.reference || id;
      setData((prev) => {
        const target = prev.payments.find((p) => p.id === id);
        let updatedInvoices = prev.invoices;
        if (target && target.statut === 'Encaissé' && target.invoiceId) {
          updatedInvoices = prev.invoices.map((inv) => {
            if (inv.id !== target.invoiceId) return inv;
            const totalTTC = computeQuoteTotals(inv).totalTTC;
            const nextPaid = Math.max(0, (inv.montantPaye || 0) - target.montant);
            const nextStatus: Invoice['statut'] =
              nextPaid + 0.5 >= totalTTC
                ? 'Payée'
                : nextPaid > 0
                ? 'Partielle'
                : 'Émise';
            return {
              ...inv,
              montantPaye: nextPaid,
              statut: nextStatus,
              datePaiement: nextPaid > 0 ? inv.datePaiement : null,
            };
          });
        }
        return {
          ...prev,
          payments: prev.payments.filter((p) => p.id !== id),
          invoices: updatedInvoices,
        };
      });
      appendLog('Paiements', `Suppression du paiement ${targetRef}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Paiement supprimé et soldes mis à jour', 'info');
    },
    [appendLog, data.payments, notify]
  );

  // CALENDAR EVENTS CRUD
  const addEvent = useCallback(
    (event: Omit<CalendarEvent, 'id'>) => {
      setData((prev) => {
        const id = generateNextId('EVT-', prev.events.map((e) => e.id), 3);
        return { ...prev, events: [{ ...event, id }, ...prev.events] };
      });
      appendLog('Calendrier', `Ajout ${event.type.toLowerCase()} : ${event.titre} (${event.date})`, {
        actionType: 'create',
      });
      pushNotification(
        `Nouveau ${event.type.toLowerCase()}`,
        `${event.titre} prévu le ${event.date} à ${event.heureDebut}.`,
        event.type === 'Échéance' ? 'warning' : 'info',
        { categorie: 'echeance', lien: '/calendrier' }
      );
      notify('Événement ajouté au calendrier');
    },
    [appendLog, notify, pushNotification]
  );

  const updateEvent = useCallback(
    (id: string, event: Partial<CalendarEvent>) => {
      setData((prev) => ({
        ...prev,
        events: prev.events.map((e) => (e.id === id ? { ...e, ...event } : e)),
      }));
      appendLog('Calendrier', `Mise à jour de l’événement ${event.titre || id}`, {
        actionType: event.statut ? 'status' : 'update',
        entityId: id,
      });
      notify('Événement mis à jour');
    },
    [appendLog, notify]
  );

  const deleteEvent = useCallback(
    (id: string) => {
      const target = data.events.find((e) => e.id === id);
      setData((prev) => ({
        ...prev,
        events: prev.events.filter((e) => e.id !== id),
      }));
      appendLog('Calendrier', `Suppression de l’événement ${target?.titre || id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Événement supprimé', 'info');
    },
    [appendLog, data.events, notify]
  );

  // QUOTES CRUD
  const addQuote = useCallback(
    (quote: Omit<Quote, 'id'>): string => {
      const id = generateNextId('DEV-2026-', data.quotes.map((q) => q.id), 3);
      setData((prev) => {
        const nextId = generateNextId('DEV-2026-', prev.quotes.map((q) => q.id), 3);
        return { ...prev, quotes: [{ ...quote, id: nextId }, ...prev.quotes] };
      });
      appendLog('Devis', `Création du devis ${id} : ${quote.objet}`, {
        actionType: 'create',
        entityId: id,
      });
      pushNotification('Nouveau devis créé', `${id} — ${quote.objet}`, 'success');
      notify(`Devis ${id} enregistré`);
      return id;
    },
    [appendLog, data.quotes, notify, pushNotification]
  );

  const updateQuote = useCallback(
    (id: string, quote: Partial<Quote>) => {
      setData((prev) => ({
        ...prev,
        quotes: prev.quotes.map((q) => (q.id === id ? { ...q, ...quote } : q)),
      }));
      appendLog('Devis', `Mise à jour du devis ${id}`, {
        actionType: quote.statut ? 'status' : 'update',
        entityId: id,
        details: quote.statut ? `Statut → ${quote.statut}` : undefined,
      });
      notify(`Devis ${id} mis à jour`);
    },
    [appendLog, notify]
  );

  const deleteQuote = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        quotes: prev.quotes.filter((q) => q.id !== id),
      }));
      appendLog('Devis', `Suppression du devis ${id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Devis supprimé', 'info');
    },
    [appendLog, notify]
  );

  const duplicateQuote = useCallback(
    (id: string) => {
      setData((prev) => {
        const source = prev.quotes.find((q) => q.id === id);
        if (!source) return prev;
        const newId = generateNextId('DEV-2026-', prev.quotes.map((q) => q.id), 3);
        const today = new Date().toISOString().slice(0, 10);
        const validDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
        const clone: Quote = {
          ...source,
          id: newId,
          objet: `${source.objet} (copie)`,
          dateEmission: today,
          dateValidite: validDate,
          statut: 'Brouillon',
          convertedContractId: undefined,
          items: source.items.map((item, idx) => ({
            ...item,
            id: `QI-${Date.now()}-${idx}`,
          })),
        };
        return { ...prev, quotes: [clone, ...prev.quotes] };
      });
      appendLog('Devis', `Duplication du devis ${id}`, {
        actionType: 'create',
        entityId: id,
      });
      notify('Devis dupliqué en brouillon');
    },
    [appendLog, notify]
  );

  const convertQuoteToContract = useCallback(
    (id: string) => {
      const target = data.quotes.find((q) => q.id === id);
      if (!target || target.convertedContractId) return;

      const totals = computeQuoteTotals(target);
      const today = new Date().toISOString().slice(0, 10);
      const endDate = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);

      setData((prev) => {
        const quote = prev.quotes.find((q) => q.id === id);
        if (!quote || quote.convertedContractId) return prev;
        const client = prev.clients.find((c) => c.id === quote.clientId);
        const contractId = generateNextId('CTR-2026-', prev.contracts.map((c) => c.id), 3);
        const newContract: Contract = {
          id: contractId,
          clientId: quote.clientId,
          packId: client?.packId || prev.packs[0]?.id || 'pack-social',
          dateSouscription: today,
          dateDebut: today,
          dateFin: endDate,
          montantContrat: Math.round(totals.totalHT),
          frequencePaiement: 'Trimestriel',
          statut: 'Actif',
          responsableId: quote.responsableId || prev.staff.find((s) => s.statut === 'Actif')?.id || '',
        };
        return {
          ...prev,
          contracts: [newContract, ...prev.contracts],
          quotes: prev.quotes.map((q) =>
            q.id === id ? { ...q, statut: 'Accepté', convertedContractId: contractId } : q
          ),
        };
      });
      appendLog('Devis', `Conversion du devis ${target.id} en contrat actif`, {
        actionType: 'status',
        entityId: target.id,
        details: `${Math.round(totals.totalHT)} ${data.settings.devise} HT`,
      });
      pushNotification(
        'Devis converti en contrat',
        `${target.id} a été converti en contrat actif (${Math.round(totals.totalHT)} ${data.settings.devise} HT).`,
        'success'
      );
      notify('Devis accepté et converti en contrat actif');
    },
    [appendLog, data.quotes, data.settings.devise, notify, pushNotification]
  );

  // INVOICES CRUD
  const addInvoice = useCallback(
    (invoice: Omit<Invoice, 'id'>): string => {
      const id = generateNextId('FAC-2026-', data.invoices.map((f) => f.id), 3);
      setData((prev) => {
        const nextId = generateNextId('FAC-2026-', prev.invoices.map((f) => f.id), 3);
        return { ...prev, invoices: [{ ...invoice, id: nextId }, ...prev.invoices] };
      });
      appendLog('Facturation', `Création de la facture ${id} : ${invoice.objet}`, {
        actionType: 'create',
        entityId: id,
      });
      pushNotification('Nouvelle facture créée', `${id} — ${invoice.objet}`, 'info', {
        categorie: 'facture',
        lien: '/facturation',
      });
      notify(`Facture ${id} enregistrée`);
      return id;
    },
    [appendLog, data.invoices, notify, pushNotification]
  );

  const updateInvoice = useCallback(
    (id: string, invoice: Partial<Invoice>) => {
      setData((prev) => ({
        ...prev,
        invoices: prev.invoices.map((f) => (f.id === id ? { ...f, ...invoice } : f)),
      }));
      appendLog('Facturation', `Mise à jour de la facture ${id}`, {
        actionType: invoice.statut ? 'status' : 'update',
        entityId: id,
        details: invoice.statut ? `Statut → ${invoice.statut}` : undefined,
      });
      notify(`Facture ${id} mise à jour`);
    },
    [appendLog, notify]
  );

  const deleteInvoice = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        invoices: prev.invoices.filter((f) => f.id !== id),
      }));
      appendLog('Facturation', `Suppression de la facture ${id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Facture supprimée', 'info');
    },
    [appendLog, notify]
  );

  const recordInvoicePayment = useCallback(
    (id: string, amount: number, methode: Payment['methode'], datePaiement: string) => {
      setData((prev) => {
        const inv = prev.invoices.find((f) => f.id === id);
        if (!inv) return prev;
        const totals = computeQuoteTotals(inv);
        const newPaid = Math.min(totals.totalTTC, Math.max(0, (inv.montantPaye || 0) + amount));
        const newStatus: Invoice['statut'] =
          newPaid + 0.5 >= totals.totalTTC ? 'Payée' : 'Partielle';

        const paymentId = generateNextId('PAY-', prev.payments.map((p) => p.id), 3);
        const linkedPayment: Payment = {
          id: paymentId,
          contractId: inv.contractId || id,
          invoiceId: id,
          clientId: inv.clientId,
          montant: Math.round(amount),
          dateEcheance: inv.dateEcheance,
          datePaiement,
          statut: 'Encaissé',
          methode,
          reference: `${id}-REG-${paymentId.slice(-3)}`,
        };

        return {
          ...prev,
          invoices: prev.invoices.map((f) =>
            f.id === id
              ? {
                  ...f,
                  montantPaye: newPaid,
                  datePaiement,
                  methodePaiement: methode,
                  statut: newStatus,
                }
              : f
          ),
          payments: [linkedPayment, ...prev.payments],
        };
      });
      appendLog(
        'Paiements',
        `Règlement facture ${id} : ${Math.round(amount)} ${data.settings.devise} (${methode})`,
        { actionType: 'payment', entityId: id }
      );
      pushNotification('Paiement de facture encaissé', `${id} — ${Math.round(amount)} ${data.settings.devise}`, 'success', {
        categorie: 'facture',
        lien: '/paiements',
      });
      notify('Paiement enregistré et encaissements actualisés');
    },
    [appendLog, data.settings.devise, notify, pushNotification]
  );

  const recordClientPayment = useCallback(
    (params: {
      clientId: string;
      invoiceId?: string;
      contractId?: string;
      montant: number;
      methode: Payment['methode'];
      datePaiement: string;
      reference?: string;
      notes?: string;
    }) => {
      const amount = Math.max(0, Math.round(params.montant));
      if (amount <= 0) return;

      setData((prev) => {
        const paymentId = generateNextId('PAY-', prev.payments.map((p) => p.id), 3);
        const linkedInvoice = params.invoiceId
          ? prev.invoices.find((f) => f.id === params.invoiceId)
          : undefined;

        const newPayment: Payment = {
          id: paymentId,
          contractId: params.contractId || linkedInvoice?.contractId || params.invoiceId || 'DIRECT',
          invoiceId: params.invoiceId || undefined,
          clientId: params.clientId,
          montant: amount,
          dateEcheance: linkedInvoice?.dateEcheance || params.datePaiement,
          datePaiement: params.datePaiement,
          statut: 'Encaissé',
          methode: params.methode,
          reference: params.reference?.trim() || `${linkedInvoice?.id || 'REG'}-${paymentId.slice(-3)}`,
          notes: params.notes?.trim() || undefined,
        };

        const updatedInvoices = linkedInvoice
          ? prev.invoices.map((inv) => {
              if (inv.id !== linkedInvoice.id) return inv;
              const totals = computeQuoteTotals(inv);
              const nextPaid = Math.min(totals.totalTTC, (inv.montantPaye || 0) + amount);
              const nextStatus: Invoice['statut'] =
                nextPaid + 0.5 >= totals.totalTTC ? 'Payée' : 'Partielle';
              return {
                ...inv,
                montantPaye: nextPaid,
                datePaiement: params.datePaiement,
                methodePaiement: params.methode,
                statut: nextStatus,
              };
            })
          : prev.invoices;

        return {
          ...prev,
          payments: [newPayment, ...prev.payments],
          invoices: updatedInvoices,
        };
      });

      const clientName = data.clients.find((c) => c.id === params.clientId)?.entreprise || 'Client';
      appendLog(
        'Paiements',
        `Encaissement client ${clientName} : ${amount} ${data.settings.devise}`,
        {
          actionType: 'payment',
          entityId: params.invoiceId || params.contractId || params.clientId,
          details: `${params.methode}${params.reference ? ` · Réf. ${params.reference}` : ''}`,
        }
      );
      pushNotification(
        'Paiement client encaissé',
        `${clientName} — ${amount} ${data.settings.devise}${params.invoiceId ? ` (${params.invoiceId})` : ''}.`,
        'success'
      );
      notify('Paiement enregistré et solde client mis à jour');
    },
    [appendLog, data.clients, data.settings.devise, notify, pushNotification]
  );

  const convertQuoteToInvoice = useCallback(
    (quoteId: string): string => {
      const quote = data.quotes.find((q) => q.id === quoteId);
      if (!quote) return '';
      const invId = generateNextId('FAC-2026-', data.invoices.map((f) => f.id), 3);
      const today = new Date().toISOString().slice(0, 10);
      const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

      setData((prev) => {
        const src = prev.quotes.find((q) => q.id === quoteId);
        if (!src) return prev;
        const nextInvId = generateNextId('FAC-2026-', prev.invoices.map((f) => f.id), 3);
        const newInvoice: Invoice = {
          id: nextInvId,
          clientId: src.clientId,
          contractId: src.convertedContractId,
          quoteId: src.id,
          objet: src.objet,
          dateEmission: today,
          dateEcheance: due,
          items: src.items.map((item, idx) => ({ ...item, id: `II-${Date.now()}-${idx}` })),
          remiseGlobalePourcent: src.remiseGlobalePourcent,
          tvaPourcent: src.tvaPourcent,
          montantPaye: 0,
          datePaiement: null,
          methodePaiement: 'Virement',
          statut: 'Émise',
          conditionsPaiement: src.conditionsPaiement,
          notes: src.notes,
        };
        return {
          ...prev,
          invoices: [newInvoice, ...prev.invoices],
          quotes: prev.quotes.map((q) => (q.id === quoteId ? { ...q, statut: 'Accepté' } : q)),
        };
      });
      appendLog('Devis', `Conversion du devis ${quoteId} en facture ${invId}`, {
        actionType: 'create',
        entityId: invId,
        details: `Devis source : ${quoteId}`,
      });
      pushNotification('Facture générée depuis un devis', `${invId} créée à partir de ${quoteId}.`, 'success');
      notify(`Facture ${invId} générée avec succès`);
      return invId;
    },
    [appendLog, data.quotes, data.invoices, notify, pushNotification]
  );

  // EXPENSES CRUD
  const addExpense = useCallback(
    (expense: Omit<Expense, 'id'>) => {
      if (!ensureCanMutate('finances', 'enregistrer une dépense')) return;
      if (!expense.libelle.trim() || !isPositiveFinite(expense.montant)) {
        notify('Libellé et montant positif requis pour la dépense', 'error');
        return;
      }
      setData((prev) => {
        const id = generateNextId('DEP-2026-', prev.expenses.map((e) => e.id), 3);
        return { ...prev, expenses: [{ ...expense, id }, ...prev.expenses] };
      });
      appendLog('Finances', `Enregistrement dépense : ${expense.libelle}`, {
        actionType: 'create',
        details: `${Math.round(expense.montant)} ${data.settings.devise} · ${expense.categorie}`,
      });
      pushNotification(
        'Nouvelle dépense enregistrée',
        `${expense.libelle} (${Math.round(expense.montant)} ${data.settings.devise}).`,
        'info'
      );
      notify('Dépense enregistrée avec succès');
    },
    [appendLog, data.settings.devise, ensureCanMutate, notify, pushNotification]
  );

  const updateExpense = useCallback(
    (id: string, expense: Partial<Expense>) => {
      setData((prev) => ({
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === id ? { ...e, ...expense } : e)),
      }));
      appendLog('Finances', `Mise à jour dépense ${expense.libelle || id}`, {
        actionType: 'update',
        entityId: id,
      });
      notify('Dépense mise à jour');
    },
    [appendLog, notify]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      const target = data.expenses.find((e) => e.id === id);
      setData((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
      }));
      appendLog('Finances', `Suppression dépense ${target?.libelle || id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Dépense supprimée', 'info');
    },
    [appendLog, data.expenses, notify]
  );

  const markExpensePaid = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        expenses: prev.expenses.map((e) => (e.id === id ? { ...e, statut: 'Payée' } : e)),
      }));
      appendLog('Finances', `Dépense ${id} marquée comme payée`, {
        actionType: 'payment',
        entityId: id,
      });
      notify('Dépense marquée comme payée');
    },
    [appendLog, notify]
  );

  // OTHER REVENUES CRUD
  const addOtherRevenue = useCallback(
    (revenue: Omit<OtherRevenue, 'id'>) => {
      setData((prev) => {
        const id = generateNextId('REV-2026-', prev.otherRevenues.map((r) => r.id), 3);
        return { ...prev, otherRevenues: [{ ...revenue, id }, ...prev.otherRevenues] };
      });
      appendLog('Finances', `Enregistrement revenu : ${revenue.libelle}`, {
        actionType: 'create',
        details: `${Math.round(revenue.montant)} ${data.settings.devise} · ${revenue.categorie}`,
      });
      pushNotification(
        'Nouveau revenu enregistré',
        `${revenue.libelle} (${Math.round(revenue.montant)} ${data.settings.devise}).`,
        'success'
      );
      notify('Revenu enregistré avec succès');
    },
    [appendLog, data.settings.devise, notify, pushNotification]
  );

  const updateOtherRevenue = useCallback(
    (id: string, revenue: Partial<OtherRevenue>) => {
      setData((prev) => ({
        ...prev,
        otherRevenues: prev.otherRevenues.map((r) => (r.id === id ? { ...r, ...revenue } : r)),
      }));
      appendLog('Finances', `Mise à jour revenu ${revenue.libelle || id}`, {
        actionType: 'update',
        entityId: id,
      });
      notify('Revenu mis à jour');
    },
    [appendLog, notify]
  );

  const deleteOtherRevenue = useCallback(
    (id: string) => {
      const target = data.otherRevenues.find((r) => r.id === id);
      setData((prev) => ({
        ...prev,
        otherRevenues: prev.otherRevenues.filter((r) => r.id !== id),
      }));
      appendLog('Finances', `Suppression revenu ${target?.libelle || id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Revenu supprimé', 'info');
    },
    [appendLog, data.otherRevenues, notify]
  );

  const markOtherRevenueCollected = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        otherRevenues: prev.otherRevenues.map((r) =>
          r.id === id ? { ...r, statut: 'Encaissé' } : r
        ),
      }));
      appendLog('Finances', `Revenu ${id} marqué comme encaissé`, {
        actionType: 'payment',
        entityId: id,
      });
      notify('Revenu marqué comme encaissé');
    },
    [appendLog, notify]
  );

  // DOCUMENTS (GED) CRUD
  const addDocument = useCallback(
    (docItem: Omit<ClientDocument, 'id'>): boolean => {
      try {
        const id = generateNextId('DOC-2026-', data.documents.map((d) => d.id), 3);
        const nextList = [{ ...docItem, id }, ...data.documents];
        const nextData = { ...data, documents: nextList };
        const serialized = JSON.stringify(nextData);
        try {
          localStorage.setItem(STORAGE_KEY, serialized);
        } catch {
          notify('Espace de stockage du navigateur insuffisant pour ce fichier', 'error');
          return false;
        }
        setData(nextData);
        appendLog('Documents', `Archivage du document ${docItem.titre}`, {
          actionType: 'create',
          entityId: id,
          details: `${docItem.categorie} · ${docItem.nomFichier}`,
        });
        pushNotification(
          'Document archivé',
          `${docItem.titre} ajouté dans « ${docItem.categorie} ».`,
          'success'
        );
        notify('Fichier enregistré dans l’espace documents');
        return true;
      } catch {
        notify('Impossible d’enregistrer ce fichier', 'error');
        return false;
      }
    },
    [appendLog, data, notify, pushNotification]
  );

  const updateDocument = useCallback(
    (id: string, docItem: Partial<ClientDocument>) => {
      setData((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => (d.id === id ? { ...d, ...docItem } : d)),
      }));
      appendLog('Documents', `Mise à jour du document ${docItem.titre || id}`, {
        actionType: 'update',
        entityId: id,
      });
      notify('Informations du document mises à jour');
    },
    [appendLog, notify]
  );

  const deleteDocument = useCallback(
    (id: string) => {
      const target = data.documents.find((d) => d.id === id);
      setData((prev) => ({
        ...prev,
        documents: prev.documents.filter((d) => d.id !== id),
      }));
      appendLog('Documents', `Suppression du document ${target?.titre || id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Document supprimé', 'info');
    },
    [appendLog, data.documents, notify]
  );

  // MARKETING STUDIO IA CRUD
  const addMarketingAsset = useCallback(
    (asset: Omit<MarketingAsset, 'id'>): string => {
      const id = generateNextId('MKT-2026-', data.marketingAssets.map((m) => m.id), 3);
      setData((prev) => {
        const nextId = generateNextId('MKT-2026-', prev.marketingAssets.map((m) => m.id), 3);
        return { ...prev, marketingAssets: [{ ...asset, id: nextId }, ...prev.marketingAssets] };
      });
      const label =
        asset.type === 'post'
          ? 'Publication'
          : asset.type === 'seo'
          ? 'Contenu SEO'
          : 'Campagne publicitaire';
      appendLog('Studio Marketing IA', `Création ${label} : ${asset.titre}`, {
        actionType: 'create',
        entityId: id,
        details: asset.plateforme,
      });
      pushNotification(`${label} généré`, asset.titre, 'success');
      notify(`${label} enregistré dans la bibliothèque`);
      return id;
    },
    [appendLog, data.marketingAssets, notify, pushNotification]
  );

  const updateMarketingAsset = useCallback(
    (id: string, asset: Partial<MarketingAsset>) => {
      const target = data.marketingAssets.find((m) => m.id === id);
      setData((prev) => ({
        ...prev,
        marketingAssets: prev.marketingAssets.map((m) =>
          m.id === id ? { ...m, ...asset } : m
        ),
      }));
      appendLog('Studio Marketing IA', `Mise à jour du contenu ${asset.titre || target?.titre || id}`, {
        actionType: asset.statut ? 'status' : 'update',
        entityId: id,
        details: asset.statut ? `Statut → ${asset.statut}` : undefined,
      });
      notify('Contenu marketing mis à jour');
    },
    [appendLog, data.marketingAssets, notify]
  );

  const deleteMarketingAsset = useCallback(
    (id: string) => {
      const target = data.marketingAssets.find((m) => m.id === id);
      setData((prev) => ({
        ...prev,
        marketingAssets: prev.marketingAssets.filter((m) => m.id !== id),
      }));
      appendLog('Studio Marketing IA', `Suppression du contenu ${target?.titre || id}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Contenu marketing supprimé', 'info');
    },
    [appendLog, data.marketingAssets, notify]
  );

  const scheduleMarketingAsset = useCallback(
    (assetId: string, date: string, heureDebut: string, heureFin: string) => {
      const target = data.marketingAssets.find((m) => m.id === assetId);
      if (!target) return;
      const typeLabel =
        target.type === 'post'
          ? 'Publication'
          : target.type === 'seo'
          ? 'SEO'
          : 'Campagne';
      const eventId = generateNextId('EVT-', data.events.map((e) => e.id), 3);
      setData((prev) => {
        const nextEventId = generateNextId('EVT-', prev.events.map((e) => e.id), 3);
        const newEvent: CalendarEvent = {
          id: nextEventId,
          titre: `[${typeLabel}] ${target.titre}`,
          type: 'Échéance',
          date,
          heureDebut,
          heureFin,
          clientId: target.clientId,
          lieu: target.plateforme,
          description: `Diffusion planifiée depuis Studio Marketing IA · Objectif : ${target.objectif}`,
          statut: 'Planifié',
        };
        return {
          ...prev,
          events: [newEvent, ...prev.events],
          marketingAssets: prev.marketingAssets.map((m) =>
            m.id === assetId
              ? { ...m, statut: 'Planifié', scheduledDate: date, scheduledEventId: nextEventId }
              : m
          ),
        };
      });
      appendLog('Calendrier', `Planification ${typeLabel} : ${target.titre} (${date})`, {
        actionType: 'create',
        entityId: eventId,
        details: `${target.plateforme} · ${heureDebut} - ${heureFin}`,
      });
      pushNotification(
        'Contenu planifié',
        `${target.titre} ajouté au calendrier le ${date}.`,
        'info'
      );
      notify(`Ajouté au calendrier (${eventId})`);
    },
    [appendLog, data.events, data.marketingAssets, notify, pushNotification]
  );

  // BULK IMPORT EXCEL/CSV
  const bulkImportEntity = useCallback(
    (
      entity: ImportableEntityKey,
      rows: Record<string, string>[],
      mode: 'skip' | 'update' | 'append'
    ): { added: number; updated: number; skipped: number } => {
      const schema = IMPORT_SCHEMAS[entity];
      if (!canMutateModule(currentUser.role, schema.module)) {
        notify(`Votre rôle (${currentUser.role}) ne permet pas d’importer dans « ${schema.label} ».`, 'error');
        return { added: 0, updated: 0, skipped: rows.length };
      }

      let added = 0;
      let updated = 0;
      let skipped = 0;
      const today = todayIso();

      setData((prev) => {
        if (entity === 'clients') {
          const nextClients = [...prev.clients];
          const existingIds = nextClients.map((c) => c.id);
          const defaultPackId = prev.packs[0]?.id || 'pack-social';
          let localAdded = 0;
          let localUpdated = 0;
          let localSkipped = 0;

          for (const r of rows) {
            const entreprise = (r.entreprise || '').trim();
            if (!entreprise) {
              localSkipped++;
              continue;
            }
            const emailNorm = (r.email || '').trim().toLowerCase();
            const nameNorm = normalizeHeader(entreprise);
            const dupIndex = nextClients.findIndex(
              (c) =>
                (emailNorm && c.email.toLowerCase() === emailNorm) ||
                normalizeHeader(c.entreprise) === nameNorm
            );
            const matchedPack = r.pack
              ? prev.packs.find(
                  (p) =>
                    normalizeHeader(p.nom) === normalizeHeader(r.pack) ||
                    p.id === r.pack ||
                    p.slug === normalizeHeader(r.pack)
                )
              : undefined;
            const amount = parseFrenchNumber(r.montantContrat);
            const safeAmount = Number.isNaN(amount) ? 0 : Math.max(0, Math.round(amount));

            if (dupIndex >= 0) {
              if (mode === 'skip') {
                localSkipped++;
                continue;
              }
              if (mode === 'update') {
                const cur = nextClients[dupIndex];
                nextClients[dupIndex] = {
                  ...cur,
                  nomResponsable: r.nomResponsable || cur.nomResponsable,
                  prenomResponsable: r.prenomResponsable || cur.prenomResponsable,
                  telephone: r.telephone || cur.telephone,
                  email: r.email || cur.email,
                  adresse: r.adresse || cur.adresse,
                  ville: r.ville || cur.ville,
                  pays: r.pays || cur.pays,
                  secteur: r.secteur || cur.secteur,
                  packId: matchedPack?.id || cur.packId,
                  montantContrat: r.montantContrat ? safeAmount : cur.montantContrat,
                  statut: r.statut ? pickEnum(r.statut, ALLOWED_CLIENT_STATUSES, cur.statut) : cur.statut,
                  notes: r.notes || cur.notes,
                };
                localUpdated++;
                continue;
              }
            }

            const newId = generateNextId('CL-', existingIds, 3);
            existingIds.push(newId);
            const start = parseFlexibleDate(r.dateDebut || r.dateInscription, today);
            const end = parseFlexibleDate(
              r.dateFin,
              new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)
            );
            nextClients.unshift({
              id: newId,
              entreprise,
              nomResponsable: r.nomResponsable || '',
              prenomResponsable: r.prenomResponsable || '',
              telephone: r.telephone || '',
              email: r.email || '',
              adresse: r.adresse || '',
              ville: r.ville || prev.settings.ville || 'Casablanca',
              pays: r.pays || 'Maroc',
              secteur: r.secteur || 'Services',
              dateInscription: parseFlexibleDate(r.dateInscription, today),
              packId: matchedPack?.id || defaultPackId,
              montantContrat: safeAmount,
              dateDebut: start,
              dateFin: end,
              statut: pickEnum(r.statut, ALLOWED_CLIENT_STATUSES, 'Prospect'),
              notes: r.notes || 'Importé depuis Excel/CSV',
            });
            localAdded++;
          }
          added = localAdded;
          updated = localUpdated;
          skipped = localSkipped;
          return { ...prev, clients: nextClients };
        }

        if (entity === 'staff') {
          const nextStaff = [...prev.staff];
          const existingIds = nextStaff.map((s) => s.id);
          let localAdded = 0;
          let localUpdated = 0;
          let localSkipped = 0;
          for (const r of rows) {
            const prenom = (r.prenom || '').trim();
            const nom = (r.nom || '').trim();
            if (!prenom || !nom) {
              localSkipped++;
              continue;
            }
            const emailNorm = (r.email || '').trim().toLowerCase();
            const fullNorm = normalizeHeader(`${prenom} ${nom}`);
            const dupIndex = nextStaff.findIndex(
              (s) =>
                (emailNorm && s.email.toLowerCase() === emailNorm) ||
                normalizeHeader(`${s.prenom} ${s.nom}`) === fullNorm
            );
            const salary = parseFrenchNumber(r.salaireMensuel);
            const safeSalary = Number.isNaN(salary) ? 0 : Math.max(0, Math.round(salary));

            if (dupIndex >= 0) {
              if (mode === 'skip') {
                localSkipped++;
                continue;
              }
              if (mode === 'update') {
                const cur = nextStaff[dupIndex];
                nextStaff[dupIndex] = {
                  ...cur,
                  email: r.email || cur.email,
                  telephone: r.telephone || cur.telephone,
                  poste: r.poste || cur.poste,
                  departement: r.departement || cur.departement,
                  typeContrat: r.typeContrat
                    ? pickEnum(r.typeContrat, ALLOWED_CONTRACT_TYPES, cur.typeContrat)
                    : cur.typeContrat,
                  salaireMensuel: r.salaireMensuel ? safeSalary : cur.salaireMensuel,
                  ville: r.ville || cur.ville,
                  statut: r.statut ? pickEnum(r.statut, ALLOWED_STAFF_STATUSES, cur.statut) : cur.statut,
                };
                localUpdated++;
                continue;
              }
            }

            const newId = generateNextId('EMP-', existingIds, 3);
            existingIds.push(newId);
            nextStaff.unshift({
              id: newId,
              photo: '',
              nom,
              prenom,
              sexe: pickEnum(r.sexe, ALLOWED_GENDERS, 'Homme'),
              dateNaissance: parseFlexibleDate(r.dateNaissance, '1994-01-01'),
              telephone: r.telephone || '',
              email: r.email || '',
              adresse: r.adresse || '',
              ville: r.ville || prev.settings.ville || 'Casablanca',
              poste: r.poste || 'Consultant digital',
              departement: r.departement || 'Opérations',
              dateEmbauche: parseFlexibleDate(r.dateEmbauche, today),
              typeContrat: pickEnum(r.typeContrat, ALLOWED_CONTRACT_TYPES, 'CDI'),
              salaireMensuel: safeSalary,
              statut: pickEnum(r.statut, ALLOWED_STAFF_STATUSES, 'Actif'),
            });
            localAdded++;
          }
          added = localAdded;
          updated = localUpdated;
          skipped = localSkipped;
          return { ...prev, staff: nextStaff };
        }

        if (entity === 'packs') {
          const nextPacks = [...prev.packs];
          const colors = ['#2563EB', '#16A34A', '#7C3AED', '#D97706', '#0EA5E9'];
          let localAdded = 0;
          let localUpdated = 0;
          let localSkipped = 0;
          for (const r of rows) {
            const nom = (r.nom || '').trim();
            const price = parseFrenchNumber(r.prixMensuel);
            if (!nom || Number.isNaN(price) || price < 0) {
              localSkipped++;
              continue;
            }
            const dupIndex = nextPacks.findIndex(
              (p) => normalizeHeader(p.nom) === normalizeHeader(nom)
            );
            const prestations = (r.prestations || '')
              .split(/[;|]/)
              .map((s) => s.trim())
              .filter(Boolean);
            const slug = pickEnum(
              r.slug,
              ['social', 'web', 'seo', 'sea', 'custom'] as const,
              'custom'
            );
            if (dupIndex >= 0) {
              if (mode === 'skip') {
                localSkipped++;
                continue;
              }
              if (mode === 'update') {
                const cur = nextPacks[dupIndex];
                nextPacks[dupIndex] = {
                  ...cur,
                  prixMensuel: Math.round(price),
                  description: r.description || cur.description,
                  prestations: prestations.length ? prestations : cur.prestations,
                  slug: r.slug ? slug : cur.slug,
                  statut: r.statut ? pickEnum(r.statut, ALLOWED_PACK_STATUSES, cur.statut) : cur.statut,
                };
                localUpdated++;
                continue;
              }
            }
            nextPacks.push({
              id: `pack-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              nom,
              slug,
              description: r.description || 'Offre importée depuis Excel/CSV.',
              prestations: prestations.length ? prestations : ['Accompagnement personnalisé'],
              prixMensuel: Math.round(price),
              statut: pickEnum(r.statut, ALLOWED_PACK_STATUSES, 'Actif'),
              couleur: colors[nextPacks.length % colors.length],
            });
            localAdded++;
          }
          added = localAdded;
          updated = localUpdated;
          skipped = localSkipped;
          return { ...prev, packs: nextPacks };
        }

        if (entity === 'expenses') {
          const nextExpenses = [...prev.expenses];
          const existingIds = nextExpenses.map((e) => e.id);
          let localAdded = 0;
          let localUpdated = 0;
          let localSkipped = 0;
          for (const r of rows) {
            const libelle = (r.libelle || '').trim();
            const amount = parseFrenchNumber(r.montant);
            if (!libelle || Number.isNaN(amount) || amount <= 0) {
              localSkipped++;
              continue;
            }
            const dateVal = parseFlexibleDate(r.date, today);
            const refNorm = normalizeHeader(r.reference || '');
            const dupIndex = nextExpenses.findIndex(
              (e) =>
                (refNorm && normalizeHeader(e.reference) === refNorm) ||
                (normalizeHeader(e.libelle) === normalizeHeader(libelle) &&
                  e.date === dateVal &&
                  Math.round(e.montant) === Math.round(amount))
            );
            if (dupIndex >= 0) {
              if (mode === 'skip') {
                localSkipped++;
                continue;
              }
              if (mode === 'update') {
                const cur = nextExpenses[dupIndex];
                nextExpenses[dupIndex] = {
                  ...cur,
                  fournisseur: r.fournisseur || cur.fournisseur,
                  categorie: r.categorie
                    ? pickEnum(r.categorie, ALLOWED_EXPENSE_CATEGORIES, cur.categorie)
                    : cur.categorie,
                  montant: Math.round(amount),
                  methode: r.methode ? pickEnum(r.methode, ALLOWED_PAYMENT_METHODS, cur.methode) : cur.methode,
                  statut: r.statut ? pickEnum(r.statut, ALLOWED_EXPENSE_STATUSES, cur.statut) : cur.statut,
                  notes: r.notes || cur.notes,
                };
                localUpdated++;
                continue;
              }
            }
            const newId = generateNextId('DEP-2026-', existingIds, 3);
            existingIds.push(newId);
            nextExpenses.unshift({
              id: newId,
              libelle,
              categorie: pickEnum(r.categorie, ALLOWED_EXPENSE_CATEGORIES, 'Autres'),
              fournisseur: r.fournisseur || 'Non précisé',
              montant: Math.round(amount),
              date: dateVal,
              methode: pickEnum(r.methode, ALLOWED_PAYMENT_METHODS, 'Virement'),
              statut: pickEnum(r.statut, ALLOWED_EXPENSE_STATUSES, 'Payée'),
              reference: r.reference || `IMP-${newId.slice(-3)}`,
              recurrente: parseBooleanFr(r.recurrente),
              notes: r.notes || 'Importé depuis Excel/CSV',
            });
            localAdded++;
          }
          added = localAdded;
          updated = localUpdated;
          skipped = localSkipped;
          return { ...prev, expenses: nextExpenses };
        }

        if (entity === 'otherRevenues') {
          const nextRev = [...prev.otherRevenues];
          const existingIds = nextRev.map((x) => x.id);
          let localAdded = 0;
          let localUpdated = 0;
          let localSkipped = 0;
          for (const r of rows) {
            const libelle = (r.libelle || '').trim();
            const amount = parseFrenchNumber(r.montant);
            if (!libelle || Number.isNaN(amount) || amount <= 0) {
              localSkipped++;
              continue;
            }
            const dateVal = parseFlexibleDate(r.date, today);
            const refNorm = normalizeHeader(r.reference || '');
            const dupIndex = nextRev.findIndex(
              (x) =>
                (refNorm && normalizeHeader(x.reference) === refNorm) ||
                (normalizeHeader(x.libelle) === normalizeHeader(libelle) &&
                  x.date === dateVal &&
                  Math.round(x.montant) === Math.round(amount))
            );
            if (dupIndex >= 0) {
              if (mode === 'skip') {
                localSkipped++;
                continue;
              }
              if (mode === 'update') {
                const cur = nextRev[dupIndex];
                nextRev[dupIndex] = {
                  ...cur,
                  source: r.source || cur.source,
                  categorie: r.categorie
                    ? pickEnum(r.categorie, ALLOWED_OTHER_REV_CATEGORIES, cur.categorie)
                    : cur.categorie,
                  montant: Math.round(amount),
                  methode: r.methode ? pickEnum(r.methode, ALLOWED_PAYMENT_METHODS, cur.methode) : cur.methode,
                  statut: r.statut
                    ? pickEnum(r.statut, ['Encaissé', 'En attente'] as const, cur.statut)
                    : cur.statut,
                  notes: r.notes || cur.notes,
                };
                localUpdated++;
                continue;
              }
            }
            const newId = generateNextId('REV-2026-', existingIds, 3);
            existingIds.push(newId);
            nextRev.unshift({
              id: newId,
              libelle,
              categorie: pickEnum(r.categorie, ALLOWED_OTHER_REV_CATEGORIES, 'Autres'),
              source: r.source || 'Client externe',
              montant: Math.round(amount),
              date: dateVal,
              methode: pickEnum(r.methode, ALLOWED_PAYMENT_METHODS, 'Virement'),
              statut: pickEnum(r.statut, ['Encaissé', 'En attente'] as const, 'Encaissé'),
              reference: r.reference || `IMP-${newId.slice(-3)}`,
              notes: r.notes || 'Importé depuis Excel/CSV',
            });
            localAdded++;
          }
          added = localAdded;
          updated = localUpdated;
          skipped = localSkipped;
          return { ...prev, otherRevenues: nextRev };
        }

        // events
        const nextEvents = [...prev.events];
        const existingIds = nextEvents.map((ev) => ev.id);
        let localAdded = 0;
        let localUpdated = 0;
        let localSkipped = 0;
        for (const r of rows) {
          const titre = (r.titre || '').trim();
          const dateVal = parseFlexibleDate(r.date, '');
          if (!titre || !dateVal) {
            localSkipped++;
            continue;
          }
          const hStart = r.heureDebut || '09:00';
          const dupIndex = nextEvents.findIndex(
            (ev) =>
              normalizeHeader(ev.titre) === normalizeHeader(titre) &&
              ev.date === dateVal &&
              ev.heureDebut === hStart
          );
          const matchedClient = r.client
            ? prev.clients.find(
                (c) => normalizeHeader(c.entreprise) === normalizeHeader(r.client) || c.id === r.client
              )
            : undefined;
          if (dupIndex >= 0) {
            if (mode === 'skip') {
              localSkipped++;
              continue;
            }
            if (mode === 'update') {
              const cur = nextEvents[dupIndex];
              nextEvents[dupIndex] = {
                ...cur,
                type: r.type ? pickEnum(r.type, ALLOWED_EVENT_TYPES, cur.type) : cur.type,
                heureFin: r.heureFin || cur.heureFin,
                lieu: r.lieu || cur.lieu,
                description: r.description || cur.description,
                clientId: matchedClient?.id || cur.clientId,
                statut: r.statut ? pickEnum(r.statut, ALLOWED_EVENT_STATUSES, cur.statut) : cur.statut,
              };
              localUpdated++;
              continue;
            }
          }
          const newId = generateNextId('EVT-', existingIds, 3);
          existingIds.push(newId);
          nextEvents.unshift({
            id: newId,
            titre,
            type: pickEnum(r.type, ALLOWED_EVENT_TYPES, 'Réunion'),
            date: dateVal,
            heureDebut: hStart,
            heureFin: r.heureFin || '10:00',
            clientId: matchedClient?.id,
            lieu: r.lieu || 'Visioconférence',
            description: r.description || 'Importé depuis Excel/CSV',
            statut: pickEnum(r.statut, ALLOWED_EVENT_STATUSES, 'Planifié'),
          });
          localAdded++;
        }
        added = localAdded;
        updated = localUpdated;
        skipped = localSkipped;
        return { ...prev, events: nextEvents };
      });

      const summary = `${added} ajouté(s)${updated > 0 ? `, ${updated} mis à jour` : ''}${
        skipped > 0 ? `, ${skipped} ignoré(s)` : ''
      }`;
      appendLog('Import / Export', `Import Excel/CSV dans ${schema.label} : ${summary}`);
      pushNotification(`Import ${schema.label} terminé`, summary, added + updated > 0 ? 'success' : 'info');
      notify(`Import terminé : ${summary}`, added + updated > 0 ? 'success' : 'info');
      return { added, updated, skipped };
    },
    [appendLog, currentUser.role, notify, pushNotification]
  );

  // PROJECTS CRUD
  const addProject = useCallback(
    (project: Omit<Project, 'id'>): string => {
      if (!ensureCanMutate('projects', 'créer un projet')) return '';
      if (!project.nom.trim()) {
        notify('Le nom du projet est obligatoire', 'error');
        return '';
      }
      if (!isNonNegativeFinite(project.budget) || !isDateRangeValid(project.dateDebut, project.dateFin)) {
        notify('Budget ou dates du projet invalides', 'error');
        return '';
      }
      const id = generateNextId('PRJ-2026-', data.projects.map((p) => p.id), 3);
      setData((prev) => {
        const nextId = generateNextId('PRJ-2026-', prev.projects.map((p) => p.id), 3);
        return { ...prev, projects: [{ ...project, id: nextId }, ...prev.projects] };
      });
      appendLog('Projets', `Création du projet ${project.nom} (${id})`, {
        actionType: 'create',
        entityId: id,
        details: `Statut initial : ${project.statut}`,
      });
      pushNotification('Nouveau projet créé', `${project.nom} (${id})`, 'success');
      notify(`Projet ${id} créé avec succès`);
      return id;
    },
    [appendLog, data.projects, ensureCanMutate, notify, pushNotification]
  );

  const updateProject = useCallback(
    (id: string, project: Partial<Project>) => {
      const target = data.projects.find((p) => p.id === id);
      setData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === id ? { ...p, ...project } : p)),
      }));
      appendLog('Projets', `Mise à jour du projet ${project.nom || target?.nom || id}`, {
        actionType: project.statut ? 'status' : 'update',
        entityId: id,
        details: project.statut
          ? `Statut → ${project.statut}`
          : project.avancement !== undefined
          ? `Avancement → ${project.avancement}%`
          : undefined,
      });
      notify(`Projet ${id} mis à jour`);
    },
    [appendLog, data.projects, notify]
  );

  const deleteProject = useCallback(
    (id: string) => {
      const target = data.projects.find((p) => p.id === id);
      setData((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== id),
      }));
      if (target) {
        appendLog('Projets', `Suppression du projet ${target.nom} (${id})`, {
          actionType: 'delete',
          entityId: id,
        });
      }
      notify('Projet supprimé', 'info');
    },
    [appendLog, data.projects, notify]
  );

  const toggleProjectMilestone = useCallback(
    (projectId: string, milestoneId: string) => {
      const projectTarget = data.projects.find((p) => p.id === projectId);
      const milestoneTarget = projectTarget?.jalons.find((j) => j.id === milestoneId);
      setData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== projectId) return p;
          const nextJalons = p.jalons.map((j) =>
            j.id === milestoneId ? { ...j, termine: !j.termine } : j
          );
          const doneCount = nextJalons.filter((j) => j.termine).length;
          const nextProgress = nextJalons.length
            ? Math.round((doneCount / nextJalons.length) * 100)
            : p.avancement;
          const nextStatus: Project['statut'] =
            nextJalons.length > 0 && doneCount === nextJalons.length
              ? 'Terminé'
              : p.statut === 'Terminé'
              ? 'En cours'
              : p.statut;
          return { ...p, jalons: nextJalons, avancement: nextProgress, statut: nextStatus };
        }),
      }));
      if (projectTarget && milestoneTarget) {
        appendLog(
          'Projets',
          `Jalon « ${milestoneTarget.titre} » ${milestoneTarget.termine ? 'rouvert' : 'validé'} (${projectTarget.nom})`,
          { actionType: 'status', entityId: projectId }
        );
      }
      notify('Avancement du jalon mis à jour');
    },
    [appendLog, data.projects, notify]
  );

  // TASKS CRUD (KANBAN)
  const addTask = useCallback(
    (task: Omit<Task, 'id' | 'dateCreation'>): string => {
      const id = generateNextId('TSK-2026-', data.tasks.map((t) => t.id), 3);
      const today = todayIso();
      setData((prev) => {
        const nextId = generateNextId('TSK-2026-', prev.tasks.map((t) => t.id), 3);
        return {
          ...prev,
          tasks: [{ ...task, id: nextId, dateCreation: today }, ...prev.tasks],
        };
      });
      appendLog('Tâches', `Création de la tâche ${task.titre} (${id})`, {
        actionType: 'create',
        entityId: id,
        details: `Priorité : ${task.priorite} · Échéance : ${task.dateEcheance}`,
      });
      pushNotification('Nouvelle tâche assignée', `${task.titre} (${task.priorite})`, task.priorite === 'Urgente' ? 'warning' : 'info', {
        categorie: 'tache',
        lien: '/taches',
      });
      notify(`Tâche ${id} créée avec succès`);
      return id;
    },
    [appendLog, data.tasks, notify, pushNotification]
  );

  const updateTask = useCallback(
    (id: string, task: Partial<Task>) => {
      const target = data.tasks.find((t) => t.id === id);
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...task } : t)),
      }));
      appendLog('Tâches', `Mise à jour de la tâche ${task.titre || target?.titre || id}`, {
        actionType: task.statut ? 'status' : 'update',
        entityId: id,
        details: task.statut ? `Statut → ${task.statut}` : undefined,
      });
      notify(`Tâche ${id} mise à jour`);
    },
    [appendLog, data.tasks, notify]
  );

  const moveTaskStatus = useCallback(
    (id: string, statut: TaskStatus) => {
      const target = data.tasks.find((t) => t.id === id);
      if (!target || target.statut === statut) return;
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, statut } : t)),
      }));
      appendLog('Tâches', `Statut « ${target.titre} » → ${statut}`, {
        actionType: 'status',
        entityId: id,
        details: `${target.statut} → ${statut}`,
      });
      if (statut === 'Terminée') {
        pushNotification('Tâche terminée', `${target.titre} (${id}) est terminée.`, 'success', {
          categorie: 'tache',
          lien: '/taches',
        });
      }
      notify(`Tâche déplacée vers « ${statut} »`);
    },
    [appendLog, data.tasks, notify, pushNotification]
  );

  const toggleTaskSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      const taskTarget = data.tasks.find((t) => t.id === taskId);
      const subTarget = taskTarget?.sousTaches.find((st) => st.id === subtaskId);
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            sousTaches: t.sousTaches.map((st) =>
              st.id === subtaskId ? { ...st, termine: !st.termine } : st
            ),
          };
        }),
      }));
      if (taskTarget && subTarget) {
        appendLog(
          'Tâches',
          `Sous-tâche « ${subTarget.titre} » ${subTarget.termine ? 'rouverte' : 'terminée'} (${taskTarget.titre})`,
          { actionType: 'status', entityId: taskId }
        );
      }
    },
    [appendLog, data.tasks]
  );

  const deleteTask = useCallback(
    (id: string) => {
      const target = data.tasks.find((t) => t.id === id);
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
      if (target) {
        appendLog('Tâches', `Suppression de la tâche ${target.titre} (${id})`, {
          actionType: 'delete',
          entityId: id,
        });
      }
      notify('Tâche supprimée', 'info');
    },
    [appendLog, data.tasks, notify]
  );

  // MULTI-USER & RBAC
  const switchUser = useCallback(
    (userId: string) => {
      const target = data.users.find((u) => u.id === userId);
      if (!target) return;
      if (target.statut !== 'Actif') {
        notify('Ce compte est désactivé et ne peut pas être ouvert', 'error');
        return;
      }
      const now = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        activeUserId: target.id,
        users: prev.users.map((u) => (u.id === target.id ? { ...u, dernierAcces: now } : u)),
        activityLog: [
          {
            id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            userId: target.id,
            userName: `${target.prenom} ${target.nom}`.trim(),
            userRole: target.role,
            module: 'Session',
            action: `Bascule vers le compte ${target.role}`,
            actionType: 'session',
            entityId: target.id,
            date: now,
          },
          ...(prev.activityLog || []).slice(0, 499),
        ],
      }));
      notify(`Connecté en tant que ${target.prenom} ${target.nom} (${target.role})`, 'info');
    },
    [data.users, notify]
  );

  const addUser = useCallback(
    (user: Omit<AppUser, 'id' | 'dateCreation' | 'dernierAcces'>): boolean => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return false;
      }
      const normalizedEmail = user.email.trim().toLowerCase();
      if (!isValidEmail(normalizedEmail)) {
        notify('Adresse e-mail invalide', 'error');
        return false;
      }
      if (!isValidPhone(user.telephone)) {
        notify('Numéro de téléphone invalide', 'error');
        return false;
      }
      if (data.users.some((u) => u.email.trim().toLowerCase() === normalizedEmail)) {
        notify('Un compte utilise déjà cette adresse e-mail', 'error');
        return false;
      }
      const id = generateNextId('USR-', data.users.map((u) => u.id), 3);
      const today = new Date().toISOString().slice(0, 10);
      const newUser: AppUser = {
        ...user,
        id,
        email: normalizedEmail,
        dateCreation: today,
        dernierAcces: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        users: [newUser, ...prev.users],
      }));
      appendLog(
        'Utilisateurs',
        `Création du compte ${newUser.prenom} ${newUser.nom} (${newUser.role})`,
        { actionType: 'create', entityId: id }
      );
      pushNotification(
        'Nouvel utilisateur ajouté',
        `${newUser.prenom} ${newUser.nom} a été créé avec le rôle ${newUser.role}.`,
        'success'
      );
      notify('Compte utilisateur créé avec succès');
      return true;
    },
    [appendLog, currentUser.role, data.users, notify, pushNotification]
  );

  const updateUser = useCallback(
    (id: string, patch: Partial<AppUser>): boolean => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return false;
      }
      const target = data.users.find((u) => u.id === id);
      if (!target) return false;

      if (patch.email) {
        const normalized = patch.email.trim().toLowerCase();
        if (!isValidEmail(normalized)) {
          notify('Adresse e-mail invalide', 'error');
          return false;
        }
        if (
          data.users.some((u) => u.id !== id && u.email.trim().toLowerCase() === normalized)
        ) {
          notify('Cette adresse e-mail est déjà utilisée', 'error');
          return false;
        }
        patch = { ...patch, email: normalized };
      }

      const nextRole: UserRole = patch.role || target.role;
      const nextStatus = patch.statut || target.statut;
      const activeAdminsAfter = data.users.filter((u) => {
        const r = u.id === id ? nextRole : u.role;
        const s = u.id === id ? nextStatus : u.statut;
        return r === 'Administrateur' && s === 'Actif';
      }).length;

      if (activeAdminsAfter < 1) {
        notify('Au moins un compte Administrateur actif est requis', 'error');
        return false;
      }

      if (id === data.activeUserId && nextStatus === 'Inactif') {
        notify('Vous ne pouvez pas désactiver votre session active', 'error');
        return false;
      }

      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, ...patch } : u)),
      }));
      // Sync role/email/status changes to server credential store
      authFetch('/api/auth/users/sync-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          oldEmail: target.email,
          newEmail: patch.email || target.email,
          role: nextRole,
          statut: nextStatus,
        }),
      })
        .then(() => refreshAuthStatus())
        .catch(() => {});

      appendLog(
        'Utilisateurs',
        `Mise à jour du compte ${target.prenom} ${target.nom}${
          patch.role && patch.role !== target.role ? ` (rôle : ${patch.role})` : ''
        }${
          patch.statut && patch.statut !== target.statut ? ` (statut : ${patch.statut})` : ''
        }`,
        { actionType: patch.statut || patch.role ? 'status' : 'update', entityId: id }
      );
      notify('Compte utilisateur mis à jour');
      return true;
    },
    [appendLog, currentUser.role, data.activeUserId, data.users, notify, refreshAuthStatus]
  );

  const deleteUser = useCallback(
    (id: string): boolean => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return false;
      }
      const target = data.users.find((u) => u.id === id);
      if (!target) return false;
      if (id === data.activeUserId) {
        notify('Vous ne pouvez pas supprimer la session active', 'error');
        return false;
      }
      const remainingActiveAdmins = data.users.filter(
        (u) => u.id !== id && u.role === 'Administrateur' && u.statut === 'Actif'
      ).length;
      if (target.role === 'Administrateur' && target.statut === 'Actif' && remainingActiveAdmins < 1) {
        notify('Impossible de supprimer le dernier Administrateur actif', 'error');
        return false;
      }
      setData((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== id),
      }));
      authFetch('/api/auth/users/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target.email, userId: target.id }),
      })
        .then(() => refreshAuthStatus())
        .catch(() => {});

      appendLog('Utilisateurs', `Suppression du compte ${target.prenom} ${target.nom}`, {
        actionType: 'delete',
        entityId: id,
      });
      notify('Compte utilisateur supprimé', 'info');
      return true;
    },
    [appendLog, currentUser.role, data.activeUserId, data.users, notify, refreshAuthStatus]
  );

  const updateSettings = useCallback(
    (settings: Partial<CompanySettings>) => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return;
      }
      if (settings.email && !isValidEmail(settings.email)) {
        notify('Adresse e-mail de l’entreprise invalide', 'error');
        return;
      }
      if (settings.adminEmail && !isValidEmail(settings.adminEmail)) {
        notify('Adresse e-mail administrateur invalide', 'error');
        return;
      }
      if (settings.siteWeb && !isValidSafeUrl(settings.siteWeb)) {
        notify('URL de site web invalide (utilisez http:// ou https://)', 'error');
        return;
      }
      if (settings.logo && !isValidSafeImageSrc(settings.logo)) {
        notify('Format de logo non autorisé', 'error');
        return;
      }
      if (settings.adminPhoto && !isValidSafeImageSrc(settings.adminPhoto)) {
        notify('Format de photo non autorisé', 'error');
        return;
      }
      if (settings.tvaPourcent !== undefined && !isNonNegativeFinite(settings.tvaPourcent, 100)) {
        notify('Taux de TVA invalide (0 à 100 %)', 'error');
        return;
      }
      setData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...settings },
      }));
      appendLog('Paramètres', 'Mise à jour des paramètres de l’entreprise', {
        actionType: 'settings',
        details: Object.keys(settings).join(', '),
      });
      notify('Paramètres enregistrés');
    },
    [appendLog, currentUser.role, notify]
  );

  const markNotificationRead = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, lu: true } : n)),
    }));
  }, []);

  const markNotificationUnread = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, lu: false } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, lu: true })),
    }));
    notify('Toutes les notifications ont été marquées comme lues');
  }, [notify]);

  const deleteNotification = useCallback((id: string) => {
    setData((prev) => {
      const target = prev.notifications.find((n) => n.id === id);
      const nextDismissed = target?.sourceKey
        ? Array.from(new Set([...(prev.dismissedNotificationKeys || []), target.sourceKey]))
        : prev.dismissedNotificationKeys || [];
      return {
        ...prev,
        notifications: prev.notifications.filter((n) => n.id !== id),
        dismissedNotificationKeys: nextDismissed,
      };
    });
  }, []);

  const clearReadNotifications = useCallback(() => {
    const readCount = data.notifications.filter((n) => n.lu).length;
    setData((prev) => {
      const removedKeys = prev.notifications
        .filter((n) => n.lu && n.sourceKey)
        .map((n) => n.sourceKey as string);
      const nextDismissed = Array.from(
        new Set([...(prev.dismissedNotificationKeys || []), ...removedKeys])
      );
      return {
        ...prev,
        notifications: prev.notifications.filter((n) => !n.lu),
        dismissedNotificationKeys: nextDismissed,
      };
    });
    if (readCount > 0) {
      appendLog('Notifications', `Purge de ${readCount} notification(s) lue(s)`, {
        actionType: 'delete',
      });
    }
    notify('Notifications lues supprimées', 'info');
  }, [appendLog, data.notifications, notify]);

  const updateNotificationPreferences = useCallback(
    (prefs: Partial<NotificationPreferences>) => {
      setData((prev) => ({
        ...prev,
        notificationPrefs: {
          ...DEFAULT_NOTIFICATION_PREFS,
          ...(prev.notificationPrefs || {}),
          ...prefs,
        },
      }));
      appendLog('Notifications', 'Mise à jour des préférences d’alertes', {
        actionType: 'settings',
      });
      notify('Préférences de notifications enregistrées');
    },
    [appendLog, notify]
  );

  const syncSmartNotifications = useCallback((): number => {
    const today = todayIso();
    const derived = computeDerivedNotifications(data, today);
    const existingKeys = new Set(
      data.notifications.map((n) => n.sourceKey).filter(Boolean) as string[]
    );
    const dismissedKeys = new Set(data.dismissedNotificationKeys || []);
    const fresh = derived.filter(
      (d) => d.sourceKey && !existingKeys.has(d.sourceKey) && !dismissedKeys.has(d.sourceKey)
    );
    if (fresh.length > 0) {
      setData((prev) => {
        const prevExisting = new Set(
          prev.notifications.map((n) => n.sourceKey).filter(Boolean) as string[]
        );
        const prevDismissed = new Set(prev.dismissedNotificationKeys || []);
        const toAdd = derived
          .filter(
            (d) => d.sourceKey && !prevExisting.has(d.sourceKey) && !prevDismissed.has(d.sourceKey)
          )
          .map((item, idx) => ({
            ...item,
            id: `NOT-SYNC-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          }));
        if (!toAdd.length) return prev;
        return {
          ...prev,
          notifications: [...toAdd, ...prev.notifications].slice(0, 80),
        };
      });
      notify(`${fresh.length} nouvelle(s) alerte(s) détectée(s)`, 'info');
    } else {
      notify('Toutes vos alertes sont déjà à jour', 'success');
    }
    return fresh.length;
  }, [data, notify]);

  const resetDismissedNotifications = useCallback(() => {
    setData((prev) => ({ ...prev, dismissedNotificationKeys: [] }));
    notify('Alertes masquées réactivées', 'info');
  }, [notify]);

  const resetAllData = useCallback(() => {
    if (currentUser.role !== 'Administrateur') {
      notify('Action réservée aux Administrateurs', 'error');
      return;
    }
    const sec = getEffectiveSecuritySettings(data);
    createBackupSnapshot(
      data,
      'Avant réinitialisation',
      `${currentUser.prenom} ${currentUser.nom} (${currentUser.role})`,
      sec.maxBackups,
      false
    ).then((res) => setBackups(res.list));
    setData(INITIAL_SEED_DATA);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_DATA));
    notify('Données réinitialisées (sauvegarde de sécurité créée)', 'info');
  }, [currentUser, data, notify]);

  const importJsonData = useCallback(
    (raw: string): boolean => {
      if (currentUser.role !== 'Administrateur') {
        notify('Action réservée aux Administrateurs', 'error');
        return false;
      }
      const validation = validateBackupJson(raw);
      if (!validation.valid || !validation.data) {
        notify(validation.error || 'Fichier JSON invalide', 'error');
        return false;
      }
      const parsed = validation.data;
      const sec = getEffectiveSecuritySettings(data);
      createBackupSnapshot(
        data,
        'Avant restauration',
        `${currentUser.prenom} ${currentUser.nom} (${currentUser.role})`,
        sec.maxBackups,
        false
      ).then((res) => setBackups(res.list));

      setData({
        ...INITIAL_SEED_DATA,
        ...parsed,
        users:
          Array.isArray(parsed.users) && parsed.users.length > 0
            ? parsed.users
            : INITIAL_SEED_DATA.users,
        activeUserId:
          parsed.activeUserId &&
          Array.isArray(parsed.users) &&
          parsed.users.some((u) => u.id === parsed.activeUserId && u.statut === 'Actif')
            ? parsed.activeUserId
            : INITIAL_SEED_DATA.activeUserId,
        securitySettings: {
          ...DEFAULT_SECURITY_SETTINGS,
          ...(parsed.securitySettings || data.securitySettings || {}),
        },
        activityLog: [
          {
            id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            userId: currentUser.id,
            userName: `${currentUser.prenom} ${currentUser.nom}`.trim(),
            userRole: currentUser.role,
            module: 'Import / Export',
            action: 'Restauration validée d’une sauvegarde JSON',
            actionType: 'import',
            date: new Date().toISOString(),
          },
          ...(Array.isArray(parsed.activityLog)
            ? parsed.activityLog
            : INITIAL_SEED_DATA.activityLog
          ).slice(0, 499),
        ],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : INITIAL_SEED_DATA.expenses,
        otherRevenues: Array.isArray(parsed.otherRevenues)
          ? parsed.otherRevenues
          : INITIAL_SEED_DATA.otherRevenues,
        documents: Array.isArray(parsed.documents)
          ? parsed.documents
          : INITIAL_SEED_DATA.documents,
        marketingAssets: Array.isArray(parsed.marketingAssets)
          ? parsed.marketingAssets
          : INITIAL_SEED_DATA.marketingAssets,
        projects: Array.isArray(parsed.projects)
          ? parsed.projects
          : INITIAL_SEED_DATA.projects,
        tasks: Array.isArray(parsed.tasks)
          ? parsed.tasks
          : INITIAL_SEED_DATA.tasks,
      });
      notify('Sauvegarde validée et importée avec succès');
      return true;
    },
    [currentUser, data, notify]
  );

  return (
    <AppContext.Provider
      value={{
        data,
        isLoading,
        darkMode,
        toggleDarkMode,
        globalSearch,
        setGlobalSearch,
        periodPreset,
        setPeriodPreset,
        customStart,
        setCustomStart,
        customEnd,
        setCustomEnd,
        addStaff,
        updateStaff,
        deleteStaff,
        addClient,
        updateClient,
        deleteClient,
        addPack,
        updatePack,
        deletePack,
        assignPackToClient,
        addContract,
        updateContract,
        deleteContract,
        addPayment,
        markPaymentCollected,
        deletePayment,
        addEvent,
        updateEvent,
        deleteEvent,
        addQuote,
        updateQuote,
        deleteQuote,
        duplicateQuote,
        convertQuoteToContract,
        convertQuoteToInvoice,
        addInvoice,
        updateInvoice,
        deleteInvoice,
        recordInvoicePayment,
        recordClientPayment,
        addExpense,
        updateExpense,
        deleteExpense,
        markExpensePaid,
        addOtherRevenue,
        updateOtherRevenue,
        deleteOtherRevenue,
        markOtherRevenueCollected,
        addDocument,
        updateDocument,
        deleteDocument,
        addMarketingAsset,
        updateMarketingAsset,
        deleteMarketingAsset,
        scheduleMarketingAsset,
        bulkImportEntity,
        addProject,
        updateProject,
        deleteProject,
        toggleProjectMilestone,
        addTask,
        updateTask,
        moveTaskStatus,
        toggleTaskSubtask,
        deleteTask,
        currentUser,
        switchUser,
        addUser,
        updateUser,
        deleteUser,
        updateSettings,
        markNotificationRead,
        markNotificationUnread,
        markAllNotificationsRead,
        deleteNotification,
        clearReadNotifications,
        updateNotificationPreferences,
        syncSmartNotifications,
        resetDismissedNotifications,
        logActivityEvent,
        clearActivityLog,
        isAuthenticated,
        authChecking,
        authStatus,
        authLockedReason,
        authSession,
        bootstrapAdmin,
        loginWithPassword,
        logout,
        changeOwnPassword,
        setUserPassword,
        refreshAuthStatus,
        updateSecuritySettings,
        backups,
        createManualBackup,
        restoreBackup,
        removeBackup,
        resetAllData,
        importJsonData,
        toasts,
        dismissToast,
        notify,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans un AppProvider');
  return ctx;
}
