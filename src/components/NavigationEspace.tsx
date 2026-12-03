"use client";

import { Ellipsis, ScrollText, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type RefObject,
} from "react";
import { Feuille } from "./Feuille";
import { CHOIX, useChoix } from "./RetenirChoix";
import { retourSensoriel } from "./retourSensoriel";
import {
  IconeClasse,
  IconeCompte,
  IconeCoran,
  IconeFiche,
  IconeInviter,
  IconeMosquee,
  IconePresences,
  IconeProgression,
} from "./IconesNav";
import { titreArabe } from "@/domain/ciel";
import type { Role } from "@/domain/roles";

type Icone =
  | "fiche"
  | "progression"
  | "compte"
  | "classe"
  | "inviter"
  | "admin"
  | "journal"
  | "coran"
  | "presences"
  | "mosquee"
  | "nouveautes";

interface Onglet {
  href: string;
  libelle: string;
  icone: Icone;
  /** L'onglet est allumé si le chemin courant lui appartient. */
  actif: (chemin: string) => boolean;
  /** Téléphone : rangé dans « Plus » (barre du bas moins chargée). */
  secondaire?: boolean;
}

const commence = (prefixe: string) => (chemin: string) =>
  chemin === prefixe || chemin.startsWith(`${prefixe}/`);

const COMPTE: Onglet = {
  href: "/compte",
  libelle: "Mon compte",
  icone: "compte",
  actif: commence("/compte"),
};

const ONGLETS: Record<Role, Onglet[]> = {
  eleve: [
    {
      href: "/eleve",
      libelle: "Ma fiche",
      icone: "fiche",
      actif: (c) => c === "/eleve" || commence("/eleve/seance")(c),
    },
    { href: "/eleve/coran", libelle: "Coran", icone: "coran", actif: commence("/eleve/coran") },
    {
      href: "/eleve/progression",
      libelle: "Progression",
      icone: "progression",
      actif: commence("/eleve/progression"),
    },
    // « Mon compte » : l'avatar en haut à droite (la barre garde trois onglets, le Coran au centre).
  ],
  maitre: [
    {
      href: "/maitre",
      libelle: "Ma classe",
      icone: "classe",
      actif: (c) => commence("/maitre")(c) && !commence("/maitre/inviter")(c),
    },
    { href: "/maitre/inviter", libelle: "Inviter", icone: "inviter", actif: commence("/maitre/inviter") },
    COMPTE,
  ],
  admin: [
    { href: "/admin", libelle: "Admin", icone: "admin", actif: (c) => c === "/admin" },
    { href: "/maitre", libelle: "Élèves", icone: "classe", actif: commence("/maitre") },
    { href: "/admin/coran", libelle: "Coran", icone: "coran", actif: commence("/admin/coran") },
    { href: "/presences", libelle: "Présences", icone: "presences", actif: commence("/presences") },
    {
      href: "/admin/journal",
      libelle: "Journal",
      icone: "journal",
      actif: commence("/admin/journal"),
      secondaire: true,
    },
    {
      href: "/admin/nouveautes",
      libelle: "Nouveautés",
      icone: "nouveautes",
      actif: commence("/admin/nouveautes"),
      secondaire: true,
    },
    { ...COMPTE, libelle: "Compte", secondaire: true },
  ],
};

type IconeComposant = ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: "true" }>;

const ICONES: Record<Icone, IconeComposant> = {
  fiche: IconeFiche,
  progression: IconeProgression,
  compte: IconeCompte,
  classe: IconeClasse,
  inviter: IconeInviter,
  admin: ShieldCheck,
  journal: ScrollText,
  coran: IconeCoran,
  presences: IconePresences,
  mosquee: IconeMosquee,
  nouveautes: Sparkles,
};

/** Nom arabe court d'un onglet (sous le nom français, sur téléphone). */
function arabeOnglet(libelle: string): string {
  return libelle === "Coran" ? "القرآن" : (titreArabe(libelle) ?? "");
}

