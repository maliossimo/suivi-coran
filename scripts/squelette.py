"""
Génère src/donnees/coran/squelette.json : le Coran (Hafs) réduit à ses consonnes, verset par verset, mots séparés par
une espace. Sert à retrouver, d'après ce que le téléphone entend, d'où l'élève récite (src/domain/localiser.ts).

Réduction (la même idée que la sortie du modèle, qui écrit des lettres) : on garde les 28 consonnes ب ت ث ج ح خ د ذ ر ز
س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ; ة devient ت, ى devient ي, ؤ devient و, ئ devient ي ; alif, hamza, voyelles et petits
signes sont retirés (le modèle les entend de façon trop variable pour s'y fier).

Usage : python3 scripts/squelette.py
"""

import json
import pathlib

RACINE = pathlib.Path(__file__).resolve().parent.parent
CONSONNES = set("بتثجحخدذرزسشصضطظعغفقكلمنهوي")
CORRESPONDANCE = {"ة": "ت", "ى": "ي", "ؤ": "و", "ئ": "ي", "ک": "ك", "ی": "ي"}


def reduire(mot: str) -> str:
    sortie = ""
    for c in mot:
        c = CORRESPONDANCE.get(c, c)
        if c in CONSONNES:
            sortie += c
    return sortie


def main() -> None:
    sourates = []
    for s in range(1, 115):
        versets = json.loads((RACINE / f"src/donnees/coran/hafs/{s}.json").read_text(encoding="utf-8"))
        sourates.append([" ".join(m for m in (reduire(x) for x in v.split()) if m) for v in versets])
    (RACINE / "src/donnees/coran/squelette.json").write_text(
        json.dumps(sourates, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(sum(len(v) for s in sourates for v in s), "caractères")


if __name__ == "__main__":
    main()
