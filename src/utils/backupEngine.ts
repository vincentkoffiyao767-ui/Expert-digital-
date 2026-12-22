import {
  AppData,
  BackupReason,
  BackupSnapshot,
  BackupSnapshotCounts,
  SecuritySettings,
} from '../types';
import { computeSha256Hex } from './validation';

export const BACKUPS_STORAGE_KEY = 'expert_digital_backups_v1';

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  sessionTimeoutMinutes: 30,
  lockoutMaxAttempts: 5,
  lockoutDurationMinutes: 5,
  requireStrongPasswords: true,
  autoBackupEnabled: true,
  autoBackupIntervalMinutes: 15,
  maxBackups: 10,
};

export function getEffectiveSecuritySettings(data: AppData): SecuritySettings {
  return {
    ...DEFAULT_SECURITY_SETTINGS,
    ...(data.securitySettings || {}),
  };
}

export function computeCounts(data: AppData): BackupSnapshotCounts {
  return {
    clients: data.clients?.length || 0,
    staff: data.staff?.length || 0,
    contracts: data.contracts?.length || 0,
    projects: data.projects?.length || 0,
    tasks: data.tasks?.length || 0,
    quotes: data.quotes?.length || 0,
    invoices: data.invoices?.length || 0,
    payments: data.payments?.length || 0,
    expenses: data.expenses?.length || 0,
    users: data.users?.length || 0,
  };
}

export function loadBackupSnapshots(): BackupSnapshot[] {
  try {
    const raw = localStorage.getItem(BACKUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BackupSnapshot =>
        b &&
        typeof b.id === 'string' &&
        typeof b.createdAt === 'string' &&
        typeof b.checksum === 'string' &&
        typeof b.payload === 'string'
    );
  } catch {
    return [];
  }
}

export function saveBackupSnapshots(list: BackupSnapshot[]): { ok: boolean; saved: BackupSnapshot[] } {
  let working = [...list];
  while (working.length > 0) {
    try {
      localStorage.setItem(BACKUPS_STORAGE_KEY, JSON.stringify(working));
      return { ok: true, saved: working };
    } catch {
      // Drop oldest snapshot gracefully if browser storage quota is tight
      working = working.slice(0, -1);
    }
  }
  try {
    localStorage.setItem(BACKUPS_STORAGE_KEY, '[]');
  } catch {
    // Ignore
  }
  return { ok: false, saved: [] };
}

export async function createBackupSnapshot(
  data: AppData,
  reason: BackupReason,
  createdBy: string,
  maxBackups = 10,
  skipIfUnchanged = false
): Promise<{ snapshot: BackupSnapshot | null; list: BackupSnapshot[]; unchanged?: boolean }> {
  const existing = loadBackupSnapshots();
  const payload = JSON.stringify(data);
  const checksum = await computeSha256Hex(payload);

  if (skipIfUnchanged && existing.length > 0 && existing[0].checksum === checksum) {
    return { snapshot: null, list: existing, unchanged: true };
  }

  const snapshot: BackupSnapshot = {
    id: `BKP-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    reason,
    createdBy,
    sizeBytes: new Blob([payload]).size,
    checksum,
    counts: computeCounts(data),
    payload,
  };

  const trimmed = [snapshot, ...existing].slice(0, Math.max(1, Math.min(25, maxBackups)));
  const result = saveBackupSnapshots(trimmed);
  return {
    snapshot: result.ok ? snapshot : null,
    list: result.saved,
  };
}

export async function verifyBackupIntegrity(snapshot: BackupSnapshot): Promise<boolean> {
  const current = await computeSha256Hex(snapshot.payload);
  return current === snapshot.checksum;
}

export function deleteBackupSnapshot(id: string): BackupSnapshot[] {
  const next = loadBackupSnapshots().filter((b) => b.id !== id);
  saveBackupSnapshots(next);
  return next;
}

export function formatBytesFr(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}

export async function downloadSignedBackupJson(data: AppData, companySlug = 'expert_digital'): Promise<string> {
  const dataJson = JSON.stringify(data);
  const checksum = await computeSha256Hex(dataJson);
  const envelope = {
    format: 'EXPERT_DIGITAL_BACKUP_V1',
    exportedAt: new Date().toISOString(),
    checksum,
    data,
  };
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${companySlug}_sauvegarde_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  return checksum;
}
