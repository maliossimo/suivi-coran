import "server-only";
import { z } from "zod";
import {
  essaisDuPassage,
  REGLE_MARQUE,
  motsARevoir,
  motsDifficiles,
  type MotARevoir,
  type MotDifficile,
} from "@/domain/essais";
import { enregistrerEssai, listerEssaisEleve, listerMesEssais } from "@/repositories/essais";
import { listerSourates } from "@/repositories/sourates";
import { noterUsageCoran } from "@/repositories/usagesCoran";
import type { Profil } from "@/repositories/profils";
import { peutOuvrirCoran } from "@/services/coran";

const schemaPassage = z
  .object({
    lecture: z.enum(["hafs", "warsh"]),
    sourate: z.number().int().min(1).max(114),
    du: z.number().int().min(1).max(286),
    au: z.number().int().min(1).max(286),
  })
  .refine((p) => p.au >= p.du, "Passage invalide.");

const schemaEssai = schemaPassage.and(
  z.object({
    score: z.number().int().min(0).max(100),
    fautes: z
      .array(
        z.object({
          verset: z.number().int().min(1).max(286),
          mot: z.string().min(1).max(60),
          regle: z.string().max(60),
        }),
      )
      .max(40),
  }),
);

/** Garde un essai du mode Réciter (en silence : un échec ne gêne pas l'élève). */
export async function garderEssai(profil: Profil | null, brut: unknown, compter = true): Promise<void> {
  if (!profil || !profil.actif || !peutOuvrirCoran(profil)) return;
  const e = schemaEssai.safeParse(brut);
  if (!e.success) return;
  await enregistrerEssai(e.data).catch(() => undefined);
  // Compteur « qui utilise le Coran » (administration).
  if (compter) await noterUsageCoran("recitation", e.data.sourate).catch(() => undefined);
}

const schemaMarque = z.object({
  lecture: z.enum(["hafs", "warsh"]),
  sourate: z.number().int().min(1).max(114),
  verset: z.number().int().min(1).max(286),
  mot: z.string().min(1).max(60),
});

/** L'élève marque un mot comme difficile (mode récital) : il rejoint les mots à revoir, sans compter comme essai. */
export async function marquerMotDifficile(profil: Profil | null, brut: unknown): Promise<void> {
  const m = schemaMarque.safeParse(brut);
  if (!m.success) return;
  await garderEssai(
    profil,
    {
      lecture: m.data.lecture,
      sourate: m.data.sourate,
      du: m.data.verset,
      au: m.data.verset,
      score: 0,
      fautes: [{ verset: m.data.verset, mot: m.data.mot, regle: REGLE_MARQUE }],
    },
    false,
  );
}

export interface HistoriquePassage {
  /** Scores des derniers essais sur ce passage, du plus ancien au plus récent (10 au plus). */
  scores: { score: number; quand: string }[];
  difficiles: MotDifficile[];
}

/** Ce que l'élève a déjà fait sur ce passage, et ses mots difficiles dans la sourate. */
export async function historiquePassage(profil: Profil | null, brut: unknown): Promise<HistoriquePassage> {
  const vide = { scores: [], difficiles: [] };
  if (!profil || !peutOuvrirCoran(profil)) return vide;
  const p = schemaPassage.safeParse(brut);
  if (!p.success) return vide;
  const essais = await listerMesEssais(profil.id, p.data.lecture, p.data.sourate).catch(() => []);
  return {
    scores: essaisDuPassage(essais, p.data.sourate, p.data.du, p.data.au)
      .slice(0, 10)
      .reverse()
      .map((e) => ({ score: e.score, quand: e.quand })),
    difficiles: motsDifficiles(essais, p.data.sourate),
  };
}

const schemaSourates = z.object({
  lecture: z.enum(["hafs", "warsh"]),
  sourates: z.array(z.number().int().min(1).max(114)).min(1).max(4),
});

/** Mots à revoir de l'élève dans les sourates affichées (mots ratés pas encore réussis deux fois). */
export async function motsARevoirAffiches(
  profil: Profil | null,
  brut: unknown,
): Promise<Record<number, MotARevoir[]>> {
  if (!profil || !peutOuvrirCoran(profil)) return {};
  const p = schemaSourates.safeParse(brut);
  if (!p.success) return {};
  const resultat: Record<number, MotARevoir[]> = {};
  await Promise.all(
    [...new Set(p.data.sourates)].map(async (s) => {
      const essais = await listerMesEssais(profil.id, p.data.lecture, s).catch(() => []);
      const mots = motsARevoir(essais, s);
      if (mots.length) resultat[s] = mots;
    }),
  );
  return resultat;
}

export interface MotsARevoirSourate {
  lecture: "hafs" | "warsh";
  sourate: number;
  nomLatin: string;
  nomAr: string;
  mots: MotARevoir[];
}

/** Progression : les mots à revoir de l'élève, sourate par sourate (vide si rien, ou en cas d'échec). */
export async function motsARevoirEleve(eleveId: string): Promise<MotsARevoirSourate[]> {
  const essais = await listerEssaisEleve(eleveId).catch(() => []);
  if (!essais.length) return [];
  const groupes = new Map<string, typeof essais>();
  for (const e of essais) {
    const cle = `${e.lecture}:${e.sourate}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), e]);
  }
  const resultat: MotsARevoirSourate[] = [];
  for (const liste of groupes.values()) {
    const { lecture, sourate } = liste[0]!;
    const mots = motsARevoir(liste, sourate);
    if (!mots.length) continue;
    const s = (await listerSourates(lecture).catch(() => [])).find((x) => x.numero === sourate);
    resultat.push({
      lecture,
      sourate,
      nomLatin: s?.nomLatin ?? `Sourate ${sourate}`,
      nomAr: s?.nomAr ?? "",
      mots,
    });
  }
  return resultat.sort((a, b) => a.sourate - b.sourate);
}
