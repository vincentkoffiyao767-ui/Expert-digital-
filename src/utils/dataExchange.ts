import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AppData,
  AppModule,
  ClientStatus,
  ContractType,
  EventStatus,
  EventType,
  ExpenseCategory,
  ExpenseStatus,
  Gender,
  OtherRevenueCategory,
  PackStatus,
  Payment,
  StaffStatus,
  UserRole,
} from '../types';
import { canAccessModule } from './permissions';
import { computeQuoteTotals } from './quotePdf';
import { exportToPdf } from './exports';
import { formatCurrency, formatDateFr, todayIso } from './format';

export type ImportableEntityKey =
  | 'clients'
  | 'staff'
  | 'packs'
  | 'expenses'
  | 'otherRevenues'
  | 'events';

export type ExportableEntityKey =
  | ImportableEntityKey
  | 'contracts'
  | 'projects'
  | 'tasks'
  | 'quotes'
  | 'invoices'
  | 'payments'
  | 'marketingAssets';

export interface FieldDefinition {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
  example: string;
}

export interface EntitySchema {
  key: ImportableEntityKey;
  label: string;
  module: AppModule;
  sheetName: string;
  description: string;
  fields: FieldDefinition[];
}

export const IMPORT_SCHEMAS: Record<ImportableEntityKey, EntitySchema> = {
  clients: {
    key: 'clients',
    label: 'Clients',
    module: 'clients',
    sheetName: 'Clients',
    description: 'Entreprises, contacts, secteurs, montants de contrat et statuts.',
    fields: [
      { key: 'entreprise', label: 'Entreprise', required: true, aliases: ['entreprise', 'societe', 'nom entreprise', 'client', 'company', 'raison sociale'], example: 'Atlas Digital SARL' },
      { key: 'nomResponsable', label: 'Nom responsable', aliases: ['nom responsable', 'nom', 'contact nom', 'lastname'], example: 'El Amrani' },
      { key: 'prenomResponsable', label: 'Prénom responsable', aliases: ['prenom responsable', 'prenom', 'contact prenom', 'firstname'], example: 'Salma' },
      { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'mail', 'courriel'], example: 'contact@atlasdigital.ma' },
      { key: 'telephone', label: 'Téléphone', aliases: ['telephone', 'tel', 'phone', 'mobile'], example: '+212 6 61 00 11 22' },
      { key: 'ville', label: 'Ville', aliases: ['ville', 'city'], example: 'Casablanca' },
      { key: 'pays', label: 'Pays', aliases: ['pays', 'country'], example: 'Maroc' },
      { key: 'adresse', label: 'Adresse', aliases: ['adresse', 'address'], example: 'Bd d’Anfa, Immeuble 14' },
      { key: 'secteur', label: 'Secteur', aliases: ['secteur', 'activite', 'industrie', 'sector'], example: 'E-commerce' },
      { key: 'pack', label: 'Pack', aliases: ['pack', 'offre', 'service', 'packid'], example: 'Pack SEO' },
      { key: 'montantContrat', label: 'Montant contrat', aliases: ['montant contrat', 'montant', 'budget', 'valeur', 'ca'], example: '36000' },
      { key: 'statut', label: 'Statut', aliases: ['statut', 'status', 'etat'], example: 'Actif' },
      { key: 'dateInscription', label: 'Date inscription', aliases: ['date inscription', 'inscription', 'date'], example: '2026-12-21' },
      { key: 'dateDebut', label: 'Date début', aliases: ['date debut', 'debut'], example: '2026-12-21' },
      { key: 'dateFin', label: 'Date fin', aliases: ['date fin', 'fin', 'echeance'], example: '2027-06-21' },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'commentaire', 'remarque'], example: 'Importé via Excel' },
    ],
  },
  staff: {
    key: 'staff',
    label: 'Personnels',
    module: 'staff',
    sheetName: 'Personnel',
    description: 'Collaborateurs, postes, départements, contrats et salaires mensuels.',
    fields: [
      { key: 'prenom', label: 'Prénom', required: true, aliases: ['prenom', 'firstname'], example: 'Youssef' },
      { key: 'nom', label: 'Nom', required: true, aliases: ['nom', 'lastname'], example: 'Berrada' },
      { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'mail'], example: 'y.berrada@expertdigital.ma' },
      { key: 'telephone', label: 'Téléphone', aliases: ['telephone', 'tel', 'phone'], example: '+212 6 55 44 33 22' },
      { key: 'poste', label: 'Poste', aliases: ['poste', 'role', 'fonction', 'metier'], example: 'Chef de projet SEO' },
      { key: 'departement', label: 'Département', aliases: ['departement', 'equipe', 'service', 'pole'], example: 'SEO & Contenu' },
      { key: 'typeContrat', label: 'Type de contrat', aliases: ['type contrat', 'type de contrat', 'contrat'], example: 'CDI' },
      { key: 'salaireMensuel', label: 'Salaire mensuel', aliases: ['salaire mensuel', 'salaire', 'remuneration'], example: '12000' },
      { key: 'sexe', label: 'Genre', aliases: ['sexe', 'genre', 'gender'], example: 'Homme' },
      { key: 'ville', label: 'Ville', aliases: ['ville', 'city'], example: 'Rabat' },
      { key: 'adresse', label: 'Adresse', aliases: ['adresse', 'address'], example: 'Agdal' },
      { key: 'dateEmbauche', label: 'Date embauche', aliases: ['date embauche', 'embauche', 'entree'], example: '2026-09-01' },
      { key: 'dateNaissance', label: 'Date naissance', aliases: ['date naissance', 'naissance'], example: '1993-04-12' },
      { key: 'statut', label: 'Statut', aliases: ['statut', 'status'], example: 'Actif' },
    ],
  },
  packs: {
    key: 'packs',
    label: 'Nos Packs',
    module: 'packs',
    sheetName: 'Packs',
    description: 'Catalogue d’offres, tarifs mensuels et prestations incluses.',
    fields: [
      { key: 'nom', label: 'Nom du pack', required: true, aliases: ['nom', 'nom du pack', 'pack', 'offre', 'titre'], example: 'Pack Growth B2B' },
      { key: 'prixMensuel', label: 'Prix mensuel', required: true, aliases: ['prix mensuel', 'prix', 'tarif', 'montant'], example: '9500' },
      { key: 'description', label: 'Description', aliases: ['description', 'detail', 'resume'], example: 'Stratégie d’acquisition multicanale B2B.' },
      { key: 'prestations', label: 'Prestations (séparées par ;)', aliases: ['prestations', 'inclus', 'livrables', 'services'], example: 'Audit mensuel;LinkedIn Ads;Reporting KPI' },
      { key: 'slug', label: 'Catégorie (social/web/seo/sea/custom)', aliases: ['slug', 'categorie', 'type'], example: 'sea' },
      { key: 'statut', label: 'Statut', aliases: ['statut', 'status'], example: 'Actif' },
    ],
  },
  expenses: {
    key: 'expenses',
    label: 'Dépenses',
    module: 'finances',
    sheetName: 'Depenses',
    description: 'Charges d’exploitation, fournisseurs, catégories et statuts de paiement.',
    fields: [
      { key: 'libelle', label: 'Libellé', required: true, aliases: ['libelle', 'designation', 'titre', 'depense', 'description'], example: 'Abonnement Semrush Pro' },
      { key: 'montant', label: 'Montant', required: true, aliases: ['montant', 'prix', 'somme', 'total'], example: '1450' },
      { key: 'categorie', label: 'Catégorie', aliases: ['categorie', 'category', 'poste'], example: 'Logiciels & SaaS' },
      { key: 'fournisseur', label: 'Fournisseur', aliases: ['fournisseur', 'beneficiaire', 'prestataire'], example: 'Semrush' },
      { key: 'date', label: 'Date', aliases: ['date', 'date depense'], example: '2026-12-15' },
      { key: 'methode', label: 'Méthode', aliases: ['methode', 'paiement', 'mode'], example: 'Carte bancaire' },
      { key: 'statut', label: 'Statut', aliases: ['statut', 'status'], example: 'Payée' },
      { key: 'reference', label: 'Référence', aliases: ['reference', 'ref', 'numero'], example: 'INV-SMR-2026-12' },
      { key: 'recurrente', label: 'Récurrente (Oui/Non)', aliases: ['recurrente', 'recurrent', 'mensuel'], example: 'Oui' },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'commentaire'], example: 'Licence équipe SEO' },
    ],
  },
  otherRevenues: {
    key: 'otherRevenues',
    label: 'Autres revenus',
    module: 'finances',
    sheetName: 'AutresRevenus',
    description: 'Recettes complémentaires : audits, formations, commissions, licences.',
    fields: [
      { key: 'libelle', label: 'Libellé', required: true, aliases: ['libelle', 'designation', 'titre', 'revenu'], example: 'Atelier SEO équipe interne' },
      { key: 'montant', label: 'Montant', required: true, aliases: ['montant', 'somme', 'total'], example: '8500' },
      { key: 'categorie', label: 'Catégorie', aliases: ['categorie', 'category'], example: 'Formation' },
      { key: 'source', label: 'Source / Client', aliases: ['source', 'client', 'partenaire'], example: 'TechNova Solutions' },
      { key: 'date', label: 'Date', aliases: ['date'], example: '2026-12-18' },
      { key: 'methode', label: 'Méthode', aliases: ['methode', 'mode', 'paiement'], example: 'Virement' },
      { key: 'statut', label: 'Statut', aliases: ['statut', 'status'], example: 'Encaissé' },
      { key: 'reference', label: 'Référence', aliases: ['reference', 'ref'], example: 'FORM-2026-04' },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'commentaire'], example: 'Demi-journée présentiel' },
    ],
  },
  events: {
    key: 'events',
    label: 'Calendrier',
    module: 'calendar',
    sheetName: 'Calendrier',
    description: 'Rendez-vous clients, réunions d’équipe et échéances de projets.',
    fields: [
      { key: 'titre', label: 'Titre', required: true, aliases: ['titre', 'evenement', 'objet', 'sujet'], example: 'Point mensuel performance SEO' },
      { key: 'date', label: 'Date', required: true, aliases: ['date', 'jour'], example: '2026-12-28' },
      { key: 'type', label: 'Type', aliases: ['type', 'categorie'], example: 'Réunion' },
      { key: 'heureDebut', label: 'Heure début', aliases: ['heure debut', 'debut', 'heure'], example: '10:00' },
      { key: 'heureFin', label: 'Heure fin', aliases: ['heure fin', 'fin'], example: '11:00' },
      { key: 'client', label: 'Client', aliases: ['client', 'entreprise'], example: 'TechNova Solutions' },
      { key: 'lieu', label: 'Lieu / Lien', aliases: ['lieu', 'lien', 'salle', 'canal'], example: 'Google Meet' },
      { key: 'description', label: 'Description', aliases: ['description', 'details', 'notes'], example: 'Revue KPI trimestrielle' },
      { key: 'statut', label: 'Statut', aliases: ['statut', 'status'], example: 'Planifié' },
    ],
  },
};

