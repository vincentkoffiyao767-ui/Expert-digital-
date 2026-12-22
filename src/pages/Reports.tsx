import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  TrendingUp,
  Building2,
  Users,
  Package,
  FileSignature,
  Wallet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  getDateRangeForPreset,
  computeDashboardMetrics,
  buildMonthlySeries,
  buildPackDistribution,
} from '../utils/analytics';
import { formatCurrency, formatPercent, formatDateFr } from '../utils/format';
import { exportToExcel, exportToPdf } from '../utils/exports';
import { PeriodFilterBar } from '../components/dashboard/PeriodFilterBar';
import { StatusLabel } from '../components/ui/StatusLabel';

type ReportTab =
  | 'revenue'
  | 'clients'
  | 'staff'
  | 'packs'
  | 'contracts'
  | 'payments'
  | 'growth';

const REPORT_TABS: { id: ReportTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'revenue', label: 'Chiffre d’affaires', icon: Wallet },
  { id: 'clients', label: 'Clients', icon: Building2 },
  { id: 'staff', label: 'Personnel', icon: Users },
  { id: 'packs', label: 'Ventes de packs', icon: Package },
  { id: 'contracts', label: 'Contrats', icon: FileSignature },
  { id: 'payments', label: 'Paiements', icon: Wallet },
  { id: 'growth', label: 'Croissance', icon: TrendingUp },
];

