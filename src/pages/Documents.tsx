import React, { useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  FolderClosed,
  Upload,
  Search,
  FileText,
  FileSignature,
  Receipt,
  File,
  Image as ImageIcon,
  Download,
  Eye,
  Pencil,
  Trash2,
  LayoutGrid,
  List,
  ArrowLeft,
  ExternalLink,
  FileSpreadsheet,
  HardDrive,
  Paperclip,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { ClientDocument, DocumentCategory } from '../types';
import { StatusLabel } from '../components/ui/StatusLabel';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatCurrency, formatDateFr, todayIso } from '../utils/format';
import { computeQuoteTotals, exportQuoteToPdf } from '../utils/quotePdf';
import { exportInvoiceToPdf } from '../utils/invoicePdf';
import { exportContractToPdf } from '../utils/contractPdf';
import { exportToExcel } from '../utils/exports';

const CATEGORIES: ('Tous' | DocumentCategory)[] = [
  'Tous',
  'Contrats',
  'Devis',
  'Factures',
  'Fichiers clients',
  'Autres',
];

const UPLOAD_CATEGORIES: DocumentCategory[] = [
  'Fichiers clients',
  'Contrats',
  'Devis',
  'Factures',
  'Autres',
];

const MAX_FILE_SIZE_BYTES = 2.5 * 1024 * 1024; // 2.5 MB limit for browser storage

type UnifiedEntry =
  | {
      kind: 'uploaded';
      key: string;
      id: string;
      titre: string;
      subtitle: string;
      categorie: DocumentCategory;
      clientId?: string;
      date: string;
      statut?: string;
      sizeBytes: number;
      tags: string[];
      typeMime: string;
      doc: ClientDocument;
    }
  | {
      kind: 'contract';
      key: string;
      id: string;
      titre: string;
      subtitle: string;
      categorie: 'Contrats';
      clientId: string;
      date: string;
      statut: string;
      amount: number;
      contractId: string;
    }
  | {
      kind: 'quote';
      key: string;
      id: string;
      titre: string;
      subtitle: string;
      categorie: 'Devis';
      clientId: string;
      date: string;
      statut: string;
      amount: number;
      quoteId: string;
    }
  | {
      kind: 'invoice';
      key: string;
      id: string;
      titre: string;
      subtitle: string;
      categorie: 'Factures';
      clientId: string;
      date: string;
      statut: string;
      amount: number;
      invoiceId: string;
    };

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}

function decodeTextDataUrl(dataUrl: string): string {
  try {
    if (dataUrl.startsWith('data:text/plain;charset=utf-8,')) {
      return decodeURIComponent(dataUrl.split(',')[1] || '');
    }
    if (dataUrl.includes(';base64,')) {
      return atob(dataUrl.split(';base64,')[1] || '');
    }
    return '';
  } catch {
    return '';
  }
}

