import "server-only";
import { z } from "zod";

/*
 * Traduction française mot à mot du Dr Usama Nonnenmacher (projet CoranMot, github.com/DrUsamaN/CoranMot),
 * mise à disposition pour tout projet islamique à condition de citer la source et de ne pas modifier les textes.
 * Un fichier par sourate (src/donnees/coran/mots-fr, généré par scripts/mots-fr.py) : un tableau de versets,
 * chacun un tableau de sens, un par mot du texte Hafs, dans l'ordre. Aucun appel externe.
 */
const schemaSourate = z.array(z.array(z.string()));

/** Sens de chaque mot du verset (dans l'ordre), en français ; null si le verset n'existe pas. */
export async function motsAMotsDuVerset(sourate: number, verset: number): Promise<string[] | null> {
  const donnees: { default: unknown } = await import(`@/donnees/coran/mots-fr/${sourate}.json`);
  return schemaSourate.parse(donnees.default)[verset - 1] ?? null;
}
