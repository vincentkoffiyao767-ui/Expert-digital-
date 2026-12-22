export function formatCurrency(value: number, currency = 'DH'): string {
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
  return `${formatted} ${currency}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatPercent(value: number, showSign = true): string {
  const rounded = Math.round(value * 10) / 10;
  const sign = showSign && rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1).replace('.', ',')}%`;
}

export function formatDateFr(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatShortMonth(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  const d = new Date(Number(year), Number(month) - 1, 1);
  const label = new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(d);
  return label.charAt(0).toUpperCase() + label.slice(1).replace('.', '');
}

export function getInitials(first: string, last: string): string {
  const a = (first || '').trim().charAt(0);
  const b = (last || '').trim().charAt(0);
  return (a + b).toUpperCase() || 'ED';
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function generateNextId(prefix: string, existingIds: string[], pad = 3): string {
  let max = 0;
  for (const id of existingIds) {
    const match = id.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > max) max = num;
    }
  }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}
