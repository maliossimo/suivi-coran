import { describe, expect, it } from "vitest";
import type { Essai } from "./essais";
import { construireRetention, lundiDe, semaine, serie } from "./serie";

const J = (...jours: string[]) => new Set(jours);
// 2026-12-05 est un samedi.
const AUJ = "2026-12-05";

describe("serie", () => {
  it("compte les jours d'affilée, aujourd'hui compris", () => {
    expect(serie(J("2026-12-05", "2026-12-04", "2026-12-03"), AUJ)).toBe(3);
  });
  it("garde la série d'hier tant qu'aujourd'hui n'est pas fait", () => {
    expect(serie(J("2026-12-04", "2026-12-03"), AUJ)).toBe(2);
  });
  it("pardonne un jour de repos par semaine", () => {
    expect(serie(J("2026-12-05", "2026-12-03", "2026-12-02"), AUJ)).toBe(3);
  });
  it("deux jours manqués de suite coupent la série", () => {
    expect(serie(J("2026-12-05", "2026-12-02", "2026-12-01"), AUJ)).toBe(1);
  });
  it("deux repos à moins d'une semaine coupent la série", () => {
    expect(serie(J("2026-12-05", "2026-12-03", "2026-12-01"), AUJ)).toBe(2);
  });
  it("vaut 0 sans activité", () => {
    expect(serie(J(), AUJ)).toBe(0);
  });
});

describe("semaine", () => {
  it("part du lundi", () => {
    expect(lundiDe(AUJ)).toBe("2026-11-30");
    expect(lundiDe("2026-11-30")).toBe("2026-11-30");
    expect(lundiDe("2026-12-06")).toBe("2026-11-30");
  });
  it("marque les jours faits, aujourd'hui et à venir", () => {
    const s = semaine(J("2026-11-30", "2026-12-01"), "2026-12-02");
    expect(s.map((j) => j.etat)).toEqual([
      "fait",
      "fait",
      "aujourdhui",
      "avenir",
      "avenir",
      "avenir",
      "avenir",
    ]);
  });
});

describe("construireRetention", () => {
  const essai = (quand: string, score: number): Essai => ({
    sourate: 67,
    du: 1,
    au: 5,
    score,
    fautes: [],
    quand,
  });
  it("donne série, victoires et récap", () => {
    const r = construireRetention(
      [{ jour: "2026-12-04", quoi: "lecture", nombre: 2 }],
      [essai("2026-12-05T10:00:00Z", 92), essai("2026-12-03T10:00:00Z", 70)],
      AUJ,
    );
    expect(r.serie).toBe(3);
    expect(r.faitAujourdhui).toBe(true);
    expect(r.aSauver).toBe(false);
    expect(r.victoires).toContain("1 récitation aujourd’hui");
    expect(r.victoires).toContain("Score de 92 % aujourd’hui");
    expect(r.victoires).toContain("+22 points sur ce passage");
    expect(r.victoires).toContain("3 jours d’affilée");
    expect(r.recap.joursActifs).toBe(3);
    expect(r.recap.meilleurScore).toBe(92);
  });
  it("propose de sauver la série quand rien n'est fait", () => {
    const r = construireRetention([{ jour: "2026-12-04", quoi: "ecoute", nombre: 1 }], [], AUJ);
    expect(r.aSauver).toBe(true);
    expect(r.victoires).toEqual([]);
  });
});
