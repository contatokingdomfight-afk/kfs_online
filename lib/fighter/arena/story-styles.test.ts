import { afterEach, describe, expect, it, vi } from "vitest";
import { ArenaEngine, type Fighter } from "./engine";
import { cpuLook, getCpuTier, type ArenaModality, type ArenaMoveName } from "./config";
import type { MoveDir } from "./story-moves";
import { STORY } from "./story";
import { FOE_STYLES, foeStyle, type FoeStyle } from "./story-styles";

const tier = getCpuTier(1)!;
const setup = { name: "A", level: 1, look: cpuLook(tier), attrs: tier.attrs, special: tier.special };
type Cmd = { want?: ArenaMoveName; dir?: MoveDir };

/** Combate contra um estilo; a CPU só faz o que `foe` mandar (ou nada). */
function fight(distance: number, style: FoeStyle | undefined, moveset: ArenaModality = "muaythai", advanced = true) {
  const engine = new ArenaEngine({ ...setup, moveset }, { ...setup, moveset, ai: { react: 26, block: 0, aggr: 0, kickBias: 0, combo: 0 }, fight: style }, {}, { advanced });
  let cmd: Cmd = {};
  (engine as unknown as { cpuInput: () => Cmd }).cpuInput = () => { const c = cmd; cmd = {}; return c; };
  engine.phase = "fight";
  engine.p.x = 240 - distance / 2; engine.c.x = 240 + distance / 2;
  const steps = (n: number) => { for (let i = 0; i < n; i++) engine.step(); };
  steps(20);
  return { engine, steps, foe: (c: Cmd) => { cmd = c; engine.step(); } };
}
/** Dano de um golpe do jogador; `prep` põe o adversário na situação do ponto fraco. */
function damage(style: FoeStyle | undefined, key: ArenaMoveName, distance: number, prep?: (c: Fighter) => void, moveset: ArenaModality = "muaythai", advanced = true) {
  const { engine, steps } = fight(distance, style, moveset, advanced);
  prep?.(engine.c);
  engine.press(key); steps(30);
  return 100 - engine.c.hp;
}
afterEach(() => vi.restoreAllMocks());

describe("estilos do Modo História", () => {
  it("cada lutador tem um estilo e cada mestre, menos o último, tem ponto fraco", () => {
    for (const ch of STORY) for (const f of ch.foes) {
      const style = foeStyle(ch.n, f.step);
      expect(style).toBeDefined();
      if (f.boss) expect(!!style!.weak).toBe(ch.n < 8);
    }
    expect(Object.keys(FOE_STYLES).length).toBe(STORY.reduce((n, ch) => n + ch.foes.length, 0));
  });

  it.each([
    ["Kaito", "1.3", "kickR", 50, "boxe"], ["Mei Lin", "3.3", "kickF", 60, "muaythai"], ["Tetsuo", "5.3", "kickR", 44, "muaythai"],
  ] as const)("%s (%s) sofre mais com o golpe do ponto fraco", (_n, id, key, distance, mod) => {
    expect(damage(FOE_STYLES[id], key, distance, undefined, mod)).toBeGreaterThan(damage(undefined, key, distance, undefined, mod) * 1.3);
    // Outro golpe não ganha nada com isso.
    expect(damage(FOE_STYLES[id], "cross", 60, undefined, mod)).toBeCloseTo(damage(undefined, "cross", 60, undefined, mod), 5);
  });

  it("o Raiden abre-se quando fica sem fôlego e o Goro com os contra-ataques", () => {
    const tired = (c: Fighter) => { c.st = 0; c.exhausted = true; };
    expect(damage(FOE_STYLES["2.3"], "cross", 60, tired, "boxe")).toBeGreaterThan(damage(FOE_STYLES["2.3"], "cross", 60, undefined, "boxe") * 1.4);
    const goro = fight(60, FOE_STYLES["7.3"]), other = fight(60, undefined);
    for (const f of [goro, other]) { f.engine.p.counterT = 40; f.engine.press("cross"); f.steps(30); }
    expect(100 - goro.engine.c.hp).toBeGreaterThan((100 - other.engine.c.hp) * 1.4);
  });

  it("agarrar a perna ao Somchai dói mais", () => {
    const hit = (style?: FoeStyle) => {
      const { engine, steps, foe } = fight(62, style);
      foe({ want: "kickR" });
      for (let i = 0; i < 60 && engine.c.move && engine.c.move.s + 1 - engine.c.t > 5; i++) engine.step();
      engine.press("sweep"); steps(45);
      return 100 - engine.c.hp;
    };
    expect(hit(FOE_STYLES["4.3"])).toBeGreaterThan(hit() * 2);
  });

  it("o Velho Guarda demora mais a voltar à guarda", () => {
    const rec = (style?: FoeStyle) => { const { engine, foe } = fight(80, style); foe({ want: "cross" }); return engine.c.move!.r; };
    expect(rec(FOE_STYLES["0.2"])).toBeGreaterThan(rec() * 1.5);
  });

  it("sem as regras avançadas o estilo não conta", () => {
    expect(damage(FOE_STYLES["3.3"], "kickF", 60, undefined, "muaythai", false)).toBeCloseTo(damage(undefined, "kickF", 60, undefined, "muaythai", false), 5);
  });

  it("cada mestre usa mais os seus golpes", () => {
    let seed = 11;
    vi.spyOn(Math, "random").mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const used = (n: number, step: number) => {
      const foe = STORY[n].foes[step - 1], count: Record<string, number> = {};
      const engine = new ArenaEngine(setup, { ...setup, special: foe.special, ai: foe.ai, fight: foeStyle(n, step) }, {}, { advanced: true });
      engine.phase = "fight";
      let last: unknown = null;
      for (let i = 0; i < 12000; i++) {
        engine.step();
        engine.p.hp = 100; engine.c.st = 100; engine.timer = 2000;
        if (engine.c.move && engine.c.move !== last) count[engine.c.move.pose] = (count[engine.c.move.pose] ?? 0) + 1;
        last = engine.c.move;
      }
      return count;
    };
    const mei = used(3, 3), somchai = used(4, 3), tetsuo = used(5, 3);
    expect((mei.knee ?? 0) + (mei.elbow ?? 0)).toBeGreaterThan((mei.teep ?? 0) + (mei.kickHigh ?? 0));
    expect((somchai.kickMid ?? 0) + (somchai.teep ?? 0) + (somchai.kickHigh ?? 0)).toBeGreaterThan(((somchai.jab ?? 0) + (somchai.cross ?? 0) + (somchai.elbow ?? 0)) * 2);
    expect(tetsuo.hook ?? 0).toBeGreaterThan(mei.hook ?? 0);
  });
});
