import "server-only";
import { z } from "zod";
import type { EntreeMutashabihat } from "@/domain/mutashabihat";
import donnees from "@/donnees/coran/mutashabihat.json";

/*
 * Mutashabihat (Hafs) : Waqar144/Quran_Mutashabihat_Data, CC0 — les versets que les huffaz confondent le plus,
 * d'après le travail de Qari Idrees Al Asim et de l'auteur. Généré par scripts/mutashabihat.py ; aucun appel externe.
 */
const schema = z.array(
  z.object({
    s: z.array(z.string()),
    m: z.array(z.array(z.string())),
    x: z.number().int(),
  }),
);

let entrees: readonly EntreeMutashabihat[] | null = null;

export function toutesLesEntrees(): readonly EntreeMutashabihat[] {
  const lues = entrees ?? schema.parse(donnees);
  entrees = lues;
  return lues;
}
