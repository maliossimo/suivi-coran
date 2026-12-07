import "server-only";
import type { Profil } from "@/repositories/profils";
import { listerSourates } from "@/repositories/sourates";
import { peutOuvrirCoran } from "./coran";

export interface PageRecitationLibre {
  /** Hafs seulement : la recherche dans tout le Coran suit ce texte. */
  disponible: boolean;
  /** Nom de chaque sourate (numéro → nom). */
  noms: Record<number, string>;
}

/** Ce qu'il faut pour réciter librement : si c'est possible pour ce compte, et le nom des sourates. */
export async function chargerRecitationLibre(acteur: Profil): Promise<PageRecitationLibre> {
  if (!peutOuvrirCoran(acteur)) throw new Error("Lecture du Coran non disponible pour ce compte.");
  const sourates = await listerSourates("hafs");
  return {
    disponible: !(acteur.role === "eleve" && acteur.lecture === "warsh"),
    noms: Object.fromEntries(sourates.map((s) => [s.numero, s.nomLatin])),
  };
}
