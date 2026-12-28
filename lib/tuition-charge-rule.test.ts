import { describe, expect, it } from "vitest";
import { chargesMonthlyTuition } from "@/lib/tuition-charge-rule";

describe("chargesMonthlyTuition", () => {
  it("cobra quem tem um plano com preço", () => {
    expect(chargesMonthlyTuition({ inFamily: false, adminGrantedFullAccess: false, planPriceMonthly: 55 })).toBe(true);
    expect(chargesMonthlyTuition({ inFamily: false, adminGrantedFullAccess: null, planPriceMonthly: "55.00" })).toBe(true);
  });
  it("não cobra planos de 0 € nem o acesso total dado pelo admin", () => {
    expect(chargesMonthlyTuition({ inFamily: false, adminGrantedFullAccess: false, planPriceMonthly: 0 })).toBe(false);
    expect(chargesMonthlyTuition({ inFamily: false, adminGrantedFullAccess: false, planPriceMonthly: null })).toBe(false);
    expect(chargesMonthlyTuition({ inFamily: false, adminGrantedFullAccess: true, planPriceMonthly: 100 })).toBe(false);
  });
  it("as famílias seguem a mensalidade do grupo", () => {
    expect(chargesMonthlyTuition({ inFamily: true, adminGrantedFullAccess: true, planPriceMonthly: 0 })).toBe(true);
  });
});