export const Reports: React.FC = () => {
  const { data, darkMode, periodPreset, customStart, customEnd, notify } = useApp();
  const [activeTab, setActiveTab] = useState<ReportTab>('revenue');
  const currency = data.settings.devise || 'DH';

  const range = useMemo(
    () => getDateRangeForPreset(periodPreset, customStart, customEnd),
    [periodPreset, customStart, customEnd]
  );

  const metrics = useMemo(() => computeDashboardMetrics(data, range), [data, range]);
  const monthlySeries = useMemo(() => buildMonthlySeries(data, range), [data, range]);
  const packDist = useMemo(() => buildPackDistribution(data, range), [data, range]);

  const clientMap = useMemo(
    () => Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise])),
    [data.clients]
  );

  const gridColor = darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';
  const axisTextColor = darkMode ? '#94A3B8' : '#64748B';
  const tooltipBg = darkMode ? '#131F3B' : '#FFFFFF';
  const tooltipColor = darkMode ? '#F1F5F9' : '#101B35';

  const handleExport = (type: 'excel' | 'pdf') => {
    const fileBase = `expert_digital_rapport_${activeTab}`;
    if (activeTab === 'revenue' || activeTab === 'growth') {
      if (type === 'excel') {
        exportToExcel(
          fileBase,
          'ChiffreAffaires',
          monthlySeries.map((m) => ({
            Mois: m.label,
            'CA généré': m.caGenere,
            'Revenus encaissés': m.revenusEncaisses,
            'Période précédente': m.periodePrecedente,
            'Nouveaux clients': m.nouveauxClients,
            'Contrats signés': m.contratsSignes,
          }))
        );
      } else {
        exportToPdf(
          'Rapport Chiffre d’affaires & Croissance',
          range.label,
          ['Mois', 'CA généré', 'Encaissé', 'Période préc.', 'Nouveaux clients', 'Contrats'],
          monthlySeries.map((m) => [
            m.label,
            formatCurrency(m.caGenere, currency),
            formatCurrency(m.revenusEncaisses, currency),
            formatCurrency(m.periodePrecedente, currency),
            m.nouveauxClients,
            m.contratsSignes,
          ]),
          fileBase,
          data.settings.nomEntreprise
        );
      }
    } else if (activeTab === 'packs') {
      if (type === 'excel') {
        exportToExcel(
          fileBase,
          'VentesPacks',
          packDist.map((p) => ({
            Pack: p.name,
            Clients: p.clients,
            'Part clients %': p.percentage,
            'CA généré': p.revenue,
            'Part CA %': p.revenuePercentage,
          }))
        );
      } else {
        exportToPdf(
          'Rapport Ventes de Packs',
          range.label,
          ['Pack', 'Clients', 'Part clients', 'CA généré', 'Part CA'],
          packDist.map((p) => [
            p.name,
            p.clients,
            `${p.percentage}%`,
            formatCurrency(p.revenue, currency),
            `${p.revenuePercentage}%`,
          ]),
          fileBase,
          data.settings.nomEntreprise
        );
      }
    } else if (activeTab === 'clients') {
      if (type === 'excel') {
        exportToExcel(
          fileBase,
          'Clients',
          data.clients.map((c) => ({
            ID: c.id,
            Entreprise: c.entreprise,
            Ville: c.ville,
            Secteur: c.secteur,
            Montant: c.montantContrat,
            Inscription: c.dateInscription,
            Statut: c.statut,
          }))
        );
      } else {
        exportToPdf(
          'Rapport Portefeuille Clients',
          range.label,
          ['ID', 'Client', 'Ville', 'Secteur', 'Montant', 'Statut'],
          data.clients.map((c) => [
            c.id,
            c.entreprise,
            c.ville,
            c.secteur,
            formatCurrency(c.montantContrat, currency),
            c.statut,
          ]),
          fileBase,
          data.settings.nomEntreprise
        );
      }
    } else if (activeTab === 'staff') {
      if (type === 'excel') {
        exportToExcel(
          fileBase,
          'Personnel',
          data.staff.map((s) => ({
            ID: s.id,
            Nom: `${s.prenom} ${s.nom}`,
            Poste: s.poste,
            Département: s.departement,
            Contrat: s.typeContrat,
            Salaire: s.salaireMensuel,
            Statut: s.statut,
          }))
        );
      } else {
        exportToPdf(
          'Rapport Ressources Humaines',
          range.label,
          ['ID', 'Collaborateur', 'Poste', 'Département', 'Contrat', 'Salaire', 'Statut'],
          data.staff.map((s) => [
            s.id,
            `${s.prenom} ${s.nom}`,
            s.poste,
            s.departement,
            s.typeContrat,
            formatCurrency(s.salaireMensuel, currency),
            s.statut,
          ]),
          fileBase,
          data.settings.nomEntreprise
        );
      }
    } else if (activeTab === 'contracts') {
      if (type === 'excel') {
        exportToExcel(
          fileBase,
          'Contrats',
          data.contracts.map((c) => ({
            ID: c.id,
            Client: clientMap[c.clientId] || '—',
            Montant: c.montantContrat,
            Début: c.dateDebut,
            Fin: c.dateFin,
            Fréquence: c.frequencePaiement,
            Statut: c.statut,
          }))
        );
      } else {
        exportToPdf(
          'Rapport Contrats',
          range.label,
          ['ID', 'Client', 'Montant', 'Début', 'Fin', 'Fréquence', 'Statut'],
          data.contracts.map((c) => [
            c.id,
            clientMap[c.clientId] || '—',
            formatCurrency(c.montantContrat, currency),
            formatDateFr(c.dateDebut),
            formatDateFr(c.dateFin),
            c.frequencePaiement,
            c.statut,
          ]),
          fileBase,
          data.settings.nomEntreprise
        );
      }
    } else {
      if (type === 'excel') {
        exportToExcel(
          fileBase,
          'Paiements',
          data.payments.map((p) => ({
            Référence: p.reference,
            Client: clientMap[p.clientId] || '—',
            Montant: p.montant,
            Échéance: p.dateEcheance,
            Paiement: p.datePaiement || '—',
            Méthode: p.methode,
            Statut: p.statut,
          }))
        );
      } else {
        exportToPdf(
          'Rapport Paiements',
          range.label,
          ['Référence', 'Client', 'Montant', 'Échéance', 'Méthode', 'Statut'],
          data.payments.map((p) => [
            p.reference,
            clientMap[p.clientId] || '—',
            formatCurrency(p.montant, currency),
            formatDateFr(p.dateEcheance),
            p.methode,
            p.statut,
          ]),
          fileBase,
          data.settings.nomEntreprise
        );
      }
    }
    notify(`Rapport exporté en ${type.toUpperCase()}`);
  };

  const summaryItems = [
    { label: 'Chiffre d’affaires', value: formatCurrency(metrics.totalRevenue, currency), delta: formatPercent(metrics.totalRevenueDelta) },
    { label: 'Revenus encaissés', value: formatCurrency(metrics.collectedRevenue, currency), delta: formatPercent(metrics.collectedRevenueDelta) },
    { label: 'Paiements en attente', value: formatCurrency(metrics.pendingPayments, currency), delta: `${metrics.pendingPaymentsCount} échéance(s)` },
    { label: 'Taux de croissance', value: formatPercent(metrics.revenueGrowthRate), delta: range.label },
  ];

  const activePayroll = data.staff
    .filter((s) => s.statut === 'Actif')
    .reduce((acc, s) => acc + s.salaireMensuel, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Rapports & Analyses
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Synthèses consolidées exportables en Excel et PDF · Période : {range.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PeriodFilterBar />
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131F3B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
            Exporter Excel
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Exporter PDF
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryItems.map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-4"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</div>
            <div className="mt-1 text-xl font-display font-bold font-mono text-[#101B35] dark:text-white tabular-nums">
              {item.value}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.delta}</div>
          </div>
        ))}
      </div>

      {/* Report tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#131F3B] border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
        {REPORT_TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#2563EB] text-[#101B35] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Interactive chart for Revenue / Growth / Packs */}
      {(activeTab === 'revenue' || activeTab === 'growth') && (
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white mb-4">
            {activeTab === 'revenue'
              ? 'Courbe comparative du chiffre d’affaires et des encaissements'
              : 'Analyse de croissance mensuelle'}
          </h2>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradCA" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradEnc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A34A" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisTextColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisTextColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: tooltipBg, color: tooltipColor, borderRadius: 10, border: '1px solid rgba(148,163,184,0.28)', fontSize: 12 }}
                  formatter={(v, name) => [
                    formatCurrency(Number(v || 0), currency),
                    name === 'caGenere' ? 'CA généré' : 'Revenus encaissés',
                  ]}
                />
                <Area type="monotone" dataKey="caGenere" stroke="#2563EB" strokeWidth={2.5} fill="url(#gradCA)" />
                <Area type="monotone" dataKey="revenusEncaisses" stroke="#16A34A" strokeWidth={2.5} fill="url(#gradEnc)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {activeTab === 'packs' && (
        <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white mb-4">
            Volume de revenus par pack
          </h2>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={packDist} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fill: axisTextColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisTextColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: tooltipBg, color: tooltipColor, borderRadius: 10, border: '1px solid rgba(148,163,184,0.28)', fontSize: 12 }}
                  formatter={(v) => [formatCurrency(Number(v || 0), currency), 'Revenus']}
                />
                <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {packDist.map((p) => (
                    <Cell key={p.id} fill={p.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Summary table for active report */}
      <div className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-display font-bold text-[#101B35] dark:text-white">
            Tableau récapitulatif
          </h3>
          {activeTab === 'staff' && (
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Masse salariale active : {formatCurrency(activePayroll, currency)}/mois
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          {(activeTab === 'revenue' || activeTab === 'growth') && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">Mois</th>
                  <th className="py-3 px-4 text-right">CA généré</th>
                  <th className="py-3 px-4 text-right">Revenus encaissés</th>
                  <th className="py-3 px-4 text-right">Période préc.</th>
                  <th className="py-3 px-4 text-right">Nouveaux clients</th>
                  <th className="py-3 px-4 text-right">Contrats signés</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono text-xs tabular-nums">
                {monthlySeries.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-sans text-sm font-medium text-[#101B35] dark:text-white">{m.label} 2026</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#101B35] dark:text-white">{formatCurrency(m.caGenere, currency)}</td>
                    <td className="py-3 px-4 text-right text-[#16A34A] dark:text-emerald-400">{formatCurrency(m.revenusEncaisses, currency)}</td>
                    <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400">{formatCurrency(m.periodePrecedente, currency)}</td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-200">{m.nouveauxClients}</td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-200">{m.contratsSignes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'packs' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">Pack</th>
                  <th className="py-3 px-4 text-right">Clients</th>
                  <th className="py-3 px-4 text-right">Part clients</th>
                  <th className="py-3 px-4 text-right">CA généré</th>
                  <th className="py-3 px-4 text-right">Part CA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {packDist.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold text-[#101B35] dark:text-white">{p.name}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{p.clients}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{p.percentage.toFixed(1).replace('.', ',')}%</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">{formatCurrency(p.revenue, currency)}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{p.revenuePercentage.toFixed(1).replace('.', ',')}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'clients' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Ville</th>
                  <th className="py-3 px-4">Secteur</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.clients.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{c.id}</td>
                    <td className="py-3 px-4 font-semibold text-[#101B35] dark:text-white">{c.entreprise}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{c.ville}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{c.secteur}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">{formatCurrency(c.montantContrat, currency)}</td>
                    <td className="py-3 px-4"><StatusLabel status={c.statut} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'staff' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Collaborateur</th>
                  <th className="py-3 px-4">Poste</th>
                  <th className="py-3 px-4">Département</th>
                  <th className="py-3 px-4 text-right">Salaire</th>
                  <th className="py-3 px-4">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.staff.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{s.id}</td>
                    <td className="py-3 px-4 font-semibold text-[#101B35] dark:text-white">{s.prenom} {s.nom}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{s.poste}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{s.departement}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">{formatCurrency(s.salaireMensuel, currency)}</td>
                    <td className="py-3 px-4"><StatusLabel status={s.statut} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'contracts' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">Contrat</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Début</th>
                  <th className="py-3 px-4">Fin</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.contracts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono text-xs font-semibold">{c.id}</td>
                    <td className="py-3 px-4 font-medium text-[#101B35] dark:text-white">{clientMap[c.clientId] || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">{formatDateFr(c.dateDebut)}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">{formatDateFr(c.dateFin)}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">{formatCurrency(c.montantContrat, currency)}</td>
                    <td className="py-3 px-4"><StatusLabel status={c.statut} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'payments' && (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-[#0E172E] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">Référence</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Échéance</th>
                  <th className="py-3 px-4">Méthode</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs font-semibold">{p.reference}</td>
                    <td className="py-3 px-4 font-medium text-[#101B35] dark:text-white">{clientMap[p.clientId] || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">{formatDateFr(p.dateEcheance)}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.methode}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">{formatCurrency(p.montant, currency)}</td>
                    <td className="py-3 px-4"><StatusLabel status={p.statut} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
