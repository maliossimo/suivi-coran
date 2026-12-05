import type { Melodie } from "./melodie";

/** Comparaison de la mélodie d'un élève avec celle du récitateur. */
export interface Ressemblance {
  /** 0 à 100 : plus la forme de la mélodie est proche, plus c'est haut. */
  score: number;
  /** Passages de la récitation (secondes) où la mélodie de l'élève s'écarte nettement. */
  ecarts: { debut: number; fin: number }[];
}

interface Point {
  t: number;
  ton: number;
}

/** Au-delà de cet écart moyen (en tons), le passage est signalé. */
const ECART_SIGNALE = 1.5;
/** Un passage signalé dure au moins ceci (secondes). */
const DUREE_ECART_MIN = 0.3;
/** Une pause plus longue que ceci (secondes) sépare deux passages signalés. */
const PAUSE_ECART = 0.3;
/** Pas de la comparaison (en mesures de la mélodie : 4 × 25 ms = 100 ms). */
const BLOC = 4;

/** Points de 100 ms : moyenne des mesures du bloc (au moins deux sur quatre), sans les silences. */
function points(m: Melodie): Point[] {
  const sortie: Point[] = [];
  for (let debut = 0; debut < m.tons.length; debut += BLOC) {
    const valeurs = m.tons.slice(debut, debut + BLOC).filter((v): v is number => v !== null);
    if (valeurs.length < 2) continue;
    sortie.push({
      t: (debut + BLOC / 2) * m.pas,
      ton: valeurs.reduce((a, b) => a + b, 0) / valeurs.length,
    });
  }
  return sortie;
}

/**
 * Ressemblance de deux mélodies : on aligne leurs formes dans le temps (l'élève ne récite pas exactement au même
 * rythme) puis on mesure l'écart moyen en tons. Chaque voix est déjà mesurée à partir de sa propre note de base,
 * donc seule la forme compte. Renvoie null s'il n'y a pas assez de voix des deux côtés.
 */
export function ressemblance(reference: Melodie, voix: Melodie): Ressemblance | null {
  const a = points(reference);
  const b = points(voix);
  if (a.length < 6 || b.length < 6) return null;
  const n = a.length;
  const m = b.length;
  // Souplesse du rythme : l'écart de durée, plus un peu de jeu (12 % de la durée) pour les hésitations.
  const bande = Math.abs(n - m) + Math.max(3, Math.ceil(Math.max(n, m) * 0.12));
  const cout = (i: number, j: number) => Math.abs(a[i]!.ton - b[j]!.ton);
  const D: number[][] = Array.from({ length: n }, () => new Array<number>(m).fill(Infinity));
  for (let i = 0; i < n; i++) {
    const de = Math.max(0, Math.round((i * m) / n) - bande);
    const jusqua = Math.min(m - 1, Math.round((i * m) / n) + bande);
    for (let j = de; j <= jusqua; j++) {
      const c = cout(i, j);
      if (i === 0 && j === 0) {
        D[i]![j] = c;
        continue;
      }
      const meilleur = Math.min(
        i > 0 ? D[i - 1]![j]! : Infinity,
        j > 0 ? D[i]![j - 1]! : Infinity,
        i > 0 && j > 0 ? D[i - 1]![j - 1]! : Infinity,
      );
      D[i]![j] = c + meilleur;
    }
  }
  if (!Number.isFinite(D[n - 1]![m - 1]!)) return null;

  // Chemin retenu, pour savoir où l'élève s'écarte.
  const coutParPoint = new Array<{ somme: number; nb: number }>(n);
  for (let i = 0; i < n; i++) coutParPoint[i] = { somme: 0, nb: 0 };
  let i = n - 1;
  let j = m - 1;
  let longueur = 0;
  let total = 0;
  for (;;) {
    const c = cout(i, j);
    coutParPoint[i]!.somme += c;
    coutParPoint[i]!.nb++;
    total += c;
    longueur++;
    if (i === 0 && j === 0) break;
    const choix: [number, number, number][] = [];
    if (i > 0 && j > 0) choix.push([D[i - 1]![j - 1]!, i - 1, j - 1]);
    if (i > 0) choix.push([D[i - 1]![j]!, i - 1, j]);
    if (j > 0) choix.push([D[i]![j - 1]!, i, j - 1]);
    choix.sort((p, q) => p[0] - q[0]);
    [, i, j] = choix[0]!;
  }
  const score = Math.round(100 * Math.exp(-total / longueur / 1.5));

  const ecarts: { debut: number; fin: number }[] = [];
  let ouvert: { debut: number; fin: number } | null = null;
  const fermer = () => {
    if (ouvert && ouvert.fin - ouvert.debut >= DUREE_ECART_MIN) ecarts.push(ouvert);
    ouvert = null;
  };
  a.forEach((p, k) => {
    const moyenne = coutParPoint[k]!.somme / Math.max(1, coutParPoint[k]!.nb);
    if (moyenne < ECART_SIGNALE) return;
    if (ouvert && p.t - ouvert.fin <= PAUSE_ECART) ouvert.fin = p.t + 0.05;
    else {
      fermer();
      ouvert = { debut: p.t - 0.05, fin: p.t + 0.05 };
    }
  });
  fermer();
  return { score: Math.max(0, Math.min(100, score)), ecarts: ecarts.slice(0, 4) };
}

/** Petit mot pour accompagner le score. */
export function commentaireRessemblance(score: number): string {
  if (score >= 85) return "Très proche de la récitation";
  if (score >= 70) return "Bonne mélodie, quelques nuances à travailler";
  if (score >= 50) return "La forme y est, écoute encore les passages marqués";
  return "Réécoute la récitation puis réessaie";
}
