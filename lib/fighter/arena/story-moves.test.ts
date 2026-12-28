import { afterEach, describe, expect, it, vi } from "vitest";
import { ArenaEngine } from "./engine";
import { cpuLook, getCpuTier, type ArenaMoveName } from "./config";
import { VARIANTS, evades, pickVariant, type MoveDir } from "./story-moves";

const tier = getCpuTier(1)!;
const setup = { name: "A", level: 1, look: cpuLook(tier), attrs: tier.attrs, special: tier.special };
type Cmd = { want?: ArenaMoveName; dir?: MoveDir };

/** Combate já a decorrer; a CPU só faz o que `foe` mandar. */
function fight(distance: number, advanced = true) {
  const engine = new ArenaEngine(setup, { ...setup, ai: { react: 26, block: 0, aggr: 0, kickBias: 0, combo: 0 } }, {}, { advanced });
  let cmd: Cmd = {};
  (engine as unknown as { cpuInput: () => Cmd }).cpuInput = () => { const c = cmd; cmd = {}; return c; };
  engine.phase = "fight";
  engine.p.x = 240 - distance / 2; engine.c.x = 240 + distance / 2;
  const steps = (n: number) => { for (let i = 0; i < n; i++) engine.step(); };
  steps(20);
  return { engine, steps, foe: (c: Cmd) => { cmd = c; engine.step(); } };
}
/** Avança até faltarem `n` quadros para o golpe da CPU bater. */
function untilImpact(engine: ArenaEngine, n: number) {
  for (let i = 0; i < 60 && engine.c.move && engine.c.move.s + 1 - engine.c.t > n; i++) engine.step();
}

afterEach(() => vi.restoreAllMocks());

describe("golpes por distância e direção", () => {
  it.each([
    ["jab", null, false, null], ["jab", null, true, "elbow"], ["jab", "back", true, "backfist"],
    ["cross", null, true, "upElbow"], ["cross", "back", false, "spinElbow"],
    ["kickF", null, false, "teep"], ["kickF", null, true, "knee"], ["kickF", "back", false, "spinBody"],
    ["kickR", null, false, null], ["kickR", null, true, "low"], ["kickR", "forward", false, "high"], ["kickR", "back", false, "spinHead"],
  ] as const)("%s, direção %s, colado %s → %s", (name, dir, close, out) => expect(pickVariant(name, dir, close)).toBe(out));

  it("o botão com direção dá o golpe certo no motor", () => {
    const { engine } = fight(64);
    engine.press("left"); engine.press("kickR"); engine.step();
    expect(engine.p.move?.label).toBe("GIRATÓRIO À CABEÇA");
  });

  it("sem as regras avançadas nada muda", () => {
    const { engine, steps } = fight(64, false);
    engine.press("left"); engine.press("kickR"); engine.step();
    expect(engine.p.move?.anim).toBeUndefined();
    engine.clearKeys(); steps(60);
    engine.press("left"); engine.press("block"); steps(2);
    expect(engine.p.state).toBe("block");
  });
});

describe("defesas", () => {
  it("por baixo passam os golpes à cabeça; para trás, tudo menos os giratórios e os chutes ao corpo ou à perna", () => {
    expect(evades("duck", VARIANTS.high)).toBe(true);
    expect(evades("duck", VARIANTS.spinHead)).toBe(true);
    expect(evades("duck", VARIANTS.teep)).toBe(false);
    expect(evades("back", VARIANTS.teep)).toBe(true);
    expect(evades("back", VARIANTS.backfist)).toBe(false);
    expect(evades("back", VARIANTS.low)).toBe(false);
  });

  it("defesa perfeita: sem dano, adversário aberto e contra-ataque mais forte", () => {
    const { engine, steps, foe } = fight(56);
    foe({ want: "cross" }); untilImpact(engine, 4);
    const hp = engine.p.hp;
    engine.press("block"); steps(12);
    expect(engine.p.hp).toBe(hp);
    expect(engine.p.guard).toBe("perfect");
    expect(engine.c.state).toBe("hit");
    engine.clearKeys(); engine.press("cross"); steps(2);
    expect(engine.p.move?.counter).toBe(true);
  });

  it("bloquear cedo demais continua a ser um bloqueio normal", () => {
    const { engine, steps, foe } = fight(56);
    engine.press("block"); steps(40);
    const hp = engine.p.hp;
    foe({ want: "kickR", dir: "forward" }); steps(40);
    expect(engine.p.guard).toBeNull();
    expect(engine.p.hp).toBeLessThan(hp);
  });

  it("contra o low kick a defesa perfeita é com a canela", () => {
    const { engine, steps, foe } = fight(42);
    foe({ want: "kickR" }); expect(engine.c.move?.pose).toBe("kickLow");
    untilImpact(engine, 4); engine.press("block"); steps(12);
    expect(engine.p.guard).toBe("shin");
  });

  it("a esquiva por baixo evita o chute alto", () => {
    const { engine, steps, foe } = fight(60);
    foe({ want: "kickR", dir: "forward" }); untilImpact(engine, 8);
    const hp = engine.p.hp;
    engine.press("right"); engine.press("block"); steps(2);
    expect(engine.p.state).toBe("dodge");
    steps(14);
    expect(engine.p.hp).toBe(hp);
    expect(engine.p.counterT).toBeGreaterThan(0);
  });

  it("AGARRAR contra um chute médio apanha a perna e derruba", () => {
    const { engine, steps, foe } = fight(62);
    foe({ want: "kickR" }); untilImpact(engine, 5);
    const hp = engine.c.hp;
    engine.press("sweep"); steps(3);
    expect([engine.p.state, engine.c.state]).toEqual(["catch", "caught"]);
    steps(40);
    expect(engine.c.state).toBe("down");
    expect(engine.c.hp).toBeLessThan(hp);
    expect(engine.p.state).toBe("idle");
  });
});

it("combates com as regras avançadas acabam sempre", () => {
  const keys = ["jab", "cross", "kickF", "kickR", "sweep", "block", "left", "right", "jump", "special"] as const;
  let seed = 7;
  vi.spyOn(Math, "random").mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 6; n++) {
    let done = false;
    const engine = new ArenaEngine(setup, { ...setup, ai: tier.ai }, { end: () => { done = true; } }, { advanced: true, rage: n % 2 === 1 });
    for (let i = 0; i < 60000 && !done; i++) {
      if (i % 9 === 0) { engine.clearKeys(); engine.press(keys[Math.floor(Math.random() * keys.length)]); if (n % 3 === 0) engine.press("block"); }
      engine.step();
    }
    expect(done).toBe(true);
  }
});
