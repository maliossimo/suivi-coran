"""
Génère src/donnees/coran/mots-fr/<sourate>.json à partir de « words.db » du dépôt
https://github.com/DrUsamaN/CoranMot (traduction mot à mot française du Dr Usama Nonnenmacher).

Chaque fichier est un tableau de versets, chaque verset un tableau de textes (un par mot du texte Hafs de
src/donnees/coran/hafs). Les textes de l'auteur sont repris tels quels. Seuls 7 versets découpent les mots autrement
que notre texte (l'auteur réunit ou sépare deux mots) :
  - il réunit deux mots en une ligne : le sens va sur le premier mot, le second reste vide ;
  - il sépare un mot en deux lignes : les deux lignes sont mises bout à bout sur ce mot.

Usage : python3 scripts/mots-fr.py chemin/vers/words.db
"""

import collections
import json
import pathlib
import re
import sqlite3
import sys

RACINE = pathlib.Path(__file__).resolve().parent.parent
LETTRE_ARABE = re.compile("[ء-يٱ-ۓ]")

# (sourate, verset) -> positions (à partir de 1) des deux mots du texte que l'auteur réunit en une ligne
REUNIS = {(2, 181): (3, 4), (8, 6): (4, 5), (13, 37): (8, 9), (37, 130): (3, 4)}
# (sourate, verset) -> position du mot du texte que l'auteur sépare en deux lignes
SEPARES = {(15, 7): 1, (27, 20): 4, (36, 22): 1}


def main(chemin_db: str) -> None:
    lignes = collections.defaultdict(list)
    base = sqlite3.connect(chemin_db)
    for sourate, verset, _mot, fr in base.execute("select sura, ayah, word, fr from allwords order by sura, ayah, word"):
        lignes[(sourate, verset)].append(fr)

    sortie = RACINE / "src/donnees/coran/mots-fr"
    sortie.mkdir(parents=True, exist_ok=True)
    for sourate in range(1, 115):
        versets = json.loads((RACINE / f"src/donnees/coran/hafs/{sourate}.json").read_text(encoding="utf-8"))
        resultat = []
        for i, texte in enumerate(versets):
            cle = (sourate, i + 1)
            nb = sum(1 for t in texte.split() if LETTRE_ARABE.search(t))
            fr = list(lignes[cle])
            if cle in REUNIS:
                _, second = REUNIS[cle]
                fr.insert(second - 1, "")
            elif cle in SEPARES:
                p = SEPARES[cle] - 1
                fr[p : p + 2] = [fr[p] + " " + fr[p + 1]]
            if len(fr) != nb:
                raise SystemExit(f"{sourate}:{i + 1} : {nb} mots dans le texte, {len(fr)} sens")
            resultat.append(fr)
        (sortie / f"{sourate}.json").write_text(
            json.dumps(resultat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
    print("114 sourates écrites")


if __name__ == "__main__":
    main(sys.argv[1])
