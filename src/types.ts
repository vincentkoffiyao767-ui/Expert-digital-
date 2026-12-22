export type StaffStatus = 'Actif' | 'Inactif';
export type ClientStatus = 'Prospect' | 'Actif' | 'En attente' | 'Inactif';
export type ContractStatus = 'En attente' | 'Actif' | 'Suspendu' | 'Terminé' | 'Résilié';
export type PaymentFrequency = 'Mensuel' | 'Trimestriel' | 'Semestriel' | 'Annuel' | 'Forfait unique';
export type PackStatus = 'Actif' | 'Brouillon' | 'Archivé';
export type Gender = 'Homme' | 'Femme';
export type ContractType = 'CDI' | 'CDD' | 'Freelance' | 'Stage';

export type PeriodPreset =
  | 'today'
  | 'week'
  | 'month'
  | 'quarter'
  | 'year'
  | 'custom';

export interface StaffMember {
  id: string;
  photo: string;
  nom: string;
  prenom: string;
  sexe: Gender;
  dateNaissance: string;
  telephone: string;
  email: string;
  adresse: string;
  ville: string;
  poste: string;
  departement: string;
  dateEmbauche: string;
  typeContrat: ContractType;
  salaireMensuel: number;
  statut: StaffStatus;
}

export interface Client {
  id: string;
  entreprise: string;
  nomResponsable: string;
  prenomResponsable: string;
  telephone: string;
  email: string;
  adresse: string;
  ville: string;
  pays: string;
  secteur: string;
  dateInscription: string;
  packId: string;
  montantContrat: number;
  dateDebut: string;
  dateFin: string;
  statut: ClientStatus;
  notes: string;
}

export interface Pack {
  id: string;
  nom: string;
  slug: 'social' | 'web' | 'seo' | 'sea' | 'custom';
  description: string;
  prestations: string[];
  prixMensuel: number;
  statut: PackStatus;
  couleur: string;
}

export interface Contract {
  id: string;
  clientId: string;
  packId: string;
  dateSouscription: string;
  dateDebut: string;
  dateFin: string;
  montantContrat: number;
  frequencePaiement: PaymentFrequency;
  statut: ContractStatus;
  responsableId: string;
}

export interface Payment {
  id: string;
  contractId: string;
  invoiceId?: string;
  clientId: string;
  montant: number;
  dateEcheance: string;
  datePaiement: string | null;
  statut: 'Encaissé' | 'En attente' | 'En retard';
  methode: 'Virement' | 'Chèque' | 'Carte bancaire' | 'Espèces';
  reference: string;
  notes?: string;
}

export interface CompanySettings {
  nomEntreprise: string;
  slogan: string;
  logo: string;
  adresse: string;
  ville: string;
  telephone: string;
  email: string;
  siteWeb: string;
  ice: string;
  devise: string;
  tvaPourcent: number;
  adminNom: string;
  adminEmail: string;
  adminRole: string;
  adminPhoto: string;
}

export type NotificationCategory =
  | 'client'
  | 'echeance'
  | 'tache'
  | 'facture'
  | 'systeme';

export interface AgencyNotification {
  id: string;
  titre: string;
  message: string;
  date: string;
  type: 'info' | 'success' | 'warning';
  lu: boolean;
  categorie?: NotificationCategory;
  lien?: string;
  sourceKey?: string;
}

export interface NotificationPreferences {
  nouveauxClients: boolean;
  echeances: boolean;
  taches: boolean;
  facturesImpayees: boolean;
  delaiAlerteJours: number;
}

export type EventType = 'Rendez-vous' | 'Réunion' | 'Échéance';
export type EventStatus = 'Planifié' | 'Confirmé' | 'Terminé' | 'Annulé';

export interface CalendarEvent {
  id: string;
  titre: string;
  type: EventType;
  date: string;
  heureDebut: string;
  heureFin: string;
  clientId?: string;
  responsableId?: string;
  lieu: string;
  description: string;
  statut: EventStatus;
}

export type QuoteStatus = 'Brouillon' | 'Envoyé' | 'Accepté' | 'Refusé' | 'Expiré';

export interface QuoteItem {
  id: string;
  designation: string;
  description: string;
  quantite: number;
  prixUnitaire: number;
  remisePourcent: number;
}

