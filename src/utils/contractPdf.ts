import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Client, CompanySettings, Contract, Pack, StaffMember } from '../types';
import { formatCurrency, formatDateFr } from './format';

export function exportContractToPdf(
  contract: Contract,
  client: Client | undefined,
  pack: Pack | undefined,
  responsable: StaffMember | undefined,
  settings: CompanySettings
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const currency = settings.devise || 'DH';

  // Navy header band
  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, pageWidth, 100, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 100, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text(settings.nomEntreprise || 'EXPERT DIGITAL', margin, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(settings.slogan || 'Votre croissance digitale, notre expertise.', margin, 56);
  doc.text(`${settings.adresse}, ${settings.ville} · ${settings.email}`, margin, 74);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('FICHE CONTRAT', pageWidth - margin, 44, { align: 'right' });

  doc.setFontSize(10.5);
  doc.setTextColor(147, 197, 253);
  doc.text(contract.id, pageWidth - margin, 62, { align: 'right' });

  let y = 132;
  doc.setTextColor(16, 27, 53);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Parties contractantes', margin, y);

  autoTable(doc, {
    startY: y + 10,
    head: [['Prestataire', 'Client']],
    body: [
      [
        `${settings.nomEntreprise}\nDirecteur Général : ${settings.adminNom}\n${settings.adresse}, ${settings.ville}\nTél : ${settings.telephone}\nEmail : ${settings.email}`,
        client
          ? `${client.entreprise}\nContact : ${client.prenomResponsable} ${client.nomResponsable}\n${client.adresse}, ${client.ville}\nTél : ${client.telephone}\nEmail : ${client.email}`
          : contract.clientId,
      ],
    ],
    styles: {
      fontSize: 9,
      cellPadding: 10,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: { fillColor: [16, 27, 53], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: margin, right: margin },
  });

  const afterParties =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 100;

  y = afterParties + 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(16, 27, 53);
  doc.text('Conditions essentielles du contrat', margin, y);

  autoTable(doc, {
    startY: y + 10,
    head: [['Paramètre', 'Valeur']],
    body: [
      ['Numéro de contrat', contract.id],
      ['Pack souscrit', pack ? pack.nom : contract.packId],
      ['Date de souscription', formatDateFr(contract.dateSouscription)],
      ['Période d’exécution', `Du ${formatDateFr(contract.dateDebut)} au ${formatDateFr(contract.dateFin)}`],
      ['Montant global HT', formatCurrency(contract.montantContrat, currency)],
      ['Fréquence de facturation', contract.frequencePaiement],
      ['Chef de projet / Responsable', responsable ? `${responsable.prenom} ${responsable.nom} (${responsable.poste})` : '—'],
      ['Statut actuel', contract.statut],
    ],
    styles: {
      fontSize: 9,
      cellPadding: 7.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 190 } },
    margin: { left: margin, right: margin },
  });

  const afterTerms =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 190;

  if (pack && pack.prestations.length > 0 && afterTerms + 120 < pageHeight) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(16, 27, 53);
    doc.text('Prestations incluses dans le pack', margin, afterTerms + 28);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    pack.prestations.forEach((p, idx) => {
      doc.text(`•  ${p}`, margin + 8, afterTerms + 48 + idx * 16);
    });
  }

  // Signature strip
  const sigY = pageHeight - 135;
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, sigY, 220, 74, 4, 4, 'S');
  doc.roundedRect(pageWidth - margin - 220, sigY, 220, 74, 4, 4, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Pour ${settings.nomEntreprise}`, margin + 12, sigY + 18);
  doc.text(`Pour ${client?.entreprise || 'Le Client'}`, pageWidth - margin - 208, sigY + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(settings.adminNom, margin + 12, sigY + 60);
  doc.text('Bon pour accord & signature', pageWidth - margin - 208, sigY + 60);

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings.nomEntreprise} · ICE : ${settings.ice || '—'} · Généré le ${formatDateFr(new Date().toISOString().slice(0, 10))}`,
    pageWidth / 2,
    pageHeight - 24,
    { align: 'center' }
  );

  doc.save(`Contrat_${contract.id}.pdf`);
}
