import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Client, CompanySettings, Invoice } from '../types';
import { formatCurrency, formatDateFr } from './format';
import { computeLineNetHT, computeQuoteTotals } from './quotePdf';

export function exportInvoiceToPdf(
  invoice: Invoice,
  client: Client | undefined,
  settings: CompanySettings
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const currency = settings.devise || 'DH';
  const totals = computeQuoteTotals(invoice);
  const resteAPayer = Math.max(0, totals.totalTTC - (invoice.montantPaye || 0));

  // Header navy band
  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, pageWidth, 108, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 108, pageWidth, 4, 'F');

  // Company identity
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(settings.nomEntreprise || 'EXPERT DIGITAL', margin, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(settings.slogan || 'Votre croissance digitale, notre expertise.', margin, 58);

  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`${settings.adresse}, ${settings.ville}`, margin, 76);
  doc.text(`${settings.telephone}  ·  ${settings.email}`, margin, 90);

  // FACTURE label
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('FACTURE', pageWidth - margin, 44, { align: 'right' });

  doc.setFontSize(10.5);
  doc.setTextColor(147, 197, 253);
  doc.text(invoice.id, pageWidth - margin, 62, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Émise le : ${formatDateFr(invoice.dateEmission)}`, pageWidth - margin, 78, { align: 'right' });
  doc.text(`Échéance : ${formatDateFr(invoice.dateEcheance)}`, pageWidth - margin, 91, { align: 'right' });

  // Client & Invoice reference cards
  let y = 136;
  const colW = (pageWidth - margin * 2 - 20) / 2;

  doc.setFillColor(245, 247, 251);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, colW, 92, 6, 6, 'FD');
  doc.roundedRect(margin + colW + 20, y, colW, 92, 6, 6, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('FACTURÉ À', margin + 14, y + 18);

  doc.setTextColor(16, 27, 53);
  doc.setFontSize(11);
  doc.text(client?.entreprise || 'Client', margin + 14, y + 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (client) {
    doc.text(`${client.prenomResponsable} ${client.nomResponsable}`, margin + 14, y + 51);
    doc.text(`${client.adresse || ''} ${client.ville || ''}`.trim(), margin + 14, y + 64);
    doc.text(`${client.telephone}  ·  ${client.email}`, margin + 14, y + 77);
  }

  const rx = margin + colW + 20 + 14;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('INFORMATIONS DE FACTURATION', rx, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Statut : ${invoice.statut}`, rx, y + 36);
  doc.text(`ICE Agence : ${settings.ice || '—'}`, rx, y + 51);
  doc.text(`Mode de règlement : ${invoice.methodePaiement}`, rx, y + 64);
  const refParts = [
    invoice.contractId ? `Contrat ${invoice.contractId}` : '',
    invoice.quoteId ? `Devis ${invoice.quoteId}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  doc.text(`Référence : ${refParts || 'Facturation directe'}`, rx, y + 77);

  // Subject
  y += 112;
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Objet : ${invoice.objet}`, margin, y);

  // Line items table
  autoTable(doc, {
    startY: y + 14,
    head: [['Désignation & Prestations', 'Qté', 'P.U. HT', 'Remise', 'Total HT']],
    body: invoice.items.map((item) => [
      item.description ? `${item.designation}\n${item.description}` : item.designation,
      String(item.quantite),
      formatCurrency(item.prixUnitaire, currency),
      item.remisePourcent > 0 ? `${item.remisePourcent}%` : '—',
      formatCurrency(
        computeLineNetHT(item.quantite, item.prixUnitaire, item.remisePourcent),
        currency
      ),
    ]),
    styles: {
      fontSize: 8.5,
      cellPadding: 8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      valign: 'top',
    },
    headStyles: {
      fillColor: [16, 27, 53],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 42, halign: 'center' },
      2: { cellWidth: 82, halign: 'right' },
      3: { cellWidth: 52, halign: 'right' },
      4: { cellWidth: 92, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: margin, right: margin },
  });

  const tableEndY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 120;
  let totalsY = tableEndY + 20;
  if (totalsY + 180 > pageHeight) {
    doc.addPage();
    totalsY = 48;
  }

  const boxW = 232;
  const boxX = pageWidth - margin - boxW;

  const summaryRows: [string, string][] = [
    ['Sous-total brut HT', formatCurrency(totals.sousTotalBrut, currency)],
  ];
  if (totals.remiseLignes > 0) {
    summaryRows.push(['Remises lignes', `- ${formatCurrency(totals.remiseLignes, currency)}`]);
  }
  if (invoice.remiseGlobalePourcent > 0) {
    summaryRows.push([
      `Remise globale (${invoice.remiseGlobalePourcent}%)`,
      `- ${formatCurrency(totals.remiseGlobale, currency)}`,
    ]);
  }
  summaryRows.push(['Total HT', formatCurrency(totals.totalHT, currency)]);
  summaryRows.push([`TVA (${invoice.tvaPourcent}%)`, formatCurrency(totals.montantTVA, currency)]);

  let lineY = totalsY;
  doc.setFontSize(9);
  summaryRows.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(lbl, boxX + 8, lineY + 12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 27, 53);
    doc.text(val, boxX + boxW - 8, lineY + 12, { align: 'right' });
    lineY += 18;
  });

  // Total TTC bar
  doc.setFillColor(16, 27, 53);
  doc.roundedRect(boxX, lineY + 4, boxW, 28, 5, 5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL TTC', boxX + 12, lineY + 22);
  doc.text(formatCurrency(totals.totalTTC, currency), boxX + boxW - 12, lineY + 22, { align: 'right' });

  lineY += 42;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(22, 163, 74);
  doc.text('Montant réglé', boxX + 8, lineY + 10);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(invoice.montantPaye || 0, currency), boxX + boxW - 8, lineY + 10, { align: 'right' });

  lineY += 18;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(resteAPayer > 0 ? 220 : 22, resteAPayer > 0 ? 38 : 163, resteAPayer > 0 ? 38 : 74);
  doc.text('Reste à payer', boxX + 8, lineY + 10);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(resteAPayer, currency), boxX + boxW - 8, lineY + 10, { align: 'right' });

  // Conditions & Notes on left
  const leftW = pageWidth - margin * 2 - boxW - 24;
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Conditions de règlement', margin, totalsY + 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const condLines = doc.splitTextToSize(invoice.conditionsPaiement || '—', leftW);
  doc.text(condLines, margin, totalsY + 26);

  if (invoice.notes) {
    const notesY = totalsY + 26 + condLines.length * 12 + 12;
    doc.setTextColor(16, 27, 53);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Mentions & notes', margin, notesY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(invoice.notes, leftW), margin, notesY + 14);
  }

  // Payment status badge (clean flat box)
  const badgeY = Math.max(lineY + 34, totalsY + 120);
  if (badgeY + 40 < pageHeight - 50) {
    const isPaid = invoice.statut === 'Payée';
    const isLate = invoice.statut === 'En retard' || invoice.statut === 'Annulée';
    const fill: [number, number, number] = isPaid
      ? [240, 253, 244]
      : isLate
      ? [254, 242, 242]
      : [239, 246, 255];
    const stroke: [number, number, number] = isPaid
      ? [22, 163, 74]
      : isLate
      ? [220, 38, 38]
      : [37, 99, 235];

    doc.setFillColor(...fill);
    doc.setDrawColor(...stroke);
    doc.setLineWidth(1);
    doc.roundedRect(margin, badgeY, 175, 28, 4, 4, 'FD');
    doc.setTextColor(...stroke);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const stampLabel = isPaid
      ? `FACTURE PAYÉE${invoice.datePaiement ? ` LE ${formatDateFr(invoice.datePaiement).toUpperCase()}` : ''}`
      : `STATUT : ${invoice.statut.toUpperCase()}`;
    doc.text(stampLabel, margin + 87.5, badgeY + 17.5, { align: 'center' });
  }

  // Footer
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings.nomEntreprise} · ${settings.adresse}, ${settings.ville} · ICE : ${settings.ice || '—'} · ${settings.email}`,
    pageWidth / 2,
    pageHeight - 24,
    { align: 'center' }
  );

  doc.save(`${invoice.id}_${(client?.entreprise || 'client').replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`);
}
