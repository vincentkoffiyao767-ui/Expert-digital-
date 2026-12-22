import { AppData, UserRole } from '../types';
import { computeQuoteTotals } from './quotePdf';
import { canAccessModule } from './permissions';

export function buildBusinessContextSnapshot(data: AppData, role: UserRole) {
  const currency = data.settings.devise || 'DH';
  const today = new Date().toISOString().slice(0, 10);
  const clientMap = Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise]));
  const packMap = Object.fromEntries(data.packs.map((p) => [p.id, p.nom]));

  const allowFinances = canAccessModule(role, 'finances');
  const allowBilling = canAccessModule(role, 'invoices') && canAccessModule(role, 'payments');
  const allowStaff = canAccessModule(role, 'staff');

  const activeInvoices = data.invoices.filter(
    (f) => f.statut !== 'Annulée' && f.statut !== 'Brouillon'
  );

  const invoiceTotals = activeInvoices.map((f) => {
    const ttc = computeQuoteTotals(f).totalTTC;
    const paid = f.montantPaye || 0;
    return {
      id: f.id,
      client: clientMap[f.clientId] || f.clientId,
      objet: f.objet,
      dateEmission: f.dateEmission,
      dateEcheance: f.dateEcheance,
      statut: f.statut,
      totalTTC: Math.round(ttc),
      paye: Math.round(paid),
      reste: Math.max(0, Math.round(ttc - paid)),
    };
  });

  const overdueInvoices = invoiceTotals.filter((i) => i.statut === 'En retard' && i.reste > 0);
  const partialInvoices = invoiceTotals.filter((i) => i.statut === 'Partielle' && i.reste > 0);

  const collectedClientPayments = data.payments
    .filter((p) => p.statut === 'Encaissé')
    .reduce((acc, p) => acc + p.montant, 0);
  const pendingClientPayments = data.payments
    .filter((p) => p.statut !== 'Encaissé')
    .reduce((acc, p) => acc + p.montant, 0);

  const collectedOtherRev = data.otherRevenues
    .filter((r) => r.statut === 'Encaissé')
    .reduce((acc, r) => acc + r.montant, 0);
  const pendingOtherRev = data.otherRevenues
    .filter((r) => r.statut !== 'Encaissé')
    .reduce((acc, r) => acc + r.montant, 0);

  const paidExpenses = data.expenses
    .filter((e) => e.statut === 'Payée')
    .reduce((acc, e) => acc + e.montant, 0);
  const pendingExpenses = data.expenses
    .filter((e) => e.statut !== 'Payée')
    .reduce((acc, e) => acc + e.montant, 0);

  const totalRevenues = collectedClientPayments + collectedOtherRev;
  const netProfit = totalRevenues - paidExpenses;
  const netMarginPct = totalRevenues > 0 ? Number(((netProfit / totalRevenues) * 100).toFixed(1)) : 0;

  // Pack breakdown
  const packStats = data.packs.map((pack) => {
    const clientsCount = data.clients.filter((c) => c.packId === pack.id).length;
    const contracts = data.contracts.filter((ct) => ct.packId === pack.id);
    const totalContractValue = contracts.reduce((acc, ct) => acc + ct.montantContrat, 0);
    return {
      pack: pack.nom,
      prixMensuel: pack.prixMensuel,
      clientsCount,
      contratsCount: contracts.length,
      valeurContrats: Math.round(totalContractValue),
    };
  });

  // Contracts expiring within 60 days
  const in60Days = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  const expiringContracts = data.contracts
    .filter((c) => c.statut === 'Actif' && c.dateFin >= today && c.dateFin <= in60Days)
    .map((c) => ({
      id: c.id,
      client: clientMap[c.clientId] || c.clientId,
      pack: packMap[c.packId] || c.packId,
      dateFin: c.dateFin,
      montantContrat: c.montantContrat,
    }));

  // Monthly breakdown for 2026
  const monthlySeries = Array.from({ length: 12 }, (_, idx) => {
    const key = `2026-${String(idx + 1).padStart(2, '0')}`;
    const clientsRev = data.payments
      .filter((p) => p.statut === 'Encaissé' && (p.datePaiement || p.dateEcheance).startsWith(key))
      .reduce((acc, p) => acc + p.montant, 0);
    const otherRev = data.otherRevenues
      .filter((r) => r.statut === 'Encaissé' && r.date.startsWith(key))
      .reduce((acc, r) => acc + r.montant, 0);
    const expenses = data.expenses
      .filter((e) => e.statut === 'Payée' && e.date.startsWith(key))
      .reduce((acc, e) => acc + e.montant, 0);
    const totalRev = clientsRev + otherRev;
    return {
      mois: key,
      revenusClients: Math.round(clientsRev),
      ...(allowFinances
        ? {
            autresRevenus: Math.round(otherRev),
            totalRevenus: Math.round(totalRev),
            depenses: Math.round(expenses),
            beneficeNet: Math.round(totalRev - expenses),
          }
        : {}),
    };
  });

  // Top clients by contract value
  const topClients = [...data.clients]
    .sort((a, b) => b.montantContrat - a.montantContrat)
    .slice(0, 8)
    .map((c) => ({
      entreprise: c.entreprise,
      ville: c.ville,
      secteur: c.secteur,
      statut: c.statut,
      pack: packMap[c.packId] || c.packId,
      montantContrat: c.montantContrat,
    }));

  // Expense categories (Admin only)
  const expenseByCategory: Record<string, number> = {};
  if (allowFinances) {
    for (const e of data.expenses.filter((x) => x.statut === 'Payée')) {
      expenseByCategory[e.categorie] = (expenseByCategory[e.categorie] || 0) + e.montant;
    }
  }

  return {
    entreprise: {
      nom: data.settings.nomEntreprise,
      directeurGeneral: data.settings.adminNom,
      ville: data.settings.ville,
      devise: currency,
      dateReference: today,
    },
    roleUtilisateurActif: role,
    clients: {
      total: data.clients.length,
      actifs: data.clients.filter((c) => c.statut === 'Actif').length,
      prospects: data.clients.filter((c) => c.statut === 'Prospect').length,
      enAttente: data.clients.filter((c) => c.statut === 'En attente').length,
      inactifs: data.clients.filter((c) => c.statut === 'Inactif').length,
      topClients,
    },
    packs: packStats,
    contrats: {
      total: data.contracts.length,
      actifs: data.contracts.filter((c) => c.statut === 'Actif').length,
      termines: data.contracts.filter((c) => c.statut === 'Terminé').length,
      suspendus: data.contracts.filter((c) => c.statut === 'Suspendu').length,
      valeurTotaleActifs: Math.round(
        data.contracts
          .filter((c) => c.statut === 'Actif')
          .reduce((acc, c) => acc + c.montantContrat, 0)
      ),
      echeancesProchains60Jours: expiringContracts,
    },
    devis: {
      total: data.quotes.length,
      acceptes: data.quotes.filter((q) => q.statut === 'Accepté').length,
      envoyes: data.quotes.filter((q) => q.statut === 'Envoyé').length,
      brouillons: data.quotes.filter((q) => q.statut === 'Brouillon').length,
      refuses: data.quotes.filter((q) => q.statut === 'Refusé').length,
      montantTotalTTC: Math.round(
        data.quotes.reduce((acc, q) => acc + computeQuoteTotals(q).totalTTC, 0)
      ),
    },
    documents: {
      totalFichiersImportes: data.documents.length,
      totalArchivesIndexees:
        data.documents.length + data.contracts.length + data.quotes.length + data.invoices.length,
    },
    projets: {
      total: data.projects.length,
      enCours: data.projects.filter((p) => p.statut === 'En cours').length,
      planifies: data.projects.filter((p) => p.statut === 'Planifié').length,
      termines: data.projects.filter((p) => p.statut === 'Terminé').length,
      enRetard: data.projects
        .filter((p) => p.statut !== 'Terminé' && p.statut !== 'Annulé' && p.dateFin < today)
        .map((p) => ({
          id: p.id,
          nom: p.nom,
          client: clientMap[p.clientId] || p.clientId,
          dateFin: p.dateFin,
          avancement: p.avancement,
        })),
      budgetTotal: Math.round(data.projects.reduce((acc, p) => acc + p.budget, 0)),
      budgetConsomme: Math.round(data.projects.reduce((acc, p) => acc + p.budgetConsomme, 0)),
      avancementMoyen: data.projects.length
        ? Math.round(
            data.projects.reduce((acc, p) => acc + p.avancement, 0) / data.projects.length
          )
        : 0,
    },
    taches: {
      total: data.tasks.length,
      aFaire: data.tasks.filter((t) => t.statut === 'À faire').length,
      enCours: data.tasks.filter((t) => t.statut === 'En cours').length,
      enRevue: data.tasks.filter((t) => t.statut === 'En revue').length,
      terminees: data.tasks.filter((t) => t.statut === 'Terminée').length,
      urgentesActives: data.tasks.filter(
        (t) => t.statut !== 'Terminée' && t.priorite === 'Urgente'
      ).length,
      enRetard: data.tasks
        .filter((t) => t.statut !== 'Terminée' && t.dateEcheance < today)
        .map((t) => ({
          id: t.id,
          titre: t.titre,
          priorite: t.priorite,
          dateEcheance: t.dateEcheance,
          statut: t.statut,
        })),
      tauxAchevement: data.tasks.length
        ? Math.round(
            (data.tasks.filter((t) => t.statut === 'Terminée').length / data.tasks.length) * 100
          )
        : 0,
    },
    calendrier: {
      evenementsTotal: data.events.length,
      prochainsEvenements: data.events
        .filter((e) => e.date >= today && e.statut !== 'Annulé')
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 6)
        .map((e) => ({ titre: e.titre, type: e.type, date: e.date, heure: e.heureDebut })),
    },
    ...(allowBilling
      ? {
          facturationEtPaiements: {
            nombreFacturesActives: activeInvoices.length,
            totalFactureTTC: Math.round(invoiceTotals.reduce((a, i) => a + i.totalTTC, 0)),
            totalEncaisseClients: Math.round(collectedClientPayments),
            paiementsEnAttenteOuRetard: Math.round(pendingClientPayments),
            soldesRestantsFactures: Math.round(invoiceTotals.reduce((a, i) => a + i.reste, 0)),
            facturesEnRetard: overdueInvoices,
            facturesPartielles: partialInvoices,
          },
        }
      : {}),
    ...(allowFinances
      ? {
          financesEtRentabilite: {
            revenusClientsEncaisses: Math.round(collectedClientPayments),
            autresRevenusEncaisses: Math.round(collectedOtherRev),
            totalRevenusEncaisses: Math.round(totalRevenues),
            depensesPayees: Math.round(paidExpenses),
            beneficeNet: Math.round(netProfit),
            margeNettePourcent: netMarginPct,
            revenusEnAttente: Math.round(pendingClientPayments + pendingOtherRev),
            depensesEngagees: Math.round(pendingExpenses),
            tresoreriePrevisionnelle: Math.round(
              netProfit + pendingClientPayments + pendingOtherRev - pendingExpenses
            ),
            depensesParCategorie: expenseByCategory,
          },
        }
      : {}),
    ...(allowStaff
      ? {
          equipe: {
            effectifTotal: data.staff.length,
            effectifActif: data.staff.filter((s) => s.statut === 'Actif').length,
            ...(allowFinances
              ? {
                  masseSalarialeMensuelle: Math.round(
                    data.staff
                      .filter((s) => s.statut === 'Actif')
                      .reduce((acc, s) => acc + s.salaireMensuel, 0)
                  ),
                }
              : {}),
          },
        }
      : {}),
    evolutionMensuelle2026: monthlySeries,
  };
}
