"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { melodieDe, type Melodie } from "@/domain/melodie";

/** Une prise s'arrête d'elle-même après cette durée (secondes). */
const DUREE_MAX_S = 90;
/** Fréquence visée pour l'analyse de la hauteur (Hz) : la voix n'a pas besoin de plus. */
const FREQUENCE_ANALYSE = 8_000;

export type EtatMaVoix = "repos" | "autorisation" | "enregistre";

/** Réduit `x` d'un facteur entier en moyennant les échantillons voisins. */
function reduire(x: Float32Array, facteur: number): Float32Array {
  if (facteur <= 1) return x;
  const n = Math.floor(x.length / facteur);
  const sortie = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let somme = 0;
    for (let k = 0; k < facteur; k++) somme += x[i * facteur + k]!;
    sortie[i] = somme / facteur;
  }
  return sortie;
}

export const microPossible = () =>
  typeof window !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * « Ma voix » : le micro écoute pendant que l'élève récite, et sa courbe de hauteur (relative à sa propre note de
 * base) se calcule au fil de l'eau. Rien n'est enregistré ni envoyé : seule la courbe reste, en mémoire.
 */
export function useMaVoix() {
  const [etat, setEtat] = useState<EtatMaVoix>("repos");
  const [melodie, setMelodie] = useState<Melodie | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const ressources = useRef<{
    flux: MediaStream;
    ctx: AudioContext;
    noeud: ScriptProcessorNode;
    source: MediaStreamAudioSourceNode;
    minuterie: ReturnType<typeof setInterval>;
  } | null>(null);
  const blocs = useRef<Float32Array[]>([]);
  const frequence = useRef(48_000);

  const calculer = useCallback(() => {
    const total = blocs.current.reduce((n, b) => n + b.length, 0);
    if (total < frequence.current * 0.5) return;
    const tout = new Float32Array(total);
    let o = 0;
    for (const b of blocs.current) {
      tout.set(b, o);
      o += b.length;
    }
    const facteur = Math.max(1, Math.floor(frequence.current / FREQUENCE_ANALYSE));
    setMelodie(melodieDe(reduire(tout, facteur), frequence.current / facteur));
  }, []);

  const liberer = useCallback(() => {
    const r = ressources.current;
    ressources.current = null;
    if (!r) return;
    clearInterval(r.minuterie);
    r.noeud.onaudioprocess = null;
    r.source.disconnect();
    r.noeud.disconnect();
    r.flux.getTracks().forEach((t) => t.stop());
    void r.ctx.close().catch(() => undefined);
  }, []);

  const arreter = useCallback(() => {
    liberer();
    setEtat("repos");
    calculer();
  }, [calculer, liberer]);

  const demarrer = useCallback(async () => {
    if (ressources.current || !microPossible()) return;
    setErreur(null);
    setEtat("autorisation");
    try {
      // Ni suppression de bruit ni gain automatique : ils déforment la hauteur de la voix.
      const flux = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new AudioContext();
      frequence.current = ctx.sampleRate;
      const source = ctx.createMediaStreamSource(flux);
      const noeud = ctx.createScriptProcessor(4096, 1, 1);
      blocs.current = [];
      setMelodie(null);
      let echantillons = 0;
      noeud.onaudioprocess = (e) => {
        blocs.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
        echantillons += e.inputBuffer.length;
        if (echantillons / ctx.sampleRate >= DUREE_MAX_S) arreter();
      };
      source.connect(noeud);
      noeud.connect(ctx.destination); // nécessaire pour que le navigateur fasse tourner le nœud (sortie muette)
      const minuterie = setInterval(calculer, 600);
      ressources.current = { flux, ctx, noeud, source, minuterie };
      setEtat("enregistre");
    } catch (e) {
      setEtat("repos");
      setErreur(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Le micro est refusé : autorise-le dans les réglages du navigateur."
          : "Le micro n’est pas disponible.",
      );
    }
  }, [arreter, calculer]);

  const effacer = useCallback(() => {
    liberer();
    blocs.current = [];
    setMelodie(null);
    setEtat("repos");
    setErreur(null);
  }, [liberer]);

  useEffect(() => liberer, [liberer]);

  return { etat, melodie, erreur, demarrer, arreter, effacer };
}
