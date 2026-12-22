import React, { useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '../utils/authClient';
import {
  Sparkles,
  Send,
  Plus,
  Copy,
  Check,
  Trash2,
  AlertCircle,
  RotateCcw,
  FileDown,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Target,
  MessageSquare,
  Wallet,
  CreditCard,
  Users,
  FileSignature,
  FileText,
  FolderOpen,
  Receipt,
  Loader2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApp } from '../context/AppContext';
import { buildBusinessContextSnapshot } from '../utils/assistantContext';
import { canAccessModule } from '../utils/permissions';
import { formatCurrency, formatDateFr } from '../utils/format';
import { exportToPdf } from '../utils/exports';

const HISTORY_STORAGE_KEY = 'expert_digital_ai_history_v1';
const REPORT_STORAGE_KEY = 'expert_digital_ai_report_v1';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface ConversationThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  role: string;
  messages: ChatMessage[];
}

interface ExecutiveReport {
  scoreSante: number;
  resumeExecutif: string;
  pointsForts: { titre: string; detail: string }[];
  alertes: { priorite: 'Haute' | 'Moyenne' | 'Basse'; titre: string; detail: string }[];
  actionsRecommandees: { impact: string; action: string; horizon: string }[];
}

interface StoredReport {
  generatedAt: string;
  role: string;
  report: ExecutiveReport;
}

