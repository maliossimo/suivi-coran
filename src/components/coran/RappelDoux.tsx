"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";

interface Rappel {
  actif: boolean;
  /** HH:MM */
  heure: string;
}

const CLE = "coran-rappel-doux";
const DEFAUT: Rappel = { actif: false, heure: "19:00" };

function lire(): Rappel {
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? "null") as Partial<Rappel> | null;
    if (!v) return DEFAUT;
    return {
      actif: v.actif === true,
      heure: typeof v.heure === "string" && /^\d\d:\d\d$/.test(v.heure) ? v.heure : DEFAUT.heure,
    };
  } catch {
    return DEFAUT;
  }
}

function maintenant(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Rappel doux, dans l'appli : l'élève choisit une heure ; passé cette heure, s'il n'a encore rien fait
 * aujourd'hui, un petit mot l'attend à l'ouverture. Rien n'est envoyé, rien ne s'impose.
 */
export function RappelDoux({ faitAujourdhui, lien }: { faitAujourdhui: boolean; lien: string }) {
  const [rappel, setRappel] = useState<Rappel>(DEFAUT);
  const [pret, setPret] = useState(false);
  const [ferme, setFerme] = useState(false);
  useEffect(() => {
    setRappel(lire());
    setPret(true);
  }, []);

  const changer = (r: Rappel) => {
    setRappel(r);
    try {
      localStorage.setItem(CLE, JSON.stringify(r));
    } catch {
      // le choix vaut pour cette visite
    }
  };
  const aRappeler = pret && rappel.actif && !faitAujourdhui && !ferme && maintenant() >= rappel.heure;

  return (
    <>
      {aRappeler ? (
        <div className="rappel-mot" role="status">
          <Bell size={18} aria-hidden="true" />
          <span>C’est l’heure que tu as choisie : un petit passage aujourd’hui ?</span>
          <a href={lien} className="rappel-mot-lien">
            Y aller
          </a>
          <button type="button" className="rappel-mot-fermer" onClick={() => setFerme(true)}>
            Plus tard
          </button>
        </div>
      ) : null}
      <details className="rappel-reglage" id="rappel">
        <summary>
          {rappel.actif ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
          {rappel.actif ? `Rappel à ${rappel.heure}` : "Me rappeler de réviser"}
        </summary>
        <div className="rappel-champs">
          <label className="rappel-ligne">
            <input
              type="checkbox"
              checked={rappel.actif}
              onChange={(e) => changer({ ...rappel, actif: e.target.checked })}
            />
            <span>Un petit mot à l’ouverture de l’appli, passée cette heure</span>
          </label>
          <label className="rappel-ligne">
            <span>Heure</span>
            <input
              type="time"
              value={rappel.heure}
              onChange={(e) => e.target.value && changer({ ...rappel, heure: e.target.value })}
            />
          </label>
          <p className="rappel-note">
            Le rappel n’apparaît que quand tu ouvres l’appli. Rien n’est envoyé sur ton téléphone.
          </p>
        </div>
      </details>
    </>
  );
}
