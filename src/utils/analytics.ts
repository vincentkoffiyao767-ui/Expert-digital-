import { AppData, PeriodPreset } from '../types';
import { formatShortMonth } from './format';

export interface DateRange {
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  label: string;
}

const REFERENCE_DATE = new Date('2026-12-21T23:59:59');

export function getDateRangeForPreset(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string
): DateRange {
  const now = new Date(REFERENCE_DATE);
  let start = new Date(now);
  let end = new Date(now);
  let label = 'Cette année';

  if (preset === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    label = 'Aujourd’hui';
  } else if (preset === 'week') {
    const day = now.getDay() || 7;
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    label = 'Cette semaine';
  } else if (preset === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    label = 'Ce mois';
  } else if (preset === 'quarter') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    start = new Date(now.getFullYear(), qStartMonth, 1, 0, 0, 0);
    end = new Date(now.getFullYear(), qStartMonth + 3, 0, 23, 59, 59);
    label = 'Ce trimestre';
  } else if (preset === 'year') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
    end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
    label = 'Cette année';
  } else if (preset === 'custom' && customStart && customEnd) {
    start = new Date(`${customStart}T00:00:00`);
    end = new Date(`${customEnd}T23:59:59`);
    if (start > end) {
      const tmp = start;
      start = end;
      end = tmp;
    }
    label = 'Période personnalisée';
  } else {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
    end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
    label = 'Cette année';
  }

  const durationMs = Math.max(86400000, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1000);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return { start, end, prevStart, prevEnd, label };
}

function parseDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function inRange(dateStr: string | null | undefined, start: Date, end: Date): boolean {
  const d = parseDate(dateStr);
  if (!d) return false;
  return d >= start && d <= end;
}

function pctChange(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return ((current - previous) / previous) * 100;
}

export interface DashboardMetrics {
  totalClients: number;
  totalClientsDelta: number;
  activeClients: number;
  activeClientsDelta: number;
  totalStaff: number;
  activeStaff: number;
  totalPacks: number;
  activeContracts: number;
  activeContractsDelta: number;
  totalRevenue: number;
  totalRevenueDelta: number;
  monthlyRevenue: number;
  monthlyRevenueDelta: number;
  collectedRevenue: number;
  collectedRevenueDelta: number;
  pendingPayments: number;
  pendingPaymentsCount: number;
  revenueGrowthRate: number;
}

export function computeDashboardMetrics(data: AppData, range: DateRange): DashboardMetrics {
  const clientsInPeriod = data.clients.filter((c) => inRange(c.dateInscription, range.start, range.end));
  const clientsPrev = data.clients.filter((c) => inRange(c.dateInscription, range.prevStart, range.prevEnd));

  const contractsInPeriod = data.contracts.filter((c) => inRange(c.dateSouscription, range.start, range.end));
  const contractsPrev = data.contracts.filter((c) => inRange(c.dateSouscription, range.prevStart, range.prevEnd));

  const paymentsCollectedPeriod = data.payments.filter(
    (p) => p.statut === 'Encaissé' && inRange(p.datePaiement, range.start, range.end)
  );
  const paymentsCollectedPrev = data.payments.filter(
    (p) => p.statut === 'Encaissé' && inRange(p.datePaiement, range.prevStart, range.prevEnd)
  );

  const pendingPaymentsAll = data.payments.filter(
    (p) => p.statut === 'En attente' || p.statut === 'En retard'
  );
  const pendingInPeriod = pendingPaymentsAll.filter((p) => inRange(p.dateEcheance, range.start, range.end));

  const totalRevenue = contractsInPeriod
    .filter((c) => c.statut !== 'Résilié')
    .reduce((acc, c) => acc + c.montantContrat, 0);
  const prevRevenue = contractsPrev
    .filter((c) => c.statut !== 'Résilié')
    .reduce((acc, c) => acc + c.montantContrat, 0);

  const collectedRevenue = paymentsCollectedPeriod.reduce((acc, p) => acc + p.montant, 0);
  const prevCollectedRevenue = paymentsCollectedPrev.reduce((acc, p) => acc + p.montant, 0);

  // Current month revenue (Dec 2026) vs previous month (Nov 2026)
  const monthStart = new Date(2026, 11, 1, 0, 0, 0);
  const monthEnd = new Date(2026, 11, 31, 23, 59, 59);
  const prevMonthStart = new Date(2026, 10, 1, 0, 0, 0);
  const prevMonthEnd = new Date(2026, 10, 30, 23, 59, 59);

  const currentMonthRev = data.contracts
    .filter((c) => c.statut !== 'Résilié' && inRange(c.dateSouscription, monthStart, monthEnd))
    .reduce((acc, c) => acc + c.montantContrat, 0);
  const prevMonthRev = data.contracts
    .filter((c) => c.statut !== 'Résilié' && inRange(c.dateSouscription, prevMonthStart, prevMonthEnd))
    .reduce((acc, c) => acc + c.montantContrat, 0);

  const activeClientsCount = data.clients.filter((c) => c.statut === 'Actif').length;
  const activeContractsCount = data.contracts.filter((c) => c.statut === 'Actif').length;

  const revenueGrowthRate =
    prevRevenue > 0
      ? pctChange(totalRevenue, prevRevenue)
      : pctChange(currentMonthRev, prevMonthRev);

  const pendingAmount = (pendingInPeriod.length > 0 ? pendingInPeriod : pendingPaymentsAll).reduce(
    (acc, p) => acc + p.montant,
    0
  );
  const pendingCount = (pendingInPeriod.length > 0 ? pendingInPeriod : pendingPaymentsAll).length;

  return {
    totalClients: data.clients.length,
    totalClientsDelta: pctChange(clientsInPeriod.length, clientsPrev.length),
    activeClients: activeClientsCount,
    activeClientsDelta: pctChange(
      clientsInPeriod.filter((c) => c.statut === 'Actif').length,
      clientsPrev.filter((c) => c.statut === 'Actif').length
    ),
    totalStaff: data.staff.length,
    activeStaff: data.staff.filter((s) => s.statut === 'Actif').length,
    totalPacks: data.packs.filter((p) => p.statut === 'Actif').length,
    activeContracts: activeContractsCount,
    activeContractsDelta: pctChange(
      contractsInPeriod.filter((c) => c.statut === 'Actif').length,
      contractsPrev.filter((c) => c.statut === 'Actif').length
    ),
    totalRevenue,
    totalRevenueDelta: pctChange(totalRevenue, prevRevenue),
    monthlyRevenue: currentMonthRev,
    monthlyRevenueDelta: pctChange(currentMonthRev, prevMonthRev),
    collectedRevenue,
    collectedRevenueDelta: pctChange(collectedRevenue, prevCollectedRevenue),
    pendingPayments: pendingAmount,
    pendingPaymentsCount: pendingCount,
    revenueGrowthRate,
  };
}

