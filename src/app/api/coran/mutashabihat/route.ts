import type { NextRequest } from "next/server";
import { profilConnecte } from "@/repositories/profils";
import { chargerMutashabihat } from "@/services/mutashabihat";

/** Versets qui ressemblent à un verset (mutashabihat), avec ce qui change mot à mot. */
export async function GET(requete: NextRequest) {
  const q = requete.nextUrl.searchParams;
  try {
    const m = await chargerMutashabihat(await profilConnecte(), {
      lecture: q.get("lecture"),
      sourate: q.get("sourate"),
      verset: q.get("verset"),
    });
    if (!m) return Response.json({ erreur: "Aucun verset similaire." }, { status: 404 });
    return Response.json(m, { headers: { "Cache-Control": "private, max-age=86400" } });
  } catch {
    return Response.json({ erreur: "Mutashabihat momentanément indisponibles." }, { status: 502 });
  }
}
