"use client";

import { useEffect, useState } from "react";
import type { Mutashabihat } from "@/services/mutashabihat";

/** Versets déjà chargés pendant la visite (« sourate:verset » → réponse). */
const chargees = new Map<string, Promise<Mutashabihat | null>>();

function charger(cle: string): Promise<Mutashabihat | null> {
  let p = chargees.get(cle);
  if (!p) {
    const [sourate, verset] = cle.split(":");
    p = fetch(`/api/coran/mutashabihat?lecture=hafs&sourate=${sourate}&verset=${verset}`, {
      credentials: "same-origin",
    }).then(async (r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as Mutashabihat;
    });
    // Un échec (réseau…) n'est pas gardé : on réessaiera à la prochaine ouverture.
    p.catch(() => chargees.delete(cle));
    chargees.set(cle, p);
  }
  return p;
}

export type EtatSimilaires =
  | { etat: "chargement" }
  | { etat: "ok"; donnees: Mutashabihat }
  | { etat: "vide" }
  | { etat: "erreur" };

/** Versets qui ressemblent au verset `cle` (null : rien à charger). */
export function useSimilaires(cle: string | null): EtatSimilaires {
  const [reponse, setReponse] = useState<{ cle: string; etat: EtatSimilaires } | null>(null);
  useEffect(() => {
    if (!cle) return;
    let annule = false;
    charger(cle)
      .then((d) => !annule && setReponse({ cle, etat: d ? { etat: "ok", donnees: d } : { etat: "vide" } }))
      .catch(() => !annule && setReponse({ cle, etat: { etat: "erreur" } }));
    return () => {
      annule = true;
    };
  }, [cle]);
  return reponse && reponse.cle === cle ? reponse.etat : { etat: "chargement" };
}