export const EXPORT_ENTITIES: {
  key: ExportableEntityKey;
  label: string;
  module: AppModule;
  sheetName: string;
  description: string;
}[] = [
  { key: 'clients', label: 'Clients', module: 'clients', sheetName: 'Clients', description: 'Portefeuille complet avec contacts, packs et contrats.' },
  { key: 'staff', label: 'Personnels', module: 'staff', sheetName: 'Personnel', description: 'Annuaire RH, postes, types de contrat et salaires.' },
  { key: 'packs', label: 'Nos Packs', module: 'packs', sheetName: 'Packs', description: 'Catalogue des offres commerciales et tarifs.' },
  { key: 'contracts', label: 'Contrats', module: 'contracts', sheetName: 'Contrats', description: 'Engagements actifs, échéances et montants.' },
  { key: 'projects', label: 'Projets', module: 'projects', sheetName: 'Projets', description: 'Suivi opérationnel, budgets, dates et avancement.' },
  { key: 'tasks', label: 'Tâches', module: 'tasks', sheetName: 'Taches', description: 'Tableau Kanban, priorités, assignations et échéances.' },
  { key: 'quotes', label: 'Devis', module: 'quotes', sheetName: 'Devis', description: 'Devis émis avec totaux HT, TVA et TTC.' },
  { key: 'invoices', label: 'Facturation', module: 'invoices', sheetName: 'Factures', description: 'Factures, montants TTC, payés et soldes restants.' },
  { key: 'payments', label: 'Paiements', module: 'payments', sheetName: 'Paiements', description: 'Historique des règlements et échéances clients.' },
  { key: 'expenses', label: 'Dépenses', module: 'finances', sheetName: 'Depenses', description: 'Charges d’exploitation, catégories et statuts.' },
  { key: 'otherRevenues', label: 'Autres revenus', module: 'finances', sheetName: 'AutresRevenus', description: 'Recettes hors facturation principale.' },
  { key: 'events', label: 'Calendrier', module: 'calendar', sheetName: 'Calendrier', description: 'Rendez-vous, réunions et échéances.' },
  { key: 'marketingAssets', label: 'Studio IA Marketing', module: 'studio', sheetName: 'MarketingIA', description: 'Publications, contenus SEO et campagnes enregistrés.' },
];

