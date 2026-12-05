/**
 * Rétention de l'élève : série de jours indulgente, semaine, récap et petites victoires.
 * Règles pures (aucune dépendance), testées.
 */
import { ajouterJours, type DateISO } from "./calendrier";
import { estMarquage, essaisDuPassage, type Essai } from "./essais";

export interface UsageJour {
  jour: DateISO;
  quoi: "lecture" | "ecoute" | "recitation";
  nombre: number;
}

export type EtatJour = "fait" | "aujourdhui" | "repos" | "avenir";

export interface JourSemaine {
  jour: DateISO;
  lettre: string;
  etat: EtatJour;
}

export interface Recap {
  joursActifs: number;
  recitations: number;
  lectures: number;
  ecoutes: number;
  meilleurScore: number | null;
  /** Jours actifs de la semaine précédente. */
  joursActifsAvant: number;
}

export interface Retention {
  serie: number;
  /** Série en cours mais rien fait aujourd'hui : un passage suffit pour la garder. */
  aSauver: boolean;
  faitAujourdhui: boolean;
  semaine: JourSemaine[];
  victoires: string[];
  recap: Recap;
}

/** La date (AAAA-MM-JJ) d'un instant, à Paris. */
export function jourParis(instant: string): DateISO {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(instant));
}

/** Les jours où l'élève a fait quelque chose : lu, écouté, récité (usages) ou fait un essai. */
export function joursActifs(usages: readonly UsageJour[], essais: readonly Essai[]): Set<DateISO> {
  const jours = new Set<DateISO>();
  for (const u of usages) if (u.nombre > 0) jours.add(u.jour);
  for (const e of essais) if (!estMarquage(e)) jours.add(jourParis(e.quand));
  return jours;
}

/**
 * Série de jours d'affilée, indulgente : un jour de repos est pardonné par tranche de 7 jours
 * (deux jours manqués de suite, ou deux repos à moins d'une semaine, la coupent).
 * Si rien n'est encore fait aujourd'hui, la série d'hier reste intacte.
 */
export function serie(actifs: ReadonlySet<DateISO>, aujourdhui: DateISO): number {
  let jours = 0;
  let dernierRepos: DateISO | null = null;
  let d: DateISO = actifs.has(aujourdhui) ? aujourdhui : ajouterJours(aujourdhui, -1);
  for (let i = 0; i < 400; i++) {
    if (actifs.has(d)) jours++;
    else {
      if (dernierRepos !== null && d > ajouterJours(dernierRepos, -7)) break;
      dernierRepos = d;
    }
    d = ajouterJours(d, -1);
  }
  return jours;
}

/** Le lundi de la semaine qui contient ce jour. */
export function lundiDe(jour: DateISO): DateISO {
  const dow = new Date(`${jour}T12:00:00Z`).getUTCDay(); // 0 = dimanche
  return ajouterJours(jour, -((dow + 6) % 7));
}

const LETTRES = ["L", "M", "M", "J", "V", "S", "D"];

/** Les sept jours de la semaine en cours (lundi à dimanche). */
export function semaine(actifs: ReadonlySet<DateISO>, aujourdhui: DateISO): JourSemaine[] {
  const lundi = lundiDe(aujourdhui);
  return LETTRES.map((lettre, i) => {
    const jour = ajouterJours(lundi, i);
    const etat: EtatJour = actifs.has(jour)
      ? "fait"
      : jour === aujourdhui
        ? "aujourdhui"
        : jour > aujourdhui
          ? "avenir"
          : "repos";
    return { jour, lettre, etat };
  });
}

function dansSemaine(jour: DateISO, lundi: DateISO): boolean {
  return jour >= lundi && jour <= ajouterJours(lundi, 6);
}

/** Bilan de la semaine en cours, comparé à la précédente. */
export function recap(
  usages: readonly UsageJour[],
  essais: readonly Essai[],
  actifs: ReadonlySet<DateISO>,
  aujourdhui: DateISO,
): Recap {
  const lundi = lundiDe(aujourdhui);
  const lundiAvant = ajouterJours(lundi, -7);
  const somme = (quoi: UsageJour["quoi"]) =>
    usages.filter((u) => u.quoi === quoi && dansSemaine(u.jour, lundi)).reduce((t, u) => t + u.nombre, 0);
  const cetteSemaine = essais.filter((e) => !estMarquage(e) && dansSemaine(jourParis(e.quand), lundi));
  return {
    joursActifs: [...actifs].filter((j) => dansSemaine(j, lundi)).length,
    recitations: Math.max(somme("recitation"), cetteSemaine.length),
    lectures: somme("lecture"),
    ecoutes: somme("ecoute"),
    meilleurScore: cetteSemaine.length ? Math.max(...cetteSemaine.map((e) => e.score)) : null,
    joursActifsAvant: [...actifs].filter((j) => dansSemaine(j, lundiAvant)).length,
  };
}

const PALIERS_SERIE = [3, 7, 14, 21, 30, 60, 100];

/** Les petites victoires du jour : de quoi être content de soi, jamais de reproche. */
export function victoires(essais: readonly Essai[], aujourdhui: DateISO, jours: number): string[] {
  const liste: string[] = [];
  const reels = essais.filter((e) => !estMarquage(e)).sort((a, b) => (a.quand < b.quand ? 1 : -1));
  const duJour = reels.filter((e) => jourParis(e.quand) === aujourdhui);
  if (duJour.length) {
    liste.push(`${duJour.length} récitation${duJour.length > 1 ? "s" : ""} aujourd’hui`);
    const meilleur = Math.max(...duJour.map((e) => e.score));
    if (meilleur >= 90) liste.push(`Score de ${meilleur} % aujourd’hui`);
    const dernier = duJour[0]!;
    const avant = essaisDuPassage(
      reels.filter((e) => e.quand < dernier.quand),
      dernier.sourate,
      dernier.du,
      dernier.au,
    )[0];
    if (avant && dernier.score > avant.score)
      liste.push(`+${dernier.score - avant.score} points sur ce passage`);
  }
  if (PALIERS_SERIE.includes(jours)) liste.push(`${jours} jours d’affilée`);
  return liste;
}

export function construireRetention(
  usages: readonly UsageJour[],
  essais: readonly Essai[],
  aujourdhui: DateISO,
): Retention {
  const actifs = joursActifs(usages, essais);
  const jours = serie(actifs, aujourdhui);
  const fait = actifs.has(aujourdhui);
  return {
    serie: jours,
    aSauver: jours > 0 && !fait,
    faitAujourdhui: fait,
    semaine: semaine(actifs, aujourdhui),
    victoires: victoires(essais, aujourdhui, fait ? jours : 0),
    recap: recap(usages, essais, actifs, aujourdhui),
  };
}
