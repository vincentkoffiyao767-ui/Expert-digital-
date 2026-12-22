import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  FileUp,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Database,
  Building2,
  Users,
  Package,
  FileSignature,
  FolderKanban,
  CheckSquare,
  FileText,
  Receipt,
  CreditCard,
  Wallet,
  CalendarDays,
  Wand2,
  TrendingUp,
  X,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { canAccessModule, canMutateModule } from '../utils/permissions';
import {
  downloadImportTemplate,
  EXPORT_ENTITIES,
  exportEntityCsv,
  exportEntityExcel,
  exportEntityPdf,
  exportFullDossierPdf,
  exportFullWorkbookExcel,
  ExportableEntityKey,
  IMPORT_SCHEMAS,
  ImportableEntityKey,
  autoMapHeaders,
  parseSpreadsheetFile,
  ParsedSheetData,
  validateImportRows,
} from '../utils/dataExchange';

type PageTab = 'export' | 'import';
type DuplicateMode = 'skip' | 'update' | 'append';

const ENTITY_ICONS: Record<ExportableEntityKey, React.ComponentType<{ className?: string }>> = {
  clients: Building2,
  staff: Users,
  packs: Package,
  contracts: FileSignature,
  projects: FolderKanban,
  tasks: CheckSquare,
  quotes: FileText,
  invoices: Receipt,
  payments: CreditCard,
  expenses: Wallet,
  otherRevenues: TrendingUp,
  events: CalendarDays,
  marketingAssets: Wand2,
};