function loadHistory(): ConversationThread[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadReport(role: string): StoredReport | null {
  try {
    const raw = localStorage.getItem(`${REPORT_STORAGE_KEY}_${role}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.report &&
      parsed.role === role &&
      typeof parsed.report.scoreSante === 'number'
    ) {
      return parsed as StoredReport;
    }
    return null;
  } catch {
    return null;
  }
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderSafeMarkdown(text: string): React.ReactNode {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let ordered = false;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    if (ordered) {
      blocks.push(
        <ol
          key={`${keyPrefix}-ol`}
          className="list-decimal list-inside space-y-1.5 my-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
        >
          {listItems.map((item, i) => (
            <li key={i}>{renderInlineBold(item)}</li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul
          key={`${keyPrefix}-ul`}
          className="space-y-1.5 my-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
        >
          {listItems.map((item, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#2563EB] shrink-0" />
              <span className="flex-1">{renderInlineBold(item)}</span>
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${index}`);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      flushList(`head-${index}`);
      const content = line.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <h4
          key={`h-${index}`}
          className="font-display font-semibold text-sm text-[#101B35] dark:text-white mt-3.5 mb-1.5 first:mt-0"
        >
          {renderInlineBold(content)}
        </h4>
      );
      return;
    }

    if (/^[-*•]\s+/.test(line)) {
      if (listItems.length > 0 && ordered) {
        flushList(`switch-${index}`);
      }
      ordered = false;
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }

    if (/^\d+\.\s+/.test(line)) {
      if (listItems.length > 0 && !ordered) {
        flushList(`switch-${index}`);
      }
      ordered = true;
      listItems.push(line.replace(/^\d+\.\s+/, ''));
      return;
    }

    flushList(`p-${index}`);
    blocks.push(
      <p
        key={`p-${index}`}
        className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 my-1.5 first:mt-0 last:mb-0"
      >
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList('end');
  return <div className="space-y-1">{blocks}</div>;
}

function getQuickPrompts(role: string): { label: string; prompt: string }[] {
  if (role === 'Administrateur') {
    return [
      {
        label: 'Rentabilité globale',
        prompt:
          'Analyse la rentabilité globale de l’agence (revenus encaissés, dépenses payées, bénéfice net et marge) et identifie les 3 principaux leviers d’optimisation.',
      },
      {
        label: 'Factures en retard',
        prompt:
          'Quelles factures sont en retard ou partiellement payées ? Donne les montants restants et propose un plan de relance prioritaire.',
      },
      {
        label: 'Performance des packs',
        prompt:
          'Compare les performances de nos différents packs (nombre de clients, contrats, valeur totale) et recommande les offres à pousser commercialement.',
      },
      {
        label: 'Échéances contrats',
        prompt:
          'Quels contrats actifs arrivent à échéance dans les 60 prochains jours et quel est le revenu à sécuriser par renouvellement ?',
      },
      {
        label: 'Structure des charges',
        prompt:
          'Décortique nos dépenses par catégorie par rapport à la masse salariale et aux revenus encaissés. Y a-t-il des postes à surveiller ?',
      },
      {
        label: 'Tendance mensuelle 2026',
        prompt:
          'Analyse l’évolution mensuelle de 2026 (revenus, dépenses et bénéfices nets) et dégage les mois forts, creux et perspectives.',
      },
    ];
  }

  if (role === 'Manager') {
    return [
      {
        label: 'Priorités recouvrement',
        prompt:
          'Liste les factures en retard et partielles avec les clients concernés et les soldes restants à recouvrer.',
      },
      {
        label: 'Renouvellements urgents',
        prompt:
          'Quels contrats actifs arrivent à échéance dans les 60 prochains jours et quelles actions de suivi planifier ?',
      },
      {
        label: 'Conversion des devis',
        prompt:
          'Analyse l’état de nos devis (acceptés, envoyés, brouillons, refusés) et recommande des relances commerciales.',
      },
      {
        label: 'Portefeuille clients',
        prompt:
          'Qui sont nos plus gros clients par valeur de contrat et comment rééquilibrer ou fidéliser le portefeuille ?',
      },
      {
        label: 'Performance des packs',
        prompt:
          'Quel pack génère le plus de valeur contractuelle et lequel devrait être mieux positionné ?',
      },
      {
        label: 'Agenda & échéances',
        prompt:
          'Résume nos prochains rendez-vous clés et propose une organisation efficace pour l’équipe.',
      },
    ];
  }

  return [
    {
      label: 'Aperçu du portefeuille',
      prompt:
        'Résume la situation actuelle de nos clients (actifs, prospects, en attente) et nos principaux comptes.',
    },
    {
      label: 'Contrats à renouveler',
      prompt:
        'Quels contrats actifs se terminent dans les 60 prochains jours ?',
    },
    {
      label: 'Suivi des devis',
      prompt:
        'Donne un état des lieux des devis (acceptés, envoyés, brouillons, refusés).',
    },
    {
      label: 'Offres les plus demandées',
      prompt:
        'Quels packs sont les plus souscrits par nos clients actifs ?',
    },
    {
      label: 'Prochains rendez-vous',
      prompt:
        'Quels sont les prochains événements et échéances inscrits au calendrier ?',
    },
    {
      label: 'Organisation documentaire',
      prompt:
        'Combien de documents et archives sont indexés dans notre espace documentaire ?',
    },
  ];
}

export const Assistant: React.FC = () => {
  const { data, currentUser, notify } = useApp();
  const currency = data.settings.devise || 'DH';

  const allowFinances = canAccessModule(currentUser.role, 'finances');
  const allowBilling =
    canAccessModule(currentUser.role, 'invoices') &&
    canAccessModule(currentUser.role, 'payments');

  const snapshot = useMemo(
    () => buildBusinessContextSnapshot(data, currentUser.role),
    [data, currentUser.role]
  );

  const quickPrompts = useMemo(
    () => getQuickPrompts(currentUser.role),
    [currentUser.role]
  );

  const [threads, setThreads] = useState<ConversationThread[]>(() => loadHistory());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [storedReport, setStoredReport] = useState<StoredReport | null>(() =>
    loadReport(currentUser.role)
  );
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const visibleThreads = useMemo(
    () => threads.filter((t) => t.role === currentUser.role),
    [threads, currentUser.role]
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStoredReport(loadReport(currentUser.role));
    setReportError(null);
    setActiveThreadId(null);
    setMessages([]);
    setChatError(null);
    setLastFailedQuestion(null);
  }, [currentUser.role]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(threads.slice(0, 25)));
    } catch {
      // ignore storage quota issues
    }
  }, [threads]);

  useEffect(() => {
    try {
      if (storedReport && storedReport.role === currentUser.role) {
        localStorage.setItem(
          `${REPORT_STORAGE_KEY}_${currentUser.role}`,
          JSON.stringify(storedReport)
        );
      }
    } catch {
      // ignore storage quota issues
    }
  }, [storedReport, currentUser.role]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const kpiCards = useMemo(() => {
    if (allowFinances && snapshot.financesEtRentabilite && snapshot.facturationEtPaiements) {
      const f = snapshot.financesEtRentabilite;
      return [
        {
          label: 'Revenus encaissés',
          value: formatCurrency(f.totalRevenusEncaisses, currency),
          sub: `${formatCurrency(f.revenusEnAttente, currency)} en attente`,
          icon: Wallet,
          accent: 'text-emerald-600 dark:text-emerald-400',
          bg: 'bg-emerald-50 dark:bg-emerald-950/50',
        },
        {
          label: 'Dépenses payées',
          value: formatCurrency(f.depensesPayees, currency),
          sub: `${formatCurrency(f.depensesEngagees, currency)} engagées`,
          icon: CreditCard,
          accent: 'text-amber-600 dark:text-amber-400',
          bg: 'bg-amber-50 dark:bg-amber-950/50',
        },
        {
          label: 'Bénéfice net',
          value: formatCurrency(f.beneficeNet, currency),
          sub: `Marge nette : ${f.margeNettePourcent.toFixed(1).replace('.', ',')}%`,
          icon: TrendingUp,
          accent:
            f.beneficeNet >= 0
              ? 'text-[#2563EB] dark:text-blue-400'
              : 'text-rose-600 dark:text-rose-400',
          bg:
            f.beneficeNet >= 0
              ? 'bg-blue-50 dark:bg-blue-950/50'
              : 'bg-rose-50 dark:bg-rose-950/50',
        },
        {
          label: 'Factures en retard',
          value: String(snapshot.facturationEtPaiements.facturesEnRetard.length),
          sub: `${formatCurrency(
            snapshot.facturationEtPaiements.soldesRestantsFactures,
            currency
          )} restants`,
          icon: Receipt,
          accent:
            snapshot.facturationEtPaiements.facturesEnRetard.length > 0
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400',
          bg:
            snapshot.facturationEtPaiements.facturesEnRetard.length > 0
              ? 'bg-rose-50 dark:bg-rose-950/50'
              : 'bg-emerald-50 dark:bg-emerald-950/50',
        },
      ];
    }

    if (allowBilling && snapshot.facturationEtPaiements) {
      const b = snapshot.facturationEtPaiements;
      return [
        {
          label: 'Encaissés clients',
          value: formatCurrency(b.totalEncaisseClients, currency),
          sub: `${b.nombreFacturesActives} factures actives`,
          icon: CreditCard,
          accent: 'text-emerald-600 dark:text-emerald-400',
          bg: 'bg-emerald-50 dark:bg-emerald-950/50',
        },
        {
          label: 'Soldes restants',
          value: formatCurrency(b.soldesRestantsFactures, currency),
          sub: `${b.facturesPartielles.length} partielle(s)`,
          icon: Wallet,
          accent: 'text-amber-600 dark:text-amber-400',
          bg: 'bg-amber-50 dark:bg-amber-950/50',
        },
        {
          label: 'Factures en retard',
          value: String(b.facturesEnRetard.length),
          sub: `Suivi prioritaire`,
          icon: Receipt,
          accent:
            b.facturesEnRetard.length > 0
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400',
          bg:
            b.facturesEnRetard.length > 0
              ? 'bg-rose-50 dark:bg-rose-950/50'
              : 'bg-emerald-50 dark:bg-emerald-950/50',
        },
        {
          label: 'Contrats actifs',
          value: String(snapshot.contrats.actifs),
          sub: `${snapshot.contrats.echeancesProchains60Jours.length} échéance(s) < 60j`,
          icon: FileSignature,
          accent: 'text-[#2563EB] dark:text-blue-400',
          bg: 'bg-blue-50 dark:bg-blue-950/50',
        },
      ];
    }

    return [
      {
        label: 'Clients actifs',
        value: String(snapshot.clients.actifs),
        sub: `${snapshot.clients.total} comptes au total`,
        icon: Users,
        accent: 'text-[#2563EB] dark:text-blue-400',
        bg: 'bg-blue-50 dark:bg-blue-950/50',
      },
      {
        label: 'Contrats actifs',
        value: String(snapshot.contrats.actifs),
        sub: `${snapshot.contrats.echeancesProchains60Jours.length} à renouveler (< 60j)`,
        icon: FileSignature,
        accent: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/50',
      },
      {
        label: 'Devis enregistrés',
        value: String(snapshot.devis.total),
        sub: `${snapshot.devis.acceptes} accepté(s) · ${snapshot.devis.envoyes} envoyé(s)`,
        icon: FileText,
        accent: 'text-amber-600 dark:text-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-950/50',
      },
      {
        label: 'Archives indexées',
        value: String(snapshot.documents.totalArchivesIndexees),
        sub: `${snapshot.documents.totalFichiersImportes} fichier(s) importé(s)`,
        icon: FolderOpen,
        accent: 'text-indigo-600 dark:text-indigo-400',
        bg: 'bg-indigo-50 dark:bg-indigo-950/50',
      },
    ];
  }, [allowFinances, allowBilling, snapshot, currency]);

  const upsertThread = (threadId: string, updatedMessages: ChatMessage[]) => {
    const firstUserMsg = updatedMessages.find((m) => m.role === 'user')?.text || 'Analyse IA';
    const title = firstUserMsg.length > 52 ? `${firstUserMsg.slice(0, 52)}…` : firstUserMsg;
    const nowIso = new Date().toISOString();

    setThreads((prev) => {
      const exists = prev.some((t) => t.id === threadId);
      if (exists) {
        return [
          {
            ...prev.find((t) => t.id === threadId)!,
            title,
            updatedAt: nowIso,
            messages: updatedMessages,
          },
          ...prev.filter((t) => t.id !== threadId),
        ];
      }
      return [
        {
          id: threadId,
          title,
          createdAt: nowIso,
          updatedAt: nowIso,
          role: currentUser.role,
          messages: updatedMessages,
        },
        ...prev,
      ];
    });
  };

  const handleSend = async (rawQuestion?: string) => {
    const question = (rawQuestion ?? input).trim();
    if (!question || sending) return;

    setChatError(null);
    setLastFailedQuestion(null);
    setInput('');

    const threadId = activeThreadId || `conv-${Date.now()}`;
    if (!activeThreadId) {
      setActiveThreadId(threadId);
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setSending(true);

    try {
      const res = await authFetch('/api/assistant/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          contextSnapshot: snapshot,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.answer) {
        throw new Error(
          payload.error || 'Impossible d’obtenir une réponse de l’assistant IA.'
        );
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: payload.answer,
        timestamp: new Date().toISOString(),
      };

      const completed = [...nextMessages, assistantMsg];
      setMessages(completed);
      upsertThread(threadId, completed);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erreur de communication avec le service d’analyse IA.';
      setChatError(message);
      setLastFailedQuestion(question);
      setMessages(messages);
    } finally {
      setSending(false);
    }
  };

  const handleGenerateReport = async () => {
    if (loadingReport) return;
    setLoadingReport(true);
    setReportError(null);

    try {
      const res = await authFetch('/api/assistant/executive-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextSnapshot: snapshot,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.report) {
        throw new Error(
          payload.error || 'Impossible de générer le diagnostic exécutif.'
        );
      }

      setStoredReport({
        generatedAt: new Date().toISOString(),
        role: currentUser.role,
        report: payload.report as ExecutiveReport,
      });
      notify('Diagnostic exécutif généré avec succès.', 'success');
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erreur lors de la génération du diagnostic.';
      setReportError(message);
    } finally {
      setLoadingReport(false);
    }
  };

  const handleNewConversation = () => {
    setActiveThreadId(null);
    setMessages([]);
    setChatError(null);
    setLastFailedQuestion(null);
    setInput('');
  };

  const handleSelectThread = (thread: ConversationThread) => {
    setActiveThreadId(thread.id);
    setMessages(thread.messages);
    setChatError(null);
    setLastFailedQuestion(null);
  };

  const handleDeleteThread = (threadId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (activeThreadId === threadId) {
      handleNewConversation();
    }
    notify('Conversation supprimée de l’historique.', 'info');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      notify('Impossible de copier automatiquement ce texte.', 'error');
    }
  };

  const handleExportConversationPdf = () => {
    if (messages.length === 0) return;
    exportToPdf(
      'Analyse Assistant IA',
      `Périmètre : ${currentUser.role}`,
      ['Horodatage', 'Auteur', 'Contenu'],
      messages.map((m) => [
        new Intl.DateTimeFormat('fr-FR', {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(new Date(m.timestamp)),
        m.role === 'user' ? `${currentUser.prenom} ${currentUser.nom}`.trim() : 'Assistant IA',
        m.text.replace(/\*\*/g, '').replace(/^#{1,3}\s+/gm, ''),
      ]),
      `analyse-assistant-ia-${new Date().toISOString().slice(0, 10)}`,
      data.settings.nomEntreprise
    );
    notify('Conversation exportée en PDF.', 'success');
  };

  const handleExportDiagnosticPdf = () => {
    if (!storedReport) return;
    const { report, generatedAt, role } = storedReport;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const width = doc.internal.pageSize.getWidth();

    doc.setFillColor(16, 27, 53);
    doc.rect(0, 0, width, 74, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text(data.settings.nomEntreprise, 40, 34);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(203, 213, 225);
    doc.text(`Diagnostic Exécutif IA  ·  Périmètre : ${role}`, 40, 52);
    doc.text(`Score : ${report.scoreSante}/100`, width - 40, 34, { align: 'right' });
    doc.text(formatDateFr(generatedAt), width - 40, 52, { align: 'right' });

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Synthèse exécutive', 40, 106);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const splitSummary = doc.splitTextToSize(report.resumeExecutif, width - 80);
    doc.text(splitSummary, 40, 124);

    let currentY = 124 + splitSummary.length * 14 + 18;

    autoTable(doc, {
      startY: currentY,
      head: [['Points forts', 'Détail']],
      body: report.pointsForts.map((p) => [p.titre, p.detail]),
      headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 6 },
      margin: { left: 40, right: 40 },
    });

    const afterStrengths = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? currentY + 60;

    autoTable(doc, {
      startY: afterStrengths + 16,
      head: [['Priorité', 'Alerte', 'Détail']],
      body: report.alertes.map((a) => [a.priorite, a.titre, a.detail]),
      headStyles: { fillColor: [217, 119, 6], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 6 },
      margin: { left: 40, right: 40 },
    });

    const afterAlerts = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? afterStrengths + 80;

    autoTable(doc, {
      startY: afterAlerts + 16,
      head: [['Impact', 'Action recommandée', 'Horizon']],
      body: report.actionsRecommandees.map((ac) => [ac.impact, ac.action, ac.horizon]),
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 6 },
      margin: { left: 40, right: 40 },
    });

    doc.save(`diagnostic-executif-${new Date().toISOString().slice(0, 10)}.pdf`);
    notify('Diagnostic exécutif exporté en PDF.', 'success');
  };

  const scoreColor = (score: number) => {
    if (score >= 75) return 'text-emerald-600 dark:text-emerald-400';
    if (score >= 50) return 'text-amber-600 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  const scoreBarColor = (score: number) => {
    if (score >= 75) return 'bg-emerald-500';
    if (score >= 50) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  const priorityStyle = (p: 'Haute' | 'Moyenne' | 'Basse') => {
    if (p === 'Haute') {
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/60';
    }
    if (p === 'Moyenne') {
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60';
    }
    return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900/60';
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display font-bold text-2xl tracking-tight text-[#101B35] dark:text-white">
              Assistant IA
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 text-[#2563EB] border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60">
              <ShieldCheck className="w-3.5 h-3.5" />
              {currentUser.role}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Analysez les données et performances de {data.settings.nomEntreprise} en temps réel selon vos droits d’accès.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleExportConversationPdf}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              Exporter PDF
            </button>
          )}
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nouvelle discussion
          </button>
          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={loadingReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {loadingReport ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Diagnostic complet
          </button>
        </div>
      </div>

      {/* Live Context KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="font-display font-bold text-xl text-[#101B35] dark:text-white mt-1 tabular-nums">
                  {card.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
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

      {/* Main Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Left: Chat Workspace */}
        <div className="xl:col-span-2 bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm flex flex-col overflow-hidden min-h-[580px] max-h-[760px]">
          {/* Chat Header */}
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60 dark:bg-slate-900/40">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-sm text-[#101B35] dark:text-white">
                  Conseiller Exécutif
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Connecté à vos données en direct ({data.clients.length} clients, {data.contracts.length} contrats, {data.invoices.length} factures)
                </p>
              </div>
            </div>
            {messages.length > 0 && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {messages.length} msg
              </span>
            )}
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.length === 0 && !sending ? (
              <div className="h-full flex flex-col justify-center py-4">
                <div className="max-w-xl mx-auto text-center mb-6">
                  <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center mx-auto mb-3">
                    <Sparkles className="w-6 h-6 text-[#2563EB] dark:text-blue-400" />
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#101B35] dark:text-white">
                    Posez une question sur vos performances
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                    L’assistant analyse automatiquement votre base de données ({data.settings.nomEntreprise}) en respectant les permissions de votre rôle{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {currentUser.role}
                    </span>
                    .
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto w-full">
                  {quickPrompts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleSend(item.prompt)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 hover:bg-blue-50/70 dark:hover:bg-blue-950/30 hover:border-blue-300 dark:hover:border-blue-800 transition-colors cursor-pointer group"
                    >
                      <div className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 group-hover:text-blue-700 dark:group-hover:text-blue-300">
                        {item.label}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-xl px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap leading-relaxed">
                          {msg.text}
                        </p>
                      ) : (
                        <div>{renderSafeMarkdown(msg.text)}</div>
                      )}

                      <div
                        className={`flex items-center justify-between gap-4 mt-2 pt-1.5 text-[11px] ${
                          msg.role === 'user'
                            ? 'text-blue-100 border-t border-white/15'
                            : 'text-slate-400 border-t border-slate-200/60 dark:border-slate-800'
                        }`}
                      >
                        <span className="tabular-nums">
                          {new Intl.DateTimeFormat('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(msg.timestamp))}
                        </span>
                        {msg.role === 'assistant' && (
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  Copié
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copier</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-300">
                      <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                      Analyse des données en cours…
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Inline Error Banner */}
          {chatError && (
            <div className="mx-5 mb-3 px-4 py-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{chatError}</span>
              </div>
              {lastFailedQuestion && (
                <button
                  type="button"
                  onClick={() => handleSend(lastFailedQuestion)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:underline shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Réessayer
                </button>
              )}
            </div>
          )}

          {/* Quick chips when conversation already active */}
          {messages.length > 0 && !sending && (
            <div className="px-5 pt-2 pb-1 flex items-center gap-2 overflow-x-auto border-t border-slate-100 dark:border-slate-800/80">
              {quickPrompts.slice(0, 4).map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => handleSend(q.prompt)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-[#2563EB] dark:hover:text-blue-300 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131F3B] shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-end gap-2.5"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={2}
                maxLength={2500}
                placeholder="Ex. : Quelles factures en retard faut-il relancer en priorité ce mois-ci ?"
                className="flex-1 resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="h-[46px] px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Envoyer</span>
              </button>
            </form>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Entrée pour envoyer · Maj + Entrée pour un retour à la ligne. Les réponses s’appuient exclusivement sur vos données actuelles.
            </p>
          </div>
        </div>

        {/* Right: Executive Diagnostic & History */}
        <div className="space-y-6">
          {/* Executive Diagnostic Card */}
          <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
                <h2 className="font-display font-semibold text-sm text-[#101B35] dark:text-white">
                  Diagnostic exécutif
                </h2>
              </div>
              {storedReport && (
                <button
                  type="button"
                  onClick={handleExportDiagnosticPdf}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  PDF
                </button>
              )}
            </div>

            <div className="p-5">
              {loadingReport ? (
                <div className="py-8 flex flex-col items-center justify-center text-center gap-3">
                  <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Génération du bilan stratégique en cours…
                  </p>
                </div>
              ) : reportError ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{reportError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateReport}
                    className="w-full py-2 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-blue-700 text-white transition-colors cursor-pointer"
                  >
                    Réessayer le diagnostic
                  </button>
                </div>
              ) : storedReport ? (
                <div className="space-y-4">
                  {/* Health Score */}
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                    <div className="flex items-baseline justify-between mb-1.5">
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Score de santé global
                      </span>
                      <span
                        className={`font-display font-bold text-2xl tabular-nums ${scoreColor(
                          storedReport.report.scoreSante
                        )}`}
                      >
                        {storedReport.report.scoreSante}
                        <span className="text-xs font-normal text-slate-400">/100</span>
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${scoreBarColor(
                          storedReport.report.scoreSante
                        )}`}
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(100, storedReport.report.scoreSante)
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-2">
                      Actualisé le {formatDateFr(storedReport.generatedAt)} · Rôle : {storedReport.role}
                    </p>
                  </div>

                  {/* Summary */}
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {storedReport.report.resumeExecutif}
                  </p>

                  {/* Strengths */}
                  {storedReport.report.pointsForts.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Points forts
                      </div>
                      <div className="space-y-1.5">
                        {storedReport.report.pointsForts.map((item, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40"
                          >
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {item.titre}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                              {item.detail}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Alerts */}
                  {storedReport.report.alertes.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Alertes à surveiller
                      </div>
                      <div className="space-y-1.5">
                        {storedReport.report.alertes.map((al, i) => (
                          <div
                            key={i}
                            className={`p-2.5 rounded-lg border ${priorityStyle(al.priorite)}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold">{al.titre}</span>
                              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                                {al.priorite}
                              </span>
                            </div>
                            <div className="text-[11px] opacity-90 mt-0.5 leading-relaxed">
                              {al.detail}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recommended actions */}
                  {storedReport.report.actionsRecommandees.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                        <TrendingUp className="w-3.5 h-3.5" />
                        Actions recommandées
                      </div>
                      <div className="space-y-1.5">
                        {storedReport.report.actionsRecommandees.map((ac, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800"
                          >
                            <div className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                              {ac.action}
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>Impact : {ac.impact}</span>
                              <span className="font-medium text-[#2563EB] dark:text-blue-400">
                                {ac.horizon}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Obtenez un score de santé global, les points forts, alertes prioritaires et actions concrètes calculés à partir de vos données actuelles.
                  </p>
                  <button
                    type="button"
                    onClick={handleGenerateReport}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#101B35] dark:bg-[#2563EB] hover:opacity-90 text-white transition-opacity cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Lancer le diagnostic
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Saved Conversation History */}
          <div className="bg-white dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <h2 className="font-display font-semibold text-sm text-[#101B35] dark:text-white">
                  Historique
                </h2>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">{visibleThreads.length}</span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[300px] overflow-y-auto">
              {visibleThreads.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  Vos analyses enregistrées apparaîtront ici automatiquement.
                </div>
              ) : (
                visibleThreads.map((thread) => {
                  const isActive = thread.id === activeThreadId;
                  return (
                    <div
                      key={thread.id}
                      onClick={() => handleSelectThread(thread)}
                      className={`px-4 py-3 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-50/70 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-medium truncate ${
                            isActive
                              ? 'text-[#2563EB] dark:text-blue-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {thread.title}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDateFr(thread.updatedAt)}
                          </span>
                          <span>·</span>
                          <span>{thread.messages.length} msg</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteThread(thread.id, e)}
                        aria-label="Supprimer la conversation"
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
