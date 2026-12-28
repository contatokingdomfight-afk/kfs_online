import { describe, expect, it } from "vitest";
import { cpuLook, CPU_TIERS } from "../config";
import { AVATAR_VIEW, fighterDrawing } from "./svg";

const look = cpuLook(CPU_TIERS[0]);

describe("avatar em SVG", () => {
  it.each(CPU_TIERS.map((t) => [t.name, t] as const))("%s: formas sem valores inválidos", (_name, tier) => {
    const text = JSON.stringify(fighterDrawing(cpuLook(tier)));
    expect(/NaN|Infinity|undefined/.test(text)).toBe(false);
    expect(fighterDrawing(cpuLook(tier)).shapes.length).toBeGreaterThan(40);
  });

  it("é sempre igual para o mesmo aspeto (servidor e browser)", () => {
    expect(JSON.stringify(fighterDrawing(look))).toBe(JSON.stringify(fighterDrawing(look)));
  });

  it("a cor das luvas e dos calções escolhidos aparece no desenho", () => {
    const fills = fighterDrawing({ ...look, gloves: "#123456", shorts: "#654321" }).shapes.flatMap((s) => [s.fill, s.stroke]);
    expect(fills.includes("#123456")).toBe(true);
    expect(fills.includes("#654321")).toBe(true);
  });

  it("a aura é um gradiente e as técnicas de assinatura acrescentam riscos", () => {
    expect(fighterDrawing({ ...look, aura: null }).gradients.length).toBe(0);
    expect(fighterDrawing({ ...look, aura: "#facc15" }).gradients.length).toBe(1);
    const extra = (limbs: typeof look.limbs) => fighterDrawing({ ...look, limbs }).shapes.length;
    expect(extra(["perna", "braco"])).toBeGreaterThan(extra([]));
  });

  it("mantém a proporção de sempre (24 × 25)", () => {
    expect(AVATAR_VIEW.w / AVATAR_VIEW.h).toBeCloseTo(24 / 25);
  });
});
