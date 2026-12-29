import { describe, expect, it } from "vitest";
import { cpuLook, getCpuTier } from "./config";
import { GestureEngine, type GestureMove } from "./gesture-engine";

const tier = getCpuTier(1)!;
const setup = { name: "A", level: 1, look: cpuLook(tier), attrs: tier.attrs, special: tier.special };

/** Combate já a decorrer, com o adversário parado a `gap` de distância. */
function fight(gap: number) {
  const e = new GestureEngine(setup, { ...setup, ai: { react: 26, block: 0, aggr: 0, kickBias: 0, combo: 0 } }, {}, { advanced: true });
  (e as unknown as { cpuInput: () => object }).cpuInput = () => ({});
  e.phase = "fight"; e.p.x = 200; e.c.x = 200 + gap;
  return e;
}
const MOVES: GestureMove[] = ["soco", "chute", "alto", "rasteira", "cotovelo", "joelho", "ascendente", "agarrar", "giratorio", "giratorioCotovelo"];

describe("Golpes por gestos", () => {
  it.each(MOVES)("%s acerta de perto e de longe", (kind) => {
    for (const gap of [45, 60, 90, 130]) {
      const e = fight(gap);
      e.strike(kind);
      let caught = false;
      for (let i = 0; i < 60 && !caught; i++) { e.step(); caught = !!e.clinch; }
      expect(caught || e.c.hp < 100, `${kind} a ${gap}`).toBe(true);
    }
  });

  it("um toque que desliza passa de soco a chute", () => {
    const e = fight(60);
    e.strike("soco");
    for (let i = 0; i < 4; i++) e.step();
    e.upgrade("alto");
    let label = "";
    for (let i = 0; i < 60; i++) { e.step(); label = e.p.move?.label ?? label; }
    expect(label).toBe("CHUTE ALTO");
  });

  it("segurar levanta a guarda e largar baixa-a", () => {
    const e = fight(120);
    e.guardDown();
    for (let i = 0; i < 20; i++) e.step();
    expect(e.guarding).toBe(true);
    e.guardUp();
    for (let i = 0; i < 20; i++) e.step();
    expect(e.guarding).toBe(false);
  });
});
