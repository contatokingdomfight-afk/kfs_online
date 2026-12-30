import { describe, expect, it } from "vitest";
import { canSeeOwnRetro, showsRetroBanner } from "./config";

describe("quem vê a sua retrospetiva", () => {
  it("fechada aos alunos: só quem tem perfil de administrador", () => {
    expect(canSeeOwnRetro("ADMIN", false)).toBe(true);
    for (const role of ["ALUNO", "COACH", null, undefined]) expect(canSeeOwnRetro(role, false)).toBe(false);
  });
  it("aberta aos alunos: todos", () => expect(canSeeOwnRetro("ALUNO", true)).toBe(true));
  it("aviso na home: administradores já, alunos só entre 30/12 e 15/01", () => {
    expect(showsRetroBanner("ADMIN", "2026-12-30", false)).toBe(true);
    expect(showsRetroBanner("ALUNO", "2026-12-31", false)).toBe(false);
    expect(showsRetroBanner("ALUNO", "2026-12-29", true)).toBe(false);
    expect(showsRetroBanner("ALUNO", "2026-12-30", true)).toBe(true);
    expect(showsRetroBanner("ALUNO", "2027-01-16", true)).toBe(false);
    expect(showsRetroBanner("ADMIN", "2027-01-16", true)).toBe(false);
  });
});
