import { describe, expect, it } from "vitest";
import type { Melodie } from "./melodie";
import { ressemblance } from "./ressemblance";

const PAS = 0.025;
/** Une mélodie en vagues : n mesures, déformée par `etirement` (rythme) et `decalage` (en tons). */
const vague = (n: number, etirement = 1, decalage = 0): Melodie => ({
  pas: PAS,
  tons: Array.from({ length: Math.round(n * etirement) }, (_, i) => {
    const t = i / etirement;
    return Math.round((2 + 1.5 * Math.sin(t / 14) + decalage) * 100) / 100;
  }),
});
const droite = (n: number, ton: number): Melodie => ({ pas: PAS, tons: new Array<number>(n).fill(ton) });

describe("ressemblance", () => {
  it("donne 100 à deux mélodies identiques et ne signale rien", () => {
    const r = ressemblance(vague(400), vague(400))!;
    expect(r.score).toBe(100);
    expect(r.ecarts).toEqual([]);
  });
  it("supporte un rythme un peu différent", () => {
    expect(ressemblance(vague(400), vague(400, 1.25))!.score).toBeGreaterThanOrEqual(85);
  });
  it("baisse quand la mélodie est plate", () => {
    const r = ressemblance(vague(400), droite(400, 0))!;
    expect(r.score).toBeLessThan(75);
  });
  it("signale le passage où la voix s'écarte", () => {
    const ref = vague(400);
    const voix: Melodie = {
      pas: PAS,
      tons: ref.tons.map((t, i) => (i >= 200 && i < 280 && t !== null ? t + 3 : t)),
    };
    const r = ressemblance(ref, voix)!;
    expect(r.ecarts.length).toBeGreaterThan(0);
    expect(r.ecarts[0]!.debut).toBeGreaterThan(4);
  });
  it("renvoie null sans assez de voix", () => {
    expect(ressemblance(vague(400), droite(8, 1))).toBeNull();
    expect(ressemblance({ pas: PAS, tons: new Array<null>(400).fill(null) }, vague(400))).toBeNull();
  });
});