export function normalizeHeader(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function sanitizeCsvCell(val: string | number): string | number {
  if (typeof val === 'number') return val;
  const s = String(val ?? '');
  if (/^[=@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

export function parseFrenchNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw ?? '')
    .replace(/\u00A0|\s/g, '')
    .replace(/[^\d,.-]/g, '')
    .replace(',', '.');
  const num = Number(s);
  return Number.isFinite(num) ? num : NaN;
}

export function parseFlexibleDate(raw: unknown, fallback = todayIso()): string {
  if (!raw && raw !== 0) return fallback;
  if (typeof raw === 'number' && raw > 25000 && raw < 65000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const frMatch = s.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
  if (frMatch) {
    const [, dd, mm, yyyy] = frMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return fallback;
}

export function parseBooleanFr(raw: unknown): boolean {
  const s = normalizeHeader(String(raw ?? ''));
  return s === 'oui' || s === 'yes' || s === 'true' || s === '1' || s === 'vrai';
}

export function pickEnum<T extends string>(
  raw: unknown,
  allowed: T[],
  fallback: T
): T {
  const norm = normalizeHeader(String(raw ?? ''));
  const found = allowed.find((a) => normalizeHeader(a) === norm);
  return found ?? fallback;
}

export interface ParsedSheetData {
  headers: string[];
  rows: Record<string, string>[];
  sheetNames: string[];
  selectedSheet: string;
}

export async function parseSpreadsheetFile(
  file: File,
  preferredSheet?: string
): Promise<ParsedSheetData> {
  const MAX_BYTES = 5 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    throw new Error('Le fichier dépasse la taille maximale autorisée (5 Mo).');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error('Format non pris en charge. Utilisez un fichier .xlsx, .xls ou .csv.');
  }

  let workbook: XLSX.WorkBook;
  if (ext === 'csv') {
    const text = await file.text();
    const cleaned = text.replace(/^\uFEFF/, '');
    workbook = XLSX.read(cleaned, { type: 'string', raw: false });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
  }

  const sheetNames = workbook.SheetNames;
  if (!sheetNames.length) {
    throw new Error('Le fichier ne contient aucune feuille exploitable.');
  }
  const selectedSheet =
    preferredSheet && sheetNames.includes(preferredSheet)
      ? preferredSheet
      : sheetNames[0];
  const sheet = workbook.Sheets[selectedSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length < 2) {
    throw new Error('La feuille doit contenir une ligne d’en-têtes et au moins une ligne de données.');
  }

  const rawHeaders = (matrix[0] as unknown[]).map((h, i) => {
    const s = String(h ?? '').trim();
    return s || `Colonne ${i + 1}`;
  });

  const rows: Record<string, string>[] = [];
  for (let i = 1; i < Math.min(matrix.length, 501); i++) {
    const line = matrix[i] as unknown[];
    const hasValue = line.some((c) => String(c ?? '').trim() !== '');
    if (!hasValue) continue;
    const obj: Record<string, string> = {};
    rawHeaders.forEach((header, idx) => {
      const cell = line[idx];
      if (cell instanceof Date) {
        obj[header] = cell.toISOString().slice(0, 10);
      } else {
        obj[header] = String(cell ?? '').trim();
      }
    });
    rows.push(obj);
  }

  if (rows.length === 0) {
    throw new Error('Aucune ligne de données valide détectée dans cette feuille.');
  }

  return { headers: rawHeaders, rows, sheetNames, selectedSheet };
}

export function autoMapHeaders(
  entity: ImportableEntityKey,
  headers: string[]
): Record<string, string> {
  const schema = IMPORT_SCHEMAS[entity];
  const mapping: Record<string, string> = {};
  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));

  for (const field of schema.fields) {
    const aliasSet = new Set([normalizeHeader(field.label), normalizeHeader(field.key), ...field.aliases.map(normalizeHeader)]);
    const exact = normalizedHeaders.find((h) => aliasSet.has(h.norm));
    if (exact) {
      mapping[field.key] = exact.raw;
      continue;
    }
    const partial = normalizedHeaders.find((h) =>
      Array.from(aliasSet).some((a) => a.length >= 4 && h.norm.includes(a))
    );
    if (partial) {
      mapping[field.key] = partial.raw;
    } else {
      mapping[field.key] = '';
    }
  }
  return mapping;
}

export interface ValidatedImportRow {
  rowIndex: number;
  mapped: Record<string, string>;
  status: 'valid' | 'duplicate' | 'error';
  reason?: string;
}

export function validateImportRows(
  entity: ImportableEntityKey,
  rows: Record<string, string>[],
  mapping: Record<string, string>,
  data: AppData
): ValidatedImportRow[] {
  const seenKeys = new Set<string>();

  return rows.map((rawRow, idx) => {
    const mapped: Record<string, string> = {};
    for (const field of IMPORT_SCHEMAS[entity].fields) {
      const col = mapping[field.key];
      mapped[field.key] = col ? String(rawRow[col] ?? '').trim() : '';
    }

    // Required fields check
    for (const field of IMPORT_SCHEMAS[entity].fields) {
      if (field.required && !mapped[field.key]) {
        return {
          rowIndex: idx + 1,
          mapped,
          status: 'error',
          reason: `Champ requis manquant : ${field.label}`,
        };
      }
    }

    // Numeric checks
    if (entity === 'clients' && mapped.montantContrat && Number.isNaN(parseFrenchNumber(mapped.montantContrat))) {
      return { rowIndex: idx + 1, mapped, status: 'error', reason: 'Montant contrat invalide' };
    }
    if (entity === 'staff' && mapped.salaireMensuel && Number.isNaN(parseFrenchNumber(mapped.salaireMensuel))) {
      return { rowIndex: idx + 1, mapped, status: 'error', reason: 'Salaire mensuel invalide' };
    }
    if (entity === 'packs') {
      const price = parseFrenchNumber(mapped.prixMensuel);
      if (Number.isNaN(price) || price < 0) {
        return { rowIndex: idx + 1, mapped, status: 'error', reason: 'Prix mensuel invalide' };
      }
    }
    if (entity === 'expenses' || entity === 'otherRevenues') {
      const amount = parseFrenchNumber(mapped.montant);
      if (Number.isNaN(amount) || amount <= 0) {
        return { rowIndex: idx + 1, mapped, status: 'error', reason: 'Montant doit être supérieur à 0' };
      }
    }

    // Duplicate detection
    let dupReason: string | undefined;
    let uniqueKey = '';
    if (entity === 'clients') {
      const emailNorm = mapped.email.toLowerCase();
      const nameNorm = normalizeHeader(mapped.entreprise);
      uniqueKey = emailNorm || nameNorm;
      const existsInDb = data.clients.some(
        (c) =>
          (emailNorm && c.email.toLowerCase() === emailNorm) ||
          (nameNorm && normalizeHeader(c.entreprise) === nameNorm)
      );
      if (existsInDb) dupReason = 'Client déjà présent dans la base';
    } else if (entity === 'staff') {
      const emailNorm = mapped.email.toLowerCase();
      const fullNorm = normalizeHeader(`${mapped.prenom} ${mapped.nom}`);
      uniqueKey = emailNorm || fullNorm;
      const existsInDb = data.staff.some(
        (s) =>
          (emailNorm && s.email.toLowerCase() === emailNorm) ||
          normalizeHeader(`${s.prenom} ${s.nom}`) === fullNorm
      );
      if (existsInDb) dupReason = 'Collaborateur déjà existant';
    } else if (entity === 'packs') {
      uniqueKey = normalizeHeader(mapped.nom);
      if (data.packs.some((p) => normalizeHeader(p.nom) === uniqueKey)) {
        dupReason = 'Pack portant ce nom déjà existant';
      }
    } else if (entity === 'expenses') {
      const ref = normalizeHeader(mapped.reference);
      const d = parseFlexibleDate(mapped.date);
      uniqueKey = ref || `${normalizeHeader(mapped.libelle)}|${d}|${parseFrenchNumber(mapped.montant)}`;
      const existsInDb = data.expenses.some(
        (e) =>
          (ref && normalizeHeader(e.reference) === ref) ||
          (normalizeHeader(e.libelle) === normalizeHeader(mapped.libelle) &&
            e.date === d &&
            Math.round(e.montant) === Math.round(parseFrenchNumber(mapped.montant)))
      );
      if (existsInDb) dupReason = 'Dépense identique déjà enregistrée';
    } else if (entity === 'otherRevenues') {
      const ref = normalizeHeader(mapped.reference);
      const d = parseFlexibleDate(mapped.date);
      uniqueKey = ref || `${normalizeHeader(mapped.libelle)}|${d}|${parseFrenchNumber(mapped.montant)}`;
      const existsInDb = data.otherRevenues.some(
        (r) =>
          (ref && normalizeHeader(r.reference) === ref) ||
          (normalizeHeader(r.libelle) === normalizeHeader(mapped.libelle) &&
            r.date === d &&
            Math.round(r.montant) === Math.round(parseFrenchNumber(mapped.montant)))
      );
      if (existsInDb) dupReason = 'Revenu identique déjà enregistré';
    } else if (entity === 'events') {
      const d = parseFlexibleDate(mapped.date);
      const h = mapped.heureDebut || '09:00';
      uniqueKey = `${normalizeHeader(mapped.titre)}|${d}|${h}`;
      const existsInDb = data.events.some(
        (ev) =>
          normalizeHeader(ev.titre) === normalizeHeader(mapped.titre) &&
          ev.date === d &&
          ev.heureDebut === h
      );
      if (existsInDb) dupReason = 'Événement identique déjà planifié';
    }

    if (uniqueKey && seenKeys.has(uniqueKey)) {
      return {
        rowIndex: idx + 1,
        mapped,
        status: 'duplicate',
        reason: 'Doublon détecté dans le fichier',
      };
    }
    if (uniqueKey) seenKeys.add(uniqueKey);

    if (dupReason) {
      return {
        rowIndex: idx + 1,
        mapped,
        status: 'duplicate',
        reason: dupReason,
      };
    }

    return { rowIndex: idx + 1, mapped, status: 'valid' };
  });
}

// Build normalized row arrays for export
function buildExportRows(
  entity: ExportableEntityKey,
  data: AppData,
  currency: string
): { headers: string[]; objects: Record<string, string | number>[]; pdfRows: (string | number)[][]; title: string; sheetName: string } {
  const clientMap = Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise]));
  const packMap = Object.fromEntries(data.packs.map((p) => [p.id, p.nom]));

  switch (entity) {
    case 'clients': {
      const objects = data.clients.map((c) => ({
        ID: c.id,
        Entreprise: c.entreprise,
        'Nom responsable': c.nomResponsable,
        'Prénom responsable': c.prenomResponsable,
        Email: c.email,
        Téléphone: c.telephone,
        Ville: c.ville,
        Pays: c.pays,
        Secteur: c.secteur,
        Pack: packMap[c.packId] || c.packId,
        'Montant contrat': Math.round(c.montantContrat),
        Statut: c.statut,
        Inscription: c.dateInscription,
        'Date début': c.dateDebut,
        'Date fin': c.dateFin,
        Notes: c.notes,
      }));
      return {
        title: 'Base Clients',
        sheetName: 'Clients',
        headers: ['ID', 'Entreprise', 'Responsable', 'Email', 'Ville', 'Pack', 'Montant', 'Statut'],
        objects,
        pdfRows: data.clients.map((c) => [
          c.id,
          c.entreprise,
          `${c.prenomResponsable} ${c.nomResponsable}`.trim(),
          c.email,
          c.ville,
          packMap[c.packId] || '—',
          formatCurrency(c.montantContrat, currency),
          c.statut,
        ]),
      };
    }
    case 'staff': {
      const objects = data.staff.map((s) => ({
        ID: s.id,
        Prénom: s.prenom,
        Nom: s.nom,
        Email: s.email,
        Téléphone: s.telephone,
        Poste: s.poste,
        Département: s.departement,
        'Type contrat': s.typeContrat,
        'Salaire mensuel': Math.round(s.salaireMensuel),
        Ville: s.ville,
        'Date embauche': s.dateEmbauche,
        Statut: s.statut,
      }));
      return {
        title: 'Base Personnels',
        sheetName: 'Personnel',
        headers: ['ID', 'Collaborateur', 'Poste', 'Département', 'Contrat', 'Salaire', 'Statut'],
        objects,
        pdfRows: data.staff.map((s) => [
          s.id,
          `${s.prenom} ${s.nom}`,
          s.poste,
          s.departement,
          s.typeContrat,
          formatCurrency(s.salaireMensuel, currency),
          s.statut,
        ]),
      };
    }
    case 'packs': {
      const objects = data.packs.map((p) => ({
        ID: p.id,
        Nom: p.nom,
        Catégorie: p.slug,
        'Prix mensuel': Math.round(p.prixMensuel),
        Description: p.description,
        Prestations: p.prestations.join('; '),
        Statut: p.statut,
      }));
      return {
        title: 'Catalogue des Packs',
        sheetName: 'Packs',
        headers: ['Nom', 'Catégorie', 'Prix mensuel', 'Nb prestations', 'Statut'],
        objects,
        pdfRows: data.packs.map((p) => [
          p.nom,
          p.slug,
          formatCurrency(p.prixMensuel, currency),
          p.prestations.length,
          p.statut,
        ]),
      };
    }
    case 'projects': {
      const staffMap = Object.fromEntries(data.staff.map((s) => [s.id, `${s.prenom} ${s.nom}`]));
      const objects = data.projects.map((p) => ({
        ID: p.id,
        Projet: p.nom,
        Client: clientMap[p.clientId] || p.clientId,
        Pack: p.packId ? packMap[p.packId] || p.packId : '',
        Responsable: p.responsableId ? staffMap[p.responsableId] || '' : '',
        'Date début': p.dateDebut,
        'Date fin': p.dateFin,
        Budget: Math.round(p.budget),
        'Budget consommé': Math.round(p.budgetConsomme),
        'Avancement %': p.avancement,
        Priorité: p.priorite,
        Statut: p.statut,
        Jalons: `${p.jalons.filter((j) => j.termine).length}/${p.jalons.length}`,
      }));
      return {
        title: 'Portefeuille Projets',
        sheetName: 'Projets',
        headers: ['ID', 'Projet', 'Client', 'Échéance', 'Budget', 'Consommé', 'Avancement', 'Statut'],
        objects,
        pdfRows: data.projects.map((p) => [
          p.id,
          p.nom,
          clientMap[p.clientId] || '—',
          formatDateFr(p.dateFin),
          formatCurrency(p.budget, currency),
          formatCurrency(p.budgetConsomme, currency),
          `${p.avancement}%`,
          p.statut,
        ]),
      };
    }
    case 'tasks': {
      const staffMap = Object.fromEntries(data.staff.map((s) => [s.id, `${s.prenom} ${s.nom}`]));
      const projectMap = Object.fromEntries(data.projects.map((p) => [p.id, p.nom]));
      const objects = data.tasks.map((t) => ({
        ID: t.id,
        Tâche: t.titre,
        Assigné: t.assigneeId ? staffMap[t.assigneeId] || t.assigneeId : 'Non assignée',
        Client: t.clientId ? clientMap[t.clientId] || t.clientId : '',
        Projet: t.projectId ? projectMap[t.projectId] || t.projectId : '',
        Priorité: t.priorite,
        Statut: t.statut,
        Échéance: t.dateEcheance,
        'Heures estimées': t.heuresEstimees ?? '',
        'Sous-tâches': `${t.sousTaches.filter((s) => s.termine).length}/${t.sousTaches.length}`,
      }));
      return {
        title: 'Gestion des Tâches',
        sheetName: 'Taches',
        headers: ['ID', 'Tâche', 'Assigné', 'Projet', 'Priorité', 'Échéance', 'Statut'],
        objects,
        pdfRows: data.tasks.map((t) => [
          t.id,
          t.titre,
          t.assigneeId ? staffMap[t.assigneeId] || '—' : 'Non assignée',
          t.projectId ? projectMap[t.projectId] || '—' : '—',
          t.priorite,
          formatDateFr(t.dateEcheance),
          t.statut,
        ]),
      };
    }
    case 'contracts': {
      const objects = data.contracts.map((c) => ({
        ID: c.id,
        Client: clientMap[c.clientId] || c.clientId,
        Pack: packMap[c.packId] || c.packId,
        'Date début': c.dateDebut,
        'Date fin': c.dateFin,
        Fréquence: c.frequencePaiement,
        Montant: Math.round(c.montantContrat),
        Statut: c.statut,
      }));
      return {
        title: 'Contrats',
        sheetName: 'Contrats',
        headers: ['ID', 'Client', 'Pack', 'Début', 'Fin', 'Fréquence', 'Montant', 'Statut'],
        objects,
        pdfRows: data.contracts.map((c) => [
          c.id,
          clientMap[c.clientId] || '—',
          packMap[c.packId] || '—',
          formatDateFr(c.dateDebut),
          formatDateFr(c.dateFin),
          c.frequencePaiement,
          formatCurrency(c.montantContrat, currency),
          c.statut,
        ]),
      };
    }
    case 'quotes': {
      const objects = data.quotes.map((q) => {
        const totals = computeQuoteTotals(q);
        return {
          ID: q.id,
          Client: clientMap[q.clientId] || q.clientId,
          Objet: q.objet,
          Émission: q.dateEmission,
          Validité: q.dateValidite,
          'Total HT': Math.round(totals.totalHT),
          TVA: Math.round(totals.montantTVA),
          'Total TTC': Math.round(totals.totalTTC),
          Statut: q.statut,
        };
      });
      return {
        title: 'Devis',
        sheetName: 'Devis',
        headers: ['ID', 'Client', 'Objet', 'Émission', 'HT', 'TTC', 'Statut'],
        objects,
        pdfRows: data.quotes.map((q) => {
          const t = computeQuoteTotals(q);
          return [
            q.id,
            clientMap[q.clientId] || '—',
            q.objet,
            formatDateFr(q.dateEmission),
            formatCurrency(t.totalHT, currency),
            formatCurrency(t.totalTTC, currency),
            q.statut,
          ];
        }),
      };
    }
    case 'invoices': {
      const objects = data.invoices.map((f) => {
        const t = computeQuoteTotals(f);
        const rest = Math.max(0, t.totalTTC - (f.montantPaye || 0));
        return {
          ID: f.id,
          Client: clientMap[f.clientId] || f.clientId,
          Objet: f.objet,
          Émission: f.dateEmission,
          Échéance: f.dateEcheance,
          'Total HT': Math.round(t.totalHT),
          'Total TTC': Math.round(t.totalTTC),
          'Montant payé': Math.round(f.montantPaye || 0),
          'Reste à payer': Math.round(rest),
          Statut: f.statut,
        };
      });
      return {
        title: 'Facturation',
        sheetName: 'Factures',
        headers: ['ID', 'Client', 'Échéance', 'TTC', 'Payé', 'Solde', 'Statut'],
        objects,
        pdfRows: data.invoices.map((f) => {
          const t = computeQuoteTotals(f);
          const rest = Math.max(0, t.totalTTC - (f.montantPaye || 0));
          return [
            f.id,
            clientMap[f.clientId] || '—',
            formatDateFr(f.dateEcheance),
            formatCurrency(t.totalTTC, currency),
            formatCurrency(f.montantPaye || 0, currency),
            formatCurrency(rest, currency),
            f.statut,
          ];
        }),
      };
    }
    case 'payments': {
      const objects = data.payments.map((p) => ({
        ID: p.id,
        Référence: p.reference,
        Client: clientMap[p.clientId] || p.clientId,
        Facture: p.invoiceId || '—',
        Montant: Math.round(p.montant),
        Échéance: p.dateEcheance,
        'Date paiement': p.datePaiement || '—',
        Méthode: p.methode,
        Statut: p.statut,
      }));
      return {
        title: 'Paiements clients',
        sheetName: 'Paiements',
        headers: ['Référence', 'Client', 'Facture', 'Montant', 'Échéance', 'Méthode', 'Statut'],
        objects,
        pdfRows: data.payments.map((p) => [
          p.reference,
          clientMap[p.clientId] || '—',
          p.invoiceId || '—',
          formatCurrency(p.montant, currency),
          formatDateFr(p.dateEcheance),
          p.methode,
          p.statut,
        ]),
      };
    }
    case 'expenses': {
      const objects = data.expenses.map((e) => ({
        ID: e.id,
        Libellé: e.libelle,
        Catégorie: e.categorie,
        Fournisseur: e.fournisseur,
        Montant: Math.round(e.montant),
        Date: e.date,
        Méthode: e.methode,
        Référence: e.reference,
        Récurrente: e.recurrente ? 'Oui' : 'Non',
        Statut: e.statut,
        Notes: e.notes,
      }));
      return {
        title: 'Dépenses',
        sheetName: 'Depenses',
        headers: ['ID', 'Libellé', 'Catégorie', 'Fournisseur', 'Date', 'Montant', 'Statut'],
        objects,
        pdfRows: data.expenses.map((e) => [
          e.id,
          e.libelle,
          e.categorie,
          e.fournisseur,
          formatDateFr(e.date),
          formatCurrency(e.montant, currency),
          e.statut,
        ]),
      };
    }
    case 'otherRevenues': {
      const objects = data.otherRevenues.map((r) => ({
        ID: r.id,
        Libellé: r.libelle,
        Catégorie: r.categorie,
        Source: r.source,
        Montant: Math.round(r.montant),
        Date: r.date,
        Méthode: r.methode,
        Référence: r.reference,
        Statut: r.statut,
        Notes: r.notes,
      }));
      return {
        title: 'Autres revenus',
        sheetName: 'AutresRevenus',
        headers: ['ID', 'Libellé', 'Catégorie', 'Source', 'Date', 'Montant', 'Statut'],
        objects,
        pdfRows: data.otherRevenues.map((r) => [
          r.id,
          r.libelle,
          r.categorie,
          r.source,
          formatDateFr(r.date),
          formatCurrency(r.montant, currency),
          r.statut,
        ]),
      };
    }
    case 'events': {
      const objects = data.events.map((ev) => ({
        ID: ev.id,
        Titre: ev.titre,
        Type: ev.type,
        Date: ev.date,
        'Heure début': ev.heureDebut,
        'Heure fin': ev.heureFin,
        Client: ev.clientId ? clientMap[ev.clientId] || '' : '',
        Lieu: ev.lieu,
        Statut: ev.statut,
        Description: ev.description,
      }));
      return {
        title: 'Calendrier & Échéances',
        sheetName: 'Calendrier',
        headers: ['Titre', 'Type', 'Date', 'Horaire', 'Client', 'Lieu', 'Statut'],
        objects,
        pdfRows: data.events.map((ev) => [
          ev.titre,
          ev.type,
          formatDateFr(ev.date),
          `${ev.heureDebut}-${ev.heureFin}`,
          ev.clientId ? clientMap[ev.clientId] || '—' : '—',
          ev.lieu,
          ev.statut,
        ]),
      };
    }
    case 'marketingAssets': {
      const objects = data.marketingAssets.map((m) => ({
        ID: m.id,
        Type: m.type === 'post' ? 'Publication' : m.type === 'seo' ? 'SEO' : 'Campagne',
        Titre: m.titre,
        Client: m.clientId ? clientMap[m.clientId] || '' : data.settings.nomEntreprise,
        Plateforme: m.plateforme,
        Objectif: m.objectif,
        Ton: m.ton,
        Statut: m.statut,
        'Date création': m.createdAt.slice(0, 10),
        'Date planifiée': m.scheduledDate || '',
      }));
      return {
        title: 'Studio Marketing IA',
        sheetName: 'MarketingIA',
        headers: ['ID', 'Type', 'Titre', 'Client', 'Plateforme', 'Statut', 'Créé le'],
        objects,
        pdfRows: data.marketingAssets.map((m) => [
          m.id,
          m.type === 'post' ? 'Publication' : m.type === 'seo' ? 'SEO' : 'Campagne',
          m.titre,
          m.clientId ? clientMap[m.clientId] || '—' : data.settings.nomEntreprise,
          m.plateforme,
          m.statut,
          formatDateFr(m.createdAt),
        ]),
      };
    }
  }
}