/**
 * Barre du téléphone : le Coran (sinon la page d'accueil du rôle) devient le mihrab, au centre de la barre
 * quand le nombre de places est impair (« Plus » compte pour une place).
 */
function disposer(onglets: Onglet[], avecPlus: boolean): { principaux: Onglet[]; mihrab: Onglet | null } {
  const places = onglets.length + (avecPlus ? 1 : 0);
  const mihrab = onglets.find((o) => o.icone === "coran") ?? onglets[0] ?? null;
  if (!mihrab || places < 3 || places % 2 === 0) return { principaux: onglets, mihrab: null };
  const autres = onglets.filter((o) => o !== mihrab);
  autres.splice(Math.floor(places / 2), 0, mihrab);
  return { principaux: autres, mihrab };
}

/** Le Cheikh responsable de sa mosquée : ses élèves, sa mosquée et les présences. */
const RESPONSABLE: Onglet[] = [
  {
    href: "/maitre",
    libelle: "Élèves",
    icone: "classe",
    actif: (c) => commence("/maitre")(c) && !commence("/maitre/inviter")(c),
  },
  { href: "/maitre/inviter", libelle: "Inviter", icone: "inviter", actif: commence("/maitre/inviter") },
  { href: "/mosquee", libelle: "Mosquée", icone: "mosquee", actif: commence("/mosquee") },
  { href: "/presences", libelle: "Présences", icone: "presences", actif: commence("/presences") },
  COMPTE,
];

/**
 * Navigation principale de l'espace : barre d'onglets en bas de l'écran sur
 * téléphone, menu horizontal dans la barre du haut sur ordinateur.
 */
/**
 * Fluidité : pendant qu'on fait défiler la page, les animations décoratives (ciel, vague, étincelles)
 * se mettent en pause (« data-defile » sur <html>) ; celles du ciel s'arrêtent aussi tant que la
 * grande barre est hors de l'écran (« data-haut-cache »). Le défilement ne partage plus le processeur.
 */
function usePauseEnDefilant() {
  useEffect(() => {
    const html = document.documentElement;
    let minuteur = 0;
    let image = 0;
    const surDefilement = () => {
      if (!image)
        image = requestAnimationFrame(() => {
          image = 0;
          if (!html.hasAttribute("data-defile")) html.setAttribute("data-defile", "");
          html.toggleAttribute("data-haut-cache", window.scrollY > 160);
        });
      window.clearTimeout(minuteur);
      minuteur = window.setTimeout(() => html.removeAttribute("data-defile"), 220);
    };
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => {
      window.removeEventListener("scroll", surDefilement);
      window.clearTimeout(minuteur);
      cancelAnimationFrame(image);
      html.removeAttribute("data-defile");
    };
  }, []);
}

