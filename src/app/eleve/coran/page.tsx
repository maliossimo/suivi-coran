import { AudioWaveform, BarChart3, BookOpen, Flame, Info, Link2, Mic, Timer } from "lucide-react";
import Link from "next/link";
import { EnteteEspace } from "@/components/EnteteEspace";
import { ContinuerLecture } from "@/components/coran/ContinuerLecture";
import { RappelDoux } from "@/components/coran/RappelDoux";
import { exigerEleveAvecLecture } from "@/services/acces";
import { chargerAccueilCoran } from "@/services/accueilCoran";

export const metadata = { title: "Coran" };

const JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export default async function PageCoranEleve() {
  const profil = await exigerEleveAvecLecture();
  const { lecture, passage, retention, progres } = await chargerAccueilCoran(profil);
  const lire = `/eleve/coran/lire?lecture=${lecture}`;
  const reciter = passage
    ? `${lire}&sourate=${passage.sourate}&du=${passage.du}&au=${passage.au}&reciter=1`
    : null;
  const dernier = passage?.scores.at(-1);

  const { serie, semaine, victoires, recap } = retention;
  const sur = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  return (
    <>
      <EnteteEspace titre="Coran" nom={`${profil.prenom} ${profil.nom}`.trim()} role={profil.role} />
      <main className="espace espace-etroit accueil-coran">
        <header className="coran-salut">
          <p>
            Salam{profil.prenom ? `, ${profil.prenom}` : ""}
            <small>
              {retention.faitAujourdhui ? "Bravo, ta journée est faite." : "Prêt pour un petit passage ?"}
            </small>
          </p>
          {serie > 0 ? (
            <span className={`coran-serie${retention.aSauver ? " a-sauver" : ""}`}>
              <Flame size={16} aria-hidden="true" /> {sur(serie, "jour")}
            </span>
          ) : null}
        </header>

        <RappelDoux faitAujourdhui={retention.faitAujourdhui} lien={reciter ?? lire} />
        <ContinuerLecture />

        <section className="carte-coran carte-reciter" aria-labelledby="titre-reciter">
          {passage && reciter ? (
            <>
              <p className="carte-coran-quand">
                {passage.type === "apprentissage" ? "Ton apprentissage" : "Ta révision"} du{" "}
                {JOUR.format(new Date(`${passage.date}T12:00:00Z`))}
              </p>
              <h2 id="titre-reciter">{passage.libelle}</h2>
              {passage.scores.length ? (
                <p className="carte-coran-scores">
                  Derniers essais :{" "}
                  {passage.scores.map((s, i) => (
                    <span key={i} className="score-pastille">
                      {s}
                    </span>
                  ))}
                  {dernier !== undefined && dernier >= 90 ? " · Bravo !" : null}
                </p>
              ) : null}
              {passage.difficiles.length ? (
                <div className="carte-coran-difficiles">
                  <span>À revoir</span>
                  <ul>
                    {passage.difficiles.map((m) => (
                      <li key={`${m.verset}-${m.mot}`} lang="ar" dir="rtl">
                        {m.mot}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <Link href={reciter} className="bouton carte-coran-action">
                <Mic size={18} aria-hidden="true" /> Réciter ce passage
              </Link>
            </>
          ) : (
            <>
              <h2 id="titre-reciter">Réciter</h2>
              <p className="carte-coran-scores">
                Quand ton Cheikh aura noté un passage sur ta fiche, il apparaîtra ici.
              </p>
              <Link href={lire} className="bouton-secondaire carte-coran-action">
                Choisir un passage
              </Link>
            </>
          )}
        </section>

        <Link href="/eleve/coran/enchainements?session=1" className="coran-session">
          <Timer size={24} aria-hidden="true" />
          <span>
            <b>Session de 2 minutes</b>
            <small>5 enchaînements, prêts à l’emploi</small>
          </span>
        </Link>

        {victoires.length ? (
          <ul className="coran-victoires" aria-label="Tes petites victoires du jour">
            {victoires.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        ) : null}

        <section className="coran-semaine" aria-label="Ta semaine">
          <div className="coran-semaine-jours">
            {semaine.map((j) => (
              <span key={j.jour} className={`coran-jour ${j.etat}`}>
                <i aria-hidden="true" />
                <small>{j.lettre}</small>
                <span className="visuellement-cache">
                  {j.etat === "fait"
                    ? "fait"
                    : j.etat === "aujourdhui"
                      ? "aujourd’hui"
                      : j.etat === "avenir"
                        ? "à venir"
                        : "repos"}
                </span>
              </span>
            ))}
          </div>
          <p className="coran-semaine-resume">
            Cette semaine : {sur(recap.joursActifs, "jour")} actif{recap.joursActifs > 1 ? "s" : ""}
            {recap.recitations ? `, ${sur(recap.recitations, "récitation")}` : ""}
            {recap.meilleurScore !== null ? `, meilleur score ${recap.meilleurScore} %` : ""}
            {recap.joursActifsAvant ? ` (semaine dernière : ${recap.joursActifsAvant})` : ""}.
          </p>
        </section>

        {progres &&
        (progres.enCours.length || progres.paliers.atteints.length || progres.paliers.prochain) ? (
          <section className="coran-sourates" aria-labelledby="titre-sourates">
            <h2 id="titre-sourates">Tes sourates</h2>
            {progres.enCours.length ? (
              <ul>
                {progres.enCours.map((s) => (
                  <li key={s.numero} className="coran-sourate-ligne">
                    <span>
                      <b>
                        {s.numero}. {s.nom}
                      </b>
                      <small>
                        {s.versetsAppris} / {s.nbVersets} versets
                      </small>
                    </span>
                    <span
                      className="coran-sourate-barre"
                      role="progressbar"
                      aria-valuenow={s.pourcentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${s.nom} : ${s.pourcentage} %`}
                    >
                      <i style={{ width: `${Math.max(3, s.pourcentage)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {progres.paliers.atteints.length || progres.paliers.prochain ? (
              <p className="coran-palier">
                {progres.paliers.atteints.length ? `Atteint : ${progres.paliers.atteints.join(", ")}. ` : ""}
                {progres.paliers.prochain
                  ? `Prochain palier : ${progres.paliers.prochain.libelle} (encore ${progres.paliers.prochain.reste}).`
                  : ""}
              </p>
            ) : null}
          </section>
        ) : null}

        <nav className="coran-tuiles" aria-label="Aller à">
          <Link href={lire} className="coran-tuile">
            <BookOpen size={22} aria-hidden="true" />
            <span>Lire et écouter</span>
          </Link>
          <Link href="/eleve/coran/enchainements" className="coran-tuile">
            <Link2 size={22} aria-hidden="true" />
            <span>Enchaînements</span>
          </Link>
          <Link href="/eleve/progression" className="coran-tuile">
            <BarChart3 size={22} aria-hidden="true" />
            <span>Ma progression</span>
          </Link>
          <Link href={reciter ?? lire} className="coran-tuile">
            <Mic size={22} aria-hidden="true" />
            <span>Réciter</span>
          </Link>
          <Link href="/eleve/coran/libre" className="coran-tuile">
            <AudioWaveform size={22} aria-hidden="true" />
            <span>Réciter librement</span>
          </Link>
        </nav>

        <details className="coran-aide">
          <summary>
            <Info size={16} aria-hidden="true" /> À quoi sert chaque outil ?
          </summary>
          <p>
            Réciter : tu récites à voix haute, l’appli t’écoute et te montre les mots à revoir. Réciter
            librement : tu récites de mémoire sans choisir la sourate, l’appli retrouve où tu es.
            Enchaînements : la fin d’un verset que tu connais, tu récites le début du suivant. Lire et écouter
            : le Coran avec le récitateur de ton choix, la répétition d’un passage et l’écoute hors connexion.
          </p>
          <p>Ta voix n’est jamais enregistrée : seuls ton score et tes mots à revoir sont gardés.</p>
          <p>
            Ta série compte les jours où tu lis, écoutes ou récites. Un jour de repos par semaine est
            pardonné.
          </p>
        </details>
      </main>
    </>
  );
}
