import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Client, CompanySettings, Quote, StaffMember } from '../types';
import { formatCurrency, formatDateFr } from './format';

export interface QuoteTotals {
  sousTotalBrut: number;
  remiseLignes: number;
  sousTotalApresLignes: number;
  remiseGlobale: number;
  totalHT: number;
  montantTVA: number;
  totalTTC: number;
}

export function computeQuoteTotals(
  quote: Pick<Quote, 'items' | 'remiseGlobalePourcent' | 'tvaPourcent'>
): QuoteTotals {
  let sousTotalBrut = 0;
  let remiseLignes = 0;

  for (const item of quote.items) {
    const qty = Math.max(0, Number(item.quantite) || 0);
    const pu = Math.max(0, Number(item.prixUnitaire) || 0);
    const disc = Math.min(100, Math.max(0, Number(item.remisePourcent) || 0));
    const brut = qty * pu;
    const rem = brut * (disc / 100);
    sousTotalBrut += brut;
    remiseLignes += rem;
  }

  const sousTotalApresLignes = sousTotalBrut - remiseLignes;
  const globalDiscPct = Math.min(100, Math.max(0, Number(quote.remiseGlobalePourcent) || 0));
  const remiseGlobale = sousTotalApresLignes * (globalDiscPct / 100);
  const totalHT = Math.max(0, sousTotalApresLignes - remiseGlobale);
  const tvaPct = Math.max(0, Number(quote.tvaPourcent) || 0);
  const montantTVA = totalHT * (tvaPct / 100);
  const totalTTC = totalHT + montantTVA;

  return {
    sousTotalBrut,
    remiseLignes,
    sousTotalApresLignes,
    remiseGlobale,
    totalHT,
    montantTVA,
    totalTTC,
  };
}

export function computeLineNetHT(quantite: number, prixUnitaire: number, remisePourcent: number): number {
  const brut = Math.max(0, quantite) * Math.max(0, prixUnitaire);
  const disc = Math.min(100, Math.max(0, remisePourcent));
  return brut * (1 - disc / 100);
}

