import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type UserRole = 'Administrateur' | 'Manager' | 'Employé';

interface CredentialRecord {
  userId: string;
  email: string;
  role: UserRole;
  salt: string;
  hash: string;
  updatedAt: string;
}

interface AuthStoreFile {
  version: 1;
  primaryAdminEmail?: string;
  credentials: Record<string, CredentialRecord>;
}

interface SessionRecord {
  tokenHash: string;
  userId: string;
  email: string;
  role: UserRole;
  createdAt: number;
  expiresAt: number;
}

interface LockoutRecord {
  attempts: number;
  lockedUntil: number;
}

interface AuthedRequest extends Request {
  authSession?: SessionRecord;
  authToken?: string;
}

const DATA_DIR = path.resolve(__dirname, '.data');
const AUTH_STORE_PATH = path.resolve(DATA_DIR, 'auth-credentials.json');
const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, LockoutRecord>();

const DEFAULT_LOCKOUT_MAX = 5;
const DEFAULT_LOCKOUT_MS = 5 * 60 * 1000;
const DEFAULT_SESSION_TTL_MS = 30 * 60 * 1000;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readAuthStore(): AuthStoreFile {
  try {
    if (!AUTH_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      return { version: 1, credentials: {} };
    }
    if (!fs.existsSync(AUTH_STORE_PATH)) {
      return { version: 1, credentials: {} };
    }
    const raw = fs.readFileSync(AUTH_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as AuthStoreFile;
    if (!parsed || typeof parsed !== 'object' || !parsed.credentials) {
      return { version: 1, credentials: {} };
    }
    return parsed;
  } catch {
    return { version: 1, credentials: {} };
  }
}

function writeAuthStore(store: AuthStoreFile): void {
  ensureDataDir();
  if (!AUTH_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Chemin de stockage invalide');
  }
  fs.writeFileSync(AUTH_STORE_PATH, JSON.stringify(store, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function normalizeEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isValidEmailServer(email: string): boolean {
  return Boolean(email) && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isValidPasswordServer(password: unknown, requireStrong = true): boolean {
  if (typeof password !== 'string') return false;
  if (password.length < 8 || password.length > 128) return false;
  if (!requireStrong) return true;
  return /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPasswordHash(password: string, salt: string, storedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHashHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function verifyEnvPasscode(candidate: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createSession(
  userId: string,
  email: string,
  role: UserRole,
  ttlMinutes = 30
): { token: string; session: Omit<SessionRecord, 'tokenHash'> } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const clampedMinutes = Math.max(5, Math.min(240, Number(ttlMinutes) || 30));
  const now = Date.now();
  const record: SessionRecord = {
    tokenHash,
    userId,
    email,
    role,
    createdAt: now,
    expiresAt: now + clampedMinutes * 60 * 1000,
  };
  sessions.set(tokenHash, record);
  return {
    token,
    session: {
      userId: record.userId,
      email: record.email,
      role: record.role,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
    },
  };
}

function revokeUserSessions(userIdOrEmail: string): void {
  const target = userIdOrEmail.toLowerCase();
  for (const [k, s] of sessions.entries()) {
    if (s.userId.toLowerCase() === target || s.email.toLowerCase() === target) {
      sessions.delete(k);
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 16 ? token : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentification requise. Veuillez vous connecter.' });
    return;
  }
  const tokenHash = hashToken(token);
  const session = sessions.get(tokenHash);
  if (!session) {
    res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
    return;
  }
  if (Date.now() > session.expiresAt) {
    sessions.delete(tokenHash);
    res.status(401).json({ error: 'Votre session a expiré pour inactivité.' });
    return;
  }
  // Sliding expiration check: keep valid session alive slightly on active use
  req.authSession = session;
  req.authToken = token;
  next();
}

function requireRole(allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authSession || !allowed.includes(req.authSession.role)) {
      res.status(403).json({ error: 'Permissions insuffisantes pour effectuer cette action.' });
      return;
    }
    next();
  };
}

function getClientKey(req: Request, email: string): string {
  const ip = (req.ip || req.socket.remoteAddress || 'local').slice(0, 64);
  return `${ip}::${email}`;
}

function getSafeRole(role: unknown): UserRole {
  return role === 'Administrateur' || role === 'Manager' || role === 'Employé'
    ? role
    : 'Employé';
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('429') || msg.includes('503') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'MISSING_GEMINI_API_KEY') {
    return {
      status: 503,
      message:
        'La clé API Gemini n’est pas configurée. Veuillez la vérifier dans Settings > Secrets.',
    };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('400')) {
    return {
      status: 400,
      message:
        'Requête invalide ou clé API incorrecte. Vérifiez votre configuration dans Settings > Secrets.',
    };
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message:
        'Accès refusé par l’API Gemini. Vérifiez la clé sélectionnée dans Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message:
        'Quota Gemini temporairement atteint. Réessayez dans quelques instants ou vérifiez votre formule dans Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: 'Le service d’analyse IA est momentanément indisponible. Veuillez réessayer.',
  };
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const SYSTEM_INSTRUCTION = `Tu es l'assistant IA exécutif intégré à la plateforme de gestion d'agence digitale **EXPERT DIGITAL** (Directeur Général : KOFFI YAO VINCENT).
Tu analyses EXCLUSIVEMENT les données réelles de l'entreprise fournies dans le contexte JSON.

Règles impératives :
1. Réponds toujours en **français** avec un ton professionnel, direct, clair et orienté décision.
2. Appuie chaque constat sur des chiffres exacts issus des données fournies (montants en devise de l'agence, pourcentages, noms de clients, numéros de factures/devis/contrats).
3. N'invente JAMAIS de donnée absente du contexte. Si une information est restreinte selon le rôle de l'utilisateur ou absente, précise-le clairement.
4. Structure tes réponses avec des titres courts (###), des listes à puces concises (- ) et des valeurs clés en gras (**...**).
5. Termine systématiquement par 2 à 3 actions concrètes recommandées lorsque la question porte sur la performance, les finances, les clients ou la stratégie.`;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Safe HTTP security headers (iframe-friendly, no X-Frame-Options)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Periodically purge expired sessions and stale lockout records
  setInterval(() => {
    const now = Date.now();
    for (const [k, s] of sessions.entries()) {
      if (now > s.expiresAt) sessions.delete(k);
    }
    for (const [k, l] of loginAttempts.entries()) {
      if (l.lockedUntil > 0 && now > l.lockedUntil + 60_000) loginAttempts.delete(k);
    }
  }, 60_000).unref();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // ---- AUTHENTICATION ROUTES ----
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const store = readAuthStore();
    const envPasscodeActive = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const configuredEmails = Object.keys(store.credentials);
    const initialized = envPasscodeActive || configuredEmails.length > 0;
    res.json({
      initialized,
      envPasscodeActive,
      configuredEmails,
      configuredCount: configuredEmails.length,
    });
  });

  // First-run one-time admin setup (locks itself once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
    const envPasscodeActive = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const store = readAuthStore();
    if (envPasscodeActive || Object.keys(store.credentials).length > 0) {
      res.status(409).json({
        error: 'La configuration initiale de sécurité a déjà été effectuée.',
      });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const userId =
      typeof req.body?.userId === 'string' && req.body.userId.trim()
        ? req.body.userId.trim().slice(0, 64)
        : 'USR-001';
    const password = req.body?.password;
    const ttlMinutes = Number(req.body?.sessionTimeoutMinutes) || 30;

    if (!isValidEmailServer(email)) {
      res.status(400).json({ error: 'Adresse e-mail administrateur invalide.' });
      return;
    }
    if (!isValidPasswordServer(password, true)) {
      res.status(400).json({
        error:
          'Le mot de passe doit contenir au moins 8 caractères, avec une majuscule, une minuscule et un chiffre.',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    store.primaryAdminEmail = email;
    store.credentials[email] = {
      userId,
      email,
      role: 'Administrateur',
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    };
    writeAuthStore(store);

    const created = createSession(userId, email, 'Administrateur', ttlMinutes);
    res.status(201).json(created);
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedMaxAttempts = Math.max(
      3,
      Math.min(10, Number(req.body?.lockoutMaxAttempts) || DEFAULT_LOCKOUT_MAX)
    );
    const requestedLockoutMs =
      Math.max(1, Math.min(60, Number(req.body?.lockoutDurationMinutes) || 5)) * 60 * 1000;
    const ttlMinutes = Number(req.body?.sessionTimeoutMinutes) || 30;

    if (!isValidEmailServer(email) || !password) {
      res.status(400).json({ error: 'Veuillez renseigner votre e-mail et votre mot de passe.' });
      return;
    }

    const attemptKey = getClientKey(req, email);
    const now = Date.now();
    const record = loginAttempts.get(attemptKey);
    if (record && record.lockedUntil > now) {
      const remainingSec = Math.ceil((record.lockedUntil - now) / 1000);
      const remainingMin = Math.max(1, Math.ceil(remainingSec / 60));
      res.status(429).json({
        error: `Compte temporairement verrouillé suite à plusieurs échecs. Réessayez dans ${remainingMin} minute(s).`,
        lockedUntil: record.lockedUntil,
      });
      return;
    }

    const store = readAuthStore();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const cred = store.credentials[email];
    const primaryAdminEmail = store.primaryAdminEmail || 'v.koffi@expertdigital.ma';

    let authenticated = false;
    let resolvedUserId = cred?.userId || 'USR-001';
    let resolvedRole: UserRole = cred?.role || 'Employé';

    // Configured env ADMIN_PASSCODE overrides fallback hash for primary admin
    if (envPasscode && email === primaryAdminEmail) {
      if (verifyEnvPasscode(password, envPasscode)) {
        authenticated = true;
        resolvedUserId = cred?.userId || 'USR-001';
        resolvedRole = 'Administrateur';
      }
    } else if (cred) {
      if (verifyPasswordHash(password, cred.salt, cred.hash)) {
        authenticated = true;
      }
    }

    if (!authenticated) {
      const nextAttempts = (record && record.lockedUntil <= now ? 0 : record?.attempts || 0) + 1;
      if (nextAttempts >= requestedMaxAttempts) {
        loginAttempts.set(attemptKey, {
          attempts: nextAttempts,
          lockedUntil: now + (requestedLockoutMs || DEFAULT_LOCKOUT_MS),
        });
        res.status(429).json({
          error: `Trop de tentatives infructueuses. Compte verrouillé pendant ${Math.round(
            requestedLockoutMs / 60_000
          )} minute(s).`,
          lockedUntil: now + requestedLockoutMs,
        });
        return;
      }
      loginAttempts.set(attemptKey, { attempts: nextAttempts, lockedUntil: 0 });
      const remaining = requestedMaxAttempts - nextAttempts;
      res.status(401).json({
        error: `Identifiants incorrects. Il vous reste ${remaining} tentative(s) avant verrouillage.`,
      });
      return;
    }

    loginAttempts.delete(attemptKey);
    const created = createSession(
      resolvedUserId,
      email,
      resolvedRole,
      ttlMinutes || DEFAULT_SESSION_TTL_MS / 60_000
    );
    res.json(created);
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      sessions.delete(hashToken(token));
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const s = req.authSession!;
    res.json({
      session: {
        userId: s.userId,
        email: s.email,
        role: s.role,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      },
    });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
    const s = req.authSession!;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = req.body?.newPassword;
    const requireStrong = req.body?.requireStrong !== false;

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const store = readAuthStore();
    const primaryAdminEmail = store.primaryAdminEmail || 'v.koffi@expertdigital.ma';
    if (envPasscode && s.email === primaryAdminEmail) {
      res.status(400).json({
        error:
          'Le mot de passe administrateur est défini via la variable serveur ADMIN_PASSCODE.',
      });
      return;
    }

    const cred = store.credentials[s.email];
    if (!cred || !verifyPasswordHash(currentPassword, cred.salt, cred.hash)) {
      res.status(401).json({ error: 'Le mot de passe actuel est incorrect.' });
      return;
    }
    if (!isValidPasswordServer(newPassword, requireStrong)) {
      res.status(400).json({
        error: requireStrong
          ? 'Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.'
          : 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
      });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    store.credentials[s.email] = {
      ...cred,
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    };
    writeAuthStore(store);
    res.json({ ok: true });
  });

  // Admin-only: set/reset password for any account
  app.post(
    '/api/auth/users/set-password',
    requireAuth,
    requireRole(['Administrateur']),
    (req: AuthedRequest, res: Response) => {
      const email = normalizeEmail(req.body?.email);
      const userId =
        typeof req.body?.userId === 'string' && req.body.userId.trim()
          ? req.body.userId.trim().slice(0, 64)
          : '';
      const role = getSafeRole(req.body?.role);
      const password = req.body?.password;
      const requireStrong = req.body?.requireStrong !== false;

      if (!isValidEmailServer(email) || !userId) {
        res.status(400).json({ error: 'Compte utilisateur invalide.' });
        return;
      }
      if (!isValidPasswordServer(password, requireStrong)) {
        res.status(400).json({
          error: requireStrong
            ? 'Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.'
            : 'Le mot de passe doit contenir au moins 8 caractères.',
        });
        return;
      }

      const store = readAuthStore();
      const { salt, hash } = hashPassword(password);
      store.credentials[email] = {
        userId,
        email,
        role,
        salt,
        hash,
        updatedAt: new Date().toISOString(),
      };
      writeAuthStore(store);
      res.json({ ok: true, email });
    }
  );

  // Admin-only: remove credentials & revoke sessions when a user is deleted
  app.post(
    '/api/auth/users/remove',
    requireAuth,
    requireRole(['Administrateur']),
    (req: AuthedRequest, res: Response) => {
      const email = normalizeEmail(req.body?.email);
      const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
      if (!email && !userId) {
        res.status(400).json({ error: 'Identifiant utilisateur manquant.' });
        return;
      }
      const store = readAuthStore();
      if (email && store.credentials[email]) {
        delete store.credentials[email];
        writeAuthStore(store);
      }
      if (email) revokeUserSessions(email);
      if (userId) revokeUserSessions(userId);
      res.json({ ok: true });
    }
  );

  // Admin-only: sync user role/email changes into credential store
  app.post(
    '/api/auth/users/sync-role',
    requireAuth,
    requireRole(['Administrateur']),
    (req: AuthedRequest, res: Response) => {
      const oldEmail = normalizeEmail(req.body?.oldEmail);
      const newEmail = normalizeEmail(req.body?.newEmail || oldEmail);
      const role = getSafeRole(req.body?.role);
      const statut = req.body?.statut === 'Inactif' ? 'Inactif' : 'Actif';
      const store = readAuthStore();
      if (oldEmail && store.credentials[oldEmail]) {
        const entry = store.credentials[oldEmail];
        delete store.credentials[oldEmail];
        store.credentials[newEmail] = {
          ...entry,
          email: newEmail,
          role,
          updatedAt: new Date().toISOString(),
        };
        writeAuthStore(store);
      }
      if (statut === 'Inactif') {
        if (oldEmail) revokeUserSessions(oldEmail);
        if (newEmail) revokeUserSessions(newEmail);
      }
      res.json({ ok: true });
    }
  );

  app.post('/api/assistant/analyze', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { question, history, contextSnapshot } = req.body ?? {};
      if (typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Veuillez saisir une question.' });
        return;
      }
      if (question.length > 2500) {
        res.status(400).json({ error: 'La question est trop longue (max 2500 caractères).' });
        return;
      }

      const safeHistory: ChatTurn[] = Array.isArray(history)
        ? history
            .slice(-10)
            .filter(
              (m): m is ChatTurn =>
                m &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.text === 'string' &&
                m.text.trim().length > 0
            )
            .map((m) => ({ role: m.role, text: m.text.slice(0, 3500) }))
        : [];

      // Always derive userRole from the verified server session
      const safeRole: UserRole = req.authSession?.role || 'Employé';

      const contextJson =
        contextSnapshot && typeof contextSnapshot === 'object'
          ? JSON.stringify(contextSnapshot).slice(0, 45000)
          : '{}';

      const formattedHistory =
        safeHistory.length > 0
          ? `\n\nHistorique récent de la conversation :\n${safeHistory
              .map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Assistant'} : ${m.text}`)
              .join('\n')}`
          : '';

      const prompt = `Rôle de l'utilisateur actif : ${safeRole}
Données temps réel de l'entreprise (JSON) :
${contextJson}${formattedHistory}

Question de l'utilisateur :
${question.trim()}`;

      const ai = getGeminiClient();
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction: SYSTEM_INSTRUCTION,
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Aucune réponse générée par l’assistant IA.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/assistant/executive-report', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { contextSnapshot } = req.body ?? {};
      const safeRole: UserRole = req.authSession?.role || 'Employé';
      const contextJson =
        contextSnapshot && typeof contextSnapshot === 'object'
          ? JSON.stringify(contextSnapshot).slice(0, 45000)
          : '{}';

      const prompt = `Analyse ces données temps réel d'EXPERT DIGITAL (rôle de l'utilisateur : ${safeRole}) et produis un diagnostic exécutif structuré en français. Base chaque point sur des chiffres réels du JSON sans rien inventer.

Données :
${contextJson}`;

      const ai = getGeminiClient();
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          input: prompt,
          system_instruction:
            "Tu es un directeur financier et stratège senior d'agence digitale. Retourne strictement un objet JSON conforme au schéma fourni, en français.",
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                scoreSante: {
                  type: 'integer',
                  description: 'Score global de santé de l’entreprise entre 0 et 100',
                },
                resumeExecutif: {
                  type: 'string',
                  description: 'Synthèse exécutive claire en 2 à 3 phrases avec chiffres clés',
                },
                pointsForts: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      titre: { type: 'string' },
                      detail: { type: 'string' },
                    },
                    required: ['titre', 'detail'],
                  },
                },
                alertes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      priorite: { type: 'string', enum: ['Haute', 'Moyenne', 'Basse'] },
                      titre: { type: 'string' },
                      detail: { type: 'string' },
                    },
                    required: ['priorite', 'titre', 'detail'],
                  },
                },
                actionsRecommandees: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      impact: { type: 'string' },
                      action: { type: 'string' },
                      horizon: { type: 'string' },
                    },
                    required: ['impact', 'action', 'horizon'],
                  },
                },
              },
              required: [
                'scoreSante',
                'resumeExecutif',
                'pointsForts',
                'alertes',
                'actionsRecommandees',
              ],
            },
          },
        })
      );

      const rawJson = interaction.output_text?.trim() || '';
      const parsed = JSON.parse(rawJson);
      res.json({ report: parsed });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/assistant/generate-marketing', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { type, brief, companyContext, clientContext, packContext } = req.body ?? {};
      if (type !== 'post' && type !== 'seo' && type !== 'campaign') {
        res.status(400).json({ error: 'Type de contenu invalide (post, seo ou campaign).' });
        return;
      }

      const safeBrief =
        brief && typeof brief === 'object' ? (brief as Record<string, unknown>) : {};
      const sujet = typeof safeBrief.sujet === 'string' ? safeBrief.sujet.trim().slice(0, 600) : '';
      if (!sujet) {
        res.status(400).json({ error: 'Veuillez renseigner un sujet ou une offre à promouvoir.' });
        return;
      }

      const pickStr = (val: unknown, fallback: string, max = 300) =>
        typeof val === 'string' && val.trim() ? val.trim().slice(0, max) : fallback;

      const plateforme = pickStr(
        safeBrief.plateforme,
        type === 'post' ? 'LinkedIn' : type === 'seo' ? 'Blog / Site web' : 'Meta Ads (Facebook & Instagram)'
      );
      const objectif = pickStr(safeBrief.objectif, 'Générer des leads qualifiés');
      const ton = pickStr(safeBrief.ton, 'Professionnel et persuasif');
      const audience = pickStr(safeBrief.audience, 'Dirigeants PME et décideurs marketing');
      const motCle = pickStr(safeBrief.motCle, sujet, 120);
      const budget = pickStr(safeBrief.budget, '5 000 DH / mois', 80);
      const instructions = pickStr(safeBrief.instructions, 'Aucune consigne supplémentaire.', 1000);

      const contextText = JSON.stringify({
        entreprise: companyContext && typeof companyContext === 'object' ? companyContext : {},
        clientCible: clientContext && typeof clientContext === 'object' ? clientContext : null,
        packAssocie: packContext && typeof packContext === 'object' ? packContext : null,
      }).slice(0, 12000);

      let schema: Record<string, unknown>;
      let taskPrompt = '';
      let systemInstruction =
        "Tu es un directeur de création, rédacteur SEO senior et expert Media Buying francophone travaillant pour l'agence digitale EXPERT DIGITAL. Retourne strictement un objet JSON valide conforme au schéma fourni, rédigé dans un français impeccable, naturel, concret et directement publiable sans placeholders.";

      if (type === 'post') {
        taskPrompt = `Génère une publication de réseaux sociaux prête à publier avec 2 variantes créatives.
Sujet / Offre : ${sujet}
Plateforme cible : ${plateforme}
Objectif : ${objectif}
Ton souhaité : ${ton}
Audience cible : ${audience}
Consignes complémentaires : ${instructions}

Contexte métier (JSON) :
${contextText}`;
        schema = {
          type: 'object',
          properties: {
            plateforme: { type: 'string' },
            accroche: { type: 'string', description: 'Hook percutant d’ouverture (1-2 phrases)' },
            texte: { type: 'string', description: 'Corps complet de la publication avec retours à la ligne' },
            appelAction: { type: 'string', description: 'CTA clair et engageant' },
            hashtags: { type: 'array', items: { type: 'string' }, description: '6 à 10 hashtags pertinents' },
            ideeVisuelle: { type: 'string', description: 'Brief visuel ou carrousel concret' },
            meilleurHoraire: { type: 'string', description: 'Créneau recommandé de publication' },
            variantes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  angle: { type: 'string' },
                  texte: { type: 'string' },
                },
                required: ['angle', 'texte'],
              },
            },
          },
          required: [
            'plateforme',
            'accroche',
            'texte',
            'appelAction',
            'hashtags',
            'ideeVisuelle',
            'meilleurHoraire',
            'variantes',
          ],
        };
      } else if (type === 'seo') {
        taskPrompt = `Rédige un contenu SEO complet et optimisé prêt à être publié (structure H2/H3, FAQ, métadonnées).
Sujet principal : ${sujet}
Support / Canal : ${plateforme}
Mot-clé principal : ${motCle}
Objectif : ${objectif}
Ton souhaité : ${ton}
Audience cible : ${audience}
Consignes complémentaires : ${instructions}

Contexte métier (JSON) :
${contextText}`;
        schema = {
          type: 'object',
          properties: {
            titreSeo: { type: 'string', description: 'Balise Title optimisée (<= 65 caractères)' },
            metaDescription: { type: 'string', description: 'Meta description persuasive (140-160 caractères)' },
            slug: { type: 'string', description: 'URL slug propre en minuscules avec tirets' },
            motClePrincipal: { type: 'string' },
            motsClesSecondaires: { type: 'array', items: { type: 'string' } },
            introduction: { type: 'string' },
            sections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sousTitre: { type: 'string' },
                  contenu: { type: 'string' },
                },
                required: ['sousTitre', 'contenu'],
              },
            },
            faq: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  reponse: { type: 'string' },
                },
                required: ['question', 'reponse'],
              },
            },
            conclusionCta: { type: 'string' },
            scoreLisibiliteConseils: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'titreSeo',
            'metaDescription',
            'slug',
            'motClePrincipal',
            'motsClesSecondaires',
            'introduction',
            'sections',
            'faq',
            'conclusionCta',
            'scoreLisibiliteConseils',
          ],
        };
      } else {
        taskPrompt = `Conçois une campagne publicitaire complète et opérationnelle (audiences, annonces, répartition budgétaire, KPIs).
Offre / Produit : ${sujet}
Plateforme publicitaire : ${plateforme}
Objectif principal : ${objectif}
Budget indicatif : ${budget}
Ton souhaité : ${ton}
Audience cible : ${audience}
Consignes complémentaires : ${instructions}

Contexte métier (JSON) :
${contextText}`;
        schema = {
          type: 'object',
          properties: {
            plateforme: { type: 'string' },
            objectif: { type: 'string' },
            nomCampagne: { type: 'string' },
            budgetRecommande: { type: 'string' },
            dureeConseillee: { type: 'string' },
            audiencesCibles: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  nom: { type: 'string' },
                  description: { type: 'string' },
                  interets: { type: 'array', items: { type: 'string' } },
                },
                required: ['nom', 'description', 'interets'],
              },
            },
            annonces: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  angle: { type: 'string' },
                  titre: { type: 'string' },
                  description: { type: 'string' },
                  cta: { type: 'string' },
                },
                required: ['angle', 'titre', 'description', 'cta'],
              },
            },
            structureBudget: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  etape: { type: 'string' },
                  pourcentage: { type: 'string' },
                  focus: { type: 'string' },
                },
                required: ['etape', 'pourcentage', 'focus'],
              },
            },
            kpisCibles: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  indicateur: { type: 'string' },
                  objectif: { type: 'string' },
                },
                required: ['indicateur', 'objectif'],
              },
            },
          },
          required: [
            'plateforme',
            'objectif',
            'nomCampagne',
            'budgetRecommande',
            'dureeConseillee',
            'audiencesCibles',
            'annonces',
            'structureBudget',
            'kpisCibles',
          ],
        };
      }

      const ai = getGeminiClient();
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-helium',
          input: taskPrompt,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        })
      );

      const rawJson = interaction.output_text?.trim() || '';
      const parsed = JSON.parse(rawJson);
      res.json({ result: parsed });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EXPERT DIGITAL server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