export interface Quote {
  id: string;
  clientId: string;
  objet: string;
  dateEmission: string;
  dateValidite: string;
  items: QuoteItem[];
  remiseGlobalePourcent: number;
  tvaPourcent: number;
  statut: QuoteStatus;
  conditionsPaiement: string;
  notes: string;
  responsableId?: string;
  convertedContractId?: string;
}

export type InvoiceStatus = 'Brouillon' | 'Émise' | 'Payée' | 'Partielle' | 'En retard' | 'Annulée';

export interface Invoice {
  id: string;
  clientId: string;
  contractId?: string;
  quoteId?: string;
  objet: string;
  dateEmission: string;
  dateEcheance: string;
  items: QuoteItem[];
  remiseGlobalePourcent: number;
  tvaPourcent: number;
  montantPaye: number;
  datePaiement: string | null;
  methodePaiement: Payment['methode'];
  statut: InvoiceStatus;
  conditionsPaiement: string;
  notes: string;
}

export type ExpenseCategory =
  | 'Salaires'
  | 'Logiciels & SaaS'
  | 'Publicité & Marketing'
  | 'Loyer & Charges'
  | 'Freelances & Sous-traitance'
  | 'Équipement & Matériel'
  | 'Déplacements & Missions'
  | 'Impôts & Taxes'
  | 'Autres';

export type ExpenseStatus = 'Payée' | 'En attente' | 'Planifiée';

export interface Expense {
  id: string;
  libelle: string;
  categorie: ExpenseCategory;
  fournisseur: string;
  montant: number;
  date: string;
  methode: Payment['methode'];
  statut: ExpenseStatus;
  reference: string;
  recurrente: boolean;
  notes: string;
}

export type OtherRevenueCategory =
  | 'Audit & Conseil'
  | 'Formation'
  | 'Commission partenaire'
  | 'Maintenance'
  | 'Licence & Outils'
  | 'Autres';

export interface OtherRevenue {
  id: string;
  libelle: string;
  categorie: OtherRevenueCategory;
  source: string;
  montant: number;
  date: string;
  methode: Payment['methode'];
  statut: 'Encaissé' | 'En attente';
  reference: string;
  notes: string;
}

export type DocumentCategory =
  | 'Contrats'
  | 'Devis'
  | 'Factures'
  | 'Fichiers clients'
  | 'Autres';

export interface ClientDocument {
  id: string;
  titre: string;
  nomFichier: string;
  categorie: DocumentCategory;
  clientId?: string;
  typeMime: string;
  tailleOctets: number;
  dateAjout: string;
  tags: string[];
  notes: string;
  dataUrl: string;
}

export type UserRole = 'Administrateur' | 'Manager' | 'Employé';
export type UserStatus = 'Actif' | 'Inactif';

export type AppModule =
  | 'dashboard'
  | 'staff'
  | 'clients'
  | 'packs'
  | 'quotes'
  | 'invoices'
  | 'payments'
  | 'finances'
  | 'contracts'
  | 'projects'
  | 'tasks'
  | 'documents'
  | 'calendar'
  | 'reports'
  | 'assistant'
  | 'studio'
  | 'data'
  | 'notifications'
  | 'activity'
  | 'security'
  | 'users'
  | 'settings';

export interface AppUser {
  id: string;
  staffId?: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  photo: string;
  role: UserRole;
  statut: UserStatus;
  dateCreation: string;
  dernierAcces: string;
}

export type ActivityActionType =
  | 'create'
  | 'update'
  | 'delete'
  | 'status'
  | 'payment'
  | 'import'
  | 'export'
  | 'session'
  | 'settings';

export interface ActivityLogEntry {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  module: string;
  action: string;
  actionType?: ActivityActionType;
  entityId?: string;
  details?: string;
  date: string;
}

export type MarketingAssetType = 'post' | 'seo' | 'campaign';
export type MarketingAssetStatus = 'Brouillon' | 'Approuvé' | 'Planifié' | 'Publié';

export interface SocialPostPayload {
  plateforme: string;
  accroche: string;
  texte: string;
  appelAction: string;
  hashtags: string[];
  ideeVisuelle: string;
  meilleurHoraire: string;
  variantes: { angle: string; texte: string }[];
}

