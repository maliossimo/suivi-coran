"use client";

import { useEffect, useState } from "react";

/** Sens français de chaque mot d'un verset (Dr Usama Nonnenmacher, CoranMot), dans l'ordre des mots. */
export interface MotsAMotsAffiches {
  mots: string[];
  source: { nom: string; lien: string };
}

const chargees = new Map<string, Promise<MotsAMotsAffiches | null>>();

function charger(lecture: string, sourate: number, verset: number): Promise<MotsAMotsAffiches | null> {
  const cle = `${lecture}-${sourate}-${verset}`;
  let p = chargees.get(cle);
  if (!p) {
    p = fetch(`/api/coran/mots?v=3&lecture=${lecture}&sourate=${sourate}&verset=${verset}`, {
      credentials: "same-origin",
    })
      .then(async (r) => (r.ok ? ((await r.json()) as MotsAMotsAffiches) : null))
      .catch(() => null);
    chargees.set(cle, p);
    // Une source injoignable n'est pas gardée : on réessaiera au prochain affichage.
    void p.then((m) => {
      if (m === null && chargees.get(cle) === p) chargees.delete(cle);
    });
  }
  return p;
}

/**
 * Mot à mot du verset ; null tant qu'il arrive ou s'il est indisponible. `nbMots` : au moindre doute (nombre de mots
 * différent du texte affiché), on ne montre rien plutôt que des sens décalés.
 */
export function useMotsAMots(
  lecture: string,
  sourate: number | null,
  verset: number | null,
  nbMots: number,
  actif: boolean,
): MotsAMotsAffiches | null {
  const [trouve, setTrouve] = useState<{ cle: string; valeur: MotsAMotsAffiches | null } | null>(null);
  const cle = sourate && verset ? `${lecture}-${sourate}-${verset}` : null;
  useEffect(() => {
    if (!actif || !sourate || !verset || !cle) return;
    let vivant = true;
    void charger(lecture, sourate, verset).then((m) => {
      if (vivant) setTrouve({ cle, valeur: m && m.mots.length === nbMots ? m : null });
    });
    return () => {
      vivant = false;
    };
  }, [actif, lecture, sourate, verset, cle, nbMots]);
  return actif && trouve && trouve.cle === cle ? trouve.valeur : null;
}