export function NavigationEspace({
  role,
  responsable = false,
  alertes,
}: {
  role: Role;
  responsable?: boolean;
  /** Pastille de nombre sur un onglet, par adresse (ex. les erreurs à regarder sur « /admin »). */
  alertes?: Record<string, number>;
}) {
  const chemin = usePathname();
  usePauseEnDefilant();
  const nav = useRef<HTMLElement>(null);
  const pastille = useRef<HTMLSpanElement>(null);
  usePastilleQuiGlisse(nav, pastille, chemin);
  useArriveeDansLeSens(chemin);
  const onglets = responsable ? RESPONSABLE : ONGLETS[role];
  // Choix retenus : « Ma fiche » rouvre l'onglet choisi la dernière fois, « Ma classe » la classe choisie.
  const ongletFiche = useChoix(CHOIX.ongletFiche);
  const classeCheikh = useChoix(CHOIX.classeCheikh);
  const adresse = (href: string) =>
    href === "/eleve" && ongletFiche === "revision"
      ? "/eleve?type=revision"
      : href === "/maitre" && classeCheikh && /^[0-9a-f-]{36}$/i.test(classeCheikh)
        ? `/maitre?groupe=${classeCheikh}`
        : href;
  const secondaires = onglets.filter((o) => o.secondaire);
  // Ordre de l'ordinateur inchangé ; sur téléphone, le mihrab passe au centre (propriété CSS « order »).
  const principaux = onglets.filter((o) => !o.secondaire);
  const { principaux: surTelephone, mihrab } = disposer(principaux, secondaires.length > 0);
  // Position sur la barre du téléphone : un onglet rangé dans « Plus » est à la place de « Plus ».
  const position = (o: Onglet) => (o.secondaire ? principaux.length : surTelephone.indexOf(o));
  const ongletActif = onglets.find((o) => o.actif(chemin));
  const indexActif = ongletActif ? position(ongletActif) : -1;
  const plusActif = Boolean(ongletActif?.secondaire);
  return (
    <nav
      className="nav-espace"
      aria-label="Navigation principale"
      ref={nav}
      onPointerDown={(e) => {
        // Un très léger tic au toucher d'un onglet (réglable dans « Mon compte »).
        if ((e.target as Element).closest("a.nav-onglet, button.nav-onglet")) retourSensoriel("toucher");
      }}
    >
      <span className="nav-pastille" ref={pastille} aria-hidden="true" />
      {/* Téléphone : une vague de lumière dorée ondule au-dessus de la barre, des étincelles y brillent. */}
      <svg className="nav-vague" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
        <path
          className="nav-vague-halo"
          d="M0 14C40 8 80 20 120 12S170 8 200 12 280 20 320 12 380 8 400 14"
          vectorEffect="non-scaling-stroke"
        />
        <path
          className="nav-vague-fil"
          d="M0 14C40 8 80 20 120 12S170 8 200 12 280 20 320 12 380 8 400 14"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {/* Le reflet qui court sur la vague : déplacé par la carte graphique, sans redessiner la barre. */}
      <span className="nav-reflet" aria-hidden="true" />
      <span className="nav-etincelles" aria-hidden="true">
        <i style={{ left: "9%", animationDelay: "0.2s" }} />
        <i style={{ left: "27%", animationDelay: "1.4s" }} />
        <i style={{ left: "66%", animationDelay: "0.8s" }} />
        <i style={{ left: "84%", animationDelay: "2.1s" }} />
        <i style={{ left: "47%", animationDelay: "2.8s" }} />
      </span>
      {[...principaux, ...secondaires].map((o) => {
        const actif = o.actif(chemin);
        const index = position(o);
        const IconeOnglet = ICONES[o.icone];
        // Onglets préchargés en entier : la page s'ouvre sans attente.
        return (
          <Link
            key={o.href}
            href={adresse(o.href)}
            className={
              o.secondaire
                ? "nav-onglet nav-secondaire"
                : o === mihrab
                  ? "nav-onglet nav-mihrab"
                  : "nav-onglet"
            }
            aria-current={actif ? "page" : undefined}
            style={o.secondaire ? undefined : ({ "--ordre": index } as CSSProperties)}
            prefetch
            onClick={() => {
              // La page suivante arrive du côté de l'onglet touché.
              sensOnglet = actif || indexActif < 0 ? null : index > indexActif ? "droite" : "gauche";
            }}
          >
            {o === mihrab ? (
              // Une lumière fait le tour de l'arche quand un motif de la frise y arrive.
              <i className="nav-mihrab-lisere" aria-hidden="true">
                <svg viewBox="0 0 56 58">
                  {/* Les deux chapiteaux où la frise entre dans l'arche et en ressort. */}
                  <path className="nav-mihrab-chapiteau" d="M2 11.3L5.2 15.1L2 18.9L-1.2 15.1Z" />
                  <path className="nav-mihrab-chapiteau" d="M54 11.3L57.2 15.1L54 18.9L50.8 15.1Z" />
                  <path className="nav-mihrab-lumiere" d="M2 28Q2 11 28 2Q54 11 54 28" pathLength={100} />
                </svg>
              </i>
            ) : null}
            <IconeOnglet size={22} strokeWidth={1.9} aria-hidden="true" />
            {alertes?.[o.href] ? (
              <b
                className="nav-alerte"
                role="img"
                aria-label={`${alertes[o.href]} erreur${alertes[o.href]! > 1 ? "s" : ""} à regarder`}
              >
                {alertes[o.href]! > 9 ? "9+" : alertes[o.href]}
              </b>
            ) : null}
            <span>{o.libelle}</span>
            <small className="nav-ar" lang="ar" aria-hidden="true">
              {arabeOnglet(o.libelle)}
            </small>
          </Link>
        );
      })}
      {secondaires.length ? (
        <MenuPlus
          onglets={secondaires}
          actif={plusActif}
          chemin={chemin}
          surChoix={(o) => {
            sensOnglet = o.actif(chemin) || indexActif < 0 || plusActif ? null : "droite";
          }}
        />
      ) : null}
    </nav>
  );
}

