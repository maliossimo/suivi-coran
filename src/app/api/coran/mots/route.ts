import type { NextRequest } from "next/server";
import { profilConnecte } from "@/repositories/profils";
import { chargerMotsAMots } from "@/services/motsAMots";

/** Traduction française mot à mot d'un verset (Dr Usama Nonnenmacher), pour le mode récital. */
export async function GET(requete: NextRequest) {
  const q = requete.nextUrl.searchParams;
  try {
    const mots = await chargerMotsAMots(await profilConnecte(), {
      lecture: q.get("lecture"),
      sourate: q.get("sourate"),
      verset: q.get("verset"),
    });
    if (!mots) return Response.json({ erreur: "Indisponible." }, { status: 404 });
    return Response.json(mots, { headers: { "Cache-Control": "private, max-age=86400" } });
  } catch {
    return Response.json({ erreur: "Mot à mot momentanément indisponible." }, { status: 502 });
  }
}
