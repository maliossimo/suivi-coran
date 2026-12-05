/**
 * Rétention dans l'appli (administration) : combien d'élèves reviennent après leur première utilisation du Coran.
 * Règles pures, testées. Les données viennent des compteurs d'usage (lectures, écoutes, récitations par jour).
 */
import { ajouterJours, type DateISO } from "./calendrier";
import type { LigneUsageCoran } from "./usagesCoran";

export interface CohorteRetour {
  /** Élèves dont la première utilisation date d'au moins N jours. */
  cohorte: number;
  /** Parmi eux, ceux revenus dans les N jours qui ont suivi leur première utilisation. */
  revenus: number;
}

export interface ElevePerdu {
  id: string;
  nom: string;
  /** Dernier jour d'utilisation. */
  dernierJour: DateISO;
}

export interface RetentionApp {
  /** Premier jour pour lequel on a des données (null sans aucune donnée). */
  depuis: DateISO | null;
  utilisateurs: number;
  /** Élèves venus sur au moins deux jours différents. */
  revenus: number;
  actifs7j: number;
  actifs7jAvant: number;
  retour1j: CohorteRetour;
  retour7j: CohorteRetour;
  retour30j: CohorteRetour;
  /** Élèves actifs par jour, sur 14 jours (du plus ancien à aujourd'hui). */
  parJour: { jour: DateISO; actifs: number }[];
  /** Élèves qui avaient utilisé le Coran mais ne sont pas venus depuis 7 jours, les plus récents d'abord. */
  perdus: ElevePerdu[];
}

function retour(jours: ReadonlyMap<string, DateISO[]>, n: number, aujourdhui: DateISO): CohorteRetour {
  let cohorte = 0;
  let revenus = 0;
  for (const liste of jours.values()) {
    const premier = liste[0]!;
    if (premier > ajouterJours(aujourdhui, -n)) continue;
    cohorte++;
    const limite = ajouterJours(premier, n);
    if (liste.some((j) => j > premier && j <= limite)) revenus++;
  }
  return { cohorte, revenus };
}

export function calculerRetentionApp(lignes: readonly LigneUsageCoran[], aujourdhui: DateISO): RetentionApp {
  const jours = new Map<string, DateISO[]>();
  const noms = new Map<string, string>();
  for (const l of lignes) {
    if (l.role !== "eleve" || l.nombre <= 0) continue;
    noms.set(l.personneId, l.nom);
    const liste = jours.get(l.personneId) ?? [];
    if (!liste.includes(l.jour)) liste.push(l.jour);
    jours.set(l.personneId, liste);
  }
  for (const liste of jours.values()) liste.sort();

  const debut7 = ajouterJours(aujourdhui, -6);
  const debut7Avant = ajouterJours(aujourdhui, -13);
  const fin7Avant = ajouterJours(aujourdhui, -7);
  const parJour = Array.from({ length: 14 }, (_, i) => {
    const jour = ajouterJours(aujourdhui, i - 13);
    return { jour, actifs: [...jours.values()].filter((l) => l.includes(jour)).length };
  });

  const perdus: ElevePerdu[] = [];
  let actifs7j = 0;
  let actifs7jAvant = 0;
  let revenus = 0;
  let depuis: DateISO | null = null;
  for (const [id, liste] of jours) {
    if (liste.length >= 2) revenus++;
    if (depuis === null || liste[0]! < depuis) depuis = liste[0]!;
    if (liste.some((j) => j >= debut7 && j <= aujourdhui)) actifs7j++;
    else perdus.push({ id, nom: noms.get(id) ?? "Sans nom", dernierJour: liste.at(-1)! });
    if (liste.some((j) => j >= debut7Avant && j <= fin7Avant)) actifs7jAvant++;
  }
  perdus.sort((a, b) => (a.dernierJour < b.dernierJour ? 1 : -1));

  return {
    depuis,
    utilisateurs: jours.size,
    revenus,
    actifs7j,
    actifs7jAvant,
    retour1j: retour(jours, 1, aujourdhui),
    retour7j: retour(jours, 7, aujourdhui),
    retour30j: retour(jours, 30, aujourdhui),
    parJour,
    perdus: perdus.slice(0, 10),
  };
}
