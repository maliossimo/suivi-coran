import { depuisQuand } from "@/domain/journal";
import type { CohorteRetour, RetentionApp as Retention } from "@/domain/retentionApp";

const JOUR = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

function part(c: CohorteRetour): string {
  if (!c.cohorte) return "—";
  return `${Math.round((c.revenus / c.cohorte) * 100)} %`;
}

function detail(c: CohorteRetour): string {
  return c.cohorte ? `${c.revenus} sur ${c.cohorte}` : "pas encore assez de recul";
}

/** Administration : les élèves reviennent-ils ? Retour après la première utilisation, semaine après semaine. */
export function RetentionApp({ r, maintenant }: { r: Retention; maintenant: Date }) {
  const max = Math.max(1, ...r.parJour.map((j) => j.actifs));
  const tendance = r.actifs7j - r.actifs7jAvant;
  return (
    <section className="carte-graphique retention-app" aria-labelledby="titre-retention-app">
      <div className="admin-titre">
        <h2 id="titre-retention-app">Les élèves reviennent-ils ?</h2>
        <span className="admin-compte">
          {r.utilisateurs} élève{r.utilisateurs > 1 ? "s" : ""} venu{r.utilisateurs > 1 ? "s" : ""} dans le
          Coran
        </span>
      </div>
      {r.utilisateurs === 0 ? (
        <p className="carte-graphique-sous">
          Aucun élève n’a encore ouvert le Coran depuis la mise en place de ce suivi.
        </p>
      ) : (
        <>
          <div className="tuiles">
            <div className="tuile">
              <strong>{part(r.retour1j)}</strong>
              <span>reviennent le lendemain · {detail(r.retour1j)}</span>
            </div>
            <div className="tuile">
              <strong>{part(r.retour7j)}</strong>
              <span>reviennent dans la semaine · {detail(r.retour7j)}</span>
            </div>
            <div className="tuile">
              <strong>{part(r.retour30j)}</strong>
              <span>reviennent dans le mois · {detail(r.retour30j)}</span>
            </div>
            <div className="tuile">
              <strong>{r.actifs7j}</strong>
              <span>
                actifs sur 7 jours ({tendance > 0 ? "+" : ""}
                {tendance} vs semaine d’avant)
              </span>
            </div>
          </div>

          <div className="retention-jours" role="img" aria-label="Élèves actifs par jour sur 14 jours">
            {r.parJour.map((j) => (
              <span
                key={j.jour}
                className="retention-jour"
                title={`${JOUR.format(new Date(`${j.jour}T12:00:00Z`))} : ${j.actifs}`}
              >
                <i style={{ height: `${Math.max(4, (j.actifs / max) * 100)}%` }} />
              </span>
            ))}
          </div>
          <p className="carte-graphique-sous">
            {r.revenus} élève{r.revenus > 1 ? "s" : ""} sur {r.utilisateurs} {r.revenus > 1 ? "sont" : "est"}{" "}
            venu
            {r.revenus > 1 ? "s" : ""} au moins deux jours différents. Chiffres depuis{" "}
            {r.depuis ? JOUR.format(new Date(`${r.depuis}T12:00:00Z`)) : "le début"} : ils gagnent en
            fiabilité avec le temps.
          </p>

          {r.perdus.length ? (
            <details className="retention-perdus">
              <summary>
                {r.perdus.length} élève{r.perdus.length > 1 ? "s" : ""} pas revenu
                {r.perdus.length > 1 ? "s" : ""} depuis 7 jours
              </summary>
              <ul className="liste-simple">
                {r.perdus.map((p) => (
                  <li key={p.id}>
                    <b>{p.nom}</b> · dernière visite {depuisQuand(`${p.dernierJour}T12:00:00Z`, maintenant)}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </section>
  );
}
