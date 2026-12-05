import { describe, expect, it } from "vitest";
import { paliersContenu } from "./paliers";

describe("paliersContenu", () => {
  it("donne le prochain palier quand rien n'est atteint", () => {
    expect(paliersContenu(0, 0)).toEqual({
      atteints: [],
      prochain: { libelle: "1 sourate complète", reste: 1 },
    });
  });
  it("garde le plus haut palier atteint et vise le plus proche", () => {
    const p = paliersContenu(4, 1);
    expect(p.atteints).toEqual(["3 sourates complètes", "1 juz complet"]);
    expect(p.prochain).toEqual({ libelle: "5 sourates complètes", reste: 1 });
  });
  it("marche sans découpage en juz", () => {
    expect(paliersContenu(10, null).atteints).toEqual(["10 sourates complètes"]);
  });
  it("ne propose plus rien au bout des paliers", () => {
    expect(paliersContenu(114, 30).prochain).toBe(null);
  });
});
