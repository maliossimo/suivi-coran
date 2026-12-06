import "server-only";
import { z } from "zod";
import type { Profil } from "@/repositories/profils";
import { motsAMotsDuVerset } from "@/repositories/motsAMots";
import { peutOuvrirCoran } from "./coran";

export interface MotsAMots {
  /** Sens de chaque mot du verset, dans l'ordre des mots. */
  mots: string[];
  source: { nom: string; lien: string };
}

const schemaDemande = z.object({
  lecture: z.enum(["hafs", "warsh"]).catch("hafs"),
  sourate: z.coerce.number().int().min(1).max(114),
  verset: z.coerce.number().int().min(1).max(286),
});

/** Mot à mot français d'un verset (Hafs seulement : la source suit ce texte) ; null si indisponible. */
export async function chargerMotsAMots(
  acteur: Profil | null,
  brut: { lecture: unknown; sourate: unknown; verset: unknown },
): Promise<MotsAMots | null> {
  if (!acteur || !peutOuvrirCoran(acteur)) return null;
  const d = schemaDemande.safeParse(brut);
  if (!d.success || d.data.lecture !== "hafs") return null;
  const mots = await motsAMotsDuVerset(d.data.sourate, d.data.verset);
  if (!mots || mots.length === 0 || mots.every((m) => m === "")) return null;
  return {
    mots,
    source: { nom: "Dr Usama Nonnenmacher (CoranMot)", lien: "https://github.com/DrUsamaN/CoranMot" },
  };
}
