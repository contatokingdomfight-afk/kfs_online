import { describe, expect, it } from "vitest";
import { isNoTournamentMonth, isReinosMonth } from "./reinos";

describe("calendário dos torneios da Arena", () => {
  it("janeiro de 2027 fica sem «Os 5 Reinos» e sem torneio", () => {
    expect(isReinosMonth(2027, 0)).toBe(false);
    expect(isNoTournamentMonth(2027, 0)).toBe(true);
  });

  it("fevereiro de 2027 volta ao torneio normal", () => {
    expect(isReinosMonth(2027, 1)).toBe(false);
    expect(isNoTournamentMonth(2027, 1)).toBe(false);
  });
});
