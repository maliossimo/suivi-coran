import { describe, expect, it } from "vitest";
import { calculerRetentionApp } from "./retentionApp";
import type { LigneUsageCoran } from "./usagesCoran";

const AUJ = "2026-12-05";
const ligne = (id: string, jour: string, role: "eleve" | "maitre" = "eleve"): LigneUsageCoran => ({
  personneId: id,
  nom: `Élève ${id}`,
  role,
  jour,
  quoi: "lecture",
  sourate: 1,
  nombre: 1,
  dernier: `${jour}T10:00:00Z`,
});

describe("calculerRetentionApp", () => {
  it("compte les élèves, ceux qui reviennent et les actifs de la semaine", () => {
    const r = calculerRetentionApp(
      [
        ligne("a", "2026-12-05"),
        ligne("a", "2026-12-04"),
        ligne("b", "2026-12-01"),
        ligne("c", "2026-12-05"),
        ligne("m", "2026-12-05", "maitre"),
      ],
      AUJ,
    );
    expect(r.utilisateurs).toBe(3);
    expect(r.revenus).toBe(1);
    expect(r.actifs7j).toBe(3);
    expect(r.depuis).toBe("2026-12-01");
  });
  it("mesure le retour à 7 jours sur ceux qui ont commencé il y a au moins 7 jours", () => {
    const r = calculerRetentionApp(
      [
        ligne("a", "2026-11-20"),
        ligne("a", "2026-11-24"),
        ligne("b", "2026-11-20"),
        ligne("c", "2026-12-04"),
      ],
      AUJ,
    );
    expect(r.retour7j).toEqual({ cohorte: 2, revenus: 1 });
    expect(r.retour1j).toEqual({ cohorte: 3, revenus: 0 });
    expect(r.retour30j).toEqual({ cohorte: 0, revenus: 0 });
  });
  it("liste ceux qui ne sont pas venus depuis 7 jours, les plus récents d'abord", () => {
    const r = calculerRetentionApp(
      [ligne("a", "2026-11-10"), ligne("b", "2026-11-25"), ligne("c", "2026-12-05")],
      AUJ,
    );
    expect(r.perdus.map((p) => p.id)).toEqual(["b", "a"]);
    expect(r.parJour.at(-1)).toEqual({ jour: AUJ, actifs: 1 });
    expect(r.parJour).toHaveLength(14);
  });
  it("ne plante pas sans donnée", () => {
    const r = calculerRetentionApp([], AUJ);
    expect(r.utilisateurs).toBe(0);
    expect(r.depuis).toBe(null);
  });
});
