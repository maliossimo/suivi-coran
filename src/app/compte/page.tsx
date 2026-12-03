import { Building2, CalendarHeart, KeyRound, Palette, UsersRound } from "lucide-react";
import { actionDeconnexion } from "@/app/actions/auth";
import { actionBasculer } from "@/app/actions/comptesLies";
import Link from "next/link";
import { COMMIT, LIBELLE_VERSION } from "@/lib/version";
import { Avatar } from "@/components/Avatar";
import { EtiquetteLecture } from "@/components/ChoixLecture";
import { EnteteEspace } from "@/components/EnteteEspace";
import { SousTitreEntete } from "@/components/SousTitreEntete";
import { FormulaireMotDePasse } from "@/components/FormulaireMotDePasse";
import { InstallerAppli } from "@/components/InstallerAppli";
import { ReglageApparence } from "@/components/ReglageApparence";
import { ReglageRetours } from "@/components/ReglageRetours";
import { chargerCompte } from "@/services/acces";
import { mesComptesLies } from "@/services/comptesLies";
import { LIBELLE_ROLE_LONG } from "@/domain/roles";
import { libelleDateLongue } from "@/domain/fiche";

/** Jour (à Paris) d'un horodatage. */
function jourParis(horodatage: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(horodatage));
}

export default async function PageCompte() {
  const { profil, email, details } = await chargerCompte();
  const autresComptes = await mesComptesLies(profil);
  const nom = `${profil.prenom} ${profil.nom}`.trim();

  return (
    <>
      <EnteteEspace titre="Mon compte" nom={nom} role={profil.role} />
      <main className="espace espace-etroit">
        <SousTitreEntete texte={`${nom || "Mon compte"} · ${LIBELLE_ROLE_LONG[profil.role]}`} />
        <section className="carte-compte profil-compte">
          <div className="profil-compte-tete">
            <Avatar
              prenom={profil.prenom}
              nom={profil.nom}
              email={email}
              cle={profil.id}
              role={profil.role}
              taille="grand"
            />
            <div className="profil-compte-identite">
              <h1>{nom || "Mon compte"}</h1>
              <p className="profil-compte-role">{LIBELLE_ROLE_LONG[profil.role]}</p>
              {email ? <p className="carte-compte-email">{email}</p> : null}
            </div>
          </div>
          {details.etablissement || details.classes.length || details.inscritLe ? (
            <ul className="profil-compte-details">
              {details.etablissement ? (
                <li>
                  <Building2 size={18} aria-hidden="true" />
                  <span>Mosquée</span>
                  <b>{details.etablissement}</b>
                </li>
              ) : null}
              {details.classes.map((c) => (
                <li key={c.classe}>
                  <UsersRound size={18} aria-hidden="true" />
                  <span>Classe</span>
                  <b>
                    {c.classe}
                    {c.cheikhs ? <small>Cheikh : {c.cheikhs}</small> : null}
                  </b>
                </li>
              ))}
              {details.inscritLe ? (
                <li>
                  <CalendarHeart size={18} aria-hidden="true" />
                  <span>Membre depuis</span>
                  <b>
                    <time dateTime={details.inscritLe}>
                      {libelleDateLongue(jourParis(details.inscritLe))}
                    </time>
                  </b>
                </li>
              ) : null}
            </ul>
          ) : null}
        </section>

        {autresComptes.length > 0 ? (
          <section className="carte-compte-section">
            <h2>Changer d’espace</h2>
            <p className="carte-graphique-sous">
              Tes comptes liés : tu passes de l’un à l’autre sans mot de passe.
            </p>
            {autresComptes.map((c) => (
              <form key={c.id} action={actionBasculer}>
                <input type="hidden" name="cible" value={c.id} />
                <button className="bouton bouton-secondaire bouton-espace" type="submit">
                  <span>
                    Passer à l’espace{" "}
                    {c.role === "admin" ? "administrateur" : c.role === "maitre" ? "Cheikh" : "élève"}
                  </span>
                  <small>{`${c.prenom} ${c.nom}`.trim()}</small>
                </button>
              </form>
            ))}
          </section>
        ) : null}

        <InstallerAppli />

        {profil.role === "eleve" ? (
          <section className="carte-compte-section">
            <h2>Ma lecture</h2>
            <p className="carte-compte-aide">
              Tu récites en <EtiquetteLecture lecture={profil.lecture} /> : la numérotation des versets suit
              cette lecture.
            </p>
            <Link href="/eleve/lecture" className="bouton-secondaire bouton-lien">
              {profil.lecture ? "Changer de lecture" : "Choisir ma lecture"}
            </Link>
          </section>
        ) : null}

        <details className="carte-compte-pliable">
          <summary>
            <Palette size={20} aria-hidden="true" />
            <h2>Apparence et sons</h2>
            <small>Thème, taille du texte, vibrations</small>
          </summary>
          <div className="carte-compte-pliable-corps">
            <h3>Apparence</h3>
            <ReglageApparence />
            <h3>Sons et vibrations</h3>
            <ReglageRetours />
            <p className="carte-graphique-sous">Réglages propres à ce téléphone.</p>
          </div>
        </details>

        <details className="carte-compte-pliable">
          <summary>
            <KeyRound size={20} aria-hidden="true" />
            <h2>Mot de passe</h2>
            <small>10 caractères minimum</small>
          </summary>
          <div className="carte-compte-pliable-corps">
            <FormulaireMotDePasse />
          </div>
        </details>

        <section className="carte-compte-section">
          <h2>Déconnexion</h2>
          <p className="carte-compte-aide">Pense à te déconnecter sur un appareil partagé.</p>
          <form action={actionDeconnexion}>
            <button className="bouton-secondaire bouton-deconnexion" type="submit">
              Se déconnecter
            </button>
          </form>
        </section>
        <p className="compte-version">
          Suivi cours Coran · {LIBELLE_VERSION}
          {COMMIT ? ` (${COMMIT})` : ""}
        </p>
      </main>
    </>
  );
}