export const DataExchange: React.FC = () => {
  const { data, currentUser, bulkImportEntity, notify } = useApp();
  const currency = data.settings.devise || 'DH';

  const [activeTab, setActiveTab] = useState<PageTab>('export');

  // Permitted export & import entities
  const exportableEntities = useMemo(
    () => EXPORT_ENTITIES.filter((e) => canAccessModule(currentUser.role, e.module)),
    [currentUser.role]
  );

  const importableEntities = useMemo(
    () =>
      (Object.keys(IMPORT_SCHEMAS) as ImportableEntityKey[])
        .map((k) => IMPORT_SCHEMAS[k])
        .filter((s) => canMutateModule(currentUser.role, s.module)),
    [currentUser.role]
  );

  // Import state
  const [selectedEntity, setSelectedEntity] = useState<ImportableEntityKey>(
    () => importableEntities[0]?.key || 'events'
  );
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<ParsedSheetData | null>(null);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [lastResult, setLastResult] = useState<{
    entityLabel: string;
    added: number;
    updated: number;
    skipped: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Ensure selectedEntity stays allowed when switching role
  const effectiveEntity: ImportableEntityKey | null = useMemo(() => {
    if (importableEntities.some((e) => e.key === selectedEntity)) return selectedEntity;
    return importableEntities[0]?.key || null;
  }, [importableEntities, selectedEntity]);

  const entityCounts: Record<ExportableEntityKey, number> = useMemo(
    () => ({
      clients: data.clients.length,
      staff: data.staff.length,
      packs: data.packs.length,
      contracts: data.contracts.length,
      projects: data.projects.length,
      tasks: data.tasks.length,
      quotes: data.quotes.length,
      invoices: data.invoices.length,
      payments: data.payments.length,
      expenses: data.expenses.length,
      otherRevenues: data.otherRevenues.length,
      events: data.events.length,
      marketingAssets: data.marketingAssets.length,
    }),
    [data]
  );

  const totalPermittedRecords = useMemo(
    () => exportableEntities.reduce((acc, e) => acc + (entityCounts[e.key] || 0), 0),
    [exportableEntities, entityCounts]
  );

  const validatedRows = useMemo(() => {
    if (!parsedData || !effectiveEntity) return [];
    return validateImportRows(effectiveEntity, parsedData.rows, columnMapping, data);
  }, [parsedData, effectiveEntity, columnMapping, data]);

  const validationStats = useMemo(() => {
    const valid = validatedRows.filter((r) => r.status === 'valid').length;
    const duplicates = validatedRows.filter((r) => r.status === 'duplicate').length;
    const errors = validatedRows.filter((r) => r.status === 'error').length;
    const willProcess =
      duplicateMode === 'skip'
        ? valid
        : duplicateMode === 'update'
        ? valid + duplicates
        : valid + duplicates;
    return { valid, duplicates, errors, willProcess };
  }, [validatedRows, duplicateMode]);

  const resetImportState = () => {
    setUploadedFile(null);
    setParsedData(null);
    setColumnMapping({});
    setParseError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectEntity = (key: ImportableEntityKey) => {
    setSelectedEntity(key);
    setLastResult(null);
    if (parsedData) {
      setColumnMapping(autoMapHeaders(key, parsedData.headers));
    }
  };

  const processFile = async (file: File, sheetName?: string) => {
    if (!effectiveEntity) return;
    setParsing(true);
    setParseError(null);
    setLastResult(null);
    try {
      const parsed = await parseSpreadsheetFile(file, sheetName);
      setUploadedFile(file);
      setParsedData(parsed);
      setColumnMapping(autoMapHeaders(effectiveEntity, parsed.headers));
    } catch (err: unknown) {
      setParseError(
        err instanceof Error ? err.message : 'Erreur lors de la lecture du fichier.'
      );
      setParsedData(null);
      setUploadedFile(null);
    } finally {
      setParsing(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleSheetSwitch = (sheetName: string) => {
    if (uploadedFile) {
      processFile(uploadedFile, sheetName);
    }
  };

  const handleRunImport = () => {
    if (!effectiveEntity || !validatedRows.length) return;
    const rowsToProcess = validatedRows
      .filter((r) => r.status !== 'error')
      .map((r) => r.mapped);
    if (!rowsToProcess.length) {
      notify('Aucune ligne valide à importer.', 'error');
      return;
    }
    const res = bulkImportEntity(effectiveEntity, rowsToProcess, duplicateMode);
    setLastResult({
      entityLabel: IMPORT_SCHEMAS[effectiveEntity].label,
      ...res,
    });
    resetImportState();
  };

  const handleExportAllExcel = () => {
    const sheetsCount = exportFullWorkbookExcel(data, currentUser.role);
    notify(`Classeur Excel complet exporté (${sheetsCount} feuilles).`, 'success');
  };

  const handleExportAllPdf = () => {
    const count = exportFullDossierPdf(data, currentUser.role);
    notify(`Dossier PDF complet exporté (${count} modules).`, 'success');
  };

  const activeSchema = effectiveEntity ? IMPORT_SCHEMAS[effectiveEntity] : null;
  const previewFields = activeSchema ? activeSchema.fields.slice(0, 5) : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display font-bold text-2xl tracking-tight text-[#101B35] dark:text-white">
              Import / Export
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 text-[#2563EB] border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60">
              <ShieldCheck className="w-3.5 h-3.5" />
              {currentUser.role}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Importez vos fichiers Excel/CSV et exportez vos données en Excel, CSV ou PDF selon vos droits d’accès.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportAllExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Classeur Excel complet
          </button>
          <button
            type="button"
            onClick={handleExportAllPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 text-white shadow-sm transition-colors cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            Dossier PDF complet
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Enregistrements accessibles',
            value: totalPermittedRecords,
            sub: `${exportableEntities.length} module(s) exportable(s)`,
            icon: Database,
            accent: 'text-[#2563EB] dark:text-blue-400',
            bg: 'bg-blue-50 dark:bg-blue-950/50',
          },
          {
            label: 'Modules importables',
            value: importableEntities.length,
            sub: 'Formats .xlsx, .xls et .csv',
            icon: FileUp,
            accent: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          },
          {
            label: 'Clients & Contrats',
            value: data.clients.length + data.contracts.length,
            sub: `${data.clients.length} client(s) · ${data.contracts.length} contrat(s)`,
            icon: Building2,
            accent: 'text-indigo-600 dark:text-indigo-400',
            bg: 'bg-indigo-50 dark:bg-indigo-950/50',
          },
          {
            label: 'Calendrier & Studio IA',
            value: data.events.length + data.marketingAssets.length,
            sub: `${data.events.length} évènement(s) · ${data.marketingAssets.length} création(s)`,
            icon: CalendarDays,
            accent: 'text-amber-600 dark:text-amber-400',
            bg: 'bg-amber-50 dark:bg-amber-950/50',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="font-display font-bold text-2xl text-[#101B35] dark:text-white mt-1 tabular-nums">
                  {card.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {card.sub}
                </p>
              </div>
              <div className={`p-2.5 rounded-lg shrink-0 ${card.bg}`}>
                <Icon className={`w-4.5 h-4.5 ${card.accent}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/80 w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab('export')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'export'
              ? 'bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
          }`}
        >
          <Download className="w-4 h-4" />
          Exporter les données
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('import')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'import'
              ? 'bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
          }`}
        >
          <Upload className="w-4 h-4" />
          Importer Excel / CSV
        </button>
      </div>

      {activeTab === 'export' ? (
        <div className="space-y-6">
          {/* Consolidated export highlight card */}
          <div className="rounded-xl bg-[#101B35] text-white p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border border-white/10">
            <div>
              <h2 className="font-display font-bold text-base">
                Export consolidé de toute l’agence
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                Téléchargez l’ensemble des {exportableEntities.length} modules accessibles en un seul classeur Excel multi-feuilles ou un dossier PDF exécutif prêt à partager.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleExportAllExcel}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Excel multi-feuilles
              </button>
              <button
                type="button"
                onClick={handleExportAllPdf}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-600 text-white transition-colors cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                Dossier PDF
              </button>
            </div>
          </div>

          {/* Per-module export cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {exportableEntities.map((meta) => {
              const Icon = ENTITY_ICONS[meta.key];
              const count = entityCounts[meta.key];
              return (
                <div
                  key={meta.key}
                  className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-sm text-[#101B35] dark:text-white">
                        {meta.label}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 shrink-0">
                      <Icon className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      {count} ligne{count > 1 ? 's' : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          exportEntityExcel(meta.key, data, currency);
                          notify(`${meta.label} exporté en Excel (.xlsx).`, 'success');
                        }}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-800 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportEntityCsv(meta.key, data, currency);
                          notify(`${meta.label} exporté en CSV.`, 'success');
                        }}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportEntityPdf(meta.key, data, currency);
                          notify(`${meta.label} exporté en PDF.`, 'success');
                        }}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer"
                      >
                        PDF
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Import Tab */
        <div className="space-y-6">
          {lastResult && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="text-sm text-emerald-900 dark:text-emerald-200">
                  <span className="font-semibold">Importation terminée ({lastResult.entityLabel}) :</span>{' '}
                  {lastResult.added} ajouté(s) · {lastResult.updated} mis à jour · {lastResult.skipped} ignoré(s).
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastResult(null)}
                className="p-1 text-emerald-700 dark:text-emerald-300 hover:opacity-80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Step 1: Select module & download templates */}
          <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-sm text-[#101B35] dark:text-white">
                  1. Sélectionner le module de destination
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Téléchargez un modèle prêt à remplir pour garantir une correspondance immédiate des colonnes.
                </p>
              </div>
              {activeSchema && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      downloadImportTemplate(activeSchema.key, 'xlsx');
                      notify(`Modèle Excel « ${activeSchema.label} » téléchargé.`, 'info');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#16A34A]" />
                    Modèle .xlsx
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadImportTemplate(activeSchema.key, 'csv');
                      notify(`Modèle CSV « ${activeSchema.label} » téléchargé.`, 'info');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                    Modèle .csv
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {importableEntities.map((schema) => {
                const Icon = ENTITY_ICONS[schema.key];
                const active = effectiveEntity === schema.key;
                return (
                  <button
                    key={schema.key}
                    type="button"
                    onClick={() => handleSelectEntity(schema.key)}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-800 bg-slate-50/50 dark:bg-slate-900/30'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#101B35] dark:text-white">
                        {schema.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {schema.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Upload Excel/CSV file */}
          {activeSchema && (
            <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-[#101B35] dark:text-white">
                  2. Importer un fichier Excel (.xlsx, .xls) ou CSV (.csv)
                </h2>
                {uploadedFile && (
                  <button
                    type="button"
                    onClick={resetImportState}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Changer de fichier
                  </button>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-slate-300 dark:border-slate-700 hover:border-[#2563EB]/70 bg-slate-50/50 dark:bg-slate-900/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileInput}
                  className="hidden"
                />
                <Upload className="w-8 h-8 text-[#2563EB] mx-auto mb-2" />
                {parsing ? (
                  <p className="text-sm font-medium text-[#101B35] dark:text-white">
                    Analyse du fichier en cours…
                  </p>
                ) : uploadedFile && parsedData ? (
                  <div>
                    <p className="text-sm font-semibold text-[#101B35] dark:text-white">
                      {uploadedFile.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {parsedData.rows.length} ligne(s) détectée(s) · {parsedData.headers.length} colonne(s)
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-medium text-[#101B35] dark:text-white">
                      Glissez-déposez votre fichier ici ou cliquez pour parcourir
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Excel (.xlsx, .xls) ou CSV (UTF-8, séparateur point-virgule ou virgule) · Max 5 Mo / 500 lignes
                    </p>
                  </div>
                )}
              </div>

              {parsedData && parsedData.sheetNames.length > 1 && (
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    Feuille Excel :
                  </span>
                  <select
                    value={parsedData.selectedSheet}
                    onChange={(e) => handleSheetSwitch(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                  >
                    {parsedData.sheetNames.map((sn) => (
                      <option key={sn} value={sn}>
                        {sn}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {parseError && (
                <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Column Mapping */}
          {parsedData && activeSchema && (
            <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-sm text-[#101B35] dark:text-white">
                    3. Vérifier la correspondance des colonnes
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Les colonnes reconnues automatiquement sont pré-associées. Ajustez-les si nécessaire.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    Doublons :
                  </span>
                  <select
                    value={duplicateMode}
                    onChange={(e) => setDuplicateMode(e.target.value as DuplicateMode)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="skip">Ignorer les doublons</option>
                    <option value="update">Mettre à jour les existants</option>
                    <option value="append">Tout ajouter</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeSchema.fields.map((field) => (
                  <div
                    key={field.key}
                    className="p-3 rounded-lg bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                  >
                    <label className="text-xs font-semibold text-[#101B35] dark:text-white flex items-center gap-1">
                      <span>{field.label}</span>
                      {field.required && <span className="text-rose-500">*</span>}
                    </label>
                    <select
                      value={columnMapping[field.key] || ''}
                      onChange={(e) =>
                        setColumnMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="">— Ignorer —</option>
                      {parsedData.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Preview & Confirm */}
          {parsedData && activeSchema && (
            <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-sm text-[#101B35] dark:text-white">
                    4. Aperçu et validation avant importation
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {validationStats.valid} prête(s)
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {validationStats.duplicates} doublon(s)
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {validationStats.errors} erreur(s)
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRunImport}
                  disabled={validationStats.willProcess === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed self-start md:self-auto"
                >
                  <Upload className="w-4 h-4" />
                  Importer {validationStats.willProcess} ligne{validationStats.willProcess > 1 ? 's' : ''}
                </button>
              </div>

              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 uppercase border-b border-slate-200/80 dark:border-slate-800 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">#</th>
                      <th className="px-4 py-2.5 font-semibold">État</th>
                      {previewFields.map((f) => (
                        <th key={f.key} className="px-4 py-2.5 font-semibold">
                          {f.label}
                        </th>
                      ))}
                      <th className="px-4 py-2.5 font-semibold">Détail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {validatedRows.slice(0, 100).map((row) => (
                      <tr
                        key={row.rowIndex}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                      >
                        <td className="px-4 py-2.5 font-mono text-slate-400">
                          {row.rowIndex}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold border ${
                              row.status === 'valid'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60'
                                : row.status === 'duplicate'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60'
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60'
                            }`}
                          >
                            {row.status === 'valid'
                              ? 'Prêt'
                              : row.status === 'duplicate'
                              ? 'Doublon'
                              : 'Erreur'}
                          </span>
                        </td>
                        {previewFields.map((f) => (
                          <td
                            key={f.key}
                            className="px-4 py-2.5 text-slate-700 dark:text-slate-200 max-w-[180px] truncate"
                          >
                            {row.mapped[f.key] || '—'}
                          </td>
                        ))}
                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                          {row.reason || 'Valide'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {validatedRows.length > 100 && (
                <div className="px-4 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
                  Aperçu limité aux 100 premières lignes. Toutes les {validatedRows.length} lignes seront traitées lors de l’importation.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
