import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AdCampaignPayload,
  MarketingAsset,
  SeoContentPayload,
  SocialPostPayload,
} from '../types';
import { formatDateFr } from './format';

export function buildMarketingAssetPdf(
  asset: MarketingAsset,
  companyName: string,
  clientName?: string
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const maxWidth = width - margin * 2;

  const typeLabel =
    asset.type === 'post'
      ? 'Publication Réseaux Sociaux'
      : asset.type === 'seo'
      ? 'Contenu & Article SEO'
      : 'Campagne Publicitaire';

  // Header
  doc.setFillColor(16, 27, 53);
  doc.rect(0, 0, width, 78, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(companyName, margin, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${typeLabel}  ·  ${asset.plateforme}${clientName ? `  ·  ${clientName}` : ''}`,
    margin,
    54
  );

  doc.setFontSize(9.5);
  doc.text(asset.id, width - margin, 34, { align: 'right' });
  doc.text(`Créé le ${formatDateFr(asset.createdAt)}`, width - margin, 54, { align: 'right' });

  let y = 108;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addSectionTitle = (label: string) => {
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(37, 99, 235);
    doc.text(label, margin, y);
    y += 16;
  };

  const addParagraph = (text: string, size = 9.5, color: [number, number, number] = [30, 41, 59]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text || '', maxWidth);
    ensureSpace(lines.length * (size + 4) + 10);
    doc.text(lines, margin, y);
    y += lines.length * (size + 4) + 10;
  };

  // Title banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(16, 27, 53);
  const titleLines = doc.splitTextToSize(asset.titre, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 18 + 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Objectif : ${asset.objectif}   ·   Ton : ${asset.ton}   ·   Statut : ${asset.statut}`, margin, y);
  y += 22;

  if (asset.type === 'post') {
    const p = asset.payload as SocialPostPayload;
    addSectionTitle('Accroche');
    addParagraph(p.accroche, 10, [15, 23, 42]);

    addSectionTitle('Texte complet');
    addParagraph(p.texte);

    addSectionTitle('Appel à l’action (CTA)');
    addParagraph(p.appelAction);

    addSectionTitle('Hashtags');
    addParagraph(p.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join('  '));

    addSectionTitle('Direction visuelle & horaire conseillé');
    addParagraph(`Visuel : ${p.ideeVisuelle}\nCréneau optimal : ${p.meilleurHoraire}`);

    if (p.variantes?.length) {
      ensureSpace(60);
      autoTable(doc, {
        startY: y,
        head: [['Angle', 'Variante proposée']],
        body: p.variantes.map((v) => [v.angle, v.texte]),
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 6 },
        margin: { left: margin, right: margin },
      });
    }
  } else if (asset.type === 'seo') {
    const s = asset.payload as SeoContentPayload;
    addSectionTitle('Métadonnées SEO');
    addParagraph(
      `Title : ${s.titreSeo}\nMeta Description : ${s.metaDescription}\nSlug : /${s.slug.replace(/^\//, '')}\nMot-clé principal : ${s.motClePrincipal}\nMots-clés secondaires : ${s.motsClesSecondaires.join(', ')}`
    );

    addSectionTitle('Introduction');
    addParagraph(s.introduction);

    for (const sec of s.sections || []) {
      addSectionTitle(sec.sousTitre);
      addParagraph(sec.contenu);
    }

    if (s.faq?.length) {
      ensureSpace(60);
      autoTable(doc, {
        startY: y,
        head: [['Question FAQ', 'Réponse']],
        body: s.faq.map((f) => [f.question, f.reponse]),
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 6 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 18;
    }

    addSectionTitle('Conclusion & CTA');
    addParagraph(s.conclusionCta);

    if (s.scoreLisibiliteConseils?.length) {
      addSectionTitle('Conseils d’optimisation');
      addParagraph(s.scoreLisibiliteConseils.map((c) => `• ${c}`).join('\n'));
    }
  } else {
    const c = asset.payload as AdCampaignPayload;
    addSectionTitle('Vue d’ensemble');
    addParagraph(
      `Nom de campagne : ${c.nomCampagne}\nBudget recommandé : ${c.budgetRecommande}\nDurée conseillée : ${c.dureeConseillee}`
    );

    if (c.audiencesCibles?.length) {
      ensureSpace(60);
      autoTable(doc, {
        startY: y,
        head: [['Audience', 'Description', 'Intérêts / Ciblage']],
        body: c.audiencesCibles.map((a) => [a.nom, a.description, a.interets.join(', ')]),
        headStyles: { fillColor: [16, 27, 53], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 6 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 18;
    }

    if (c.annonces?.length) {
      ensureSpace(60);
      autoTable(doc, {
        startY: y,
        head: [['Angle', 'Titre', 'Description', 'CTA']],
        body: c.annonces.map((a) => [a.angle, a.titre, a.description, a.cta]),
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 6 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 18;
    }

    if (c.structureBudget?.length) {
      ensureSpace(60);
      autoTable(doc, {
        startY: y,
        head: [['Phase', 'Part budget', 'Priorité']],
        body: c.structureBudget.map((b) => [b.etape, b.pourcentage, b.focus]),
        headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 6 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 18;
    }

    if (c.kpisCibles?.length) {
      ensureSpace(60);
      autoTable(doc, {
        startY: y,
        head: [['Indicateur (KPI)', 'Objectif']],
        body: c.kpisCibles.map((k) => [k.indicateur, k.objectif]),
        headStyles: { fillColor: [217, 119, 6], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 6 },
        margin: { left: margin, right: margin },
      });
    }
  }

  return doc;
}

export function exportMarketingAssetPdf(
  asset: MarketingAsset,
  companyName: string,
  clientName?: string
): void {
  const doc = buildMarketingAssetPdf(asset, companyName, clientName);
  const safeId = asset.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  doc.save(`${safeId}-${asset.type}.pdf`);
}
