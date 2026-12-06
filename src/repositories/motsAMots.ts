import "server-only";
import { z } from "zod";

/*
 * Traduction française mot à mot, publiée par Quran.com (Quran Foundation) : un appel par verset, gardé un mois.
 * Elle suit les mots du texte Hafs, dans l'ordre. Source à citer à l'écran.
 */
const API = "https://api.quran.com/api/v4";
const UN_MOIS = 60 * 60 * 24 * 30;

const schemaMot = z.object({
  char_type_name: z.string().optional(),
  translation: z.object({ text: z.string().nullish() }).nullish(),
});
const schemaReponse = z.object({ verse: z.object({ words: z.array(schemaMot) }) });

/** Sens de chaque mot du verset (dans l'ordre) ; lance une erreur si la source est injoignable. */
export async function motsAMotsDuVerset(sourate: number, verset: number): Promise<string[]> {
  const reponse = await fetch(`${API}/verses/by_key/${sourate}:${verset}?words=true&language=fr`, {
    next: { revalidate: UN_MOIS },
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: "application/json" },
  });
  if (!reponse.ok) throw new Error(`Quran.com : ${reponse.status}`);
  const donnees = schemaReponse.parse(await reponse.json());
  return donnees.verse.words
    .filter((m) => (m.char_type_name ?? "word") === "word")
    .map((m) => (m.translation?.text ?? "").replace(/<[^>]*>/g, "").trim());
}
