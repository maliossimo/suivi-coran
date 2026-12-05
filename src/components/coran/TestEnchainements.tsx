"use client";

import { Check, Eye, Link2, Mic, RotateCcw, Shuffle, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { actionTextesEnchainement } from "@/app/actions/coran";
import { actionNoterUsageCoran } from "@/app/actions/usagesCoran";
import { EtatVide } from "@/components/EtatVide";
import { retourSensoriel } from "@/components/retourSensoriel";
import {
  debutDuVerset,
  finDuVerset,
  nbMotsDuVerset,
  tirerEnchainement,
  tirerFormat,
  type FormatQuestion,
} from "@/domain/enchainements";
import type { PageEnchainements } from "@/services/enchainements";

type Question = { sourate: number; verset: number } & FormatQuestion;

/**
 * Tester les enchaînements : la fin d'un verset que l'élève connaît, et il récite le début du suivant
 * (de mémoire, puis « Voir la réponse » ; ou au micro avec Réciter). Il se note lui-même : juste ou à revoir.
 */
/** Questions d'une session courte (environ deux minutes). */
const QUESTIONS_SESSION = 5;

export function TestEnchainements({
  lecture,
  sourates,
  possibles,
  session = false,
}: PageEnchainements & { session?: boolean }) {
  const [filtre, setFiltre] = useState<number | "tout">("tout");
  const [question, setQuestion] = useState<Question | null>(null);
  const [revele, setRevele] = useState(false);
  const [score, setScore] = useState({ justes: 0, total: 0 });
  const [textes, setTextes] = useState<Record<number, string[]>>({});
  const chargement = useRef(new Set<number>());

  const choisis = useMemo(
    () => (filtre === "tout" ? possibles : possibles.filter((p) => p.sourate === filtre)),
    [filtre, possibles],
  );
  const nomDe = useMemo(() => new Map(sourates.map((s) => [s.numero, s])), [sourates]);

  // Les enchaînements possibles sont lus par référence : un rafraîchissement de la page ne change pas la question en cours.
  const choisisRef = useRef(choisis);
  useEffect(() => {
    choisisRef.current = choisis;
  }, [choisis]);
  const suivante = useCallback(() => {
    setRevele(false);
    setQuestion((q) => {
      const t = tirerEnchainement(choisisRef.current, Math.random, q);
      return t ? { ...t, ...tirerFormat(Math.random) } : null;
    });
  }, []);

  // Première question, puis une nouvelle quand on change de sourate.
  useEffect(suivante, [suivante, filtre]);

  // Textes de la sourate de la question (chargés une fois par sourate).
  useEffect(() => {
    const s = question?.sourate;
    if (!s || textes[s] || chargement.current.has(s)) return;
    chargement.current.add(s);
    void actionTextesEnchainement(s).then((t) => setTextes((x) => ({ ...x, [s]: t })));
  }, [question, textes]);

  if (!possibles.length) {
    return (
      <EtatVide titre="Rien à tester pour l’instant">
        <p>
          Les enchaînements viennent de ce que tu as appris (ta fiche) et de « Ce que je connais ». Dès que tu
          connais deux versets qui se suivent, tu pourras t’entraîner ici.
        </p>
        <Link href="/eleve/acquis" className="bouton-secondaire">
          Indiquer ce que je connais
        </Link>
      </EtatVide>
    );
  }

  const versets = question ? textes[question.sourate] : undefined;
  const avant = question && versets ? versets[question.verset - 1] : undefined;
  const apres = question && versets ? versets[question.verset] : undefined;
  const nom = question ? nomDe.get(question.sourate) : undefined;
  // Sens « suite » : la fin de v est montrée, le début de v + 1 est demandé. Sens « avant » : l'inverse.
  const suite = question?.sens !== "avant";
  const cible = suite ? apres : avant;
  // Un verset assez court pour tenir dans la réponse est demandé en entier : on ne dit pas « début » ou « fin ».
  const court = cible && question ? nbMotsDuVerset(cible) <= question.reponse : false;

  const noter = (juste: boolean) => {
    retourSensoriel(juste ? "succes" : "leger");
    // Compte pour la série de jours de l'élève.
    if (question) void actionNoterUsageCoran("recitation", question.sourate);
    setScore((s) => ({ justes: s.justes + (juste ? 1 : 0), total: s.total + 1 }));
    suivante();
  };

  if (session && score.total >= QUESTIONS_SESSION) {
    return (
      <section className="enchainements enchainements-session" aria-label="Session terminée">
        <h2>Session terminée</h2>
        <p>
          {score.justes} sur {score.total} de mémoire.{" "}
          {score.justes === score.total ? "Bravo, sans faute !" : "Chaque passage revu compte."}
        </p>
        <button
          type="button"
          className="bouton"
          onClick={() => {
            setScore({ justes: 0, total: 0 });
            suivante();
          }}
        >
          <RotateCcw size={18} aria-hidden="true" /> Une autre session
        </button>
        <Link href="/eleve/coran" className="bouton-secondaire">
          Retour à l’accueil
        </Link>
      </section>
    );
  }

  return (
    <section className="enchainements" aria-label="Tester les enchaînements">
      {session ? (
        <p className="enchainements-progres" aria-live="polite">
          Session de 2 minutes · question {score.total + 1} sur {QUESTIONS_SESSION}
        </p>
      ) : null}
      <div className="enchainements-tete">
        {session ? null : (
          <label className="enchainements-filtre">
            <span>Sur</span>
            <select
              value={filtre}
              onChange={(e) => setFiltre(e.target.value === "tout" ? "tout" : Number(e.target.value))}
            >
              <option value="tout">Tout ce que je connais</option>
              {sourates.map((s) => (
                <option key={s.numero} value={s.numero}>
                  {s.numero}. {s.nomLatin}
                </option>
              ))}
            </select>
          </label>
        )}
        {score.total ? (
          <span className="enchainements-score" aria-live="polite">
            {score.justes} / {score.total}
          </span>
        ) : null}
      </div>

      {question ? (
        <article className="enchainements-carte">
          <p className="enchainements-ref">
            {nom?.nomLatin} · {suite ? "fin" : "début"} du verset{" "}
            {suite ? question.verset : question.verset + 1}
          </p>
          <p className="enchainements-texte" lang="ar" dir="rtl">
            {(suite ? avant : apres) ? (
              suite ? (
                finDuVerset(avant!, question.montre)
              ) : (
                debutDuVerset(apres!, question.montre)
              )
            ) : (
              <span className="squelette enchainements-attente" />
            )}
          </p>
          <p className="enchainements-consigne">
            <Link2 size={16} aria-hidden="true" /> Récite{" "}
            {court ? "le verset" : suite ? "le début du verset" : "la fin du verset"}{" "}
            {suite ? question.verset + 1 : question.verset}.
          </p>

          {revele ? (
            <>
              <p className="enchainements-texte enchainements-reponse" lang="ar" dir="rtl">
                {cible
                  ? suite
                    ? debutDuVerset(cible, question.reponse)
                    : finDuVerset(cible, question.reponse)
                  : null}
              </p>
              <div className="enchainements-actions">
                <button type="button" className="bouton-secondaire" onClick={() => noter(false)}>
                  <X size={18} aria-hidden="true" /> À revoir
                </button>
                <button type="button" className="bouton" onClick={() => noter(true)}>
                  <Check size={18} aria-hidden="true" /> Je l’avais
                </button>
              </div>
            </>
          ) : (
            <div className="enchainements-actions">
              <button type="button" className="bouton" onClick={() => setRevele(true)}>
                <Eye size={18} aria-hidden="true" /> Voir la réponse
              </button>
              <Link
                className="bouton-secondaire"
                href={`/eleve/coran/lire?lecture=${lecture}&sourate=${question.sourate}&du=${suite ? question.verset + 1 : question.verset}&au=${suite ? question.verset + 1 : question.verset}&reciter=1`}
              >
                <Mic size={18} aria-hidden="true" /> Au micro
              </Link>
            </div>
          )}
          <button type="button" className="lien-discret enchainements-passer" onClick={suivante}>
            <Shuffle size={15} aria-hidden="true" /> Une autre
          </button>
        </article>
      ) : null}

      {score.total ? (
        <button type="button" className="lien-discret" onClick={() => setScore({ justes: 0, total: 0 })}>
          <RotateCcw size={14} aria-hidden="true" /> Remettre le score à zéro
        </button>
      ) : null}
    </section>
  );
}
