import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Building2,
  UserCheck,
  Users,
  Package,
  FileSignature,
  Wallet,
  CalendarRange,
  CheckCircle2,
  Clock,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  ComposedChart,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  getDateRangeForPreset,
  computeDashboardMetrics,
  buildMonthlySeries,
  buildPackDistribution,
} from '../utils/analytics';
import { formatCurrency, formatNumber, formatPercent } from '../utils/format';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { PeriodFilterBar } from '../components/dashboard/PeriodFilterBar';

interface KpiItem {
  id: string;
  title: string;
  value: number;
  format: (v: number) => string;
  delta: number | null;
  comparison: string;
  icon: React.ComponentType<{ className?: string }>;
  accentText: string;
  accentBg: string;
}

const CHART_TOOLTIP_STYLE = {
  borderRadius: '10px',
  border: '1px solid rgba(148,163,184,0.28)',
  boxShadow: '0 10px 25px -5px rgba(16, 27, 53, 0.14)',
  padding: '10px 12px',
  fontSize: '12px',
};

export const Dashboard: React.FC = () => {
  const { data, isLoading, darkMode, periodPreset, customStart, customEnd } = useApp();

  // Interactive legend toggle states
  const [revSeries, setRevSeries] = useState({
    revenusEncaisses: true,
    caGenere: true,
    periodePrecedente: true,
  });
  const [perfSeries, setPerfSeries] = useState({
    caGenere: true,
    revenusEncaisses: true,
    contratsSignes: true,
  });

  const range = useMemo(
    () => getDateRangeForPreset(periodPreset, customStart, customEnd),
    [periodPreset, customStart, customEnd]
  );

  const metrics = useMemo(() => computeDashboardMetrics(data, range), [data, range]);
  const monthlySeries = useMemo(() => buildMonthlySeries(data, range), [data, range]);
  const packDist = useMemo(() => buildPackDistribution(data, range), [data, range]);

  const currency = data.settings.devise || 'DH';
  const gridColor = darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)';
  const axisTextColor = darkMode ? '#94A3B8' : '#64748B';
  const tooltipBg = darkMode ? '#131F3B' : '#FFFFFF';
  const tooltipColor = darkMode ? '#F1F5F9' : '#101B35';

  const kpis: KpiItem[] = [
    {
      id: 'clients-total',
      title: 'Clients totaux',
      value: metrics.totalClients,
      format: formatNumber,
      delta: metrics.totalClientsDelta,
      comparison: 'vs période préc.',
      icon: Building2,
      accentText: 'text-[#2563EB] dark:text-blue-400',
      accentBg: 'bg-blue-50 dark:bg-blue-950/50',
    },
    {
      id: 'clients-actifs',
      title: 'Clients actifs',
      value: metrics.activeClients,
      format: formatNumber,
      delta: metrics.activeClientsDelta,
      comparison: 'en portefeuille',
      icon: UserCheck,
      accentText: 'text-[#16A34A] dark:text-emerald-400',
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      id: 'staff-total',
      title: 'Effectif total',
      value: metrics.totalStaff,
      format: formatNumber,
      delta: null,
      comparison: `${metrics.activeStaff} actifs`,
      icon: Users,
      accentText: 'text-[#101B35] dark:text-slate-200',
      accentBg: 'bg-slate-100 dark:bg-slate-800',
    },
    {
      id: 'packs-count',
      title: 'Packs actifs',
      value: metrics.totalPacks,
      format: formatNumber,
      delta: null,
      comparison: `${data.packs.length} au catalogue`,
      icon: Package,
      accentText: 'text-[#2563EB] dark:text-blue-400',
      accentBg: 'bg-blue-50 dark:bg-blue-950/50',
    },
    {
      id: 'contracts-active',
      title: 'Contrats actifs',
      value: metrics.activeContracts,
      format: formatNumber,
      delta: metrics.activeContractsDelta,
      comparison: 'vs période préc.',
      icon: FileSignature,
      accentText: 'text-[#16A34A] dark:text-emerald-400',
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      id: 'ca-total',
      title: 'Chiffre d’affaires total',
      value: metrics.totalRevenue,
      format: (v) => formatCurrency(v, currency),
      delta: metrics.totalRevenueDelta,
      comparison: range.label.toLowerCase(),
      icon: Wallet,
      accentText: 'text-[#2563EB] dark:text-blue-400',
      accentBg: 'bg-blue-50 dark:bg-blue-950/50',
    },
    {
      id: 'ca-mensuel',
      title: 'CA mensuel (déc.)',
      value: metrics.monthlyRevenue,
      format: (v) => formatCurrency(v, currency),
      delta: metrics.monthlyRevenueDelta,
      comparison: 'vs nov. 2026',
      icon: CalendarRange,
      accentText: 'text-[#101B35] dark:text-slate-200',
      accentBg: 'bg-slate-100 dark:bg-slate-800',
    },
    {
      id: 'revenus-encaisses',
      title: 'Revenus encaissés',
      value: metrics.collectedRevenue,
      format: (v) => formatCurrency(v, currency),
      delta: metrics.collectedRevenueDelta,
      comparison: range.label.toLowerCase(),
      icon: CheckCircle2,
      accentText: 'text-[#16A34A] dark:text-emerald-400',
      accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      id: 'paiements-attente',
      title: 'Paiements en attente',
      value: metrics.pendingPayments,
      format: (v) => formatCurrency(v, currency),
      delta: null,
      comparison: `${metrics.pendingPaymentsCount} échéance(s)`,
      icon: Clock,
      accentText: 'text-[#D97706] dark:text-amber-400',
      accentBg: 'bg-amber-50 dark:bg-amber-950/50',
    },
    {
      id: 'taux-croissance',
      title: 'Croissance du CA',
      value: metrics.revenueGrowthRate,
      format: (v) => formatPercent(v),
      delta: metrics.revenueGrowthRate,
      comparison: 'vs période préc.',
      icon: TrendingUp,
      accentText:
        metrics.revenueGrowthRate >= 0
          ? 'text-[#16A34A] dark:text-emerald-400'
          : 'text-[#DC2626] dark:text-red-400',
      accentBg:
        metrics.revenueGrowthRate >= 0
          ? 'bg-emerald-50 dark:bg-emerald-950/50'
          : 'bg-red-50 dark:bg-red-950/50',
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-80 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="h-80 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page header & global period filter */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-[#101B35] dark:text-white">
            Tableau de bord
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {data.settings.slogan} · Période analysée : {range.label}
          </p>
        </div>
        <PeriodFilterBar />
      </div>

      {/* 10 Dynamic KPI Cards */}
      <section aria-label="Indicateurs clés de performance" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          const isPositive = kpi.delta !== null && kpi.delta >= 0;
          return (
            <motion.div
              key={kpi.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
                  {kpi.title}
                </span>
                <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${kpi.accentBg} ${kpi.accentText}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div>
                <div className="text-xl font-display font-bold text-[#101B35] dark:text-white tracking-tight">
                  <AnimatedCounter value={kpi.value} format={kpi.format} />
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                  {kpi.delta !== null ? (
                    <span
                      className={`inline-flex items-center font-semibold tabular-nums ${
                        isPositive
                          ? 'text-[#16A34A] dark:text-emerald-400'
                          : 'text-[#DC2626] dark:text-red-400'
                      }`}
                    >
                      {isPositive ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {formatPercent(kpi.delta)}
                    </span>
                  ) : null}
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    {kpi.comparison}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </section>

      {/* Row 1: Chart 1 (Revenue Line) + Chart 2 (Clients by Pack Doughnut) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* GRAPHIQUE 1 : ÉVOLUTION DU CHIFFRE D'AFFAIRES */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          className="xl:col-span-2 rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
                Évolution du chiffre d’affaires
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Comparaison mensuelle en {currency} · Cliquez sur une série pour l’afficher ou la masquer
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {[
                { key: 'caGenere' as const, label: 'CA généré', color: '#2563EB' },
                { key: 'revenusEncaisses' as const, label: 'Encaissé', color: '#16A34A' },
                { key: 'periodePrecedente' as const, label: 'Période préc.', color: '#94A3B8' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() =>
                    setRevSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))
                  }
                  className={`inline-flex items-center gap-1.5 font-medium transition-opacity cursor-pointer whitespace-nowrap ${
                    revSeries[s.key] ? 'opacity-100 text-slate-700 dark:text-slate-200' : 'opacity-40 line-through text-slate-400'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisTextColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: axisTextColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{ ...CHART_TOOLTIP_STYLE, backgroundColor: tooltipBg, color: tooltipColor }}
                  formatter={(value, name) => [
                    formatCurrency(Number(value || 0), currency),
                    name === 'caGenere'
                      ? 'CA généré'
                      : name === 'revenusEncaisses'
                      ? 'Revenus encaissés'
                      : 'Période précédente',
                  ]}
                />
                {revSeries.caGenere && (
                  <Line
                    type="monotone"
                    dataKey="caGenere"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#2563EB', strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                    animationDuration={750}
                  />
                )}
                {revSeries.revenusEncaisses && (
                  <Line
                    type="monotone"
                    dataKey="revenusEncaisses"
                    stroke="#16A34A"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#16A34A', strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                    animationDuration={850}
                  />
                )}
                {revSeries.periodePrecedente && (
                  <Line
                    type="monotone"
                    dataKey="periodePrecedente"
                    stroke="#94A3B8"
                    strokeWidth={1.8}
                    strokeDasharray="5 5"
                    dot={false}
                    animationDuration={900}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* GRAPHIQUE 2 : RÉPARTITION DES CLIENTS PAR PACK */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.14 }}
          className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 p-5 flex flex-col"
        >
          <div className="mb-3">
            <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
              Clients par pack
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Répartition des {data.clients.length} comptes enregistrés
            </p>
          </div>

          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={packDist}
                  dataKey="clients"
                  nameKey="shortName"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={3}
                  animationDuration={800}
                >
                  {packDist.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ ...CHART_TOOLTIP_STYLE, backgroundColor: tooltipBg, color: tooltipColor }}
                  formatter={(value, _name, item) => [
                    `${value} client(s) (${item.payload.percentage}%)`,
                    item.payload.name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-auto space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            {packDist.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-xs gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-700 dark:text-slate-200 truncate font-medium">
                    {item.shortName}
                  </span>
                </div>
                <span className="tabular-nums font-semibold text-[#101B35] dark:text-white whitespace-nowrap">
                  {item.clients} · {item.percentage.toFixed(1).replace('.', ',')}%
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Row 2: Chart 3 (Acquisition) + Chart 4 (Commercial Performance) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* GRAPHIQUE 3 : ACQUISITION DES CLIENTS */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.18 }}
          className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 p-5"
        >
          <div className="mb-5">
            <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
              Acquisition des clients
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Nombre de nouveaux clients inscrits par mois
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisTextColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisTextColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: darkMode ? 'rgba(37,99,235,0.12)' : 'rgba(37,99,235,0.06)' }}
                  contentStyle={{ ...CHART_TOOLTIP_STYLE, backgroundColor: tooltipBg, color: tooltipColor }}
                  formatter={(val) => [`${val} nouveau(x) client(s)`, 'Acquisition']}
                />
                <Bar
                  dataKey="nouveauxClients"
                  fill="#2563EB"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={36}
                  animationDuration={750}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* GRAPHIQUE 4 : PERFORMANCE COMMERCIALE */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.22 }}
          className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
                Performance commerciale
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Contrats signés, CA généré et encaissements mensuels
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {[
                { key: 'caGenere' as const, label: 'CA généré', color: '#101B35' },
                { key: 'revenusEncaisses' as const, label: 'Encaissé', color: '#16A34A' },
                { key: 'contratsSignes' as const, label: 'Contrats', color: '#F59E0B' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() =>
                    setPerfSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))
                  }
                  className={`inline-flex items-center gap-1.5 font-medium transition-opacity cursor-pointer whitespace-nowrap ${
                    perfSeries[s.key]
                      ? 'opacity-100 text-slate-700 dark:text-slate-200'
                      : 'opacity-40 line-through text-slate-400'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlySeries} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisTextColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: axisTextColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fill: axisTextColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ ...CHART_TOOLTIP_STYLE, backgroundColor: tooltipBg, color: tooltipColor }}
                  formatter={(value, name) => {
                    if (name === 'contratsSignes') return [`${value} contrat(s)`, 'Contrats signés'];
                    if (name === 'caGenere') return [formatCurrency(Number(value || 0), currency), 'CA généré'];
                    return [formatCurrency(Number(value || 0), currency), 'Revenus encaissés'];
                  }}
                />
                {perfSeries.caGenere && (
                  <Bar
                    yAxisId="left"
                    dataKey="caGenere"
                    fill={darkMode ? '#3B82F6' : '#101B35'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                    animationDuration={750}
                  />
                )}
                {perfSeries.revenusEncaisses && (
                  <Bar
                    yAxisId="left"
                    dataKey="revenusEncaisses"
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                    animationDuration={850}
                  />
                )}
                {perfSeries.contratsSignes && (
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="contratsSignes"
                    stroke="#F59E0B"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#F59E0B', strokeWidth: 0 }}
                    animationDuration={900}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {/* Row 3: Chart 5 (Horizontal Revenue by Service) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.26 }}
        className="rounded-xl bg-white dark:bg-[#131F3B] border border-slate-200/90 dark:border-slate-800 p-5"
      >
        <div className="mb-5">
          <h2 className="text-base font-display font-bold text-[#101B35] dark:text-white">
            Répartition des revenus par service
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Classement des packs selon le chiffre d’affaires contractuel ({range.label.toLowerCase()})
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3 h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={packDist}
                layout="vertical"
                margin={{ top: 0, right: 24, left: 8, bottom: 0 }}
              >
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: axisTextColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={120}
                  tick={{ fill: axisTextColor, fontSize: 12, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: darkMode ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                  contentStyle={{ ...CHART_TOOLTIP_STYLE, backgroundColor: tooltipBg, color: tooltipColor }}
                  formatter={(value, _name, item) => [
                    `${formatCurrency(Number(value || 0), currency)} (${item.payload.revenuePercentage}%)`,
                    item.payload.name,
                  ]}
                />
                <Bar dataKey="revenue" radius={[0, 6, 6, 0]} barSize={26} animationDuration={850}>
                  {packDist.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {packDist.map((item, idx) => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-[#101B35] dark:text-slate-100 truncate">
                    {idx + 1}. {item.name}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {formatCurrency(item.revenue, currency)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(4, item.revenuePercentage)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {item.revenuePercentage.toFixed(1).replace('.', ',')}% du CA · {item.clients} client(s)
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
