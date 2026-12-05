"use client";

import { Hourglass, WifiOff } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EVENEMENT_ENREGISTREE } from "./fiche/enregistrementsEnAttente";

/** Au-delà de ce délai sans nouvelle page, on prévient que la connexion est lente. */
const DELAI_LENT_MS = 3500;

/**
 * Sans réseau : un bandeau rassure (on peut continuer, rien n'est perdu).
 * Réseau lent : un autre bandeau explique que la page arrive, avec un bouton pour réessayer.
 * Quand une séance en attente finit par partir, la page se met à jour.
 */
export function EtatReseau() {
  const router = useRouter();
  const chemin = usePathname();
  const [horsLigne, setHorsLigne] = useState(false);
  const [lent, setLent] = useState<string | null>(null);

  // Une page demandée qui tarde : le clic est noté, l'arrivée de la page efface l'alerte.
  useEffect(() => {
    setLent(null);
    let minuteur: number | undefined;
    const annuler = () => {
      window.clearTimeout(minuteur);
      minuteur = undefined;
    };
    const auClic = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const lien = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!lien || lien.target === "_blank" || lien.hasAttribute("download")) return;
      const url = new URL(lien.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      annuler();
      minuteur = window.setTimeout(() => {
        if (navigator.onLine) setLent(url.pathname + url.search);
      }, DELAI_LENT_MS);
    };
    document.addEventListener("click", auClic, true);
    return () => {
      document.removeEventListener("click", auClic, true);
      annuler();
    };
  }, [chemin]);

  useEffect(() => {
    const maj = () => setHorsLigne(!navigator.onLine);
    maj();
    window.addEventListener("online", maj);
    window.addEventListener("offline", maj);
    const rafraichir = () => router.refresh();
    window.addEventListener(EVENEMENT_ENREGISTREE, rafraichir);
    return () => {
      window.removeEventListener("online", maj);
      window.removeEventListener("offline", maj);
      window.removeEventListener(EVENEMENT_ENREGISTREE, rafraichir);
    };
  }, [router]);

  if (!horsLigne && lent) {
    return (
      <div className="bandeau-hors-ligne bandeau-lent" role="status">
        <Hourglass size={16} aria-hidden="true" />
        <span>Connexion lente : la page arrive.</span>
        <button type="button" onClick={() => location.assign(lent)}>
          Réessayer
        </button>
      </div>
    );
  }
  if (!horsLigne) return null;
  return (
    <div className="bandeau-hors-ligne" role="status">
      <WifiOff size={16} aria-hidden="true" />
      <span>Pas de réseau : continue, tes séances partiront toutes seules au retour de la connexion.</span>
    </div>
  );
}
