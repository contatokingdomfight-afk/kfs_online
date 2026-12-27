import { describe, expect, it } from "vitest";
import { countsAsLateTuition } from "./admin-todo-rules";

describe("countsAsLateTuition", () => {
  const base = { today: "2026-12-27", referenceMonth: "2026-12", dueDay: 5, status: "INADIMPLENTE", paused: false };
  it("conta depois do dia de pagamento do aluno", () => {
    expect(countsAsLateTuition(base)).toBe(true);
    expect(countsAsLateTuition({ ...base, dueDay: 28 })).toBe(false);
  });
  it("não conta inativos nem alunos em pausa", () => {
    expect(countsAsLateTuition({ ...base, status: "INATIVO" })).toBe(false);
    expect(countsAsLateTuition({ ...base, paused: true })).toBe(false);
  });
  it("sem mês de referência conta sempre", () => {
    expect(countsAsLateTuition({ ...base, referenceMonth: null })).toBe(true);
  });
});
