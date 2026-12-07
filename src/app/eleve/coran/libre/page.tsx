import { EnteteEspace } from "@/components/EnteteEspace";
import { RecitationLibre } from "@/components/coran/RecitationLibre";
import { exigerEleveAvecLecture } from "@/services/acces";
import { chargerRecitationLibre } from "@/services/recitationLibre";

export const metadata = { title: "Réciter librement" };

/** Réciter sans choisir de sourate : l'appli retrouve d'où l'on récite, d'après la voix. */
export default async function PageRecitationLibre() {
  const profil = await exigerEleveAvecLecture();
  const page = await chargerRecitationLibre(profil);
  return (
    <>
      <EnteteEspace
        titre="Réciter librement"
        nom={`${profil.prenom} ${profil.nom}`.trim()}
        role={profil.role}
      />
      <main className="espace espace-etroit">
        {page.disponible ? (
          <RecitationLibre nomsSourates={page.noms} />
        ) : (
          <p className="carte-coran">Cette fonction n’existe encore qu’en Hafs.</p>
        )}
      </main>
    </>
  );
}
