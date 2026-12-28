import { describe, expect, it } from "vitest";
import { lisbonMonthBoundsIso } from "./lisbon-payment-dates";

describe("lisbonMonthBoundsIso", () => {
  it("no inverno coincide com UTC e passa de ano", () => {
    expect(lisbonMonthBoundsIso("2026-12")).toEqual({ startIso: "2026-12-01T00:00:00.000Z", endExclusiveIso: "2027-01-01T00:00:00.000Z" });
  });
  it("no verão começa uma hora antes em UTC", () => {
    expect(lisbonMonthBoundsIso("2026-08")).toEqual({ startIso: "2026-07-31T23:00:00.000Z", endExclusiveIso: "2026-08-31T23:00:00.000Z" });
  });
  it("outubro atravessa a mudança da hora", () => {
    expect(lisbonMonthBoundsIso("2026-10")).toEqual({ startIso: "2026-09-30T23:00:00.000Z", endExclusiveIso: "2026-11-01T00:00:00.000Z" });
  });
});
