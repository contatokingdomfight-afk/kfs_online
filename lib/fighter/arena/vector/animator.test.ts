import { describe, expect, it, vi } from "vitest";
import { ArenaEngine } from "../engine";
import { cpuLook, getCpuTier, modalitySpecial, type ArenaMoveName } from "../config";
import { VectorAnimator } from "./animator";
import { bagRig } from "./draw";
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

  it.each([[0], [0.3], [0.5], [0.7], [0.9]])("finalização de Jiu-Jitsu no chão, até ao fim do round (sorteio %s)", (roll) => {
    const t = getCpuTier(16)!, bjj = { ...setup, look: cpuLook(t), special: modalitySpecial(t.special, "bjj"), moveset: "bjj" as const, ai: t.ai };
    const engine = new ArenaEngine(bjj, bjj, {}, { advanced: true });
    (engine as unknown as { cpuInput: () => object }).cpuInput = () => ({});
    engine.phase = "fight"; engine.p.x = 214; engine.c.x = 266; engine.p.sp = 100;
    const p = new VectorAnimator("p"), c = new VectorAnimator("c");
    const step = () => { engine.step(); p.update(engine.p, engine.c, c.rig, 1); c.update(engine.c, engine.p, p.rig, 1); };
    const random = vi.spyOn(Math, "random").mockImplementation(() => roll);
    engine.press("kickF");
    for (let i = 0; i < 45; i++) step();
    expect(engine.c.state).toBe("down");
    engine.p.x = engine.c.x - engine.p.face * 40;
    engine.press("special");
    for (let i = 0; i < 60; i++) step();
    expect(engine.c.state).toBe("ko");
    expect(p.holding).toBe(true);
    // Os dois no chão, juntos.
    expect(p.rig.hip.y).toBeGreaterThan(-50);
    expect(c.rig.hip.y).toBeGreaterThan(-50);
    expect(Math.abs(p.rig.hip.x - c.rig.hip.x)).toBeLessThan(110);
    random.mockRestore();
  });

  it("no treino, os golpes novos batem na superfície do saco", () => {
    const engine = new ArenaEngine(setup, { ...setup, ai: tier.ai }, {}, { training: true, advanced: true });
    engine.phase = "fight"; engine.p.x = 270;
    const p = new VectorAnimator("p");
    const step = () => { engine.step(); p.update(engine.p, engine.c, bagRig(engine.c.x, engine.c.face), 1); };
    for (let i = 0; i < 20; i++) step();
    engine.press("kickR");
    for (let i = 0; i < 40 && engine.bag.hits === 0; i++) step();
    expect(engine.bag.hits).toBe(1);
    expect(Math.abs(strikePoint(p.rig, "shinB").x - engine.c.x)).toBeLessThan(30);
  });

  it("quem fica KO junto à parede não sai do ecrã", () => {
    const { engine, c, step } = fight(60);
    engine.c.x = 446; engine.p.x = 386; engine.c.state = "ko"; engine.c.t = 0; engine.c.hp = 0;
    for (let i = 0; i < 80; i++) step();
    expect(c.rig.head.x).toBeLessThan(470);
  });
});
