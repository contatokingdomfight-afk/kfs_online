import { describe, expect, it } from "vitest";
import { parseSharePct } from "./personal-training";
import { isPersonalPlan, isPlanExcludedFromSelfService } from "./kingdom-plans-constants";

describe("parseSharePct", () => {
  it("aceita vírgula, ponto e símbolo", () => {
    expect(parseSharePct("50")).toBe(50);
    expect(parseSharePct("47,5")).toBe(47.5);
    expect(parseSharePct(" 33.33 % ")).toBe(33.33);
    expect(parseSharePct("100")).toBe(100);
  });
  it("vazio = não dá aulas personal", () => {
    expect(parseSharePct("")).toBeNull();
    expect(parseSharePct(null)).toBeNull();
  });
  it("recusa valores inválidos", () => {
    for (const v of ["0", "101", "-5", "abc", "50,555"]) expect(parseSharePct(v)).toBeUndefined();
  });
});

describe("plano Personal", () => {
  it("reconhece pelo id ou pelo nome e nunca aparece aos alunos", () => {
    expect(isPersonalPlan("plan-personal", null)).toBe(true);
    expect(isPersonalPlan("outra-escola", "Personal")).toBe(true);
    expect(isPersonalPlan("x", "Treino personalizado online")).toBe(false);
    expect(isPersonalPlan("plan-presencial-i", "1 Modalidade")).toBe(false);
    expect(isPlanExcludedFromSelfService("outra-escola", "Aulas Personal")).toBe(true);
  });
});
