import React, { useMemo, useState } from 'react';
import { authFetch } from '../utils/authClient';
import {
  Wand2,
  Share2,
  Search,
  Megaphone,
  Library,
  Copy,
  Check,
  CalendarPlus,
  FileDown,
  FolderPlus,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  RotateCcw,
  Clock,
  Target,
  Sparkles,
  CheckCircle2,
  Eye,
  X,
  Users,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AdCampaignPayload,
  MarketingAsset,
  MarketingAssetStatus,
  MarketingAssetType,
  SeoContentPayload,
  SocialPostPayload,
} from '../types';
import { formatDateFr, todayIso } from '../utils/format';
import { buildMarketingAssetPdf, exportMarketingAssetPdf } from '../utils/marketingPdf';

type StudioTab = MarketingAssetType | 'library';

const POST_PLATFORMS = ['LinkedIn', 'Instagram', 'Facebook', 'TikTok', 'X (Twitter)'];
const SEO_CHANNELS = [
  'Article de blog',
  'Page service',
  'Landing page',
  'Fiche produit',
  'Guide complet',
];
const AD_PLATFORMS = [
  'Meta Ads (Facebook & Instagram)',
  'Google Ads (Search)',
  'LinkedIn Ads',
  'TikTok Ads',
  'YouTube Ads',
];

const OBJECTIVES: Record<MarketingAssetType, string[]> = {
  post: [
    'Générer des leads qualifiés',
    'Accroître la notoriété',
    'Engager la communauté',
    'Promouvoir une offre',
    'Éduquer et démontrer l’expertise',
  ],
  seo: [
    'Se positionner sur Google (Top 3)',
    'Attirer du trafic qualifié',
    'Convertir les visiteurs en prospects',
    'Renforcer l’autorité thématique',
  ],
  campaign: [
    'Génération de leads (Formulaire / WhatsApp)',
    'Trafic qualifié vers le site',
    'Conversions & ventes',
    'Notoriété locale & portée',
    'Retargeting des prospects',
  ],
};

const TONES = [
  'Professionnel et persuasif',
  'Expert et pédagogique',
  'Chaleureux et accessible',
  'Dynamique et audacieux',
  'Institutionnel et premium',
];

const STATUS_OPTIONS: MarketingAssetStatus[] = [
  'Brouillon',
  'Approuvé',
  'Planifié',
  'Publié',
];

function formatAssetAsPlainText(asset: MarketingAsset): string {
  if (asset.type === 'post') {
    const p = asset.payload as SocialPostPayload;
    return [
      `${asset.titre} (${p.plateforme})`,
      '',
      p.accroche,
      '',
      p.texte,
      '',
      p.appelAction,
      '',
      p.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' '),
      '',
      `Idée visuelle : ${p.ideeVisuelle}`,
      `Horaire recommandé : ${p.meilleurHoraire}`,
    ].join('\n');
  }
  if (asset.type === 'seo') {
    const s = asset.payload as SeoContentPayload;
    return [
      `Title SEO : ${s.titreSeo}`,
      `Meta description : ${s.metaDescription}`,
      `Slug : /${s.slug.replace(/^\//, '')}`,
      `Mot-clé principal : ${s.motClePrincipal}`,
      `Mots-clés secondaires : ${s.motsClesSecondaires.join(', ')}`,
      '',
      s.introduction,
      '',
      ...(s.sections || []).flatMap((sec) => [`## ${sec.sousTitre}`, sec.contenu, '']),
      '## FAQ',
      ...(s.faq || []).flatMap((f) => [`Q: ${f.question}`, `R: ${f.reponse}`, '']),
      s.conclusionCta,
    ].join('\n');
  }
  const c = asset.payload as AdCampaignPayload;
  return [
    `Campagne : ${c.nomCampagne} (${c.plateforme})`,
    `Objectif : ${c.objectif}`,
    `Budget recommandé : ${c.budgetRecommande} | Durée : ${c.dureeConseillee}`,
    '',
    'Audiences cibles :',
    ...(c.audiencesCibles || []).map(
      (a) => `- ${a.nom} : ${a.description} (${a.interets.join(', ')})`
    ),
    '',
    'Annonces :',
    ...(c.annonces || []).map(
      (a) => `- [${a.angle}] ${a.titre} | ${a.description} | CTA: ${a.cta}`
    ),
  ].join('\n');
}

