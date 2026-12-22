import { AppData } from '../types';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  // Remove non-printable control characters except newline/tab
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return cleaned.slice(0, maxLength);
}

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return true; // optional in most forms
  return /^[+\d\s().-]{6,25}$/.test(trimmed);
}

export function isValidSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed.length <= 2_500_000;
  }
  if (/^data:/i.test(trimmed)) return false; // blocks SVG/HTML data URLs
  return isValidSafeUrl(trimmed);
}

export function isValidDateIso(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  return d.toISOString().slice(0, 10) === dateStr;
}

export function isDateRangeValid(start: string, end: string): boolean {
  if (!start || !end) return true;
  if (!isValidDateIso(start) || !isValidDateIso(end)) return false;
  return start <= end;
}

export function isNonNegativeFinite(value: unknown, max = 1_000_000_000): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
}

export function isPositiveFinite(value: unknown, max = 1_000_000_000): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= max;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  colorClass: string;
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    digit: boolean;
    special: boolean;
  };
  isStrong: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const passed = [checks.upper, checks.lower, checks.digit, checks.special].filter(Boolean).length;
  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (password.length >= 12 && passed >= 4) score = 4;
  else if (checks.length && passed >= 3) score = 3;
  else if (checks.length && passed >= 2) score = 2;
  else if (password.length > 0) score = 1;

  const label =
    score === 4
      ? 'Très fort'
      : score === 3
      ? 'Fort'
      : score === 2
      ? 'Moyen'
      : score === 1
      ? 'Faible'
      : 'Non saisi';
  const colorClass =
    score >= 3
      ? 'text-emerald-600 dark:text-emerald-400'
      : score === 2
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  return {
    score,
    label,
    colorClass,
    checks,
    isStrong: checks.length && checks.upper && checks.lower && checks.digit,
  };
}

export function stripDangerousKeys(obj: unknown, depth = 0): unknown {
  if (depth > 12 || obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => stripDangerousKeys(item, depth + 1));
  }
  const safe: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    safe[key] = stripDangerousKeys(val, depth + 1);
  }
  return safe;
}

export async function computeSha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(text);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash only if Web Crypto API is unavailable
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  data?: Partial<AppData>;
  expectedChecksum?: string;
  checksumMismatch?: boolean;
}

export function validateBackupJson(raw: string): BackupValidationResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, error: 'Le fichier de sauvegarde est vide.' };
  }
  if (raw.length > 15_000_000) {
    return { valid: false, error: 'Le fichier dépasse la taille maximale autorisée (15 Mo).' };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(raw);
  } catch {
    return { valid: false, error: 'Format JSON invalide ou corrompu.' };
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return { valid: false, error: 'Structure racine de sauvegarde invalide.' };
  }

  const sanitizedRoot = stripDangerousKeys(parsedRaw) as Record<string, unknown>;
  let payload: Record<string, unknown> = sanitizedRoot;
  let expectedChecksum: string | undefined;

  // Support wrapped backup exports with integrity metadata
  if (
    sanitizedRoot.format === 'EXPERT_DIGITAL_BACKUP_V1' &&
    sanitizedRoot.data &&
    typeof sanitizedRoot.data === 'object'
  ) {
    payload = sanitizedRoot.data as Record<string, unknown>;
    if (typeof sanitizedRoot.checksum === 'string') {
      expectedChecksum = sanitizedRoot.checksum;
    }
  }

  const requiredArrays = ['clients', 'staff', 'packs', 'contracts'];
  for (const key of requiredArrays) {
    if (!Array.isArray(payload[key])) {
      return {
        valid: false,
        error: `Section obligatoire manquante ou invalide : « ${key} ».`,
      };
    }
  }

  const optionalArrays = [
    'projects',
    'tasks',
    'payments',
    'events',
    'quotes',
    'invoices',
    'expenses',
    'otherRevenues',
    'documents',
    'marketingAssets',
    'users',
    'activityLog',
    'notifications',
  ];
  for (const key of optionalArrays) {
    if (payload[key] !== undefined && !Array.isArray(payload[key])) {
      return { valid: false, error: `Section « ${key} » invalide (tableau attendu).` };
    }
  }

  // Reject unsafe logo/photo/document schemes if present
  if (payload.settings && typeof payload.settings === 'object') {
    const s = payload.settings as Record<string, unknown>;
    if (typeof s.logo === 'string' && !isValidSafeImageSrc(s.logo)) {
      return { valid: false, error: 'URL de logo non sécurisée détectée dans la sauvegarde.' };
    }
    if (typeof s.adminPhoto === 'string' && !isValidSafeImageSrc(s.adminPhoto)) {
      return { valid: false, error: 'URL de photo administrateur non sécurisée détectée.' };
    }
    if (typeof s.siteWeb === 'string' && !isValidSafeUrl(s.siteWeb)) {
      return { valid: false, error: 'URL de site web non sécurisée détectée.' };
    }
    if (typeof s.tvaPourcent === 'number' && !isNonNegativeFinite(s.tvaPourcent, 100)) {
      return { valid: false, error: 'Taux de TVA invalide dans les paramètres.' };
    }
  }

  // Validate numeric amounts in critical arrays
  const clients = payload.clients as Record<string, unknown>[];
  for (const c of clients) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.entreprise !== 'string') {
      return { valid: false, error: 'Une fiche client est malformée.' };
    }
  }

  const payments = (payload.payments as Record<string, unknown>[] | undefined) || [];
  for (const p of payments) {
    if (!p || typeof p !== 'object' || (p.montant !== undefined && !isNonNegativeFinite(p.montant))) {
      return { valid: false, error: 'Un montant de paiement invalide a été détecté.' };
    }
  }

  const users = (payload.users as Record<string, unknown>[] | undefined) || [];
  const validRoles = new Set(['Administrateur', 'Manager', 'Employé']);
  for (const u of users) {
    if (!u || typeof u !== 'object' || typeof u.email !== 'string' || !validRoles.has(String(u.role))) {
      return { valid: false, error: 'Un compte utilisateur présente des données invalides.' };
    }
  }

  return { valid: true, data: payload as Partial<AppData>, expectedChecksum };
}

export function validateSecurityValidationErrors(errors: (string | null)[]): string | null {
  return errors.find((e) => Boolean(e)) || null;
}
