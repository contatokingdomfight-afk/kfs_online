import { describe, expect, it } from "vitest";
import { ArenaEngine } from "../engine";
import { cpuLook, getCpuTier, type ArenaMoveName } from "../config";
import { VectorAnimator } from "./animator";
import { strikePoint, targetPoint } from "./rig";

const tier = getCpuTier(1)!;
const setup = { name: "A", level: 1, look: cpuLook(tier), attrs: tier.attrs, special: tier.special };

/** Motor já a lutar, com a CPU parada, e os dois bonecos a acompanhar. */
function fight(distance: number) {
  const engine = new ArenaEngine(setup, { ...setup, ai: { react: 1e9, block: 0, aggr: 0, kickBias: 0, combo: 0 } });
  // Adversário parado: sem isto a CPU podia recuar e o golpe não chegava.
  (engine as unknown as { cpuInput: () => object }).cpuInput = () => ({});
  engine.phase = "fight";
  engine.p.x = 240 - distance / 2; engine.c.x = 240 + distance / 2;
  const p = new VectorAnimator("p"), c = new VectorAnimator("c");
  const step = () => { engine.step(); p.update(engine.p, engine.c, c.rig, 1); c.update(engine.c, engine.p, p.rig, 1); };
  return { engine, p, c, step };
}

describe("boneco em vetor", () => {
  it.each([["jab", "hF", "head"], ["cross", "hB", "head"], ["kickF", "shinF", "thigh"], ["kickR", "shinB", "body"]] as const)("%s bate no alvo no quadro do impacto", (move, pt, target) => {
    const { engine, p, c, step } = fight(56);
    for (let i = 0; i < 20; i++) step();
    engine.press(move as ArenaMoveName);
    const before = engine.c.hp;
    let foe = c.rig;
    for (let i = 0; i < 40 && engine.c.hp === before; i++) { foe = c.rig; step(); }
    expect(engine.c.hp).toBeLessThan(before);
    expect(Math.abs(strikePoint(p.rig, pt).x - targetPoint(foe, target).x)).toBeLessThan(12);
  });

  it("quem fica KO junto à parede não sai do ecrã", () => {
    const { engine, c, step } = fight(60);
    engine.c.x = 446; engine.p.x = 386; engine.c.state = "ko"; engine.c.t = 0; engine.c.hp = 0;
    for (let i = 0; i < 80; i++) step();
    expect(c.rig.head.x).toBeLessThan(470);
  });
});