export function exportEntityExcel(
  entity: ExportableEntityKey,
  data: AppData,
  currency: string
): void {
  const built = buildExportRows(entity, data, currency);
  const safeRows = built.objects.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, sanitizeCsvCell(v)])
    )
  );
  const ws = XLSX.utils.json_to_sheet(safeRows.length ? safeRows : [{ Info: 'Aucune donnée' }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, built.sheetName.slice(0, 31));
  XLSX.writeFile(wb, `expert_digital_${entity}_${todayIso()}.xlsx`);
}

export function exportEntityCsv(
  entity: ExportableEntityKey,
  data: AppData,
  currency: string
): void {
  const built = buildExportRows(entity, data, currency);
  if (!built.objects.length) {
    const blob = new Blob(['\uFEFFAucune donnée\n'], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `expert_digital_${entity}_${todayIso()}.csv`);
    return;
  }
  const cols = Object.keys(built.objects[0]);
  const esc = (v: string | number) => {
    const safe = String(sanitizeCsvCell(v)).replace(/"/g, '""');
    return /[;"\n\r]/.test(safe) ? `"${safe}"` : safe;
  };
  const lines = [
    cols.map(esc).join(';'),
    ...built.objects.map((row) => cols.map((c) => esc(row[c] ?? '')).join(';')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerBlobDownload(blob, `expert_digital_${entity}_${todayIso()}.csv`);
}

export function exportEntityPdf(
  entity: ExportableEntityKey,
  data: AppData,
  currency: string
): void {
  const built = buildExportRows(entity, data, currency);
  exportToPdf(
    built.title,
    `${built.pdfRows.length} enregistrement(s)`,
    built.headers,
    built.pdfRows.length ? built.pdfRows : [['Aucune donnée disponible', ...Array(Math.max(0, built.headers.length - 1)).fill('')]],
    `expert_digital_${entity}_${todayIso()}`,
    data.settings.nomEntreprise
  );
}

export function exportFullWorkbookExcel(data: AppData, role: UserRole): number {
  const currency = data.settings.devise || 'DH';
  const wb = XLSX.utils.book_new();
  let count = 0;

  for (const meta of EXPORT_ENTITIES) {
    if (!canAccessModule(role, meta.module)) continue;
    const built = buildExportRows(meta.key, data, currency);
    const safeRows = built.objects.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, sanitizeCsvCell(v)])
      )
    );
    const ws = XLSX.utils.json_to_sheet(safeRows.length ? safeRows : [{ Info: 'Aucune donnée' }]);
    XLSX.utils.book_append_sheet(wb, ws, meta.sheetName.slice(0, 31));
    count++;
  }

  XLSX.writeFile(wb, `expert_digital_export_complet_${todayIso()}.xlsx`);
  return count;
}

