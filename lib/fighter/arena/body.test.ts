import { describe, expect, it } from "vitest";
import { bodyOf, toCm } from "./body";

describe("Altura e peso → corpo do lutador", () => {
  it("aceita metros e centímetros e recusa valores impossíveis", () => {
    expect(toCm(1.68)).toBe(168);
    expect(toCm("168")).toBe(168);
    expect(toCm(20)).toBe(0);
    expect(toCm(null)).toBe(0);
  });
  it("sem altura fica o corpo normal; sem peso só muda a altura", () => {
    expect(bodyOf(null, 80)).toBeNull();
    expect(bodyOf(173, null)).toEqual({ scale: 1, wide: 0, arm: 1, leg: 1 });
  });
  it("mais alto é maior e mais pesado é mais largo, dentro dos limites", () => {
    expect(bodyOf(190, 80)!.scale).toBeGreaterThan(bodyOf(160, 60)!.scale);
    expect(bodyOf(170, 95)!.wide).toBeGreaterThan(bodyOf(170, 62)!.wide);
    expect(bodyOf(215, 200)!.scale).toBeLessThanOrEqual(1.15);
    expect(bodyOf(90, 15)!.scale).toBeGreaterThanOrEqual(0.74);
  });
});
