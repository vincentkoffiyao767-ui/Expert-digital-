import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Client, CompanySettings, Invoice, Payment } from '../types';
import { formatCurrency, formatDateFr } from './format';
import { computeQuoteTotals } from './quotePdf';

export function exportClientStatementPdf(
  client: Client,
  invoices: Invoice[],
  payments: Payment[],
  settings: CompanySettings
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const currency = settings.devise || 'DH';

  const activeInvoices = invoices.filter((f) => f.statut !== 'Annulée' && f.statut !== 'Brouillon');
  const totalDue = activeInvoices.reduce((acc, f) => acc + computeQuoteTotals(f).totalTTC, 0);
  const totalPaidInvoices = activeInvoices.reduce((acc, f) => acc + (f.montantPaye || 0), 0);
  const totalCollectedPayments = payments
    .filter((p) => p.statut === 'Encaissé')
    .reduce((acc, p) => acc + p.montant, 0);
  const paidDisplay = Math.max(totalPaidInvoices, totalCollectedPayments);
  const remaining = Math.max(0, totalDue - totalPaidInvoices);

  // Header
  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, pageWidth, 96, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 96, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.nomEntreprise || 'EXPERT DIGITAL', margin, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`${settings.adresse}, ${settings.ville} · ${settings.telephone}`, margin, 58);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text('RELEVÉ DE PAIEMENTS', pageWidth - margin, 42, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(147, 197, 253);
  doc.text(`Édité le ${formatDateFr(new Date().toISOString().slice(0, 10))}`, pageWidth - margin, 58, { align: 'right' });

  // Client block
  let y = 126;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('COMPTE CLIENT', margin, y);

  doc.setTextColor(16, 27, 53);
  doc.setFontSize(13);
  doc.text(client.entreprise, margin, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`${client.prenomResponsable} ${client.nomResponsable} · ${client.email} · ${client.telephone}`, margin, y + 32);

  // Summary strip (3 boxes)
  y += 50;
  const boxW = (pageWidth - margin * 2 - 24) / 3;
  const cards: [string, string, [number, number, number]][] = [
    ['TOTAL FACTURÉ TTC', formatCurrency(totalDue, currency), [16, 27, 53]],
    ['TOTAL ENCAISSÉ', formatCurrency(paidDisplay, currency), [22, 163, 74]],
    ['SOLDE RESTANT', formatCurrency(remaining, currency), remaining > 0 ? [220, 38, 38] : [22, 163, 74]],
  ];

  cards.forEach(([label, val, color], i) => {
    const x = margin + i * (boxW + 12);
    doc.setFillColor(245, 247, 251);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, boxW, 54, 5, 5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x + 12, y + 19);
    doc.setFontSize(13);
    doc.setTextColor(...color);
    doc.text(val, x + 12, y + 39);
  });

  // Invoices summary table
  y += 78;
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Factures & Soldes', margin, y);

  autoTable(doc, {
    startY: y + 8,
    head: [['N° Facture', 'Objet', 'Échéance', 'Total TTC', 'Réglé', 'Reste', 'Statut']],
    body:
      activeInvoices.length === 0
        ? [['—', 'Aucune facture émise', '—', '—', '—', '—', '—']]
        : activeInvoices.map((f) => {
            const total = computeQuoteTotals(f).totalTTC;
            const paid = f.montantPaye || 0;
            const rest = Math.max(0, total - paid);
            return [
              f.id,
              f.objet,
              formatDateFr(f.dateEcheance),
              formatCurrency(total, currency),
              formatCurrency(paid, currency),
              formatCurrency(rest, currency),
              f.statut,
            ];
          }),
    styles: { fontSize: 8, cellPadding: 6, textColor: [30, 41, 59], lineColor: [226, 232, 240], lineWidth: 0.5 },
    headStyles: { fillColor: [16, 27, 53], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: margin, right: margin },
  });

  // Payment history table
  const afterInvoicesY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 90;
  let payY = afterInvoicesY + 26;
  if (payY + 120 > pageHeight) {
    doc.addPage();
    payY = 48;
  }

  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Historique des paiements', margin, payY);

  autoTable(doc, {
    startY: payY + 8,
    head: [['Référence', 'Contrat / Facture', 'Date', 'Méthode', 'Montant', 'Statut']],
    body:
      payments.length === 0
        ? [['—', 'Aucun paiement enregistré', '—', '—', '—', '—']]
        : payments.map((p) => [
            p.reference,
            p.invoiceId || p.contractId || '—',
            formatDateFr(p.datePaiement || p.dateEcheance),
            p.methode,
            formatCurrency(p.montant, currency),
            p.statut,
          ]),
    styles: { fontSize: 8, cellPadding: 6, textColor: [30, 41, 59], lineColor: [226, 232, 240], lineWidth: 0.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: margin, right: margin },
  });

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings.nomEntreprise} · ICE : ${settings.ice || '—'} · ${settings.email}`,
    pageWidth / 2,
    pageHeight - 24,
    { align: 'center' }
  );

  doc.save(`Releve_Paiements_${client.entreprise.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`);
}
