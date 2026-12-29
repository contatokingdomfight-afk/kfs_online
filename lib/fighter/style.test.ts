import { describe, expect, it } from "vitest";
import { DEFAULT_EQUIPPED } from "./catalog";
import { DEFAULT_STYLE, lockedStyle, resolveStyle } from "./style";

const novice = { level: 1, totalClasses: 0, consecutiveWeeks: 0, hasGrade: false };

describe("Estilo do lutador", () => {
  it("mantém o que o aluno escolheu no armário antigo", () => {
    expect(resolveStyle(null, { ...DEFAULT_EQUIPPED, luvas: "luvas_douradas", cabeca: "cabeca_mongkol" })).toMatchObject({ gloves: "dourado", head: "mongkol" });
  });
  it("ignora valores desconhecidos", () => {
    const s = resolveStyle({ estilo: { beard: "comprida", pattern: "não existe", outra: "x" } }, DEFAULT_EQUIPPED);
    expect(s.beard).toBe("comprida");
    expect(s.pattern).toBe(DEFAULT_STYLE.pattern);
  });
  it("só deixa gravar o que está desbloqueado, ou o que já se usava", () => {
    const mongkol = { ...DEFAULT_STYLE, head: "mongkol" };
    expect(lockedStyle(DEFAULT_STYLE, novice)).toBeNull();
    expect(lockedStyle(mongkol, novice)?.id).toBe("mongkol");
    expect(lockedStyle(mongkol, { ...novice, hasGrade: true })).toBeNull();
    expect(lockedStyle(mongkol, novice, mongkol)).toBeNull();
  });
});
