"use client";

import {
  EyeOff,
  Music,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  Settings2,
  Share2,
  SkipBack,
  SkipForward,
  Square,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  decouperMots,
  familleTajwid,
  FAMILLES_TAJWID,
  motsTajwid,
  type RepereMot,
  type SegmentTajwid,
} from "@/domain/coran";
import { squeletteMot } from "@/domain/essais";
import type { Melodie } from "@/domain/melodie";
import { phonetiqueMot } from "@/domain/phonetique";
import { lettresLourdes, reglesDuMot, type ContexteMot, type RegleMot } from "@/domain/reglesMot";
import { commentaireRessemblance, ressemblance, type Ressemblance } from "@/domain/ressemblance";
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
  /** Le verset découpé par règle de tajwid (texte Hafs) ; null sans tajwid. */
  tajwid: SegmentTajwid[] | null;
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
  /** Mots de ce verset déjà à revoir (formes sans voyelles). */
  aRevoir: ReadonlySet<string> | null;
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
  // Répéter le verset : le lecteur le rejoue au lieu de passer au suivant (aucun « fin » n'est alors envoyé).
  const [boucle, setBoucle] = useState(false);
  const lecteurAudio = props.audio;
  useEffect(() => {
    const a = lecteurAudio.current;
    if (a) a.loop = boucle;
    return () => {
      if (a) a.loop = false;
    };
  }, [boucle, lecteurAudio, verset?.n]);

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
        <span className="recital-ornement" aria-hidden="true">
          <i />
        </span>
      </header>

      <VersetRecitalAffiche
        key={verset ? `${verset.sourate}:${verset.n}` : "vide"}
        {...props}
        reglages={reglages}
        boucle={boucle}
        onBoucle={() => setBoucle((b) => !b)}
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
  aRevoir,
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
  boucle,
  onBoucle,
}: Props & { reglages: ReglagesRecital; boucle: boolean; onBoucle: () => void }) {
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
  /** Mots marqués pendant cette visite (en plus de ceux déjà à revoir). */
  /** Règle dont l'explication est affichée (d'un toucher sur sa pastille). */
  const [regleOuverte, setRegleOuverte] = useState<string | null>(null);
  const motsRef = useRef<HTMLDivElement>(null);
  const [marques, setMarques] = useState<ReadonlySet<number>>(new Set());
  /** Dernier mot touché : sa règle de tajwid reste affichée quand la lecture est à l'arrêt. */
  const [dernierTouche, setDernierTouche] = useState<number | null>(null);

  const mots = useMemo(() => {
    if (!verset) return [];
    const bruts = decouperMots(verset.texte).filter((m) => m.mot !== null);
    // Le tajwid suit les mêmes mots que le texte ; au moindre doute (nombre différent), on s'en passe.
    const parMot = verset.tajwid ? motsTajwid(verset.tajwid) : null;
    const segments = parMot && parMot.length === bruts.length ? parMot : null;
    return bruts.map((m, i) => ({
      n: m.mot as number,
      texte: m.texte,
      segments: segments?.[i] ?? null,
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
  const debutAppui = (texte: string, n: number) => {
    appui.current.longue = false;
    if (appui.current.minuterie) clearTimeout(appui.current.minuterie);
    appui.current.minuterie = setTimeout(() => {
      appui.current.minuterie = null;
      appui.current.longue = true;
      navigator.vibrate?.(15);
      if (verset && verset.n > 0) {
        onMarquerMot(texte);
        setMarques((d) => new Set(d).add(n));
        prevenir("Mot ajouté à tes mots à revoir.");
      }
    }, 520);
  };
  const annulerAppui = () => {
    if (appui.current.minuterie) clearTimeout(appui.current.minuterie);
    appui.current.minuterie = null;
  };
  // Un glissement horizontal sur les mots change de verset ; il ne compte alors ni comme un toucher ni comme un appui long.
  const balayage = useRef<{ x: number; y: number; deplace: boolean } | null>(null);
  const finAppui = (n: number) => {
    const etaitLongue = appui.current.longue;
    annulerAppui();
    if (etaitLongue || balayage.current?.deplace) return;
    setTouches((t) => new Set(t).add(n));
    setDernierTouche(n);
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
  const comparaison = useMemo(
    () =>
      melodie && voix.melodie && voix.etat !== "enregistre" ? ressemblance(melodie, voix.melodie) : null,
    [melodie, voix.melodie, voix.etat],
  );

  // Règles de tajwid du mot récité (ou du dernier mot touché quand la lecture est à l'arrêt) : celles colorées
  // dans les données, puis celles qu'on lit dans le texte (tafkhîm, tarqîq, lâm, izhâr du mîm, qalqala précisée).
  const motFocus = mot ?? dernierTouche;
  const regles = useMemo<RegleMot[]>(() => {
    const rang = mots.findIndex((x) => x.n === motFocus);
    const m = mots[rang];
    if (!m) return [];
    const cles = new Set<string>();
    for (const seg of m.segments ?? []) {
      if (typeof seg === "string") continue;
      const f = familleTajwid(seg[0]);
      if (f) cles.add(f);
    }
    const lues = reglesDuMot(m.texte, contexteDuMot(mots, rang), cles.has("qalqala"));
    const colorees: RegleMot[] = FAMILLES_TAJWID.filter(
      (f) => cles.has(f.cle) && !(f.cle === "qalqala" && lues.some((r) => r.cle === "qalqala")),
    ).map((f) => ({ cle: f.cle, libelle: f.libelle, arabe: f.arabe, aide: f.aide }));
    return [...colorees, ...lues];
  }, [mots, motFocus]);
  const avecTajwid = reglages.tajwid && mots.some((m) => m.segments);
  const motActif = mot;

  // Le filet sous le mot récité se remplit au rythme du mot (variable CSS --p, image par image).
  useEffect(() => {
    if (mot === null || !reperes) return;
    const repere = reperes.find((r) => r.mot === mot);
    if (!repere) return;
    let image = 0;
    const maj = () => {
      const lecteur = audio.current;
      const el = motsRef.current?.querySelector<HTMLElement>('[data-etat="actif"]');
      if (!lecteur || !el) return;
      const part = (lecteur.currentTime * 1000 - repere.debut) / Math.max(1, repere.fin - repere.debut);
      el.style.setProperty("--p", String(Math.max(0, Math.min(1, part))));
      if (joue) image = requestAnimationFrame(maj);
    };
    maj();
    return () => cancelAnimationFrame(image);
  }, [mot, reperes, joue, audio]);

  // Un très long verset défile dans sa zone : le mot récité y reste en vue, le reste de l'écran ne bouge pas.
  useEffect(() => {
    const zone = motsRef.current;
    const el = zone?.querySelector<HTMLElement>('[data-etat="actif"]');
    if (!zone || !el) return;
    const hors =
      el.offsetTop < zone.scrollTop || el.offsetTop + el.offsetHeight > zone.scrollTop + zone.clientHeight;
    if (hors)
      zone.scrollTo({ top: el.offsetTop - zone.clientHeight / 2 + el.offsetHeight / 2, behavior: "smooth" });
  }, [motActif]);

  return (
    <>
      {avecTajwid ? (
        <div className="recital-tajwid-zone">
          <div className="recital-tajwid" role="status" aria-live="polite">
            <span className="recital-tajwid-etiquette">Tajwid</span>
            {regles.map((f) => (
              <div key={f.libelle} className={`recital-regle tj-fond-${f.cle}`}>
                <button
                  type="button"
                  className="recital-regle-nom"
                  aria-expanded={regleOuverte === f.libelle}
                  onClick={() => setRegleOuverte((o) => (o === f.libelle ? null : f.libelle))}
                >
                  {f.libelle}
                </button>
              </div>
            ))}
          </div>
          {regles.find((f) => f.libelle === regleOuverte) ? (
            <p className="recital-regle-info">{regles.find((f) => f.libelle === regleOuverte)!.aide}</p>
          ) : null}
        </div>
      ) : null}
      <div className="recital-corps">
        <div
          className="recital-mots"
          lang="ar"
          dir="rtl"
          ref={motsRef}
          style={{ "--echelle": echelleDuVerset(mots.length) } as CSSProperties}
          onPointerDown={(e) => {
            balayage.current = { x: e.clientX, y: e.clientY, deplace: false };
          }}
          onPointerMove={(e) => {
            const b = balayage.current;
            if (b && !b.deplace && Math.hypot(e.clientX - b.x, e.clientY - b.y) > 12) {
              b.deplace = true;
              annulerAppui();
            }
          }}
          onPointerUp={(e) => {
            const b = balayage.current;
            if (!b) return;
            const dx = e.clientX - b.x;
            const dy = e.clientY - b.y;
            if (Math.abs(dx) > 64 && Math.abs(dy) < 48) {
              navigator.vibrate?.(8);
              if (dx < 0) onSuivant();
              else onPrecedent();
            }
          }}
          onPointerCancel={() => {
            balayage.current = null;
          }}
        >
          {mots.map((m, rang) => {
            const e = etat(m.n);
            const vu = touches.has(m.n) || e === "actif" || e === "dit";
            const arabeMasque = arabeCache(entrainement, rang, vu);
            const phonMasquee = phonetiqueCachee(entrainement, rang, vu);
            const revoir = marques.has(m.n) || Boolean(aRevoir?.has(squeletteMot(m.texte)));
            return (
              <button
                type="button"
                key={m.n}
                className="recital-mot"
                style={{ "--i": m.n } as CSSProperties}
                data-etat={e}
                data-cache={arabeMasque ? "oui" : undefined}
                data-revoir={revoir ? "oui" : undefined}
                onPointerDown={() => debutAppui(m.texte, m.n)}
                onPointerUp={() => finAppui(m.n)}
                onPointerLeave={annulerAppui}
                onPointerCancel={annulerAppui}
                onContextMenu={(ev) => ev.preventDefault()}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") {
                    ev.preventDefault();
                    setTouches((t) => new Set(t).add(m.n));
                    setDernierTouche(m.n);
                    onMot(m.n);
                  }
                }}
                aria-label={
                  arabeMasque ? `Mot ${rang + 1} caché` : `${m.texte}${revoir ? " (à revoir)" : ""}`
                }
              >
                <span className="recital-arabe">
                  {arabeMasque
                    ? "• • •"
                    : avecTajwid && m.segments
                      ? motColore(m.segments, lettresLourdes(m.texte, contexteDuMot(mots, rang)))
                      : m.texte}
                </span>
                {reglages.phonetique && m.phonetique && !phonMasquee ? (
                  <span className="recital-phonetique" lang="fr" dir="ltr">
                    {m.phonetique}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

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
            comparaison={comparaison}
            onEffacer={voix.effacer}
          />
        ) : null}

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
            Lance la récitation pour voir où ta mélodie s’en écarte.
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
                  <Music size={16} aria-hidden="true" />
                )}
                {voix.etat === "enregistre" ? "Arrêter" : voix.melodie ? "Refaire" : "Compare ma voix"}
              </button>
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
        <button
          type="button"
          className="recital-boucle"
          aria-pressed={boucle}
          onClick={onBoucle}
          aria-label={boucle ? "Ne plus répéter le verset" : "Répéter le verset"}
        >
          <Repeat1 size={20} aria-hidden="true" />
        </button>
        <button type="button" onClick={onPrecedent} aria-label="Verset précédent">
          <SkipBack size={26} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="recital-lecture"
          onClick={jouerOuPause}
          aria-label={joue ? "Mettre en pause" : "Lire"}
        >
          <AnneauLecture audio={audio} joue={joue} />
          {joue ? <Pause size={30} aria-hidden="true" /> : <Play size={30} aria-hidden="true" />}
        </button>
        <button type="button" onClick={onSuivant} aria-label="Verset suivant">
          <SkipForward size={26} aria-hidden="true" />
        </button>
        <span className="recital-commandes-vide" aria-hidden="true" />
      </div>
    </>
  );
}

/** Un verset court s'affiche en plus grand pour remplir l'écran ; un long garde la taille normale. */
function echelleDuVerset(nbMots: number): number {
  if (nbMots <= 3) return 1.9;
  if (nbMots <= 5) return 1.6;
  if (nbMots <= 8) return 1.3;
  if (nbMots <= 12) return 1.12;
  return 1;
}

const CIRCONFERENCE = 2 * Math.PI * 29;

/**
 * Anneau de progression autour du bouton lecture ; la même progression alimente le fin trait doré en haut de l'écran
 * (variable CSS `--progres` du récital). Mis à jour image par image, sans repasser par React.
 */
function AnneauLecture({ audio, joue }: { audio: RefObject<HTMLAudioElement | null>; joue: boolean }) {
  const trait = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let image = 0;
    const dessiner = () => {
      const lecteur = audio.current;
      const duree =
        lecteur && Number.isFinite(lecteur.duration) && lecteur.duration > 0 ? lecteur.duration : 0;
      const part = duree && lecteur ? Math.min(1, lecteur.currentTime / duree) : 0;
      trait.current?.setAttribute("stroke-dashoffset", String(CIRCONFERENCE * (1 - part)));
      trait.current?.closest<HTMLElement>(".recital")?.style.setProperty("--progres", String(part));
    };
    const boucle = () => {
      dessiner();
      if (joue) image = requestAnimationFrame(boucle);
    };
    boucle();
    const lecteur = audio.current;
    lecteur?.addEventListener("seeked", dessiner);
    lecteur?.addEventListener("loadedmetadata", dessiner);
    return () => {
      cancelAnimationFrame(image);
      lecteur?.removeEventListener("seeked", dessiner);
      lecteur?.removeEventListener("loadedmetadata", dessiner);
    };
  }, [audio, joue]);
  return (
    <svg className="recital-anneau" viewBox="0 0 64 64" aria-hidden="true">
      <circle className="recital-anneau-fond" cx="32" cy="32" r="29" />
      <circle
        ref={trait}
        className="recital-anneau-trait"
        cx="32"
        cy="32"
        r="29"
        strokeDasharray={CIRCONFERENCE}
        strokeDashoffset={CIRCONFERENCE}
        transform="rotate(-90 32 32)"
      />
    </svg>
  );
}

/** Le mot d'avant et celui d'après, pour les règles qui en dépendent. */
function contexteDuMot(mots: readonly { texte: string }[], rang: number): ContexteMot {
  return {
    precedent: mots[rang - 1]?.texte ?? null,
    suivant: mots[rang + 1]?.texte ?? null,
    finDeVerset: rang === mots.length - 1,
  };
}

/**
 * Un mot en couleurs de tajwid ; les lettres lourdes (tafkhîm) sont en plus soulignées de points.
 * `lourdes` : rangs des lettres (une lettre et ses signes comptent pour une).
 */
function motColore(segments: readonly SegmentTajwid[], lourdes: ReadonlySet<number>) {
  const signes = segments.flatMap((seg) =>
    [...(typeof seg === "string" ? seg : seg[1])].map((c) => ({
      c,
      famille: typeof seg === "string" ? null : familleTajwid(seg[0]),
    })),
  );
  let rang = -1;
  const caracteres = signes.map((x) => {
    if (!/\p{Mn}/u.test(x.c) || rang < 0) rang++;
    return { ...x, lourde: lourdes.has(rang) };
  });
  const groupes: { texte: string; famille: string | null; lourde: boolean }[] = [];
  for (const x of caracteres) {
    const dernier = groupes.at(-1);
    if (dernier && dernier.famille === x.famille && dernier.lourde === x.lourde) dernier.texte += x.c;
    else groupes.push({ texte: x.c, famille: x.famille, lourde: x.lourde });
  }
  return groupes.map((g, k) =>
    g.famille || g.lourde ? (
      <span
        key={k}
        className={`${g.famille ? `tj tj-${g.famille}` : ""}${g.lourde ? " tj-lourde" : ""}`.trim()}
      >
        {g.texte}
      </span>
    ) : (
      g.texte
    ),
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
  const interrupteur = (
    cle: "phonetique" | "traduction" | "courbe" | "tajwid" | "explications",
    libelle: string,
  ) => (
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
        {interrupteur("tajwid", "Couleurs et règles du tajwid")}
        {reglages.tajwid ? (
          <details className="recital-legende-tajwid">
            <summary>Légende des règles</summary>
            <ul>
              {FAMILLES_TAJWID.map((f) => (
                <li key={f.cle} className={`recital-regle tj-fond-${f.cle}`}>
                  <span className="recital-regle-nom">
                    {f.libelle} <span lang="ar">{f.arabe}</span>
                  </span>
                  <span className="recital-regle-aide">{f.aide}</span>
                </li>
              ))}
              <li className="recital-regle tj-fond-tafkhim">
                <span className="recital-regle-nom">
                  Tafkhîm <span lang="ar">تفخيم</span> · lettres soulignées de points
                </span>
                <span className="recital-regle-aide">
                  Lettres lourdes (خ ص ض غ ط ق ظ), rā’ lourd, lâm lourd d’Allah : prononcer « bouche pleine »
                </span>
              </li>
              <li className="recital-regle tj-fond-tarqiq">
                <span className="recital-regle-nom">
                  Tarqîq <span lang="ar">ترقيق</span>
                </span>
                <span className="recital-regle-aide">
                  Rā’ léger, lâm léger d’Allah : prononcer « bouche mince »
                </span>
              </li>
              <li className="recital-regle tj-fond-izhar-mim">
                <span className="recital-regle-nom">
                  Izhâr du mîm <span lang="ar">إظهار شفوي</span>
                </span>
                <span className="recital-regle-aide">
                  Mîm sans voyelle devant toute lettre sauf ب et م : bien prononcé
                </span>
              </li>
              <li className="recital-regle tj-fond-lam-lunaire">
                <span className="recital-regle-nom">
                  Lâm lunaire / solaire <span lang="ar">لام قمرية · شمسية</span>
                </span>
                <span className="recital-regle-aide">
                  Lunaire : le lâm de l’article se prononce. Solaire : il se fond dans la lettre suivante
                </span>
              </li>
            </ul>
          </details>
        ) : null}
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
const HAUTEUR = 184;
const MARGE = { gauche: 58, droite: 10, haut: 26, bas: 46 };
/** Lignes (hauteur en pixels du dessin) des noms sous la courbe : ils se répartissent pour ne pas se chevaucher. */
const LIGNES_NOMS = [HAUTEUR - 31, HAUTEUR - 20, HAUTEUR - 9];

interface Trace {
  chemin: string;
  aire: string;
}

/** Une suite de points reliée par des courbes douces (le trait passe par le milieu de chaque côté). */
function lisse(p: readonly [number, number][]): string {
  const f = (v: number) => v.toFixed(1);
  // Spline de Catmull-Rom en courbes de Bézier : le trait passe par les points sans angle ni à-coup.
  let d = "";
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i]!;
    const p1 = p[i]!;
    const p2 = p[i + 1]!;
    const p3 = p[i + 2] ?? p2;
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])} `;
  }
  return d;
}

/** Le trait (et l'aire dessous) d'une mélodie ; un silence de plus de 8 mesures (0,2 s) coupe le trait. */
function tracer(
  m: Melodie,
  duree: number,
  x: (t: number) => number,
  y: (ton: number) => number,
  fond: number,
): Trace {
  const suites: [number, number][][] = [];
  let courante: [number, number][] = [];
  let trou = 99;
  m.tons.forEach((ton, i) => {
    if (ton === null || i * m.pas > duree) {
      trou++;
      return;
    }
    if (trou > 8 && courante.length) {
      suites.push(courante);
      courante = [];
    }
    // Un point sur deux suffit : le trait est lissé, le tremblement disparaît.
    if (courante.length === 0 || i % 2 === 0) courante.push([x(i * m.pas), y(ton)]);
    trou = 0;
  });
  if (courante.length) suites.push(courante);
  let chemin = "";
  let aire = "";
  for (const p of suites) {
    if (p.length < 4) continue; // les bribes trop courtes sont des parasites
    const [x0, y0] = p[0]!;
    const xn = p[p.length - 1]![0];
    const corps = lisse(p);
    chemin += `M${x0.toFixed(1)} ${y0.toFixed(1)} ${corps}`;
    aire += `M${x0.toFixed(1)} ${fond} L${x0.toFixed(1)} ${y0.toFixed(1)} ${corps}L${xn.toFixed(1)} ${fond} Z `;
  }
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
  comparaison,
  onEffacer,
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
  /** Ressemblance avec la récitation, une fois la prise terminée. */
  comparaison: Ressemblance | null;
  onEffacer: () => void;
}) {
  const curseur = useRef<SVGLineElement>(null);
  const point = useRef<SVGCircleElement>(null);
  const halo = useRef<SVGCircleElement>(null);
  const rogne = useRef<SVGRectElement>(null);
  const lecture = useRef<SVGTextElement>(null);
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
    // Demi-tons : un repère très discret entre deux tons, pour lire la hauteur plus finement.
    const fines = lignes.map((k) => k + 0.5).filter((k) => k <= haut);
    return {
      duree,
      amplitude: Math.max(...valeurs) - Math.min(...valeurs),
      fines,
      x,
      y,
      lignes,
      ...tracer(melodie, duree, x, y, fond),
      voix: voix && deVoix.length > 3 ? tracer(voix, duree, x, y, fond) : null,
    };
  }, [melodie, voix]);

  // Noms sous la courbe : la phonétique de chaque mot, à l'instant où il commence, répartie sur trois lignes
  // pour que tous les mots s'affichent sans se chevaucher.
  const etiquettes = useMemo(() => {
    if (!forme || !reperes) return [];
    const parNumero = new Map(mots.map((m) => [m.n, m.phonetique]));
    const resultat: { x: number; y: number; texte: string }[] = [];
    const finLigne = LIGNES_NOMS.map(() => -99);
    for (const r of reperes) {
      const texte = parNumero.get(r.mot);
      if (!texte) continue;
      const largeur = texte.length * 4.6 + 3;
      const debut = Math.min(forme.x(r.debut / 1000), LARGEUR - 2 - largeur);
      const ligne = finLigne.findIndex((f) => debut >= f + 2);
      if (ligne < 0) continue;
      finLigne[ligne] = debut + largeur;
      resultat.push({ x: debut, y: LIGNES_NOMS[ligne]!, texte });
    }
    return resultat;
  }, [forme, reperes, mots]);

  // Le point suit l'audio image par image (sans repasser par React). L'horloge de l'audio avance par à-coups :
  // entre deux mesures, on prolonge le temps avec l'horloge de l'écran, et le point glisse vers sa hauteur.
  useEffect(() => {
    if (!forme || !melodie) return;
    let image = 0;
    let dernierY = forme.y(0);
    let tAudio = audio.current?.currentTime ?? 0;
    let tHorloge = performance.now();
    const tonA = (t: number): number | null => {
      const k = t / melodie.pas;
      const i = Math.floor(k);
      const a = melodie.tons[i];
      const b = melodie.tons[i + 1];
      if (a != null && b != null) return a + (b - a) * (k - i);
      for (let d = 0; d <= 4; d++) {
        const ton = melodie.tons[Math.round(k) - d] ?? melodie.tons[Math.round(k) + d];
        if (ton != null) return ton;
      }
      return null;
    };
    const dessiner = () => {
      const lecteur = audio.current;
      const maintenant = performance.now();
      let t = lecteur?.currentTime ?? 0;
      const enCours = joue && !!lecteur && !lecteur.paused;
      if (enCours && lecteur) {
        if (t !== tAudio) {
          tAudio = t;
          tHorloge = maintenant;
        } else {
          t = tAudio + Math.min(0.25, ((maintenant - tHorloge) / 1000) * lecteur.playbackRate);
        }
      } else {
        tAudio = t;
        tHorloge = maintenant;
      }
      const ton = tonA(t);
      if (ton !== null) {
        const texte = `${t.toFixed(1).replace(".", ",")} s · ${ton >= 0 ? "+" : ""}${ton.toFixed(1).replace(".", ",")} ton${Math.abs(ton) >= 1.95 ? "s" : ""}`;
        if (lecture.current && lecture.current.textContent !== texte) lecture.current.textContent = texte;
        const cible = forme.y(ton);
        dernierY = enCours ? dernierY + (cible - dernierY) * 0.35 : cible;
      }
      const px = forme.x(Math.min(t, forme.duree));
      curseur.current?.setAttribute("x1", String(px));
      curseur.current?.setAttribute("x2", String(px));
      rogne.current?.setAttribute("width", String(Math.max(0, px - MARGE.gauche)));
      for (const e of [point.current, halo.current]) {
        e?.setAttribute("cx", String(px));
        e?.setAttribute("cy", String(dernierY));
      }
    };
    const placer = () => {
      dessiner();
      if (joue) image = requestAnimationFrame(placer);
    };
    placer();
    // Un saut dans l'audio (toucher la courbe, un mot, le curseur) repositionne le point même à l'arrêt.
    const lecteur = audio.current;
    lecteur?.addEventListener("seeked", dessiner);
    return () => {
      cancelAnimationFrame(image);
      lecteur?.removeEventListener("seeked", dessiner);
    };
  }, [forme, melodie, audio, joue]);

  // Toucher ou glisser le doigt sur la courbe déplace la lecture à cet instant.
  const aller = (e: { clientX: number; currentTarget: SVGSVGElement }) => {
    const lecteur = audio.current;
    if (!lecteur || !forme) return;
    const boite = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - boite.left) / boite.width) * LARGEUR;
    const part = (px - MARGE.gauche) / (LARGEUR - MARGE.gauche - MARGE.droite);
    lecteur.currentTime = Math.max(0, Math.min(1, part)) * forme.duree;
  };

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
      <span className="recital-badge" data-joue={joue ? "oui" : undefined}>
        <i aria-hidden="true" />
        {joue ? "Mélodie en direct" : "Mélodie du récitateur"}
      </span>
      <svg
        viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
        role="img"
        aria-label="Courbe de la mélodie de la voix (toucher pour se déplacer dans la récitation)"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          aller(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) aller(e);
        }}
      >
        {forme.fines.map((k) => (
          <line
            key={`f${k}`}
            className="recital-grille-fine"
            x1={MARGE.gauche}
            x2={LARGEUR - MARGE.droite}
            y1={forme.y(k)}
            y2={forme.y(k)}
          />
        ))}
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
          <linearGradient
            id={`rc-trait-${identifiant}`}
            gradientUnits="userSpaceOnUse"
            x1={MARGE.gauche}
            x2={LARGEUR - MARGE.droite}
            y1="0"
            y2="0"
          >
            <stop offset="0" stopColor="#e2be6e" />
            <stop offset="0.55" stopColor="#f6dc94" />
            <stop offset="1" stopColor="#fff1c2" />
          </linearGradient>
          <filter id={`rc-lueur-${identifiant}`} x="-5%" y="-30%" width="110%" height="160%">
            <feGaussianBlur stdDeviation="2.6" result="flou" />
            <feMerge>
              <feMergeNode in="flou" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id={`rc-fait-${identifiant}`}>
            <rect ref={rogne} x={MARGE.gauche} y="0" width="0" height={HAUTEUR} />
          </clipPath>
        </defs>
        {comparaison?.ecarts.map((e) => (
          <rect
            key={e.debut}
            className="recital-ecart"
            x={forme.x(Math.min(e.debut, forme.duree))}
            y={MARGE.haut}
            width={Math.max(
              3,
              forme.x(Math.min(e.fin, forme.duree)) - forme.x(Math.min(e.debut, forme.duree)),
            )}
            height={HAUTEUR - MARGE.haut - MARGE.bas}
            rx="3"
          />
        ))}
        <path
          key={`aire-${forme.aire.length}`}
          className="recital-aire"
          d={forme.aire}
          fill={`url(#rc-aire-${identifiant})`}
        />
        <path
          key={`avenir-${forme.chemin.length}`}
          className="recital-trace recital-trace-avenir"
          d={forme.chemin}
          pathLength={1}
        />
        <g filter={`url(#rc-lueur-${identifiant})`}>
          <path
            className="recital-trace recital-trace-fait"
            d={forme.chemin}
            stroke={`url(#rc-trait-${identifiant})`}
            clipPath={`url(#rc-fait-${identifiant})`}
          />
        </g>
        {forme.voix ? <path className="recital-trace recital-trace-voix" d={forme.voix.chemin} /> : null}
        {reperes?.map((r) => (
          <line
            key={r.mot}
            className="recital-repere"
            x1={forme.x(r.debut / 1000)}
            x2={forme.x(r.debut / 1000)}
            y1={HAUTEUR - MARGE.bas}
            y2={HAUTEUR - MARGE.bas + 4}
          />
        ))}
        <text className="recital-lecture" ref={lecture} x={LARGEUR - MARGE.droite} y="8" textAnchor="end" />
        <line className="recital-curseur" ref={curseur} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} />
        <circle className="recital-halo" ref={halo} r="9" />
        <circle className="recital-point" ref={point} r="4" />
        {etiquettes.map((e) => (
          <text key={e.x} className="recital-etiquette" x={e.x} y={e.y}>
            {e.texte}
          </text>
        ))}
      </svg>
      <p className="recital-stats">
        <span>
          Amplitude <b>{forme.amplitude.toFixed(1).replace(".", ",")} tons</b>
        </span>
        <span>
          Durée <b>{forme.duree.toFixed(1).replace(".", ",")} s</b>
        </span>
      </p>
      {voix || enregistre ? (
        <figcaption className="recital-legende">
          <span className="recital-legende-or">Récitateur</span>
          <span className="recital-legende-voix">Toi{enregistre ? " (en cours…)" : ""}</span>
          {voix && !enregistre ? (
            <button
              type="button"
              className="recital-effacer"
              onClick={onEffacer}
              aria-label="Effacer ma courbe"
            >
              <RotateCcw size={13} aria-hidden="true" /> Effacer
            </button>
          ) : null}
          {comparaison ? (
            <p className="recital-score">
              <strong>{comparaison.score} %</strong>
              <span>
                {commentaireRessemblance(comparaison.score)}
                {comparaison.ecarts.length ? " · passages à retravailler en rouge" : ""}
              </span>
            </p>
          ) : null}
          <small>Chaque voix est mesurée à partir de sa propre note de base ; le score est indicatif.</small>
        </figcaption>
      ) : null}
    </figure>
  );
}
