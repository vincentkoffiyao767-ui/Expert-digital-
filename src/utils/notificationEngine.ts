import {
  AgencyNotification,
  AppData,
  NotificationCategory,
  NotificationPreferences,
  UserRole,
} from '../types';
import { computeQuoteTotals } from './quotePdf';
import { formatCurrency, formatDateFr } from './format';
import { canAccessModule } from './permissions';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  nouveauxClients: true,
  echeances: true,
  taches: true,
  facturesImpayees: true,
  delaiAlerteJours: 7,
};

export function getEffectiveNotificationPrefs(data: AppData): NotificationPreferences {
  return {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...(data.notificationPrefs || {}),
  };
}

export function inferNotificationCategory(n: AgencyNotification): NotificationCategory {
  if (n.categorie) return n.categorie;
  const text = `${n.titre} ${n.message}`.toLowerCase();
  if (text.includes('client') || text.includes('prospect')) return 'client';
  if (text.includes('facture') || text.includes('paiement') || text.includes('règlement')) {
    return 'facture';
  }
  if (text.includes('tâche') || text.includes('tache')) return 'tache';
  if (
    text.includes('échéance') ||
    text.includes('echeance') ||
    text.includes('contrat') ||
    text.includes('rendez-vous') ||
    text.includes('réunion') ||
    text.includes('projet') ||
    text.includes('jalon')
  ) {
    return 'echeance';
  }
  return 'systeme';
}

export function inferNotificationLink(n: AgencyNotification): string {
  if (n.lien) return n.lien;
  const cat = inferNotificationCategory(n);
  switch (cat) {
    case 'client':
      return '/clients';
    case 'facture':
      return '/facturation';
    case 'tache':
      return '/taches';
    case 'echeance':
      return '/calendrier';
    default:
      return '/';
  }
}

export function getCategoryLabel(cat: NotificationCategory): string {
  switch (cat) {
    case 'client':
      return 'Nouveaux clients';
    case 'echeance':
      return 'Échéances';
    case 'tache':
      return 'Tâches';
    case 'facture':
      return 'Factures impayées';
    default:
      return 'Système';
  }
}

