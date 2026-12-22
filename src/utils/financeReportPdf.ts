import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CompanySettings } from '../types';
import { formatCurrency, formatDateFr, formatPercent } from './format';

export interface FinancePdfPayload {
  periodLabel: string;
  totalClientRevenues: number;
  totalOtherRevenues: number;
  totalRevenues: number;
  totalExpenses: number;
  netProfit: number;
  netMargin: number;
  pendingRevenues: number;
  pendingExpenses: number;
  revenueByCategory: { name: string; value: number }[];
  expenseByCategory: { name: string; value: number }[];
  monthlyRows: {
    month: string;
    clientRev: number;
    otherRev: number;
    totalRev: number;
    expenses: number;
    profit: number;
    margin: number;
  }[];
  settings: CompanySettings;
}

export function exportFinanceReportPdf(payload: FinancePdfPayload): void {
  const { settings } = payload;
  const currency = settings.devise || 'DH';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  // Branded header
  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, pageWidth, 92, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 92, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.nomEntreprise || 'EXPERT DIGITAL', margin, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`${settings.adresse}, ${settings.ville} · ${settings.email}`, margin, 56);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('COMPTE DE RÉSULTAT', pageWidth - margin, 40, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(147, 197, 253);
  doc.text(
    `Période : ${payload.periodLabel} · Édité le ${formatDateFr(new Date().toISOString().slice(0, 10))}`,
    pageWidth - margin,
    56,
    { align: 'right' }
  );

  // KPI strip
  let y = 118;
  const gap = 10;
  const cardW = (pageWidth - margin * 2 - gap * 3) / 4;
  const kpis: [string, string, [number, number, number]][] = [
    ['REVENUS ENCAISSÉS', formatCurrency(payload.totalRevenues, currency), [22, 163, 74]],
    ['DÉPENSES PAYÉES', formatCurrency(payload.totalExpenses, currency), [220, 38, 38]],
    [
      'BÉNÉFICE NET',
      formatCurrency(payload.netProfit, currency),
      payload.netProfit >= 0 ? [37, 99, 235] : [220, 38, 38],
    ],
    ['MARGE NETTE', formatPercent(payload.netMargin, false), [16, 27, 53]],
  ];

  kpis.forEach(([label, val, color], i) => {
    const x = margin + i * (cardW + gap);
    doc.setFillColor(245, 247, 251);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, 50, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x + 10, y + 18);
    doc.setFontSize(11.5);
    doc.setTextColor(...color);
    doc.text(val, x + 10, y + 36);
  });

  // P&L summary table
  y += 72;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(16, 27, 53);
  doc.text('Synthèse des produits et charges', margin, y);

  const pnlRows: (string | number)[][] = [
    ['PRODUITS D’EXPLOITATION', '', ''],
    ['  Paiements clients encaissés', formatCurrency(payload.totalClientRevenues, currency), ''],
    ...payload.revenueByCategory.map((c) => [
      `  ${c.name}`,
      formatCurrency(c.value, currency),
      payload.totalRevenues > 0
        ? formatPercent((c.value / payload.totalRevenues) * 100, false)
        : '0,0%',
    ]),
    ['TOTAL DES REVENUS', formatCurrency(payload.totalRevenues, currency), '100,0%'],
    ['CHARGES D’EXPLOITATION', '', ''],
    ...payload.expenseByCategory.map((c) => [
      `  ${c.name}`,
      formatCurrency(c.value, currency),
      payload.totalExpenses > 0
        ? formatPercent((c.value / payload.totalExpenses) * 100, false)
        : '0,0%',
    ]),
    ['TOTAL DES DÉPENSES', formatCurrency(payload.totalExpenses, currency), '100,0%'],
    [
      'RÉSULTAT NET (BÉNÉFICE)',
      formatCurrency(payload.netProfit, currency),
      formatPercent(payload.netMargin, false),
    ],
    [
      'Trésorerie prévisionnelle (+ en attente / - engagé)',
      formatCurrency(
        payload.netProfit + payload.pendingRevenues - payload.pendingExpenses,
        currency
      ),
      '—',
    ],
  ];

  autoTable(doc, {
    startY: y + 8,
    head: [['Poste financier', 'Montant', 'Part / Marge']],
    body: pnlRows,
    styles: {
      fontSize: 8,
      cellPadding: 5.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: { fillColor: [16, 27, 53], textColor: [255, 255, 255], fontStyle: 'bold' },
    didParseCell: (data) => {
      const raw = data.row.raw;
      const label = Array.isArray(raw) ? String(raw[0] ?? '') : '';
      if (
        label === 'PRODUITS D’EXPLOITATION' ||
        label === 'CHARGES D’EXPLOITATION' ||
        label.startsWith('TOTAL ') ||
        label.startsWith('RÉSULTAT NET')
      ) {
        data.cell.styles.fontStyle = 'bold';
        if (label.startsWith('RÉSULTAT NET')) {
          data.cell.styles.fillColor = [239, 246, 255];
          data.cell.styles.textColor =
            payload.netProfit >= 0 ? [37, 99, 235] : [220, 38, 38];
        } else if (label.startsWith('TOTAL ')) {
          data.cell.styles.fillColor = [248, 250, 252];
        } else {
          data.cell.styles.fillColor = [241, 245, 249];
        }
      }
    },
    margin: { left: margin, right: margin },
  });

  // Monthly breakdown table
  const afterPnlY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 200;
  let monthlyY = afterPnlY + 24;
  if (monthlyY + 140 > pageHeight) {
    doc.addPage();
    monthlyY = 48;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(16, 27, 53);
  doc.text('Détail mensuel', margin, monthlyY);

  autoTable(doc, {
    startY: monthlyY + 8,
    head: [['Mois', 'Clients', 'Autres rev.', 'Total rev.', 'Dépenses', 'Bénéfice', 'Marge']],
    body: payload.monthlyRows.map((r) => [
      r.month,
      formatCurrency(r.clientRev, currency),
      formatCurrency(r.otherRev, currency),
      formatCurrency(r.totalRev, currency),
      formatCurrency(r.expenses, currency),
      formatCurrency(r.profit, currency),
      formatPercent(r.margin, false),
    ]),
    styles: {
      fontSize: 7.8,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: margin, right: margin },
  });

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings.nomEntreprise} · Direction Générale : ${settings.adminNom} · ICE : ${settings.ice || '—'}`,
    pageWidth / 2,
    pageHeight - 22,
    { align: 'center' }
  );

  doc.save(`Compte_Resultat_${payload.periodLabel.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`);
}