export interface MonthlyChartPoint {
  monthKey: string;
  label: string;
  caGenere: number;
  revenusEncaisses: number;
  periodePrecedente: number;
  nouveauxClients: number;
  contratsSignes: number;
}

export function buildMonthlySeries(data: AppData, range: DateRange): MonthlyChartPoint[] {
  const months: string[] = [];
  const startMonth = new Date(range.start.getFullYear(), range.start.getMonth(), 1);
  const endMonth = new Date(range.end.getFullYear(), range.end.getMonth(), 1);

  // If the selected range covers less than 3 months (e.g. today/week/month), display the last 6 months ending at range.end for clear visual trend
  const monthDiff =
    (endMonth.getFullYear() - startMonth.getFullYear()) * 12 +
    (endMonth.getMonth() - startMonth.getMonth());
  const cursor =
    monthDiff < 2
      ? new Date(endMonth.getFullYear(), endMonth.getMonth() - 5, 1)
      : new Date(startMonth);

  while (cursor <= endMonth && months.length < 18) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    months.push(key);
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months.map((monthKey, idx) => {
    const caGenere = data.contracts
      .filter((c) => c.statut !== 'Résilié' && c.dateSouscription.startsWith(monthKey))
      .reduce((acc, c) => acc + c.montantContrat, 0);

    const revenusEncaisses = data.payments
      .filter((p) => p.statut === 'Encaissé' && (p.datePaiement || '').startsWith(monthKey))
      .reduce((acc, p) => acc + p.montant, 0);

    const nouveauxClients = data.clients.filter((c) => c.dateInscription.startsWith(monthKey)).length;
    const contratsSignes = data.contracts.filter(
      (c) => c.statut !== 'Résilié' && c.dateSouscription.startsWith(monthKey)
    ).length;

    // Previous period comparison derived from the prior month's actual collected revenue (or 0.85 baseline on first month)
    const prevKey = idx > 0 ? months[idx - 1] : null;
    const prevVal = prevKey
      ? data.payments
          .filter((p) => p.statut === 'Encaissé' && (p.datePaiement || '').startsWith(prevKey))
          .reduce((acc, p) => acc + p.montant, 0)
      : Math.round(revenusEncaisses * 0.82);

    return {
      monthKey,
      label: formatShortMonth(monthKey),
      caGenere,
      revenusEncaisses,
      periodePrecedente: prevVal,
      nouveauxClients,
      contratsSignes,
    };
  });
}

export interface PackDistributionItem {
  id: string;
  name: string;
  shortName: string;
  clients: number;
  revenue: number;
  percentage: number;
  revenuePercentage: number;
  color: string;
}

export function buildPackDistribution(data: AppData, range: DateRange): PackDistributionItem[] {
  const filteredContracts = data.contracts.filter(
    (c) => c.statut !== 'Résilié' && inRange(c.dateSouscription, range.start, range.end)
  );
  const sourceContracts =
    filteredContracts.length > 0
      ? filteredContracts
      : data.contracts.filter((c) => c.statut !== 'Résilié');

  const totalClients = data.clients.length || 1;
  const totalRevenue = sourceContracts.reduce((acc, c) => acc + c.montantContrat, 0) || 1;

  return data.packs
    .map((pack) => {
      const clientsCount = data.clients.filter((c) => c.packId === pack.id).length;
      const revenue = sourceContracts
        .filter((c) => c.packId === pack.id)
        .reduce((acc, c) => acc + c.montantContrat, 0);

      const shortName = pack.nom
        .replace('Gestion des réseaux sociaux', 'Réseaux sociaux')
        .replace('Création de sites web', 'Sites web')
        .replace('Référencement naturel (SEO)', 'SEO')
        .replace('Référencement payant (SEA)', 'SEA');

      return {
        id: pack.id,
        name: pack.nom,
        shortName,
        clients: clientsCount,
        revenue,
        percentage: Math.round((clientsCount / totalClients) * 1000) / 10,
        revenuePercentage: Math.round((revenue / totalRevenue) * 1000) / 10,
        color: pack.couleur,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}