export const Documents: React.FC = () => {
  const { data, addDocument, updateDocument, deleteDocument, notify } = useApp();
  const navigate = useNavigate();
  const currency = data.settings.devise || 'DH';

  const [browseMode, setBrowseMode] = useState<'categories' | 'clients'>('categories');
  const [selectedClientFolderId, setSelectedClientFolderId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'Tous' | DocumentCategory>('Tous');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Upload / edit modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ClientDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<ClientDocument | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<ClientDocument | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<{
    titre: string;
    nomFichier: string;
    categorie: DocumentCategory;
    clientId: string;
    tagsText: string;
    notes: string;
    typeMime: string;
    tailleOctets: number;
    dataUrl: string;
  }>({
    titre: '',
    nomFichier: '',
    categorie: 'Fichiers clients',
    clientId: '',
    tagsText: '',
    notes: '',
    typeMime: '',
    tailleOctets: 0,
    dataUrl: '',
  });

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c])),
    [data.clients]
  );
  const packMap = useMemo(
    () => Object.fromEntries(data.packs.map((p) => [p.id, p])),
    [data.packs]
  );
  const staffMap = useMemo(
    () => Object.fromEntries(data.staff.map((s) => [s.id, s])),
    [data.staff]
  );

  // Build unified index combining real DB contracts, quotes, invoices, and uploaded files
  const allEntries = useMemo<UnifiedEntry[]>(() => {
    const uploaded: UnifiedEntry[] = data.documents.map((doc) => ({
      kind: 'uploaded',
      key: `up-${doc.id}`,
      id: doc.id,
      titre: doc.titre,
      subtitle: doc.nomFichier,
      categorie: doc.categorie,
      clientId: doc.clientId,
      date: doc.dateAjout,
      sizeBytes: doc.tailleOctets,
      tags: doc.tags,
      typeMime: doc.typeMime,
      doc,
    }));

    const contracts: UnifiedEntry[] = data.contracts.map((c) => ({
      kind: 'contract',
      key: `ct-${c.id}`,
      id: c.id,
      titre: `Contrat ${c.id}`,
      subtitle: packMap[c.packId]?.nom || 'Prestation digitale',
      categorie: 'Contrats',
      clientId: c.clientId,
      date: c.dateSouscription,
      statut: c.statut,
      amount: c.montantContrat,
      contractId: c.id,
    }));

    const quotes: UnifiedEntry[] = data.quotes.map((q) => ({
      kind: 'quote',
      key: `qt-${q.id}`,
      id: q.id,
      titre: q.objet,
      subtitle: q.id,
      categorie: 'Devis',
      clientId: q.clientId,
      date: q.dateEmission,
      statut: q.statut,
      amount: computeQuoteTotals(q).totalTTC,
      quoteId: q.id,
    }));

    const invoices: UnifiedEntry[] = data.invoices.map((inv) => ({
      kind: 'invoice',
      key: `inv-${inv.id}`,
      id: inv.id,
      titre: inv.objet,
      subtitle: inv.id,
      categorie: 'Factures',
      clientId: inv.clientId,
      date: inv.dateEmission,
      statut: inv.statut,
      amount: computeQuoteTotals(inv).totalTTC,
      invoiceId: inv.id,
    }));

    return [...uploaded, ...invoices, ...quotes, ...contracts].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }, [data.documents, data.contracts, data.quotes, data.invoices, packMap]);

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Tous: allEntries.length };
    for (const c of UPLOAD_CATEGORIES) counts[c] = 0;
    for (const e of allEntries) {
      counts[e.categorie] = (counts[e.categorie] || 0) + 1;
    }
    return counts;
  }, [allEntries]);

  // Client folder stats
  const clientFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.clients
      .map((client) => {
        const items = allEntries.filter((e) => e.clientId === client.id);
        return {
          client,
          total: items.length,
          contracts: items.filter((i) => i.categorie === 'Contrats').length,
          quotes: items.filter((i) => i.categorie === 'Devis').length,
          invoices: items.filter((i) => i.categorie === 'Factures').length,
          files: items.filter((i) => i.kind === 'uploaded').length,
          lastDate: items[0]?.date || client.dateInscription,
        };
      })
      .filter((f) => {
        if (!q || selectedClientFolderId) return true;
        return (
          f.client.entreprise.toLowerCase().includes(q) ||
          f.client.ville.toLowerCase().includes(q) ||
          f.client.id.toLowerCase().includes(q)
        );
      });
  }, [data.clients, allEntries, search, selectedClientFolderId]);

  // Filtered entries for list/grid display
  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (browseMode === 'clients' && selectedClientFolderId && entry.clientId !== selectedClientFolderId) {
        return false;
      }
      if (categoryFilter !== 'Tous' && entry.categorie !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const clientName = entry.clientId ? clientMap[entry.clientId]?.entreprise || '' : '';
      const tagsMatch = entry.kind === 'uploaded' && entry.tags.some((t) => t.toLowerCase().includes(q));
      return (
        entry.titre.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.categorie.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q) ||
        tagsMatch
      );
    });
  }, [allEntries, browseMode, selectedClientFolderId, categoryFilter, search, clientMap]);

  const totalUploadedBytes = useMemo(
    () => data.documents.reduce((acc, d) => acc + (d.tailleOctets || 0), 0),
    [data.documents]
  );

  // Read file via FileReader and prefill upload modal
  const processSelectedFile = (file: File) => {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      notify('Fichier trop volumineux (maximum 2,5 Mo par fichier)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        notify('Impossible de lire ce fichier', 'error');
        return;
      }
      setEditingDoc(null);
      setForm({
        titre: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
        nomFichier: file.name,
        categorie: categoryFilter !== 'Tous' ? categoryFilter : 'Fichiers clients',
        clientId: selectedClientFolderId || '',
        tagsText: '',
        notes: '',
        typeMime: file.type || 'application/octet-stream',
        tailleOctets: file.size,
        dataUrl: result,
      });
      setUploadModalOpen(true);
    };
    reader.onerror = () => notify('Erreur lors de la lecture du fichier', 'error');
    reader.readAsDataURL(file);
  };

  const openUploadModal = () => {
    setEditingDoc(null);
    setForm({
      titre: '',
      nomFichier: '',
      categorie: categoryFilter !== 'Tous' ? categoryFilter : 'Fichiers clients',
      clientId: selectedClientFolderId || '',
      tagsText: '',
      notes: '',
      typeMime: '',
      tailleOctets: 0,
      dataUrl: '',
    });
    setUploadModalOpen(true);
  };

  const openEditModal = (doc: ClientDocument) => {
    setEditingDoc(doc);
    setForm({
      titre: doc.titre,
      nomFichier: doc.nomFichier,
      categorie: doc.categorie,
      clientId: doc.clientId || '',
      tagsText: doc.tags.join(', '),
      notes: doc.notes,
      typeMime: doc.typeMime,
      tailleOctets: doc.tailleOctets,
      dataUrl: doc.dataUrl,
    });
    setUploadModalOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titre.trim()) {
      notify('Veuillez saisir un titre pour le document', 'error');
      return;
    }
    const tags = form.tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (editingDoc) {
      updateDocument(editingDoc.id, {
        titre: form.titre.trim(),
        categorie: form.categorie,
        clientId: form.clientId || undefined,
        tags,
        notes: form.notes.trim(),
      });
      setUploadModalOpen(false);
    } else {
      if (!form.dataUrl) {
        notify('Veuillez sélectionner un fichier à importer', 'error');
        return;
      }
      const ok = addDocument({
        titre: form.titre.trim(),
        nomFichier: form.nomFichier,
        categorie: form.categorie,
        clientId: form.clientId || undefined,
        typeMime: form.typeMime,
        tailleOctets: form.tailleOctets,
        dateAjout: todayIso(),
        tags,
        notes: form.notes.trim(),
        dataUrl: form.dataUrl,
      });
      if (ok) setUploadModalOpen(false);
    }
  };

  const handleDownloadUploaded = (doc: ClientDocument) => {
    const a = document.createElement('a');
    a.href = doc.dataUrl;
    a.download = doc.nomFichier || `${doc.titre}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    notify(`Téléchargement de « ${doc.nomFichier} »`);
  };

  const handleDownloadEntry = (entry: UnifiedEntry) => {
    if (entry.kind === 'uploaded') {
      handleDownloadUploaded(entry.doc);
    } else if (entry.kind === 'contract') {
      const ct = data.contracts.find((c) => c.id === entry.contractId);
      if (!ct) return;
      exportContractToPdf(
        ct,
        clientMap[ct.clientId],
        packMap[ct.packId],
        staffMap[ct.responsableId],
        data.settings
      );
      notify(`Contrat ${ct.id} exporté en PDF`);
    } else if (entry.kind === 'quote') {
      const qt = data.quotes.find((q) => q.id === entry.quoteId);
      if (!qt) return;
      exportQuoteToPdf(
        qt,
        clientMap[qt.clientId],
        data.settings,
        qt.responsableId ? staffMap[qt.responsableId] : undefined
      );
      notify(`Devis ${qt.id} exporté en PDF`);
    } else if (entry.kind === 'invoice') {
      const inv = data.invoices.find((f) => f.id === entry.invoiceId);
      if (!inv) return;
      exportInvoiceToPdf(inv, clientMap[inv.clientId], data.settings);
      notify(`Facture ${inv.id} exportée en PDF`);
    }
  };

  const handleExportIndexExcel = () => {
    exportToExcel(
      'Index_Documents_ExpertDigital',
      'Documents',
      filteredEntries.map((e) => ({
        Référence: e.id,
        Titre: e.titre,
        Catégorie: e.categorie,
        Origine: e.kind === 'uploaded' ? 'Fichier importé' : 'Document généré',
        Client: e.clientId ? clientMap[e.clientId]?.entreprise || e.clientId : 'Interne',
        Date: formatDateFr(e.date),
        Statut: e.statut || 'Archivé',
        Détail:
          e.kind === 'uploaded'
            ? formatFileSize(e.sizeBytes)
            : formatCurrency(e.amount, currency),
      }))
    );
    notify('Index Excel des documents téléchargé');
  };

  const getEntryIcon = (entry: UnifiedEntry) => {
    if (entry.kind === 'contract') {
      return {
        icon: FileSignature,
        bg: 'bg-blue-50 dark:bg-blue-950/50',
        color: 'text-[#2563EB] dark:text-blue-400',
      };
    }
    if (entry.kind === 'quote') {
      return {
        icon: FileText,
        bg: 'bg-amber-50 dark:bg-amber-950/50',
        color: 'text-[#D97706] dark:text-amber-400',
      };
    }
    if (entry.kind === 'invoice') {
      return {
        icon: Receipt,
        bg: 'bg-emerald-50 dark:bg-emerald-950/50',
        color: 'text-[#16A34A] dark:text-emerald-400',
      };
    }
    if (entry.typeMime.startsWith('image/')) {
      return {
        icon: ImageIcon,
        bg: 'bg-indigo-50 dark:bg-indigo-950/50',
        color: 'text-indigo-600 dark:text-indigo-400',
      };
    }
    return {
      icon: File,
      bg: 'bg-slate-100 dark:bg-slate-800',
      color: 'text-slate-600 dark:text-slate-300',
    };
  };

  const selectedFolderClient = selectedClientFolderId ? clientMap[selectedClientFolderId] : null;
  const showClientFoldersGrid = browseMode === 'clients' && !selectedClientFolderId;

  return (
    <div
      className="space-y-6"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) processSelectedFile(file);
      }}
    >
      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) processSelectedFile(file);
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Espace Documents & Fichiers
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Centralisez vos contrats, devis, factures et fichiers clients dans des dossiers organisés.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportIndexExcel}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Index Excel
          </button>
          <button
            type="button"
            onClick={openUploadModal}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Importer un fichier
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total documents classés
            </span>
            <span className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
              <FolderOpen className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {allEntries.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sur {data.clients.length} dossiers clients
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Contrats, Devis & Factures
            </span>
            <span className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Receipt className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {data.contracts.length + data.quotes.length + data.invoices.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data.contracts.length} contrats · {data.quotes.length} devis · {data.invoices.length} factures
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Fichiers importés
            </span>
            <span className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-[#D97706] dark:text-amber-400 flex items-center justify-center shrink-0">
              <Paperclip className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {data.documents.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Briefs, chartes, annexes & PDF
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Volume des fichiers
            </span>
            <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#101B35] dark:text-slate-200 flex items-center justify-center shrink-0">
              <HardDrive className="w-4.5 h-4.5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-display font-bold text-[#101B35] dark:text-white tabular-nums">
            {formatFileSize(totalUploadedBytes)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Max 2,5 Mo par fichier importé
          </div>
        </div>
      </div>

      {/* Drop zone banner */}
      {isDragging && (
        <div className="rounded-xl border-2 border-dashed border-[#2563EB] bg-blue-50/80 dark:bg-blue-950/40 p-8 text-center">
          <Upload className="w-8 h-8 text-[#2563EB] mx-auto mb-2" />
          <div className="font-display font-semibold text-[#101B35] dark:text-white">
            Déposez votre fichier ici pour l’archiver
          </div>
        </div>
      )}

      {/* Main container */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Top bar: browse mode + category tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBrowseMode('categories');
                setSelectedClientFolderId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                browseMode === 'categories'
                  ? 'bg-[#101B35] text-white dark:bg-[#2563EB]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Par catégorie
            </button>
            <button
              type="button"
              onClick={() => {
                setBrowseMode('clients');
                setCategoryFilter('Tous');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                browseMode === 'clients'
                  ? 'bg-[#101B35] text-white dark:bg-[#2563EB]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Dossiers clients
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 lg:justify-end">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  showClientFoldersGrid
                    ? 'Rechercher un dossier client...'
                    : 'Rechercher un fichier, contrat, devis, tag...'
                }
                className="w-full h-9 pl-9 pr-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            {!showClientFoldersGrid && (
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="Vue liste"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Vue grille"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-500 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Client folder breadcrumb */}
        {browseMode === 'clients' && selectedFolderClient && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#F5F7FB]/80 dark:bg-[#0B1224]/60 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5 text-sm">
              <button
                type="button"
                onClick={() => setSelectedClientFolderId(null)}
                className="inline-flex items-center gap-1.5 text-[#2563EB] font-medium hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Tous les dossiers
              </button>
              <span className="text-slate-400">/</span>
              <span className="font-display font-bold text-[#101B35] dark:text-white">
                {selectedFolderClient.entreprise}
              </span>
            </div>
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Ajouter dans ce dossier
            </button>
          </div>
        )}

        {/* Category filter tabs (shown when viewing documents) */}
        {!showClientFoldersGrid && (
          <div className="flex items-center gap-1 px-5 border-b border-slate-100 dark:border-slate-800/80 overflow-x-auto">
            {CATEGORIES.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#2563EB] text-[#2563EB] dark:text-blue-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
                  }`}
                >
                  <span>{cat}</span>
                  {!selectedClientFolderId && (
                    <span className="font-mono text-xs opacity-70 tabular-nums">
                      ({categoryCounts[cat] || 0})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* VIEW A: CLIENT FOLDERS GRID */}
        {showClientFoldersGrid && (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {clientFolders.length === 0 ? (
              <div className="col-span-full py-12 text-center text-sm text-slate-500">
                Aucun dossier client trouvé.
              </div>
            ) : (
              clientFolders.map((folder) => (
                <button
                  key={folder.client.id}
                  type="button"
                  onClick={() => {
                    setSelectedClientFolderId(folder.client.id);
                    setCategoryFilter('Tous');
                  }}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/50 dark:bg-[#0B1224]/40 hover:border-[#2563EB] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 p-4 transition-all cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                      <FolderClosed className="w-5 h-5 group-hover:hidden" />
                      <FolderOpen className="w-5 h-5 hidden group-hover:block" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {folder.total} doc(s)
                    </span>
                  </div>
                  <div className="mt-3 font-display font-bold text-sm text-[#101B35] dark:text-white truncate">
                    {folder.client.entreprise}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {folder.client.ville} · Maj {formatDateFr(folder.lastDate)}
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    <span>{folder.contracts} contr.</span>
                    <span>{folder.quotes} devis</span>
                    <span>{folder.invoices} fact.</span>
                    <span>{folder.files} fich.</span>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {/* VIEW B: LIST VIEW */}
        {!showClientFoldersGrid && viewMode === 'list' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/70 dark:bg-[#0B1224]/50 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Document</th>
                  <th className="py-3 px-4">Catégorie</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Taille / Montant</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      Aucun document dans cette sélection. Glissez un fichier ou cliquez sur « Importer un fichier ».
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry) => {
                    const iconMeta = getEntryIcon(entry);
                    const Icon = iconMeta.icon;
                    const clientName = entry.clientId
                      ? clientMap[entry.clientId]?.entreprise || entry.clientId
                      : 'Interne';
                    return (
                      <tr
                        key={entry.key}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconMeta.bg} ${iconMeta.color}`}
                            >
                              <Icon className="w-4.5 h-4.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-[#101B35] dark:text-white truncate max-w-[260px]">
                                {entry.titre}
                              </div>
                              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                                {entry.subtitle}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {entry.categorie}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {clientName}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateFr(entry.date)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {entry.kind === 'uploaded'
                            ? formatFileSize(entry.sizeBytes)
                            : formatCurrency(entry.amount, currency)}
                        </td>
                        <td className="py-3 px-4">
                          {entry.statut ? (
                            <StatusLabel status={entry.statut} />
                          ) : (
                            <StatusLabel status="Archivé" />
                          )}
                        </td>
                        <td className="py-3 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {entry.kind === 'uploaded' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(entry.doc)}
                                  title="Aperçu"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadUploaded(entry.doc)}
                                  title="Télécharger"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(entry.doc)}
                                  title="Modifier les informations"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingDoc(entry.doc)}
                                  title="Supprimer"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadEntry(entry)}
                                  title="Exporter PDF"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB] hover:text-white dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-[#2563EB] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(
                                      entry.kind === 'contract'
                                        ? '/contrats'
                                        : entry.kind === 'quote'
                                        ? '/devis'
                                        : '/facturation'
                                    )
                                  }
                                  title="Ouvrir le module"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#101B35] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW C: GRID VIEW */}
        {!showClientFoldersGrid && viewMode === 'grid' && (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredEntries.length === 0 ? (
              <div className="col-span-full py-12 text-center text-sm text-slate-500">
                Aucun document trouvé.
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const iconMeta = getEntryIcon(entry);
                const Icon = iconMeta.icon;
                const clientName = entry.clientId
                  ? clientMap[entry.clientId]?.entreprise || entry.clientId
                  : 'Interne';
                return (
                  <div
                    key={entry.key}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FB]/40 dark:bg-[#0B1224]/40 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconMeta.bg} ${iconMeta.color}`}
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {entry.categorie}
                        </span>
                      </div>
                      <div className="mt-3 font-display font-bold text-sm text-[#101B35] dark:text-white line-clamp-2">
                        {entry.titre}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {clientName} · {formatDateFr(entry.date)}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {entry.kind === 'uploaded'
                          ? formatFileSize(entry.sizeBytes)
                          : formatCurrency(entry.amount, currency)}
                      </span>
                      <div className="flex items-center gap-1">
                        {entry.kind === 'uploaded' && (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(entry.doc)}
                            title="Aperçu"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadEntry(entry)}
                          title="Télécharger"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {entry.kind === 'uploaded' && (
                          <button
                            type="button"
                            onClick={() => setDeletingDoc(entry.doc)}
                            title="Supprimer"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Upload / Edit Document Modal */}
      <Modal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title={editingDoc ? 'Modifier le document' : 'Importer un fichier'}
        subtitle={
          editingDoc
            ? 'Mettez à jour le classement, le client associé ou les tags.'
            : 'Ajoutez un fichier client, contrat signé, devis externe ou pièce justificative (max 2,5 Mo).'
        }
        size="md"
      >
        <form onSubmit={handleSubmitForm} className="space-y-4">
          {!editingDoc && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Fichier à importer *
              </label>
              {form.nomFichier ? (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#101B35] dark:text-white truncate">
                      {form.nomFichier}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatFileSize(form.tailleOctets)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, nomFichier: '', dataUrl: '', tailleOctets: 0, typeMime: '' }))
                    }
                    className="p-1 text-slate-400 hover:text-[#DC2626] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#2563EB] bg-[#F5F7FB] dark:bg-[#0B1224] text-center transition-colors cursor-pointer"
                >
                  <Upload className="w-6 h-6 text-[#2563EB] mx-auto mb-1.5" />
                  <div className="text-sm font-medium text-[#101B35] dark:text-white">
                    Choisir un fichier sur votre ordinateur
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    PDF, images, TXT, CSV, Word, Excel, PowerPoint (max 2,5 Mo)
                  </div>
                </button>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Titre du document *
            </label>
            <input
              type="text"
              required
              value={form.titre}
              onChange={(e) => setForm((f) => ({ ...f, titre: e.target.value }))}
              placeholder="Ex: Contrat signé 2026, Charte graphique client..."
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Dossier / Catégorie
              </label>
              <select
                value={form.categorie}
                onChange={(e) =>
                  setForm((f) => ({ ...f, categorie: e.target.value as DocumentCategory }))
                }
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                {UPLOAD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Client associé (optionnel)
              </label>
              <select
                value={form.clientId}
                onChange={(e) => setForm((f) => ({ ...f, clientId: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
              >
                <option value="">Document interne / non lié</option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.entreprise}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Tags (séparés par des virgules)
            </label>
            <input
              type="text"
              value={form.tagsText}
              onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
              placeholder="Ex: Signé, 2026, Brief, Urgent"
              className="w-full h-10 px-3 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Notes
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Description rapide du contenu du fichier..."
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-700 text-[#101B35] dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              {editingDoc ? 'Mettre à jour' : 'Archiver le fichier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.titre || 'Aperçu du document'}
        subtitle={
          previewDoc
            ? `${previewDoc.nomFichier} · ${formatFileSize(previewDoc.tailleOctets)} · Ajouté le ${formatDateFr(previewDoc.dateAjout)}`
            : undefined
        }
        size="xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {previewDoc.notes && (
              <p className="text-sm text-slate-600 dark:text-slate-300 bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                {previewDoc.notes}
              </p>
            )}

            {previewDoc.typeMime.startsWith('image/') ? (
              <div className="flex items-center justify-center rounded-xl bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 p-4">
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.titre}
                  className="max-h-[460px] rounded-lg object-contain"
                />
              </div>
            ) : previewDoc.typeMime === 'application/pdf' ? (
              <iframe
                src={previewDoc.dataUrl}
                title={previewDoc.titre}
                className="w-full h-[460px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
              />
            ) : previewDoc.typeMime.startsWith('text/') ? (
              <pre className="whitespace-pre-wrap text-xs sm:text-sm font-mono p-4 rounded-xl bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800 text-[#101B35] dark:text-slate-200 max-h-[400px] overflow-y-auto">
                {decodeTextDataUrl(previewDoc.dataUrl) || 'Aucun aperçu texte disponible.'}
              </pre>
            ) : (
              <div className="py-10 text-center rounded-xl bg-[#F5F7FB] dark:bg-[#0B1224] border border-slate-200 dark:border-slate-800">
                <File className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                <div className="text-sm font-medium text-[#101B35] dark:text-white">
                  Aperçu non disponible pour ce format ({previewDoc.typeMime})
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Téléchargez le fichier pour l’ouvrir avec votre application habituelle.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleDownloadUploaded(previewDoc)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Télécharger
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        open={!!deletingDoc}
        onClose={() => setDeletingDoc(null)}
        onConfirm={() => deletingDoc && deleteDocument(deletingDoc.id)}
        title="Supprimer ce fichier ?"
        description={
          deletingDoc
            ? `Le fichier « ${deletingDoc.titre} » (${deletingDoc.nomFichier}) sera définitivement supprimé de votre espace de stockage.`
            : ''
        }
        confirmLabel="Supprimer"
      />
    </div>
  );
};
