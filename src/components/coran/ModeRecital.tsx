"use client";

import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { decouperMots, type RepereMot } from "@/domain/coran";
import type { Melodie } from "@/domain/melodie";
import { phonetiqueMot } from "@/domain/phonetique";
import { useTraduction } from "./traduction";

export interface VersetRecital {
  sourate: number;
  /** Numéro du verset ; 0 pour la basmala. */
  n: number;
  texte: string;
  nomLatin: string;
  nomAr: string;
}

/**
 * Mode récital : un écran sombre pour suivre la récitation, le mot dit en doré, sa phonétique dessous,
 * la traduction du verset et la courbe de la mélodie de la voix.
 */
export function ModeRecital({
  verset,
  mot,
  joue,
  nomRecitateur,
  lecture,
  reperes,
  audio,
  melodie,
  onBasculer,
  onPrecedent,
  onSuivant,
  onFermer,
}: {
  verset: VersetRecital | null;
  /** Numéro (à partir de 1) du mot récité en ce moment ; null avant le premier mot. */
  mot: number | null;
  joue: boolean;
  nomRecitateur: string;
  lecture: "hafs" | "warsh";
  reperes: readonly RepereMot[] | null;
  audio: RefObject<HTMLAudioElement | null>;
  melodie: Melodie | null;
  onBasculer: () => void;
  onPrecedent: () => void;
  onSuivant: () => void;
  onFermer: () => void;
}) {
  const traduction = useTraduction(
    lecture,
    verset?.sourate ?? null,
    verset && verset.n > 0 ? verset.n : null,
  );

  const mots = useMemo(() => {
    if (!verset) return [];
    const bruts = decouperMots(verset.texte).filter((m) => m.mot !== null);
    return bruts.map((m, i) => ({
      n: m.mot as number,
      texte: m.texte,
      // Les repères et la phonétique suivent le texte Hafs.
      phonetique:
        lecture === "hafs"
          ? phonetiqueMot(m.texte, { apresMot: i > 0, finDeVerset: i === bruts.length - 1 })
          : "",
    }));
  }, [verset, lecture]);

  // L'écran reste allumé pendant le récital ; la page derrière ne défile pas.
  useEffect(() => {
    const defilement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let verrou: { release: () => Promise<void> } | null = null;
    void (
      navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<typeof verrou> } }
    ).wakeLock
      ?.request("screen")
      .then((v) => {
        verrou = v;
      })
      .catch(() => undefined);
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
    };
    window.addEventListener("keydown", echap);
    return () => {
      document.body.style.overflow = defilement;
      window.removeEventListener("keydown", echap);
      void verrou?.release().catch(() => undefined);
    };
  }, [onFermer]);

  const etat = (n: number) => (mot === null ? "repos" : n < mot ? "dit" : n === mot ? "actif" : "a-venir");

  return createPortal(
    <div className="recital" data-lecture={lecture} role="dialog" aria-modal="true" aria-label="Mode récital">
      <button type="button" className="recital-fermer" onClick={onFermer} aria-label="Fermer le mode récital">
        <X size={22} aria-hidden="true" />
      </button>

      <header className="recital-entete">
        <p className="recital-titre">
          {verset
            ? `Sourate ${verset.nomLatin} · ${verset.n > 0 ? `verset ${verset.n}` : "basmala"}`
            : "Mode récital"}
        </p>
        {verset ? (
          <p className="recital-nom-arabe" lang="ar" dir="rtl">
            سورة {verset.nomAr}
          </p>
        ) : null}
        <p className="recital-recitateur">Récitation : {nomRecitateur}</p>
      </header>

      <div className="recital-corps">
        <div className="recital-mots" lang="ar" dir="rtl">
          {mots.map((m) => (
            <span key={m.n} className="recital-mot" data-etat={etat(m.n)}>
              <span className="recital-arabe">{m.texte}</span>
              {m.phonetique ? (
                <span className="recital-phonetique" lang="fr" dir="ltr">
                  {m.phonetique}
                </span>
              ) : null}
            </span>
          ))}
        </div>

        {traduction ? (
          <p className="recital-traduction">
            {traduction.texte.split(/(\[\d+\])/).map((morceau, i) =>
              /^\[\d+\]$/.test(morceau) ? (
                <sup key={i} className="recital-note">
                  {morceau.slice(1, -1)}
                </sup>
              ) : (
                morceau
              ),
            )}
            <small>
              Traduction : Muhammad Hamidullah · {traduction.source.editeur}
              {traduction.source.version ? ` (version ${traduction.source.version})` : ""}
            </small>
          </p>
        ) : null}

        <CourbeMelodie melodie={melodie} reperes={reperes} mots={mots} audio={audio} joue={joue} />
      </div>

      <div className="recital-commandes">
        <button type="button" onClick={onPrecedent} aria-label="Verset précédent">
          <SkipBack size={26} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="recital-lecture"
          onClick={onBasculer}
          aria-label={joue ? "Mettre en pause" : "Lire"}
        >
          {joue ? <Pause size={30} aria-hidden="true" /> : <Play size={30} aria-hidden="true" />}
        </button>
        <button type="button" onClick={onSuivant} aria-label="Verset suivant">
          <SkipForward size={26} aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body,
  );
}