export function exportQuoteToPdf(
  quote: Quote,
  client: Client | undefined,
  settings: CompanySettings,
  responsable: StaffMember | undefined
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const currency = settings.devise || 'DH';
  const totals = computeQuoteTotals(quote);

  // Header navy band
  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, pageWidth, 108, 'F');

  // Electric blue accent rule under header
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 108, pageWidth, 4, 'F');

  // Company identity (left)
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

  // DEVIS label (right)
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('DEVIS', pageWidth - margin, 44, { align: 'right' });

  doc.setFontSize(10.5);
  doc.setTextColor(147, 197, 253);
  doc.text(quote.id, pageWidth - margin, 62, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Émis le : ${formatDateFr(quote.dateEmission)}`, pageWidth - margin, 78, { align: 'right' });
  doc.text(`Valable jusqu’au : ${formatDateFr(quote.dateValidite)}`, pageWidth - margin, 91, { align: 'right' });

  // Two metadata boxes: Client & Devis details
  let y = 136;
  const colW = (pageWidth - margin * 2 - 20) / 2;

  doc.setFillColor(245, 247, 251);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, colW, 92, 6, 6, 'FD');
  doc.roundedRect(margin + colW + 20, y, colW, 92, 6, 6, 'FD');

  // Client box
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('CLIENT / DESTINATAIRE', margin + 14, y + 18);

  doc.setTextColor(16, 27, 53);
  doc.setFontSize(11);
  doc.text(client?.entreprise || 'Client non renseigné', margin + 14, y + 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (client) {
    doc.text(`À l’attention de : ${client.prenomResponsable} ${client.nomResponsable}`, margin + 14, y + 51);
    doc.text(`${client.adresse || ''} ${client.ville || ''}`.trim(), margin + 14, y + 64);
    doc.text(`${client.telephone}  ·  ${client.email}`, margin + 14, y + 77);
  }

  // Details box
  const rx = margin + colW + 20 + 14;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('RÉFÉRENCES', rx, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Statut : ${quote.statut}`, rx, y + 36);
  doc.text(`ICE : ${settings.ice || '—'}`, rx, y + 51);
  doc.text(
    `Interlocuteur : ${responsable ? `${responsable.prenom} ${responsable.nom}` : settings.adminNom}`,
    rx,
    y + 64
  );
  doc.text(`Site web : ${settings.siteWeb || '—'}`, rx, y + 77);

  // Subject line
  y += 112;
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Objet : ${quote.objet}`, margin, y);

  // Items table
  autoTable(doc, {
    startY: y + 14,
    head: [['Désignation & Prestations', 'Qté', 'P.U. HT', 'Remise', 'Total HT']],
    body: quote.items.map((item) => {
      const descText = item.description
        ? `${item.designation}\n${item.description}`
        : item.designation;
      return [
        descText,
        String(item.quantite),
        formatCurrency(item.prixUnitaire, currency),
        item.remisePourcent > 0 ? `${item.remisePourcent}%` : '—',
        formatCurrency(
          computeLineNetHT(item.quantite, item.prixUnitaire, item.remisePourcent),
          currency
        ),
      ];
    }),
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

  // Totals panel
  const tableEndY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 120;
  let totalsY = tableEndY + 20;
  if (totalsY + 180 > pageHeight) {
    doc.addPage();
    totalsY = 48;
  }

  const boxW = 225;
  const boxX = pageWidth - margin - boxW;

  const summaryRows: [string, string][] = [
    ['Sous-total brut HT', formatCurrency(totals.sousTotalBrut, currency)],
  ];
  if (totals.remiseLignes > 0) {
    summaryRows.push(['Remises lignes', `- ${formatCurrency(totals.remiseLignes, currency)}`]);
  }
  if (quote.remiseGlobalePourcent > 0) {
    summaryRows.push([
      `Remise globale (${quote.remiseGlobalePourcent}%)`,
      `- ${formatCurrency(totals.remiseGlobale, currency)}`,
    ]);
  }
  summaryRows.push(['Total HT', formatCurrency(totals.totalHT, currency)]);
  summaryRows.push([`TVA (${quote.tvaPourcent}%)`, formatCurrency(totals.montantTVA, currency)]);

  let lineY = totalsY;
  doc.setFontSize(9);
  summaryRows.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(lbl, boxX + 8, lineY + 12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 27, 53);
    doc.text(val, boxX + boxW - 8, lineY + 12, { align: 'right' });
    lineY += 19;
  });

  // Highlighted Total TTC band
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(boxX, lineY + 4, boxW, 30, 5, 5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('TOTAL TTC', boxX + 12, lineY + 23);
  doc.text(formatCurrency(totals.totalTTC, currency), boxX + boxW - 12, lineY + 23, { align: 'right' });

  // Payment conditions & Notes on left side
  const leftW = pageWidth - margin * 2 - boxW - 24;
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Conditions de paiement', margin, totalsY + 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const condLines = doc.splitTextToSize(quote.conditionsPaiement || '—', leftW);
  doc.text(condLines, margin, totalsY + 26);

  if (quote.notes) {
    const notesStartY = totalsY + 26 + condLines.length * 12 + 12;
    doc.setTextColor(16, 27, 53);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Notes & observations', margin, notesStartY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(quote.notes, leftW);
    doc.text(noteLines, margin, notesStartY + 14);
  }

  // Signature blocks near bottom
  const sigY = Math.max(lineY + 72, pageHeight - 130);
  if (sigY + 80 <= pageHeight) {
    const sigW = (pageWidth - margin * 2 - 40) / 2;
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(250, 251, 253);
    doc.roundedRect(margin, sigY, sigW, 74, 5, 5, 'FD');
    doc.roundedRect(margin + sigW + 40, sigY, sigW, 74, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(16, 27, 53);
    doc.text(`Pour ${settings.nomEntreprise}`, margin + 12, sigY + 18);
    doc.text('Bon pour accord — Le Client', margin + sigW + 52, sigY + 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(settings.adminNom, margin + 12, sigY + 32);
    doc.text('Signature, cachet et date', margin + sigW + 52, sigY + 32);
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

  doc.save(`${quote.id}_${(client?.entreprise || 'client').replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`);
}