/**
 * Téléphone : « Plus » regroupe les onglets moins utilisés dans une feuille du bas
 * (la barre garde de la place pour des libellés lisibles). Sur ordinateur, ils sont dans le menu du haut.
 */
function MenuPlus({
  onglets,
  actif,
  chemin,
  surChoix,
}: {
  onglets: Onglet[];
  actif: boolean;
  chemin: string;
  surChoix: (o: Onglet) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        className="nav-onglet nav-plus"
        data-actif={actif ? "" : undefined}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={() => setOuvert(true)}
      >
        <Ellipsis size={22} strokeWidth={1.9} aria-hidden="true" />
        <span>Plus</span>
        <small className="nav-ar" lang="ar" aria-hidden="true">
          المزيد
        </small>
      </button>
      <Feuille ouverte={ouvert} onFermer={() => setOuvert(false)} titre="Plus">
        <ul className="menu-plus-nav">
          {onglets.map((o) => {
            const IconeOnglet = ICONES[o.icone];
            const courant = o.actif(chemin);
            return (
              <li key={o.href}>
                <Link
                  href={o.href}
                  prefetch
                  aria-current={courant ? "page" : undefined}
                  onClick={() => {
                    surChoix(o);
                    setOuvert(false);
                  }}
                >
                  <IconeOnglet size={20} strokeWidth={2} aria-hidden="true" />
                  {o.libelle}
                </Link>
              </li>
            );
          })}
        </ul>
      </Feuille>
    </>
  );
}

/** Éléments accrochés à l'écran (position fixe ou collante) : leur bloc ne glisse pas. */
const ACCROCHES =
  ".coran-lecteur, .coran-vue-page, .coran-sortir-plein-ecran, .barre-enregistrer, .feuille-appel-resume, [data-accroche]";

/** Côté d'où arrive la page ouverte depuis la barre (null : pas d'onglet touché). */
let sensOnglet: "gauche" | "droite" | null = null;

/**
 * Onglet du bas touché : le contenu de la nouvelle page glisse depuis le côté de l'onglet
 * (vers la droite de la barre → depuis la droite). Animation faite en script : elle ne laisse
 * aucune trace dans la feuille de style (rien ne se relance ensuite). Rien si le téléphone
 * demande de réduire les animations.
 */