export function canViewNotification(
  n: AgencyNotification,
  role: UserRole,
  prefs?: NotificationPreferences
): boolean {
  const cat = inferNotificationCategory(n);
  if (prefs) {
    if (cat === 'client' && !prefs.nouveauxClients) return false;
    if (cat === 'echeance' && !prefs.echeances) return false;
    if (cat === 'tache' && !prefs.taches) return false;
    if (cat === 'facture' && !prefs.facturesImpayees) return false;
  }
  if (cat === 'facture') {
    return canAccessModule(role, 'invoices') || canAccessModule(role, 'payments');
  }
  if (cat === 'client') {
    return canAccessModule(role, 'clients');
  }
  if (cat === 'tache') {
    return canAccessModule(role, 'tasks');
  }
  if (cat === 'echeance') {
    return (
      canAccessModule(role, 'calendar') ||
      canAccessModule(role, 'contracts') ||
      canAccessModule(role, 'projects')
    );
  }
  return true;
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

/**
 * Generates live, deduplicated notification candidates from the current agency database:
 * - Unpaid / overdue invoices & overdue client payments
 * - Overdue & upcoming tasks
 * - Upcoming calendar deadlines, expiring contracts & due/overdue projects
 * - Recently registered clients
 */
export function computeDerivedNotifications(
  data: AppData,
  today: string
): Omit<AgencyNotification, 'id'>[] {
  const prefs = getEffectiveNotificationPrefs(data);
  const horizon = Math.max(1, Number(prefs.delaiAlerteJours) || 7);
  const horizonIso = addDaysIso(today, horizon);
  const contractHorizonIso = addDaysIso(today, Math.max(horizon, 15));
  const recentClientCutoff = addDaysIso(today, -14);
  const currency = data.settings.devise || 'DH';
  const clientMap = Object.fromEntries(data.clients.map((c) => [c.id, c.entreprise]));
  const staffMap = Object.fromEntries(data.staff.map((s) => [s.id, `${s.prenom} ${s.nom}`]));

  const results: Omit<AgencyNotification, 'id'>[] = [];
  const nowIso = new Date().toISOString();

  // 1. Factures impayées & paiements en retard
  if (prefs.facturesImpayees) {
    for (const inv of data.invoices) {
      if (inv.statut === 'Annulée' || inv.statut === 'Brouillon' || inv.statut === 'Payée') {
        continue;
      }
      const totalTTC = computeQuoteTotals(inv).totalTTC;
      const paid = inv.montantPaye || 0;
      const remaining = Math.max(0, Math.round(totalTTC - paid));
      if (remaining <= 0) continue;

      const clientName = clientMap[inv.clientId] || inv.clientId;
      const isOverdue = inv.dateEcheance < today || inv.statut === 'En retard';
      const isSoon = inv.dateEcheance >= today && inv.dateEcheance <= horizonIso;

      if (isOverdue) {
        const diff = Math.abs(daysBetween(inv.dateEcheance, today));
        results.push({
          titre: `Facture impayée : ${inv.id}`,
          message: `${clientName} — solde restant de ${formatCurrency(remaining, currency)} (échéance dépassée${diff > 0 ? ` de ${diff} j` : ''}, le ${formatDateFr(inv.dateEcheance)}).`,
          date: nowIso,
          type: 'warning',
          lu: false,
          categorie: 'facture',
          lien: '/facturation',
          sourceKey: `inv-overdue:${inv.id}:${inv.dateEcheance}`,
        });
      } else if (inv.statut === 'Partielle') {
        results.push({
          titre: `Facture partiellement réglée : ${inv.id}`,
          message: `${clientName} — reste ${formatCurrency(remaining, currency)} à encaisser avant le ${formatDateFr(inv.dateEcheance)}.`,
          date: nowIso,
          type: 'info',
          lu: false,
          categorie: 'facture',
          lien: '/facturation',
          sourceKey: `inv-partial:${inv.id}:${remaining}`,
        });
      } else if (isSoon) {
        results.push({
          titre: `Échéance facture proche : ${inv.id}`,
          message: `${clientName} — ${formatCurrency(remaining, currency)} attendus le ${formatDateFr(inv.dateEcheance)}.`,
          date: nowIso,
          type: 'info',
          lu: false,
          categorie: 'facture',
          lien: '/facturation',
          sourceKey: `inv-soon:${inv.id}:${inv.dateEcheance}`,
        });
      }
    }

    for (const p of data.payments) {
      if (p.statut !== 'En retard') continue;
      if (p.invoiceId) continue; // Already surfaced by the linked invoice
      const clientName = clientMap[p.clientId] || p.clientId;
      results.push({
        titre: `Paiement en retard : ${p.reference}`,
        message: `${clientName} — ${formatCurrency(p.montant, currency)} échu depuis le ${formatDateFr(p.dateEcheance)}.`,
        date: nowIso,
        type: 'warning',
        lu: false,
        categorie: 'facture',
        lien: '/paiements',
        sourceKey: `pay-overdue:${p.id}:${p.dateEcheance}`,
      });
    }
  }

  // 2. Tâches en retard ou à échéance proche
  if (prefs.taches) {
    for (const t of data.tasks) {
      if (t.statut === 'Terminée') continue;
      const assignee = t.assigneeId ? staffMap[t.assigneeId] || '' : 'Non assignée';
      if (t.dateEcheance < today) {
        const diff = Math.abs(daysBetween(t.dateEcheance, today));
        results.push({
          titre: `Tâche en retard : ${t.titre}`,
          message: `${t.id} · Priorité ${t.priorite} · ${assignee} — prévue le ${formatDateFr(t.dateEcheance)} (+${diff} j).`,
          date: nowIso,
          type: 'warning',
          lu: false,
          categorie: 'tache',
          lien: '/taches',
          sourceKey: `task-overdue:${t.id}:${t.dateEcheance}`,
        });
      } else if (t.dateEcheance <= horizonIso) {
        const isUrgent = t.priorite === 'Urgente';
        results.push({
          titre: isUrgent ? `Tâche urgente : ${t.titre}` : `Tâche à échéance proche : ${t.titre}`,
          message: `${t.id} · ${assignee} — à livrer le ${formatDateFr(t.dateEcheance)}.`,
          date: nowIso,
          type: isUrgent ? 'warning' : 'info',
          lu: false,
          categorie: 'tache',
          lien: '/taches',
          sourceKey: `task-soon:${t.id}:${t.dateEcheance}`,
        });
      }
    }
  }

  // 3. Échéances (calendrier, projets et contrats expirants)
  if (prefs.echeances) {
    for (const ev of data.events) {
      if (ev.statut === 'Terminé' || ev.statut === 'Annulé') continue;
      if (ev.date >= today && ev.date <= horizonIso) {
        const prefix = ev.type === 'Échéance' ? 'Échéance' : ev.type;
        results.push({
          titre: `${prefix} à venir : ${ev.titre}`,
          message: `Prévu le ${formatDateFr(ev.date)} à ${ev.heureDebut}${ev.clientId && clientMap[ev.clientId] ? ` · ${clientMap[ev.clientId]}` : ''}.`,
          date: nowIso,
          type: ev.type === 'Échéance' ? 'warning' : 'info',
          lu: false,
          categorie: 'echeance',
          lien: '/calendrier',
          sourceKey: `event-soon:${ev.id}:${ev.date}`,
        });
      }
    }

    for (const pr of data.projects) {
      if (pr.statut === 'Terminé' || pr.statut === 'Annulé') continue;
      const clientName = clientMap[pr.clientId] || pr.clientId;
      if (pr.dateFin < today) {
        results.push({
          titre: `Projet hors délai : ${pr.nom}`,
          message: `${clientName} — fin prévue le ${formatDateFr(pr.dateFin)} (avancement ${pr.avancement}%).`,
          date: nowIso,
          type: 'warning',
          lu: false,
          categorie: 'echeance',
          lien: '/projets',
          sourceKey: `project-overdue:${pr.id}:${pr.dateFin}`,
        });
      } else if (pr.dateFin <= horizonIso) {
        results.push({
          titre: `Livraison projet proche : ${pr.nom}`,
          message: `${clientName} — échéance le ${formatDateFr(pr.dateFin)} (avancement ${pr.avancement}%).`,
          date: nowIso,
          type: 'info',
          lu: false,
          categorie: 'echeance',
          lien: '/projets',
          sourceKey: `project-soon:${pr.id}:${pr.dateFin}`,
        });
      }
    }

    for (const ct of data.contracts) {
      if (ct.statut !== 'Actif') continue;
      if (ct.dateFin >= today && ct.dateFin <= contractHorizonIso) {
        const clientName = clientMap[ct.clientId] || ct.clientId;
        results.push({
          titre: `Contrat proche d’expiration : ${ct.id}`,
          message: `${clientName} — fin de contrat le ${formatDateFr(ct.dateFin)} (${formatCurrency(ct.montantContrat, currency)}).`,
          date: nowIso,
          type: 'info',
          lu: false,
          categorie: 'echeance',
          lien: '/contrats',
          sourceKey: `contract-exp:${ct.id}:${ct.dateFin}`,
        });
      }
    }
  }

  // 4. Nouveaux clients récents (14 derniers jours)
  if (prefs.nouveauxClients) {
    for (const cl of data.clients) {
      if (cl.dateInscription >= recentClientCutoff && cl.dateInscription <= today) {
        results.push({
          titre: `Nouveau client : ${cl.entreprise}`,
          message: `Inscrit le ${formatDateFr(cl.dateInscription)} · ${cl.ville} · Statut : ${cl.statut}.`,
          date: `${cl.dateInscription}T09:00:00`,
          type: 'success',
          lu: false,
          categorie: 'client',
          lien: '/clients',
          sourceKey: `client-new:${cl.id}`,
        });
      }
    }
  }

  return results;
}