const LARGEUR = 320;
const HAUTEUR = 176;
const MARGE = { gauche: 58, droite: 10, haut: 12, bas: 28 };

/** La courbe de la hauteur de la voix, avec un point lumineux qui suit la récitation. */
function CourbeMelodie({
  melodie,
  reperes,
  mots,
  audio,
  joue,
}: {
  melodie: Melodie | null;
  reperes: readonly RepereMot[] | null;
  mots: { n: number; phonetique: string }[];
  audio: RefObject<HTMLAudioElement | null>;
  joue: boolean;
}) {
  const curseur = useRef<SVGLineElement>(null);
  const point = useRef<SVGCircleElement>(null);
  const halo = useRef<SVGCircleElement>(null);
  const rogne = useRef<SVGRectElement>(null);
  const identifiant = useId().replace(/:/g, "");

  const forme = useMemo(() => {
    if (!melodie) return null;
    const valeurs = melodie.tons.filter((t): t is number => t !== null);
    if (valeurs.length < 4) return null;
    const duree = melodie.tons.length * melodie.pas;
    const bas = Math.min(-0.6, Math.min(...valeurs) - 0.2);
    const haut = Math.max(4.2, Math.max(...valeurs) + 0.4);
    const x = (t: number) => MARGE.gauche + (t / duree) * (LARGEUR - MARGE.gauche - MARGE.droite);
    const y = (ton: number) =>
      MARGE.haut + (1 - (ton - bas) / (haut - bas)) * (HAUTEUR - MARGE.haut - MARGE.bas);
    // Un trait continu par suite de mesures ; un trou de plus de 3 mesures (silence) le coupe.
    const fond = HAUTEUR - MARGE.bas;
    let chemin = "";
    let aire = "";
    let trou = 99;
    let debutX = 0;
    let finX = 0;
    const fermer = () => {
      if (trou <= 3 || aire === "" || finX === debutX) return;
      aire += `L${finX.toFixed(1)} ${fond} L${debutX.toFixed(1)} ${fond} Z `;
    };
    melodie.tons.forEach((ton, i) => {
      if (ton === null) {
        trou++;
        return;
      }
      const px = x(i * melodie.pas);
      if (trou > 3) {
        fermer();
        debutX = px;
        chemin += `M${px.toFixed(1)} ${y(ton).toFixed(1)} `;
        aire += `M${px.toFixed(1)} ${fond} L${px.toFixed(1)} ${y(ton).toFixed(1)} `;
      } else {
        chemin += `L${px.toFixed(1)} ${y(ton).toFixed(1)} `;
        aire += `L${px.toFixed(1)} ${y(ton).toFixed(1)} `;
      }
      finX = px;
      trou = 0;
    });
    trou = 99;
    fermer();
    const lignes = Array.from({ length: Math.floor(haut) + 1 }, (_, k) => k).filter((k) => k <= haut);
    return { duree, x, y, chemin, aire, lignes };
  }, [melodie]);

  // Étiquettes sous la courbe : la phonétique de chaque mot, à l'instant où il commence (sans chevauchement).
  const etiquettes = useMemo(() => {
    if (!forme || !reperes) return [];
    const parNumero = new Map(mots.map((m) => [m.n, m.phonetique]));
    const resultat: { x: number; texte: string }[] = [];
    let dernierX = -99;
    for (const r of reperes) {
      const texte = parNumero.get(r.mot);
      if (!texte) continue;
      const x = forme.x(r.debut / 1000);
      if (x - dernierX < 30) continue;
      resultat.push({ x, texte });
      dernierX = x;
    }
    return resultat;
  }, [forme, reperes, mots]);

  // Le point suit l'audio image par image (sans repasser par React).
  useEffect(() => {
    if (!forme || !melodie) return;
    let image = 0;
    let dernierY = forme.y(0);
    const placer = () => {
      const t = audio.current?.currentTime ?? 0;
      const i = Math.round(t / melodie.pas);
      let ton: number | null = null;
      for (let k = 0; k <= 4 && ton === null; k++) ton = melodie.tons[i - k] ?? melodie.tons[i + k] ?? null;
      if (ton !== null) dernierY = forme.y(ton);
      const px = forme.x(Math.min(t, forme.duree));
      curseur.current?.setAttribute("x1", String(px));
      curseur.current?.setAttribute("x2", String(px));
      rogne.current?.setAttribute("width", String(Math.max(0, px - MARGE.gauche)));
      for (const e of [point.current, halo.current]) {
        e?.setAttribute("cx", String(px));
        e?.setAttribute("cy", String(dernierY));
      }
      if (joue) image = requestAnimationFrame(placer);
    };
    placer();
    return () => cancelAnimationFrame(image);
  }, [forme, melodie, audio, joue]);

  if (!forme) {
    return (
      <p className="recital-courbe-vide" role="status">
        {melodie === null ? "La courbe de la mélodie apparaît quand le verset est analysé." : ""}
      </p>
    );
  }
  return (
    <figure className="recital-courbe">
      <svg viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} role="img" aria-label="Courbe de la mélodie de la voix">
        {forme.lignes.map((k) => (
          <g key={k}>
            <line
              className={k === 0 ? "recital-base" : "recital-grille"}
              x1={MARGE.gauche}
              x2={LARGEUR - MARGE.droite}
              y1={forme.y(k)}
              y2={forme.y(k)}
            />
            <text className="recital-axe" x={MARGE.gauche - 4} y={forme.y(k) + 2.5} textAnchor="end">
              {k === 0 ? "Note de base" : `+${k} ton${k > 1 ? "s" : ""}`}
            </text>
          </g>
        ))}
        <defs>
          <linearGradient id={`rc-aire-${identifiant}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e2be6e" stopOpacity="0.32" />
            <stop offset="1" stopColor="#e2be6e" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`rc-fait-${identifiant}`}>
            <rect ref={rogne} x={MARGE.gauche} y="0" width="0" height={HAUTEUR} />
          </clipPath>
        </defs>
        <path className="recital-aire" d={forme.aire} fill={`url(#rc-aire-${identifiant})`} />
        <path className="recital-trace recital-trace-avenir" d={forme.chemin} />
        <path className="recital-trace" d={forme.chemin} clipPath={`url(#rc-fait-${identifiant})`} />
        <line className="recital-curseur" ref={curseur} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} />
        <circle className="recital-halo" ref={halo} r="9" />
        <circle className="recital-point" ref={point} r="4" />
        {etiquettes.map((e) => (
          <text key={e.x} className="recital-etiquette" x={e.x} y={HAUTEUR - 9}>
            {e.texte}
          </text>
        ))}
      </svg>
    </figure>
  );
}