function statusBadgeClass(status: MarketingAssetStatus): string {
  switch (status) {
    case 'Publié':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/60';
    case 'Planifié':
      return 'bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900/60';
    case 'Approuvé':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export const StudioMarketing: React.FC = () => {
  const {
    data,
    currentUser,
    addMarketingAsset,
    updateMarketingAsset,
    deleteMarketingAsset,
    scheduleMarketingAsset,
    addDocument,
    notify,
  } = useApp();

  const currency = data.settings.devise || 'DH';
  const [activeTab, setActiveTab] = useState<StudioTab>('post');

  // Brief state
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [selectedPackId, setSelectedPackId] = useState<string>('');
  const [sujet, setSujet] = useState('');
  const [plateforme, setPlateforme] = useState('LinkedIn');
  const [objectif, setObjectif] = useState(OBJECTIVES.post[0]);
  const [ton, setTon] = useState(TONES[0]);
  const [audience, setAudience] = useState('Dirigeants PME, responsables commerciaux et marketing');
  const [motCle, setMotCle] = useState('');
  const [budget, setBudget] = useState(`5 000 ${currency} / mois`);
  const [instructions, setInstructions] = useState('');

  // Generation & active preview state
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [currentAsset, setCurrentAsset] = useState<MarketingAsset | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Library filters
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryTypeFilter, setLibraryTypeFilter] = useState<'all' | MarketingAssetType>('all');
  const [libraryStatusFilter, setLibraryStatusFilter] = useState<'all' | MarketingAssetStatus>('all');

  // Schedule modal state
  const [scheduleTarget, setScheduleTarget] = useState<MarketingAsset | null>(null);
  const [scheduleDate, setScheduleDate] = useState(todayIso());
  const [scheduleStart, setScheduleStart] = useState('09:30');
  const [scheduleEnd, setScheduleEnd] = useState('10:00');

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c])),
    [data.clients]
  );

  const selectedClient = selectedClientId ? clientMap[selectedClientId] : undefined;
  const selectedPack = selectedPackId
    ? data.packs.find((p) => p.id === selectedPackId)
    : undefined;

  const stats = useMemo(() => {
    const list = data.marketingAssets;
    return {
      total: list.length,
      posts: list.filter((m) => m.type === 'post').length,
      seo: list.filter((m) => m.type === 'seo').length,
      campaigns: list.filter((m) => m.type === 'campaign').length,
      scheduled: list.filter((m) => m.statut === 'Planifié').length,
    };
  }, [data.marketingAssets]);

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return data.marketingAssets.filter((item) => {
      if (libraryTypeFilter !== 'all' && item.type !== libraryTypeFilter) return false;
      if (libraryStatusFilter !== 'all' && item.statut !== libraryStatusFilter) return false;
      if (!q) return true;
      const clientName = item.clientId ? clientMap[item.clientId]?.entreprise || '' : '';
      return (
        item.titre.toLowerCase().includes(q) ||
        item.plateforme.toLowerCase().includes(q) ||
        item.objectif.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q)
      );
    });
  }, [data.marketingAssets, librarySearch, libraryTypeFilter, libraryStatusFilter, clientMap]);

  const switchTab = (tab: StudioTab) => {
    setActiveTab(tab);
    setGenError(null);
    if (tab === 'post') {
      if (!POST_PLATFORMS.includes(plateforme)) setPlateforme('LinkedIn');
      if (!OBJECTIVES.post.includes(objectif)) setObjectif(OBJECTIVES.post[0]);
    } else if (tab === 'seo') {
      if (!SEO_CHANNELS.includes(plateforme)) setPlateforme('Article de blog');
      if (!OBJECTIVES.seo.includes(objectif)) setObjectif(OBJECTIVES.seo[0]);
    } else if (tab === 'campaign') {
      if (!AD_PLATFORMS.includes(plateforme)) setPlateforme('Meta Ads (Facebook & Instagram)');
      if (!OBJECTIVES.campaign.includes(objectif)) setObjectif(OBJECTIVES.campaign[0]);
    }
    if (tab !== 'library' && currentAsset && currentAsset.type !== tab) {
      setCurrentAsset(null);
    }
  };

  const handleClientChange = (clientId: string) => {
    setSelectedClientId(clientId);
    const cl = clientMap[clientId];
    if (cl) {
      if (cl.packId) setSelectedPackId(cl.packId);
      setAudience(`Clients et prospects du secteur ${cl.secteur} à ${cl.ville} (${cl.pays})`);
    }
  };

  const currentIsSaved = useMemo(
    () =>
      !!currentAsset &&
      data.marketingAssets.some((m) => m.id === currentAsset.id),
    [currentAsset, data.marketingAssets]
  );

  const syncedCurrentAsset = useMemo(() => {
    if (!currentAsset) return null;
    return data.marketingAssets.find((m) => m.id === currentAsset.id) || currentAsset;
  }, [currentAsset, data.marketingAssets]);

  const platformOptions =
    activeTab === 'seo'
      ? SEO_CHANNELS
      : activeTab === 'campaign'
      ? AD_PLATFORMS
      : POST_PLATFORMS;

  const objectiveOptions =
    activeTab === 'seo'
      ? OBJECTIVES.seo
      : activeTab === 'campaign'
      ? OBJECTIVES.campaign
      : OBJECTIVES.post;

  const suggestionChips = useMemo(() => {
    const packName = selectedPack?.nom || 'visibilité digitale';
    const targetName = selectedClient?.entreprise || data.settings.nomEntreprise;
    if (activeTab === 'seo') {
      return [
        `Guide complet : réussir son ${packName} en 2026`,
        `Comment choisir son agence digitale pour ${selectedClient?.secteur || 'sa PME'}`,
        `Stratégie d’acquisition client pour ${targetName}`,
      ];
    }
    if (activeTab === 'campaign') {
      return [
        `Lancement de l’offre ${packName} avec audit gratuit`,
        `Campagne génération de leads B2B pour ${targetName}`,
        `Offre promotionnelle trimestrielle — ${selectedClient?.secteur || 'services digitaux'}`,
      ];
    }
    return [
      `3 erreurs fréquentes en ${packName} et comment les éviter`,
      `Étude de cas : résultats concrets obtenus avec ${targetName}`,
      `Pourquoi investir dans votre présence digitale dès ce trimestre`,
    ];
  }, [activeTab, selectedPack, selectedClient, data.settings.nomEntreprise]);

  const handleGenerate = async () => {
    if (activeTab === 'library') return;
    if (!sujet.trim()) {
      setGenError('Veuillez renseigner un sujet ou une offre avant de lancer la génération.');
      return;
    }
    setGenerating(true);
    setGenError(null);

    try {
      const res = await authFetch('/api/assistant/generate-marketing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: activeTab,
          brief: {
            sujet: sujet.trim(),
            plateforme,
            objectif,
            ton,
            audience: audience.trim(),
            motCle: motCle.trim(),
            budget: budget.trim(),
            instructions: instructions.trim(),
          },
          companyContext: {
            nom: data.settings.nomEntreprise,
            slogan: data.settings.slogan,
            ville: data.settings.ville,
            devise: currency,
            siteWeb: data.settings.siteWeb,
          },
          clientContext: selectedClient
            ? {
                entreprise: selectedClient.entreprise,
                secteur: selectedClient.secteur,
                ville: selectedClient.ville,
                pays: selectedClient.pays,
                notes: selectedClient.notes,
              }
            : null,
          packContext: selectedPack
            ? {
                nom: selectedPack.nom,
                description: selectedPack.description,
                prestations: selectedPack.prestations,
                prixMensuel: `${selectedPack.prixMensuel} ${currency}`,
              }
            : null,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.result) {
        throw new Error(
          payload.error || 'La génération IA n’a pas pu aboutir. Veuillez réessayer.'
        );
      }

      const generated = payload.result as
        | SocialPostPayload
        | SeoContentPayload
        | AdCampaignPayload;

      const derivedTitle =
        activeTab === 'seo'
          ? (generated as SeoContentPayload).titreSeo || sujet.trim()
          : activeTab === 'campaign'
          ? (generated as AdCampaignPayload).nomCampagne || sujet.trim()
          : sujet.trim().slice(0, 72);

      const newDraft: MarketingAsset = {
        id: `TEMP-${Date.now()}`,
        type: activeTab,
        titre: derivedTitle,
        clientId: selectedClientId || undefined,
        packId: selectedPackId || undefined,
        plateforme,
        objectif,
        ton,
        statut: 'Brouillon',
        createdAt: new Date().toISOString(),
        createdBy: `${currentUser.prenom} ${currentUser.nom}`.trim(),
        payload: generated,
      };

      setCurrentAsset(newDraft);
      notify('Contenu généré avec succès. Vous pouvez l’enregistrer ou le planifier.', 'success');
    } catch (err: unknown) {
      setGenError(
        err instanceof Error
          ? err.message
          : 'Erreur de communication avec le service de génération IA.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveAsset = (asset: MarketingAsset): MarketingAsset => {
    const exists = data.marketingAssets.some((m) => m.id === asset.id);
    if (exists) return asset;
    const { id: _tempId, ...rest } = asset;
    const createdId = addMarketingAsset(rest);
    const saved: MarketingAsset = { ...asset, id: createdId };
    setCurrentAsset(saved);
    return saved;
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
      notify('Texte copié dans le presse-papiers.', 'info');
    } catch {
      notify('Impossible de copier ce contenu.', 'error');
    }
  };

  const handleOpenSchedule = (asset: MarketingAsset) => {
    const persisted = handleSaveAsset(asset);
    setScheduleTarget(persisted);
    setScheduleDate(persisted.scheduledDate || todayIso());
  };

  const handleConfirmSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget || !scheduleDate) return;
    scheduleMarketingAsset(scheduleTarget.id, scheduleDate, scheduleStart, scheduleEnd);
    setScheduleTarget(null);
  };

  const handleArchiveToDocuments = (asset: MarketingAsset) => {
    const persisted = handleSaveAsset(asset);
    const clientName = persisted.clientId ? clientMap[persisted.clientId]?.entreprise : undefined;
    const doc = buildMarketingAssetPdf(persisted, data.settings.nomEntreprise, clientName);
    const dataUrl = doc.output('datauristring');
    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    const typeLabel =
      persisted.type === 'post'
        ? 'Publication'
        : persisted.type === 'seo'
        ? 'SEO'
        : 'Campagne';
    const ok = addDocument({
      titre: `[${typeLabel}] ${persisted.titre}`,
      nomFichier: `${persisted.id.toLowerCase()}-${persisted.type}.pdf`,
      categorie: 'Fichiers clients',
      clientId: persisted.clientId,
      typeMime: 'application/pdf',
      tailleOctets: approxBytes,
      dateAjout: todayIso(),
      tags: ['IA Marketing', typeLabel, persisted.plateforme],
      notes: `Généré dans le Studio Marketing IA (${persisted.objectif})`,
      dataUrl,
    });
    if (ok) {
      notify('Archivé dans votre espace Documents.', 'success');
    }
  };

  const handleExportPdf = (asset: MarketingAsset) => {
    const clientName = asset.clientId ? clientMap[asset.clientId]?.entreprise : undefined;
    exportMarketingAssetPdf(asset, data.settings.nomEntreprise, clientName);
    notify('Export PDF téléchargé.', 'success');
  };

  const renderAssetPreview = (asset: MarketingAsset) => {
    if (asset.type === 'post') {
      const p = asset.payload as SocialPostPayload;
      return (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#2563EB] dark:text-blue-400 mb-1">
              Accroche d’ouverture
            </div>
            <p className="text-sm font-semibold text-[#101B35] dark:text-white leading-relaxed">
              {p.accroche}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Corps de la publication ({p.plateforme})
              </span>
              <button
                type="button"
                onClick={() => handleCopy('post-body', `${p.accroche}\n\n${p.texte}\n\n${p.appelAction}\n\n${p.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}`)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
              >
                {copiedKey === 'post-body' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copier le post
              </button>
            </div>
            <p className="text-sm whitespace-pre-line text-slate-700 dark:text-slate-200 leading-relaxed">
              {p.texte}
            </p>
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
              <span className="text-xs font-semibold text-[#101B35] dark:text-white">
                CTA :{' '}
              </span>
              <span className="text-xs text-slate-700 dark:text-slate-200">
                {p.appelAction}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {p.hashtags.map((tag, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-md text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#2563EB] dark:text-blue-300"
                >
                  {tag.startsWith('#') ? tag : `#${tag}`}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#101B35] dark:text-white mb-1">
                <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                Idée visuelle
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {p.ideeVisuelle}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#101B35] dark:text-white mb-1">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                Meilleur créneau
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {p.meilleurHoraire}
              </p>
            </div>
          </div>

          {p.variantes?.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Variantes créatives (A/B test)
              </h4>
              <div className="grid grid-cols-1 gap-2.5">
                {p.variantes.map((v, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                        Variante {i + 1} · {v.angle}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(`var-${i}`, v.texte)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#2563EB] cursor-pointer"
                      >
                        {copiedKey === `var-${i}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        Copier
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                      {v.texte}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (asset.type === 'seo') {
      const s = asset.payload as SeoContentPayload;
      return (
        <div className="space-y-4">
          {/* Google SERP Preview */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
              Aperçu résultat Google (SERP)
            </div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 truncate">
              {data.settings.siteWeb || 'https://expertdigital.ma'}/{s.slug.replace(/^\//, '')}
            </div>
            <div className="text-base font-semibold text-[#2563EB] dark:text-blue-400 mt-0.5 leading-snug">
              {s.titreSeo}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {s.metaDescription}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800">
              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-[#2563EB] border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60">
                Mot-clé : {s.motClePrincipal}
              </span>
              {s.motsClesSecondaires.map((kw, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-md text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  {kw}
                </span>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div>
              <h4 className="font-display font-semibold text-sm text-[#101B35] dark:text-white mb-1">
                Introduction
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {s.introduction}
              </p>
            </div>
            {(s.sections || []).map((sec, i) => (
              <div key={i} className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <h4 className="font-display font-semibold text-sm text-[#101B35] dark:text-white mb-1">
                  {sec.sousTitre}
                </h4>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {sec.contenu}
                </p>
              </div>
            ))}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <h4 className="font-display font-semibold text-sm text-[#2563EB] dark:text-blue-400 mb-1">
                Conclusion & Appel à l’action
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {s.conclusionCta}
              </p>
            </div>
          </div>

          {s.faq?.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                FAQ optimisée (Featured Snippets)
              </h4>
              <div className="space-y-2">
                {s.faq.map((f, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="text-xs font-semibold text-[#101B35] dark:text-white">
                      {f.question}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {f.reponse}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {s.scoreLisibiliteConseils?.length > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Optimisations recommandées
              </div>
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                {s.scoreLisibiliteConseils.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }

    const c = asset.payload as AdCampaignPayload;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
            <div className="text-[11px] font-medium text-[#2563EB] dark:text-blue-400">
              Budget conseillé
            </div>
            <div className="font-display font-bold text-sm text-[#101B35] dark:text-white mt-0.5">
              {c.budgetRecommande}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Durée recommandée
            </div>
            <div className="font-display font-bold text-sm text-[#101B35] dark:text-white mt-0.5">
              {c.dureeConseillee}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Plateforme
            </div>
            <div className="font-display font-bold text-sm text-[#101B35] dark:text-white mt-0.5 truncate">
              {c.plateforme}
            </div>
          </div>
        </div>

        {/* Audiences */}
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Users className="w-3.5 h-3.5" />
            Audiences cibles
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(c.audiencesCibles || []).map((aud, i) => (
              <div
                key={i}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800"
              >
                <div className="text-xs font-semibold text-[#101B35] dark:text-white">
                  {aud.nom}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {aud.description}
                </p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {aud.interets.map((it, j) => (
                    <span
                      key={j}
                      className="px-1.5 py-0.5 rounded text-[11px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      {it}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Ads */}
        <div className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Megaphone className="w-3.5 h-3.5" />
            Annonces prêtes à diffuser
          </h4>
          <div className="space-y-2.5">
            {(c.annonces || []).map((ad, i) => (
              <div
                key={i}
                className="p-3.5 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                    {ad.angle}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(`ad-${i}`, `${ad.titre}\n${ad.description}\nCTA : ${ad.cta}`)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#2563EB] cursor-pointer"
                  >
                    {copiedKey === `ad-${i}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    Copier
                  </button>
                </div>
                <div className="text-sm font-semibold text-[#101B35] dark:text-white">
                  {ad.titre}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {ad.description}
                </p>
                <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Bouton CTA : {ad.cta}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Budget split + KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#101B35] dark:text-white mb-2">
              <Target className="w-3.5 h-3.5 text-[#2563EB]" />
              Répartition budgétaire
            </div>
            <div className="space-y-2">
              {(c.structureBudget || []).map((b, i) => (
                <div key={i} className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">{b.etape}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{b.focus}</div>
                  </div>
                  <span className="font-semibold text-[#2563EB] dark:text-blue-400 shrink-0 tabular-nums">
                    {b.pourcentage}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#101B35] dark:text-white mb-2">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              KPIs & objectifs cibles
            </div>
            <div className="space-y-2">
              {(c.kpisCibles || []).map((k, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">{k.indicateur}</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                    {k.objectif}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight text-[#101B35] dark:text-white">
            Studio Marketing IA
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Générez des publications sociales, contenus SEO et campagnes publicitaires reliés à vos clients et à votre calendrier.
          </p>
        </div>

        <button
          type="button"
          onClick={() => switchTab('library')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Library className="w-4 h-4 text-[#2563EB]" />
          Bibliothèque ({stats.total})
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Total créations IA',
            value: stats.total,
            sub: `${stats.scheduled} planifiée(s) au calendrier`,
            icon: Wand2,
            accent: 'text-[#2563EB] dark:text-blue-400',
            bg: 'bg-blue-50 dark:bg-blue-950/50',
          },
          {
            label: 'Publications sociales',
            value: stats.posts,
            sub: 'LinkedIn, Instagram, Facebook…',
            icon: Share2,
            accent: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          },
          {
            label: 'Contenus SEO',
            value: stats.seo,
            sub: 'Articles, pages services & FAQ',
            icon: Search,
            accent: 'text-indigo-600 dark:text-indigo-400',
            bg: 'bg-indigo-50 dark:bg-indigo-950/50',
          },
          {
            label: 'Campagnes publicitaires',
            value: stats.campaigns,
            sub: 'Meta Ads, Google Ads, LinkedIn…',
            icon: Megaphone,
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
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/80 w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'post', label: 'Publications', icon: Share2 },
            { id: 'seo', label: 'Contenus SEO', icon: Search },
            { id: 'campaign', label: 'Campagnes Pub', icon: Megaphone },
            { id: 'library', label: `Bibliothèque (${stats.total})`, icon: Library },
          ] as { id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => switchTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === id
                ? 'bg-white dark:bg-[#131F3B] text-[#101B35] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-[#101B35] dark:hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Generator Workspace OR Library */}
      {activeTab !== 'library' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Brief Form */}
          <div className="xl:col-span-5 bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display font-semibold text-sm text-[#101B35] dark:text-white">
                {activeTab === 'post'
                  ? 'Brief de publication'
                  : activeTab === 'seo'
                  ? 'Brief de rédaction SEO'
                  : 'Brief de campagne publicitaire'}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Client / Compte
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => handleClientChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  <option value="">{data.settings.nomEntreprise} (Agence)</option>
                  {data.clients.map((cl) => (
                    <option key={cl.id} value={cl.id}>
                      {cl.entreprise}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Pack / Offre liée
                </label>
                <select
                  value={selectedPackId}
                  onChange={(e) => setSelectedPackId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  <option value="">Aucun pack spécifique</option>
                  {data.packs.map((pk) => (
                    <option key={pk.id} value={pk.id}>
                      {pk.nom}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Sujet / Offre à promouvoir *
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={sujet}
                onChange={(e) => setSujet(e.target.value)}
                placeholder={
                  activeTab === 'post'
                    ? 'Ex. : Présenter nos résultats SEO obtenus pour nos clients ce trimestre et inviter à réserver un audit gratuit.'
                    : activeTab === 'seo'
                    ? 'Ex. : Comment améliorer le référencement naturel local d’une PME en 90 jours.'
                    : 'Ex. : Campagne d’acquisition de prospects qualifiés pour notre offre refonte de site web.'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 resize-none"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {suggestionChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSujet(chip)}
                    className="text-left px-2 py-1 rounded-md text-[11px] bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-[#2563EB] dark:hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    + {chip.length > 42 ? `${chip.slice(0, 42)}…` : chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {activeTab === 'seo' ? 'Support / Canal' : 'Plateforme'}
                </label>
                <select
                  value={plateforme}
                  onChange={(e) => setPlateforme(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  {platformOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Ton éditorial
                </label>
                <select
                  value={ton}
                  onChange={(e) => setTon(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Objectif principal
              </label>
              <select
                value={objectif}
                onChange={(e) => setObjectif(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              >
                {objectiveOptions.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            {activeTab === 'seo' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Mot-clé principal
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={motCle}
                  onChange={(e) => setMotCle(e.target.value)}
                  placeholder="Ex. : agence SEO Maroc"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
              </div>
            )}

            {activeTab === 'campaign' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Budget indicatif
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder={`Ex. : 8 000 ${currency} / mois`}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Audience cible
              </label>
              <input
                type="text"
                maxLength={300}
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Consignes complémentaires (optionnel)
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Ex. : Mentionner un accompagnement sur mesure, inclure un appel à réserver une consultation…"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 resize-none"
              />
            </div>

            {genError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 flex items-start justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{genError}</span>
                </div>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1 font-medium hover:underline shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Réessayer
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Génération en cours…
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Générer avec l’IA
                </>
              )}
            </button>
          </div>

          {/* Result Panel */}
          <div className="xl:col-span-7 bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden min-h-[540px] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-900/40">
              <div className="min-w-0">
                <h2 className="font-display font-semibold text-sm text-[#101B35] dark:text-white truncate">
                  {syncedCurrentAsset ? syncedCurrentAsset.titre : 'Résultat généré'}
                </h2>
                {syncedCurrentAsset && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {syncedCurrentAsset.plateforme}
                    {syncedCurrentAsset.clientId && clientMap[syncedCurrentAsset.clientId]
                      ? ` · ${clientMap[syncedCurrentAsset.clientId].entreprise}`
                      : ''}
                    {currentIsSaved ? ` · ${syncedCurrentAsset.id}` : ' · Non enregistré'}
                  </p>
                )}
              </div>

              {syncedCurrentAsset && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy('all', formatAssetAsPlainText(syncedCurrentAsset))}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'all' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    Copier
                  </button>
                  {!currentIsSaved ? (
                    <button
                      type="button"
                      onClick={() => handleSaveAsset(syncedCurrentAsset)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#101B35] dark:bg-[#2563EB] text-white hover:opacity-90 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Enregistrer
                    </button>
                  ) : (
                    <select
                      value={syncedCurrentAsset.statut}
                      onChange={(e) =>
                        updateMarketingAsset(syncedCurrentAsset.id, {
                          statut: e.target.value as MarketingAssetStatus,
                        })
                      }
                      className="px-2 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenSchedule(syncedCurrentAsset)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Planifier
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveToDocuments(syncedCurrentAsset)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    title="Archiver le PDF dans l’espace Documents"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    GED
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPdf(syncedCurrentAsset)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    PDF
                  </button>
                </div>
              )}
            </div>

            <div className="p-5 flex-1 overflow-y-auto">
              {generating ? (
                <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center gap-3">
                  <Loader2 className="w-7 h-7 animate-spin text-[#2563EB]" />
                  <p className="text-sm font-medium text-[#101B35] dark:text-white">
                    Rédaction sur mesure en cours…
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                    Nous adaptons le message au profil de{' '}
                    {selectedClient?.entreprise || data.settings.nomEntreprise} et au canal{' '}
                    {plateforme}.
                  </p>
                </div>
              ) : syncedCurrentAsset ? (
                renderAssetPreview(syncedCurrentAsset)
              ) : (
                <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-6">
                  <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center mb-3">
                    {activeTab === 'post' ? (
                      <Share2 className="w-6 h-6 text-[#2563EB]" />
                    ) : activeTab === 'seo' ? (
                      <Search className="w-6 h-6 text-[#2563EB]" />
                    ) : (
                      <Megaphone className="w-6 h-6 text-[#2563EB]" />
                    )}
                  </div>
                  <h3 className="font-display font-bold text-base text-[#101B35] dark:text-white">
                    Prêt à créer votre{' '}
                    {activeTab === 'post'
                      ? 'publication sociale'
                      : activeTab === 'seo'
                      ? 'contenu SEO'
                      : 'campagne publicitaire'}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md leading-relaxed">
                    {activeTab === 'post'
                      ? 'Obtenez une accroche percutante, le texte prêt à publier, les hashtags, l’idée visuelle, le créneau optimal et 2 variantes A/B.'
                      : activeTab === 'seo'
                      ? 'Obtenez un aperçu Google (Title, Meta, Slug), une structure complète H2/H3, des mots-clés secondaires, une FAQ et des conseils d’optimisation.'
                      : 'Obtenez des audiences cibles, plusieurs annonces prêtes à lancer, la répartition budgétaire recommandée et les KPIs de performance.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Library View */
        <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Rechercher par titre, client, plateforme ou objectif…"
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={libraryTypeFilter}
                onChange={(e) =>
                  setLibraryTypeFilter(e.target.value as 'all' | MarketingAssetType)
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">Tous les types</option>
                <option value="post">Publications</option>
                <option value="seo">Contenus SEO</option>
                <option value="campaign">Campagnes Pub</option>
              </select>
              <select
                value={libraryStatusFilter}
                onChange={(e) =>
                  setLibraryStatusFilter(e.target.value as 'all' | MarketingAssetStatus)
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">Tous les statuts</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredLibrary.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Library className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Aucun contenu enregistré pour le moment
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Générez une publication, un article SEO ou une campagne publicitaire et enregistrez-la pour la retrouver ici.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/50 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Contenu</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Client</th>
                    <th className="px-4 py-3 font-semibold">Plateforme</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLibrary.map((item) => {
                    const clientName = item.clientId
                      ? clientMap[item.clientId]?.entreprise || '—'
                      : data.settings.nomEntreprise;
                    const typeText =
                      item.type === 'post'
                        ? 'Publication'
                        : item.type === 'seo'
                        ? 'SEO'
                        : 'Campagne';
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#101B35] dark:text-white max-w-xs truncate">
                            {item.titre}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {item.id}
                            {item.scheduledDate ? ` · Prévu le ${formatDateFr(item.scheduledDate)}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {typeText}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {clientName}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {item.plateforme}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={item.statut}
                            onChange={(e) =>
                              updateMarketingAsset(item.id, {
                                statut: e.target.value as MarketingAssetStatus,
                              })
                            }
                            className={`px-2 py-1 rounded-md text-xs font-medium border cursor-pointer ${statusBadgeClass(
                              item.statut
                            )}`}
                          >
                            {STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDateFr(item.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab(item.type);
                                setCurrentAsset(item);
                              }}
                              title="Ouvrir"
                              className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSchedule(item)}
                              title="Planifier au calendrier"
                              className="p-1.5 rounded-md text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
                            >
                              <CalendarPlus className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportPdf(item)}
                              title="Exporter PDF"
                              className="p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                            >
                              <FileDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMarketingAsset(item.id)}
                              title="Supprimer"
                              className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Schedule to Calendar Modal */}
      {scheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#101B35]/60 backdrop-blur-[2px]"
            onClick={() => setScheduleTarget(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleConfirmSchedule}
            className="relative z-10 w-full max-w-md bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#101B35] dark:text-white">
                Planifier au calendrier
              </h3>
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                <div className="text-xs font-semibold text-[#101B35] dark:text-white truncate">
                  {scheduleTarget.titre}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {scheduleTarget.plateforme} · {scheduleTarget.objectif}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Date de diffusion / lancement
                </label>
                <input
                  type="date"
                  required
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Heure début
                  </label>
                  <input
                    type="time"
                    required
                    value={scheduleStart}
                    onChange={(e) => setScheduleStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Heure fin
                  </label>
                  <input
                    type="time"
                    required
                    value={scheduleEnd}
                    onChange={(e) => setScheduleEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/30">
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                Ajouter au calendrier
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
