import "server-only";
import { z } from "zod";

/*
 * Traduction française mot à mot, publiée par Quran.com (Quran Foundation) : un appel par verset, gardé un mois.
 * Elle suit les mots du texte Hafs, dans l'ordre. Source à citer à l'écran.
 *
 * L'interface publique de Quran.com exige des identifiants d'application (OAuth2, « client credentials ») :
 * QF_CLIENT_ID et QF_CLIENT_SECRET, créés gratuitement sur la console développeur de Quran Foundation. Sans eux,
 * ou si la source répond dans une autre langue que le français, on ne montre rien (jamais de l'anglais).
 */
const AUTH = "https://oauth2.quran.foundation";
const API = "https://apis.quran.foundation/content/api/v4";
const UN_MOIS = 60 * 60 * 24 * 30;

const schemaJeton = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number().default(3600),
});
const schemaMot = z.object({
  char_type_name: z.string().optional(),
  translation: z.object({ text: z.string().nullish(), language_name: z.string().nullish() }).nullish(),
});
const schemaReponse = z.object({ verse: z.object({ words: z.array(schemaMot) }) });

let jeton: { valeur: string; expire: number } | null = null;

/** Jeton d'application (gardé jusqu'à son expiration) ; null si les identifiants ne sont pas configurés. */
async function jetonApplication(): Promise<{ id: string; valeur: string } | null> {
  const id = process.env.QF_CLIENT_ID;
  const secret = process.env.QF_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (jeton && jeton.expire > Date.now() + 60_000) return { id, valeur: jeton.valeur };
  const reponse = await fetch(`${AUTH}/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=content",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!reponse.ok) throw new Error(`Quran Foundation (jeton) : ${reponse.status}`);
  const donnees = schemaJeton.parse(await reponse.json());
  jeton = { valeur: donnees.access_token, expire: Date.now() + donnees.expires_in * 1000 };
  return { id, valeur: jeton.valeur };
}

async function appeler(sourate: number, verset: number, tentative = 0): Promise<Response | null> {
  const acces = await jetonApplication();
  if (!acces) return null;
  const reponse = await fetch(`${API}/verses/by_key/${sourate}:${verset}?words=true&language=fr`, {
    next: { revalidate: UN_MOIS },
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: "application/json", "x-auth-token": acces.valeur, "x-client-id": acces.id },
  });
  if (reponse.status === 401 && tentative === 0) {
    jeton = null; // jeton refusé : on en redemande un, une seule fois
    return appeler(sourate, verset, 1);
  }
  return reponse;
}

/**
 * Sens de chaque mot du verset (dans l'ordre), en français ; null si la source n'est pas configurée ou ne répond
 * pas en français. Lance une erreur si la source est injoignable.
 */
export async function motsAMotsDuVerset(sourate: number, verset: number): Promise<string[] | null> {
  const reponse = await appeler(sourate, verset);
  if (!reponse) return null;
  if (!reponse.ok) throw new Error(`Quran.com : ${reponse.status}`);
  const donnees = schemaReponse.parse(await reponse.json());
  const mots = donnees.verse.words.filter((m) => (m.char_type_name ?? "word") === "word");
  // Quran.com répond en anglais quand la langue demandée manque : on refuse tout ce qui n'est pas du français.
  if (mots.some((m) => (m.translation?.language_name ?? "").toLowerCase() !== "french")) return null;
  return mots.map((m) => (m.translation?.text ?? "").replace(/<[^>]*>/g, "").trim());
}