export interface SeoContentPayload {
  titreSeo: string;
  metaDescription: string;
  slug: string;
  motClePrincipal: string;
  motsClesSecondaires: string[];
  introduction: string;
  sections: { sousTitre: string; contenu: string }[];
  faq: { question: string; reponse: string }[];
  conclusionCta: string;
  scoreLisibiliteConseils: string[];
}

export interface AdCampaignPayload {
  plateforme: string;
  objectif: string;
  nomCampagne: string;
  budgetRecommande: string;
  dureeConseillee: string;
  audiencesCibles: { nom: string; description: string; interets: string[] }[];
  annonces: { angle: string; titre: string; description: string; cta: string }[];
  structureBudget: { etape: string; pourcentage: string; focus: string }[];
  kpisCibles: { indicateur: string; objectif: string }[];
}

export interface MarketingAsset {
  id: string;
  type: MarketingAssetType;
  titre: string;
  clientId?: string;
  packId?: string;
  plateforme: string;
  objectif: string;
  ton: string;
  statut: MarketingAssetStatus;
  createdAt: string;
  createdBy: string;
  scheduledDate?: string;
  scheduledEventId?: string;
  payload: SocialPostPayload | SeoContentPayload | AdCampaignPayload;
}

export type ProjectStatus = 'Planifié' | 'En cours' | 'En pause' | 'Terminé' | 'Annulé';
export type ProjectPriority = 'Haute' | 'Moyenne' | 'Basse';

export interface ProjectMilestone {
  id: string;
  titre: string;
  echeance: string;
  termine: boolean;
}

export interface Project {
  id: string;
  nom: string;
  clientId: string;
  packId?: string;
  responsableId?: string;
  description: string;
  dateDebut: string;
  dateFin: string;
  budget: number;
  budgetConsomme: number;
  avancement: number;
  statut: ProjectStatus;
  priorite: ProjectPriority;
  jalons: ProjectMilestone[];
}

export type TaskStatus = 'À faire' | 'En cours' | 'En revue' | 'Terminée';
export type TaskPriority = 'Urgente' | 'Haute' | 'Moyenne' | 'Basse';

export interface TaskChecklistItem {
  id: string;
  titre: string;
  termine: boolean;
}

export interface Task {
  id: string;
  titre: string;
  description: string;
  statut: TaskStatus;
  priorite: TaskPriority;
  assigneeId?: string;
  clientId?: string;
  projectId?: string;
  dateEcheance: string;
  heuresEstimees?: number;
  sousTaches: TaskChecklistItem[];
  dateCreation: string;
}

export interface AppData {
  staff: StaffMember[];
  clients: Client[];
  packs: Pack[];
  contracts: Contract[];
  projects: Project[];
  tasks: Task[];
  payments: Payment[];
  events: CalendarEvent[];
  quotes: Quote[];
  invoices: Invoice[];
  expenses: Expense[];
  otherRevenues: OtherRevenue[];
  documents: ClientDocument[];
  marketingAssets: MarketingAsset[];
  users: AppUser[];
  activeUserId: string;
  activityLog: ActivityLogEntry[];
  settings: CompanySettings;
  notifications: AgencyNotification[];
  notificationPrefs?: NotificationPreferences;
  dismissedNotificationKeys?: string[];
  securitySettings?: SecuritySettings;
}

export interface SecuritySettings {
  sessionTimeoutMinutes: number;
  lockoutMaxAttempts: number;
  lockoutDurationMinutes: number;
  requireStrongPasswords: boolean;
  autoBackupEnabled: boolean;
  autoBackupIntervalMinutes: number;
  maxBackups: number;
}

export type BackupReason =
  | 'Automatique'
  | 'Manuelle'
  | 'Avant restauration'
  | 'Avant réinitialisation';

export interface BackupSnapshotCounts {
  clients: number;
  staff: number;
  contracts: number;
  projects: number;
  tasks: number;
  quotes: number;
  invoices: number;
  payments: number;
  expenses: number;
  users: number;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  reason: BackupReason;
  createdBy: string;
  sizeBytes: number;
  checksum: string;
  counts: BackupSnapshotCounts;
  payload: string;
}
