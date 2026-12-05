"use client";

import { useCallback, useState } from "react";

/** Ce que le mode récital montre, retenu par compte sur cet appareil. */
export interface ReglagesRecital {
  phonetique: boolean;
  traduction: boolean;
  courbe: boolean;
  /** Taille de l'arabe : 0 petit, 1 moyen, 2 grand. */
  taille: 0 | 1 | 2;
  /** Écran sans barre système (là où le navigateur le permet). */
  pleinEcran: boolean;
}

export const REGLAGES_RECITAL: ReglagesRecital = {
  phonetique: true,
  traduction: true,
  courbe: true,
  taille: 1,
  pleinEcran: true,
};

const cle = (compteId: string) => `recital-reglages:${compteId}`;

function lire(compteId: string): ReglagesRecital {
  try {
    const brut: unknown = JSON.parse(localStorage.getItem(cle(compteId)) ?? "null");
    if (!brut || typeof brut !== "object") return REGLAGES_RECITAL;
    const b = brut as Partial<ReglagesRecital>;
    return {
      phonetique: b.phonetique !== false,
      traduction: b.traduction !== false,
      courbe: b.courbe !== false,
      taille: b.taille === 0 || b.taille === 2 ? b.taille : 1,
      pleinEcran: b.pleinEcran !== false,
    };
  } catch {
    return REGLAGES_RECITAL;
  }
}

/** Réglages du mode récital (lus au premier affichage, enregistrés à chaque changement). */
export function useReglagesRecital(compteId: string) {
  // Le récital ne s'affiche qu'après un toucher : jamais rendu sur le serveur, on peut lire tout de suite.
  const [reglages, setReglages] = useState<ReglagesRecital>(() =>
    typeof window === "undefined" ? REGLAGES_RECITAL : lire(compteId),
  );
  const modifier = useCallback(
    (m: Partial<ReglagesRecital>) => {
      setReglages((r) => {
        const n = { ...r, ...m };
        try {
          localStorage.setItem(cle(compteId), JSON.stringify(n));
        } catch {
          // stockage indisponible : le réglage vaut pour cette visite
        }
        return n;
      });
    },
    [compteId],
  );
  return { reglages, modifier };
}
