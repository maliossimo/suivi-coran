"""
Génère src/donnees/coran/mutashabihat.json (et mutashabihat-index.json) à partir du dossier « txts » du dépôt
https://github.com/Waqar144/Quran_Mutashabihat_Data (CC0 : verset à verset, les mutashabihat que confondent
le plus souvent les huffaz, d'après le travail de Qari Idrees Al Asim et de l'auteur).

Format d'une ligne du dépôt : « source|cibles » avec, éventuellement, « \\n » à la fin (montrer aussi le début du
verset suivant). La source comme chaque cible est une liste de versets « sourate:verset » séparés par des virgules ;
plusieurs cibles sont séparées par « / » (ou, s'il n'y a pas de « / », par des virgules).

Sortie : un tableau d'entrées { s: [versets de la source], m: [[versets de chaque cible]], x: 0|2 }.
Le sens inverse est ajouté quand le dépôt ne le donne pas (329 cibles n'avaient pas leur propre ligne).

Usage : python3 scripts/mutashabihat.py chemin/vers/Quran_Mutashabihat_Data/txts
"""

import collections
import json
import pathlib
import sys

RACINE = pathlib.Path(__file__).resolve().parent.parent


def lire(dossier: pathlib.Path):
    entrees = []
    for fichier in sorted(dossier.glob("*.txt"), key=lambda f: int(f.stem)):
        for ligne in fichier.read_text(encoding="utf-8").split("\n"):
            ligne = ligne.strip()
            if not ligne:
                continue
            suite = 0
            if "\\" in ligne:
                ligne, c = ligne.split("\\", 1)
                suite = 2 if c == "n" else 0
            morceaux = ligne.split("|")
            source = tuple(morceaux[0].split(","))
            brut = morceaux[1]
            cibles = [tuple(p.split(",")) for p in (brut.split("/") if "/" in brut else brut.split(",")) if p]
            entrees.append((source, cibles, suite))
    return entrees


def main(dossier: str) -> None:
    entrees = lire(pathlib.Path(dossier))
    fusion = collections.OrderedDict()  # (source, x) -> cibles
    for source, cibles, x in entrees:
        cle = (source, x)
        liste = fusion.setdefault(cle, [])
        for c in cibles:
            if c not in liste:
                liste.append(c)
    sources = {s for s, _ in fusion}
    # Sens inverse : une cible sans ligne à elle renvoie vers sa source.
    inverses = collections.OrderedDict()
    for (source, x), cibles in list(fusion.items()):
        for c in cibles:
            if c not in sources:
                liste = inverses.setdefault((c, x), [])
                if source not in liste:
                    liste.append(source)
    for cle, cibles in inverses.items():
        fusion.setdefault(cle, [])
        for c in cibles:
            if c not in fusion[cle]:
                fusion[cle].append(c)
    sortie = [{"s": list(s), "m": [list(c) for c in cibles], "x": x} for (s, x), cibles in fusion.items()]
    dossier_sortie = RACINE / "src/donnees/coran"
    (dossier_sortie / "mutashabihat.json").write_text(
        json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    index = sorted({v for e in sortie for v in e["s"]}, key=lambda v: tuple(map(int, v.split(":"))))
    (dossier_sortie / "mutashabihat-index.json").write_text(
        json.dumps(index, separators=(",", ":")), encoding="utf-8"
    )
    print(len(sortie), "entrées,", len(index), "versets signalés")


if __name__ == "__main__":
    main(sys.argv[1])
