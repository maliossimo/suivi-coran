import type { NextRequest } from "next/server";
import { profilConnecte } from "@/repositories/profils";
import { chargerTraduction } from "@/services/explications";

/** Traduction française des versets d'une sourate (Muhammad Hamidullah, QuranEnc.com), pour le mode récital. */
export async function GET(requete: NextRequest) {
  const q = requete.nextUrl.searchParams;
  try {
    const traduction = await chargerTraduction(await profilConnecte(), {
      lecture: q.get("lecture"),
      sourate: q.get("sourate"),
    });
    if (!traduction) return Response.json({ erreur: "Indisponible." }, { status: 403 });
    return Response.json(traduction, { headers: { "Cache-Control": "private, max-age=86400" } });
  } catch {
    return Response.json({ erreur: "Traduction momentanément indisponible." }, { status: 502 });
  }
}
