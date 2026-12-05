"use client";

import {
  EyeOff,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Share2,
  SkipBack,
  SkipForward,
  Square,
  X,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { decouperMots, type RepereMot } from "@/domain/coran";
import type { Melodie } from "@/domain/melodie";
import { phonetiqueMot } from "@/domain/phonetique";
import {
  arabeCache,
  ENTRAINEMENTS,
  LIBELLE_ENTRAINEMENT,
  phonetiqueCachee,
  type Entrainement,
} from "@/domain/recital";
import { carteVerset, partagerCarte } from "./carteVerset";
import { microPossible, useMaVoix } from "./maVoix";
import type { EtatMelodie } from "./melodie";
import { useReglagesRecital, type ReglagesRecital } from "./reglagesRecital";
import { useTraduction } from "./traduction";

export interface VersetRecital {
  sourate: number;
  /** Numéro du verset ; 0 pour la basmala. */
  n: number;
  texte: string;
  nomLatin: string;
  nomAr: string;
}

interface Props {
  verset: VersetRecital | null;
  /** Numéro (à partir de 1) du mot récité en ce moment ; null avant le premier mot. */
  mot: number | null;
  joue: boolean;
  nomRecitateur: string;
  lecture: "hafs" | "warsh";
  /** Compte connecté : les réglages du récital se retiennent par compte. */
  compteId: string;
  reperes: readonly RepereMot[] | null;
  audio: RefObject<HTMLAudioElement | null>;
  melodie: Melodie | null;
  etatMelodie: EtatMelodie;
  onReessayerMelodie: () => void;
  /** Récitateurs verset par verset, pour en changer sans quitter l'écran. */
  recitateurs: { valeur: string; libelle: string }[];
  recitateurId: string | null;
  onRecitateur: (id: string) => void;
  onBasculer: () => void;
  onPrecedent: () => void;
  onSuivant: () => void;
  /** Toucher un mot : la récitation s'y place. */
  onMot: (n: number) => void;
  /** Appui long sur un mot : il rejoint les mots à revoir. */
  onMarquerMot: (texte: string) => void;
  onFermer: () => void;
}

/**
 * Mode récital : un écran sombre pour suivre la récitation, le mot dit en doré, sa phonétique dessous,
 * la traduction du verset et la courbe de la mélodie de la voix (avec, si on le veut, celle de sa propre voix).
 */
export function ModeRecital(props: Props) {
  const { verset, lecture, compteId } = props;
  // La fonction de fermeture change à chaque affichage : on la garde dans une réserve pour ne pas relancer les effets.
  const fermer = useRef(props.onFermer);
  fermer.current = props.onFermer;
  const onFermer = useCallback(() => fermer.current(), []);
  const { reglages, modifier } = useReglagesRecital(compteId);
  const [panneau, setPanneau] = useState(false);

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

  // Plein écran (sans la barre du système) là où le navigateur le permet ; on en sort en fermant le récital.
  useEffect(() => {
    const racine = document.documentElement;
    if (reglages.pleinEcran && !document.fullscreenElement)
      void racine.requestFullscreen?.({ navigationUI: "hide" }).catch(() => undefined);
    if (!reglages.pleinEcran && document.fullscreenElement)
      void document.exitFullscreen().catch(() => undefined);
  }, [reglages.pleinEcran]);
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  return createPortal(
    <div
      className="recital"
      data-lecture={lecture}
      data-taille={reglages.taille}
      role="dialog"
      aria-modal="true"
      aria-label="Mode récital"
    >
      <button
        type="button"
        className="recital-reglages-bouton"
        onClick={() => setPanneau(true)}
        aria-label="Réglages du mode récital"
        aria-haspopup="dialog"
      >
        <Settings2 size={20} aria-hidden="true" />
      </button>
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
        <p className="recital-recitateur">Récitation : {props.nomRecitateur}</p>
      </header>

      <VersetRecitalAffiche
        key={verset ? `${verset.sourate}:${verset.n}` : "vide"}
        {...props}
        reglages={reglages}
      />

      {panneau ? (
        <PanneauRecital
          reglages={reglages}
          modifier={modifier}
          recitateurs={props.recitateurs}
          recitateurId={props.recitateurId}
          onRecitateur={props.onRecitateur}
          onFermer={() => setPanneau(false)}
        />
      ) : null}
    </div>,
    document.body,
  );
}

/** Le contenu d'un verset : repart de zéro (mots touchés, voix de l'élève) à chaque nouveau verset. */
function VersetRecitalAffiche({
  verset,
  mot,
  joue,
  lecture,
  reperes,
  audio,
  melodie,
  etatMelodie,
  onReessayerMelodie,
  onBasculer,
  onPrecedent,
  onSuivant,
  onMot,
  onMarquerMot,
  reglages,
}: Props & { reglages: ReglagesRecital }) {
  const traduction = useTraduction(
    lecture,
    verset?.sourate ?? null,
    verset && verset.n > 0 ? verset.n : null,
  );
  const voix = useMaVoix();
  const [entrainement, setEntrainement] = useState<Entrainement>("normal");
  const [touches, setTouches] = useState<ReadonlySet<number>>(new Set());
  const [info, setInfo] = useState<string | null>(null);
  const [carte, setCarte] = useState<"repos" | "creation">("repos");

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

  const prevenir = (texte: string) => {
    setInfo(texte);
    setTimeout(() => setInfo((t) => (t === texte ? null : t)), 3200);
  };

  // Toucher un mot : on s'y place (et on le voit, s'il était caché). Appui long : mot à revoir.
  const appui = useRef<{ minuterie: ReturnType<typeof setTimeout> | null; longue: boolean }>({
    minuterie: null,
    longue: false,
  });
  const debutAppui = (texte: string) => {
    appui.current.longue = false;
    if (appui.current.minuterie) clearTimeout(appui.current.minuterie);
    appui.current.minuterie = setTimeout(() => {
      appui.current.minuterie = null;
      appui.current.longue = true;
      navigator.vibrate?.(15);
      if (verset && verset.n > 0) {
        onMarquerMot(texte);
        prevenir("Mot ajouté à tes mots à revoir.");
      }
    }, 520);
  };
  const annulerAppui = () => {
    if (appui.current.minuterie) clearTimeout(appui.current.minuterie);
    appui.current.minuterie = null;
  };
  const finAppui = (n: number) => {
    const etaitLongue = appui.current.longue;
    annulerAppui();
    if (etaitLongue) return;
    setTouches((t) => new Set(t).add(n));
    if (voix.etat === "enregistre") voix.arreter();
    onMot(n);
  };

  const jouerOuPause = () => {
    if (voix.etat === "enregistre") voix.arreter();
    onBasculer();
  };

  const basculerVoix = () => {
    if (voix.etat === "enregistre") {
      voix.arreter();
      return;
    }
    if (joue) onBasculer(); // le micro n'écoute pas la récitation : on la met en pause
    void voix.demarrer();
  };

  const partager = async () => {
    if (!verset) return;
    setCarte("creation");
    try {
      const blob = await carteVerset({
        arabe: verset.texte.replace(/[۝٠-٩]+\s*$/u, "").trim(),
        traduction: traduction?.texte.replace(/\s*\[\d+\]/g, "").trim() || null,
        titre: `Sourate ${verset.nomLatin} · verset ${verset.n}`,
        nomArabe: verset.nomAr,
        lecture,
        source: traduction
          ? `Muhammad Hamidullah · ${traduction.source.editeur}${traduction.source.version ? ` (v. ${traduction.source.version})` : ""}`
          : null,
      });
      const resultat = await partagerCarte(blob, `coran-${verset.sourate}-${verset.n}`);
      if (resultat === "telecharge") prevenir("Image enregistrée dans tes téléchargements.");
    } catch {
      prevenir("L’image n’a pas pu être créée.");
    } finally {
      setCarte("repos");
    }
  };

  const etat = (n: number) => (mot === null ? "repos" : n < mot ? "dit" : n === mot ? "actif" : "a-venir");
  const suivant = () => {
    const i = ENTRAINEMENTS.indexOf(entrainement);
    setEntrainement(ENTRAINEMENTS[(i + 1) % ENTRAINEMENTS.length]!);
  };
  const afficherCourbe = reglages.courbe || voix.etat !== "repos" || voix.melodie !== null;
  const etiquettes = reglages.phonetique ? mots : mots.map((m) => ({ ...m, phonetique: "" }));

  return (
    <>
      <div className="recital-corps">
        <div className="recital-mots" lang="ar" dir="rtl">
          {mots.map((m, rang) => {
            const e = etat(m.n);
            const vu = touches.has(m.n) || e === "actif" || e === "dit";
            const arabeMasque = arabeCache(entrainement, rang, vu);
            const phonMasquee = phonetiqueCachee(entrainement, rang, vu);
            return (
              <button
                type="button"
                key={m.n}
                className="recital-mot"
                data-etat={e}
                data-cache={arabeMasque ? "oui" : undefined}
                onPointerDown={() => debutAppui(m.texte)}
                onPointerUp={() => finAppui(m.n)}
                onPointerLeave={annulerAppui}
                onPointerCancel={annulerAppui}
                onContextMenu={(ev) => ev.preventDefault()}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    setTouches((t) => new Set(t).add(m.n));
                    onMot(m.n);
                  }
                }}
                aria-label={arabeMasque ? `Mot ${rang + 1} caché` : m.texte}
              >
                <span className="recital-arabe">{arabeMasque ? "• • •" : m.texte}</span>
                {reglages.phonetique && m.phonetique && !phonMasquee ? (
                  <span className="recital-phonetique" lang="fr" dir="ltr">
                    {m.phonetique}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {entrainement !== "normal" ? (
          <p className="recital-entrainement" role="status">
            <EyeOff size={14} aria-hidden="true" />
            {LIBELLE_ENTRAINEMENT[entrainement]} · touche un mot pour le voir
          </p>
        ) : null}

        {reglages.traduction && traduction ? (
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

        {afficherCourbe ? (
          <CourbeMelodie
            melodie={melodie}
            etat={etatMelodie}
            onReessayer={onReessayerMelodie}
            reperes={reperes}
            mots={etiquettes}
            audio={audio}
            joue={joue}
            voix={voix.melodie}
            enregistre={voix.etat === "enregistre"}
          />
        ) : null}

        {voix.erreur ? (
          <p className="recital-courbe-vide" role="alert">
            {voix.erreur}
          </p>
        ) : voix.etat === "enregistre" ? (
          <p className="recital-courbe-vide" role="status">
            Je t’écoute : récite maintenant (la récitation est en pause).
          </p>
        ) : voix.melodie ? (
          <p className="recital-courbe-vide" role="status">
            Lance la récitation pour comparer ta courbe à la sienne.
          </p>
        ) : info ? (
          <p className="recital-courbe-vide" role="status">
            {info}
          </p>
        ) : null}

        <div className="recital-outils">
          {microPossible() && melodie ? (
            <>
              <button
                type="button"
                className={voix.etat === "enregistre" ? "recital-outil enregistre" : "recital-outil"}
                onClick={basculerVoix}
                disabled={voix.etat === "autorisation"}
                aria-pressed={voix.etat === "enregistre"}
              >
                {voix.etat === "enregistre" ? (
                  <Square size={16} aria-hidden="true" />
                ) : (
                  <Mic size={16} aria-hidden="true" />
                )}
                {voix.etat === "enregistre" ? "Arrêter" : voix.melodie ? "Refaire ma voix" : "Ma voix"}
              </button>
              {voix.melodie && voix.etat !== "enregistre" ? (
                <button
                  type="button"
                  className="recital-outil"
                  onClick={voix.effacer}
                  aria-label="Effacer ma courbe"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
              ) : null}
            </>
          ) : null}
          <button
            type="button"
            className={entrainement === "normal" ? "recital-outil" : "recital-outil actif"}
            onClick={suivant}
            aria-label={`S’entraîner : ${LIBELLE_ENTRAINEMENT[entrainement]}. Changer`}
          >
            <EyeOff size={16} aria-hidden="true" />
            {entrainement === "normal" ? "S’entraîner" : LIBELLE_ENTRAINEMENT[entrainement]}
          </button>
          {verset && verset.n > 0 ? (
            <button
              type="button"
              className="recital-outil"
              onClick={partager}
              disabled={carte === "creation"}
              aria-label="Partager ce verset en image"
            >
              <Share2 size={16} aria-hidden="true" />
              {carte === "creation" ? "Création…" : "Partager"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="recital-commandes">
        <button type="button" onClick={onPrecedent} aria-label="Verset précédent">
          <SkipBack size={26} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="recital-lecture"
          onClick={jouerOuPause}
          aria-label={joue ? "Mettre en pause" : "Lire"}
        >
          {joue ? <Pause size={30} aria-hidden="true" /> : <Play size={30} aria-hidden="true" />}
        </button>
        <button type="button" onClick={onSuivant} aria-label="Verset suivant">
          <SkipForward size={26} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

/** Réglages du mode récital : ce qu'on voit, la taille de l'arabe, le plein écran, le récitateur. */
function PanneauRecital({
  reglages,
  modifier,
  recitateurs,
  recitateurId,
  onRecitateur,
  onFermer,
}: {
  reglages: ReglagesRecital;
  modifier: (m: Partial<ReglagesRecital>) => void;
  recitateurs: { valeur: string; libelle: string }[];
  recitateurId: string | null;
  onRecitateur: (id: string) => void;
  onFermer: () => void;
}) {
  const interrupteur = (cle: "phonetique" | "traduction" | "courbe" | "pleinEcran", libelle: string) => (
    <label className="recital-ligne">
      <span>{libelle}</span>
      <input
        type="checkbox"
        role="switch"
        checked={reglages[cle]}
        onChange={(e) => modifier({ [cle]: e.target.checked })}
      />
    </label>
  );
  return (
    <div className="recital-voile" onClick={onFermer}>
      <section
        className="recital-panneau"
        role="dialog"
        aria-modal="true"
        aria-label="Réglages du mode récital"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2>Réglages du récital</h2>
          <button type="button" onClick={onFermer} aria-label="Fermer les réglages">
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        {interrupteur("phonetique", "Phonétique sous chaque mot")}
        {interrupteur("traduction", "Traduction française")}
        {interrupteur("courbe", "Courbe de la mélodie")}
        {interrupteur("pleinEcran", "Plein écran (sans barre du système)")}
        <div className="recital-ligne">
          <span>Taille de l’arabe</span>
          <div className="recital-segments" role="group" aria-label="Taille de l’arabe">
            {(["Petit", "Moyen", "Grand"] as const).map((libelle, i) => (
              <button
                key={libelle}
                type="button"
                aria-pressed={reglages.taille === i}
                onClick={() => modifier({ taille: i as 0 | 1 | 2 })}
              >
                {libelle}
              </button>
            ))}
          </div>
        </div>
        {recitateurs.length > 1 ? (
          <label className="recital-ligne">
            <span>Récitateur</span>
            <select value={recitateurId ?? ""} onChange={(e) => onRecitateur(e.target.value)}>
              {recitateurs.map((r) => (
                <option key={r.valeur} value={r.valeur}>
                  {r.libelle}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </section>
    </div>
  );
}

const LARGEUR = 320;
const HAUTEUR = 176;
const MARGE = { gauche: 58, droite: 10, haut: 12, bas: 28 };

interface Trace {
  chemin: string;
  aire: string;
}

/** Le trait (et l'aire dessous) d'une mélodie ; un silence de plus de 3 mesures coupe le trait. */
function tracer(
  m: Melodie,
  duree: number,
  x: (t: number) => number,
  y: (ton: number) => number,
  fond: number,
): Trace {
  let chemin = "";
  let aire = "";
  let trou = 99;
  let debutX = 0;
  let finX = 0;
  const fermer = () => {
    if (trou <= 3 || aire === "" || finX === debutX) return;
    aire += `L${finX.toFixed(1)} ${fond} L${debutX.toFixed(1)} ${fond} Z `;
  };
  m.tons.forEach((ton, i) => {
    if (ton === null || i * m.pas > duree) {
      trou++;
      return;
    }
    const px = x(i * m.pas);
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
  return { chemin, aire };
}

/** La courbe de la hauteur de la voix, avec un point lumineux qui suit la récitation. */
function CourbeMelodie({
  melodie,
  etat,
  onReessayer,
  reperes,
  mots,
  audio,
  joue,
  voix,
  enregistre,
}: {
  melodie: Melodie | null;
  etat: EtatMelodie;
  onReessayer: () => void;
  reperes: readonly RepereMot[] | null;
  mots: { n: number; phonetique: string }[];
  audio: RefObject<HTMLAudioElement | null>;
  joue: boolean;
  /** La courbe de la voix de l'élève, si elle l'a enregistrée. */
  voix: Melodie | null;
  enregistre: boolean;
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
    const deVoix = (voix?.tons ?? []).filter((t, i): t is number => t !== null && i * voix!.pas <= duree);
    const tous = [...valeurs, ...deVoix];
    const bas = Math.min(-0.6, Math.min(...tous) - 0.2);
    const haut = Math.max(4.2, Math.max(...tous) + 0.4);
    const x = (t: number) => MARGE.gauche + (t / duree) * (LARGEUR - MARGE.gauche - MARGE.droite);
    const y = (ton: number) =>
      MARGE.haut + (1 - (ton - bas) / (haut - bas)) * (HAUTEUR - MARGE.haut - MARGE.bas);
    const fond = HAUTEUR - MARGE.bas;
    const lignes = Array.from({ length: Math.floor(haut) + 1 }, (_, k) => k).filter((k) => k <= haut);
    return {
      duree,
      x,
      y,
      lignes,
      ...tracer(melodie, duree, x, y, fond),
      voix: voix && deVoix.length > 3 ? tracer(voix, duree, x, y, fond) : null,
    };
  }, [melodie, voix]);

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
    const horsLigne = typeof navigator !== "undefined" && !navigator.onLine;
    return (
      <p className="recital-courbe-vide" role="status">
        {etat === "attente" ? (
          "Analyse de la voix en cours…"
        ) : etat === "aucune" ? (
          "Cette récitation n’a pas de courbe de mélodie."
        ) : etat === "impossible" ? (
          <>
            {horsLigne
              ? "Pas de réseau : la courbe a besoin du fichier audio. Télécharge la sourate (Réglages → Hors ligne) pour la voir sans connexion."
              : "La courbe n’a pas pu être calculée pour ce verset."}{" "}
            <button type="button" className="recital-reessayer" onClick={onReessayer}>
              Réessayer
            </button>
          </>
        ) : (
          "Pas assez de voix détectée sur ce verset pour tracer une courbe."
        )}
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
        {forme.voix ? <path className="recital-trace recital-trace-voix" d={forme.voix.chemin} /> : null}
        <line className="recital-curseur" ref={curseur} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} />
        <circle className="recital-halo" ref={halo} r="9" />
        <circle className="recital-point" ref={point} r="4" />
        {etiquettes.map((e) => (
          <text key={e.x} className="recital-etiquette" x={e.x} y={HAUTEUR - 9}>
            {e.texte}
          </text>
        ))}
      </svg>
      {voix || enregistre ? (
        <figcaption className="recital-legende">
          <span className="recital-legende-or">Récitateur</span>
          <span className="recital-legende-voix">Toi{enregistre ? " (en cours…)" : ""}</span>
          <small>Chaque voix est mesurée à partir de sa propre note de base.</small>
        </figcaption>
      ) : null}
    </figure>
  );
}
