"use client";

import { useEffect, useState } from "react";
import type { ExplicationsAffichees } from "./types";

/** Adresse de la traduction française d'une sourate (Muhammad Hamidullah, QuranEnc.com). */
const adresse = (lecture: string, sourate: number) =>
  `/api/coran/traduction?lecture=${lecture}&sourate=${sourate}`;

/** Sourates déjà chargées pendant la visite. */
const chargees = new Map<string, Promise<ExplicationsAffichees>>();

function charger(lecture: string, sourate: number): Promise<ExplicationsAffichees> {
  const cle = `${lecture}-${sourate}`;
  let p = chargees.get(cle);
  if (!p) {
    p = fetch(adresse(lecture, sourate), { credentials: "same-origin" }).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as ExplicationsAffichees;
    });
    // Un échec (réseau…) n'est pas gardé : on réessaiera au prochain verset.
    p.catch(() => chargees.delete(cle));
    chargees.set(cle, p);
  }
  return p;
}

export interface TraductionAffichee {
  texte: string;
  source: ExplicationsAffichees["source"];
}

/** Traduction du verset `n` de la sourate ; null tant qu'elle arrive ou si elle est indisponible. */
export function useTraduction(
  lecture: string,
  sourate: number | null,
  n: number | null,
): TraductionAffichee | null {
  const [trouvee, setTrouvee] = useState<{ cle: string; valeur: TraductionAffichee | null } | null>(null);
  const cle = sourate && n ? `${lecture}-${sourate}-${n}` : null;
  useEffect(() => {
    if (!sourate || !n || !cle) return;
    let actif = true;
    charger(lecture, sourate)
      .then((e) => {
        const versets = e.versets[n] ?? [];
        const texte = versets.map((v) => v.texte).join(" ");
        if (actif) setTrouvee({ cle, valeur: texte ? { texte, source: e.source } : null });
      })
      .catch(() => {
        if (actif) setTrouvee({ cle, valeur: null });
      });
    return () => {
      actif = false;
    };
  }, [lecture, sourate, n, cle]);
  return trouvee && trouvee.cle === cle ? trouvee.valeur : null;
}