export function exportFullDossierPdf(data: AppData, role: UserRole): number {
  const currency = data.settings.devise || 'DH';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();

  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, width, 74, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(data.settings.nomEntreprise, 40, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`Dossier d’export consolidé  ·  Périmètre : ${role}`, 40, 54);
  doc.text(`Généré le ${formatDateFr(todayIso())}`, width - 40, 38, { align: 'right' });

  const allowed = EXPORT_ENTITIES.filter((m) => canAccessModule(role, m.module));
  let y = 104;

  // Summary table
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Synthèse des modules exportés', 40, y);

  autoTable(doc, {
    startY: y + 12,
    head: [['Module', 'Description', 'Nombre d’enregistrements']],
    body: allowed.map((meta) => {
      const built = buildExportRows(meta.key, data, currency);
      return [meta.label, meta.description, String(built.pdfRows.length)];
    }),
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  allowed.forEach((meta) => {
    const built = buildExportRows(meta.key, data, currency);
    if (!built.pdfRows.length) return;
    doc.addPage();
    doc.setFillColor(16, 27, 53);
    doc.rect(0, 0, width, 46, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`${built.title}  (${built.pdfRows.length})`, 40, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(data.settings.nomEntreprise, width - 40, 28, { align: 'right' });

    autoTable(doc, {
      startY: 64,
      head: [built.headers],
      body: built.pdfRows.slice(0, 250).map((r) => r.map((v) => String(v))),
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 8, cellPadding: 5 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 40, right: 40 },
    });
  });

  doc.save(`expert_digital_dossier_complet_${todayIso()}.pdf`);
  return allowed.length;
}

export function downloadImportTemplate(
  entity: ImportableEntityKey,
  format: 'xlsx' | 'csv'
): void {
  const schema = IMPORT_SCHEMAS[entity];
  const exampleObj: Record<string, string> = {};
  for (const field of schema.fields) {
    exampleObj[field.label] = field.example;
  }

  if (format === 'xlsx') {
    const ws = XLSX.utils.json_to_sheet([exampleObj]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, schema.sheetName.slice(0, 31));
    XLSX.writeFile(wb, `modele_import_${entity}.xlsx`);
  } else {
    const cols = Object.keys(exampleObj);
    const lines = [cols.join(';'), cols.map((c) => exampleObj[c]).join(';')];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerBlobDownload(blob, `modele_import_${entity}.csv`);
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Re-export allowed enums helper constants for AppContext bulk import
export const ALLOWED_CLIENT_STATUSES: ClientStatus[] = ['Prospect', 'Actif', 'En attente', 'Inactif'];
export const ALLOWED_STAFF_STATUSES: StaffStatus[] = ['Actif', 'Inactif'];
export const ALLOWED_GENDERS: Gender[] = ['Homme', 'Femme'];
export const ALLOWED_CONTRACT_TYPES: ContractType[] = ['CDI', 'CDD', 'Freelance', 'Stage'];
export const ALLOWED_PACK_STATUSES: PackStatus[] = ['Actif', 'Brouillon', 'Archivé'];
export const ALLOWED_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Salaires',
  'Logiciels & SaaS',
  'Publicité & Marketing',
  'Loyer & Charges',
  'Freelances & Sous-traitance',
  'Équipement & Matériel',
  'Déplacements & Missions',
  'Impôts & Taxes',
  'Autres',
];
export const ALLOWED_EXPENSE_STATUSES: ExpenseStatus[] = ['Payée', 'En attente', 'Planifiée'];
export const ALLOWED_PAYMENT_METHODS: Payment['methode'][] = [
  'Virement',
  'Chèque',
  'Carte bancaire',
  'Espèces',
];
export const ALLOWED_OTHER_REV_CATEGORIES: OtherRevenueCategory[] = [
  'Audit & Conseil',
  'Formation',
  'Commission partenaire',
  'Maintenance',
  'Licence & Outils',
  'Autres',
];
export const ALLOWED_EVENT_TYPES: EventType[] = ['Rendez-vous', 'Réunion', 'Échéance'];
export const ALLOWED_EVENT_STATUSES: EventStatus[] = ['Planifié', 'Confirmé', 'Terminé', 'Annulé'];