function useArriveeDansLeSens(chemin: string) {
  useLayoutEffect(() => {
    const sens = sensOnglet;
    sensOnglet = null;
    if (!sens || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Repère le temps de l'arrivée : le lecteur du Coran monte depuis le bas (voir globals.css).
    const html = document.documentElement;
    html.dataset.arriveeOnglet = sens;
    const fin = window.setTimeout(() => delete html.dataset.arriveeOnglet, 1500);
    const depart = sens === "droite" ? "28px" : "-28px";
    for (const el of document.querySelectorAll<HTMLElement>("main.espace > *")) {
      // Un bloc qui porte un élément accroché à l'écran (lecteur du Coran, barre d'enregistrement…) ne glisse
      // pas : déplacé, il emmènerait cet élément avec lui, qui sauterait ensuite.
      // (Pas de fondu non plus : une page claire à demi transparente paraissait grisée, comme en chargement.
      // Elle s'affiche net, et c'est le lecteur qui monte depuis le bas.)
      if (el.matches(ACCROCHES) || el.querySelector(ACCROCHES) !== null) continue;
      el.animate?.(
        [
          { transform: `translateX(${depart})`, opacity: 0.001 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 300, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
    return () => {
      window.clearTimeout(fin);
      delete html.dataset.arriveeOnglet;
    };
  }, [chemin]);
}

/**
 * La frise du bas avance de 4 px par seconde, un motif tous les 12 px : un motif passe donc
 * en un point toutes les 3 s. Phase (en secondes) à laquelle un motif est centré sur x.
 */
const VITESSE_FRISE = 4;
const PAS_FRISE = 12;
const PERIODE_FRISE = PAS_FRISE / VITESSE_FRISE;
function phaseFrise(x: number): number {
  const reste = (((x - PAS_FRISE / 2) % PAS_FRISE) + PAS_FRISE) % PAS_FRISE;
  return reste / VITESSE_FRISE;
}
/** Retard (négatif) à donner à une animation de période `periode` pour que son instant `pic` tombe à `t0`. */
function retardPour(t0: number, pic: number, periode: number): string {
  return `${-((((pic - t0) % periode) + periode) % periode).toFixed(3)}s`;
}

/** Position de la pastille sur la page précédente : gardée d'une page à l'autre (même session). */
let positionPrecedente: number | null = null;

/**
 * Barre du bas (téléphone) : la pastille claire de l'onglet actif glisse depuis l'onglet de la page
 * précédente jusqu'au nouvel onglet. Chaque page a sa barre : la position d'avant est gardée en mémoire.
 */
function usePastilleQuiGlisse(
  nav: RefObject<HTMLElement | null>,
  pastille: RefObject<HTMLSpanElement | null>,
  chemin: string,
) {
  useLayoutEffect(() => {
    const barre = nav.current;
    const p = pastille.current;
    if (!barre || !p) return;
    // (Sur téléphone, un onglet rangé dans « Plus » est représenté par le bouton « Plus ».)
    const actif = [
      ...barre.querySelectorAll<HTMLElement>('.nav-onglet[aria-current="page"], .nav-plus[data-actif]'),
    ].find((el) => el.offsetParent !== null);
    // La lumière de l'arche part quand un motif de la frise arrive à son pied gauche.
    const mihrab = barre.querySelector<HTMLElement>(".nav-mihrab");
    if (mihrab && mihrab.offsetParent !== null) {
      const centre = mihrab.offsetLeft + mihrab.offsetWidth / 2;
      // La frise entre dans l'arche comme par une porte (elle s'efface entre ses pieds).
      barre.style.setProperty("--arche-x", `${centre}px`);
      mihrab.style.setProperty("--arche-retard", retardPour(phaseFrise(centre - 24), 0, PERIODE_FRISE * 2));
    } else barre.style.removeProperty("--arche-x");
    if (!actif) {
      barre.classList.remove("avec-pastille");
      return;
    }
    // D'abord la classe (les onglets deviennent des repères de position), puis les mesures.
    barre.classList.add("avec-pastille");
    const position = actif.offsetLeft + actif.offsetWidth / 2;
    // Hauteur : juste au-dessus du libellé (icône de 22 px + 2 px de marge, 3 px d'écart), comme avant.
    const libelle = actif.querySelector<HTMLElement>("span");
    if (libelle) p.style.setProperty("--pastille-y", `${actif.offsetTop + libelle.offsetTop - 3 - 26}px`);
    const placer = (x: number) => p.style.setProperty("--pastille-x", `${x}px`);
    if (positionPrecedente === null || positionPrecedente === position) {
      p.classList.remove("glisse");
      placer(position);
    } else {
      // Départ à l'ancienne place, sans transition ; arrivée à la nouvelle, en glissant.
      p.classList.remove("glisse");
      placer(positionPrecedente);
      void p.offsetWidth;
      p.classList.add("glisse");
      placer(position);
    }
    positionPrecedente = position;
    // Au-dessus de l'onglet choisi, les motifs de la frise s'allument en passant.
    barre.style.setProperty("--etoile-x", `${position}px`);
  }, [nav, pastille, chemin]);
}
