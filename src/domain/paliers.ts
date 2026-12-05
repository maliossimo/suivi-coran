/** Paliers de contenu (sourates complètes, juz) : de petites étapes à atteindre, jamais de reproche. Règles pures. */

const PALIERS_SOURATES = [1, 3, 5, 10, 20, 30, 50, 75, 100];
const PALIERS_JUZ = [1, 2, 3, 5, 10, 15, 20, 30];

export interface Prochain {
  libelle: string;
  /** Ce qu'il reste à faire pour l'atteindre. */
  reste: number;
}

export interface Paliers {
  /** Les plus hauts paliers déjà atteints (au plus un par sorte). */
  atteints: string[];
  prochain: Prochain | null;
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

export function paliersContenu(souratesCompletes: number, juzComplets: number | null): Paliers {
  const atteints: string[] = [];
  const candidats: Prochain[] = [];

  const hautS = PALIERS_SOURATES.filter((p) => p <= souratesCompletes).at(-1);
  if (hautS) atteints.push(pluriel(hautS, "sourate complète", "sourates complètes"));
  const prochS = PALIERS_SOURATES.find((p) => p > souratesCompletes);
  if (prochS)
    candidats.push({
      libelle: pluriel(prochS, "sourate complète", "sourates complètes"),
      reste: prochS - souratesCompletes,
    });

  if (juzComplets !== null) {
    const hautJ = PALIERS_JUZ.filter((p) => p <= juzComplets).at(-1);
    if (hautJ) atteints.push(pluriel(hautJ, "juz complet", "juz complets"));
    const prochJ = PALIERS_JUZ.find((p) => p > juzComplets);
    if (prochJ)
      candidats.push({
        libelle: pluriel(prochJ, "juz complet", "juz complets"),
        reste: prochJ - juzComplets,
      });
  }

  const prochain = candidats.sort((a, b) => a.reste - b.reste)[0] ?? null;
  return { atteints, prochain };
}
