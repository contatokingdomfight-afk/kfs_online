import { describe, expect, it } from "vitest";
import type { ModalityConfig } from "@/lib/performance-utils";
import { computeArena, computePerformance, computePhysical, computeTraining, lessonMinutes, longestWeekStreak, pickRivals, topSlots, weekdayOf } from "./compute";

const aula = (date: string, over = {}) => ({ date, modality: "MUAY_THAI", startTime: "19:00", endTime: "21:00", rpe: null as number | null, ...over });

describe("retrospetiva: treinos", () => {
  it("sem presenças não há retrospetiva", () => expect(computeTraining([])).toBeNull());

  it("soma as horas pelo horário de cada aula (KIDS 1 h, adultos 2 h)", () => {
    const t = computeTraining([aula("2026-11-03"), aula("2026-11-05", { startTime: "18:00", endTime: "19:00", modality: "MTKIDS" }), aula("2026-11-10", { startTime: "08:30", endTime: "10:00" })]);
    expect(t).toMatchObject({ classes: 3, hours: 5, modality: "MUAY_THAI", modalityClasses: 2 });
  });

  it("horário inválido conta 1h45", () => {
    expect(lessonMinutes("19:00", "19:00")).toBe(105);
    expect(lessonMinutes("19:00", "")).toBe(105);
    expect(lessonMinutes("08:30", "10:00")).toBe(90);
  });

  it("semanas seguidas: conta a melhor série, atravessando o mês", () => {
    expect(longestWeekStreak(["2026-10-26", "2026-11-03", "2026-11-08", "2026-11-23"])).toBe(2);
    expect(longestWeekStreak([])).toBe(0);
  });

  it("domingo é o dia 7 e o horário mais frequente vem primeiro", () => {
    expect(weekdayOf("2026-12-27")).toBe(7);
    expect(topSlots([aula("2026-11-03"), aula("2026-11-10"), aula("2026-11-06")], 1)).toEqual([{ weekday: 2, time: "19:00", count: 2 }]);
  });

  it("aula mais dura: a de maior cansaço, a primeira em caso de empate", () => {
    expect(computeTraining([aula("2026-11-03", { rpe: 8.5 }), aula("2026-11-04", { rpe: 9 }), aula("2026-11-05", { rpe: 9 })])?.hardest).toEqual({ date: "2026-11-04", rpe: 9 });
  });
});

describe("retrospetiva: rivais", () => {
  it("com números próximos ganha quem treina ao mesmo ritmo, não o mais assíduo da escola", () => {
    const r = pickRivals(20, [{ id: "assiduo", shared: 18, total: 90 }, { id: "ritmo", shared: 16, total: 20 }, { id: "longe", shared: 9, total: 9 }]);
    expect(r.map((x) => x.id)).toEqual(["assiduo", "ritmo"]);
    expect(pickRivals(20, [{ id: "assiduo", shared: 18, total: 90 }, { id: "ritmo", shared: 16, total: 20 }], 1)[0].id).toBe("ritmo");
  });
  it("menos de 5 treinos juntos não conta", () => {
    expect(pickRivals(20, [{ id: "a", shared: 4, total: 4 }])).toEqual([]);
    expect(pickRivals(20, [{ id: "a", shared: 5, total: 9 }, { id: "b", shared: 4, total: 4 }])).toHaveLength(1);
  });
});

describe("retrospetiva: performance", () => {
  const cfg: ModalityConfig = { criterionToCategory: new Map([["a", "Técnico"], ["b", "Tático"], ["c", "Físico"], ["d", "Mental"]]) };
  const configs = new Map([["MUAY_THAI", cfg]]);
  const ev = (date: string, scores: Record<string, number>) => ({ date, modality: "MUAY_THAI", scores });

  it("compara a primeira com a última e escolhe o que mais subiu", () => {
    const p = computePerformance([ev("2026-12-01", { a: 7, b: 6, c: 5 }), ev("2026-08-01", { a: 5, b: 5.5, c: 6 })], configs);
    expect(p).toMatchObject({ improved: { id: "tecnico", diff: 2 }, strongest: "tecnico", focus: "fisico", firstDate: "2026-08-01" });
  });

  it("sem subida mostra só o ponto forte, sem o antes", () => {
    const p = computePerformance([ev("2026-08-01", { a: 8, b: 8, c: 8 }), ev("2026-12-01", { a: 7, b: 6, c: 5 })], configs);
    expect(p?.improved).toBeNull();
    expect(p?.firstDate).toBeNull();
    expect(p?.axes.every((a) => a.before === null)).toBe(true);
  });

  it("duas avaliações no mesmo dia não são evolução", () => {
    expect(computePerformance([ev("2026-08-01", { a: 5, b: 5, c: 5 }), ev("2026-08-01", { a: 7, b: 7, c: 7 })], configs)?.improved).toBeNull();
  });

  it("uma avaliação parcial atualiza só os critérios que traz e não cria evolução falsa", () => {
    const two: ModalityConfig = { criterionToCategory: new Map([["a", "Técnico"], ["a2", "Técnico"], ["b", "Tático"], ["c", "Físico"]]) };
    const p = computePerformance([ev("2026-08-01", { a: 4, b: 6, c: 5 }), ev("2026-12-01", { a: 5, a2: 10 })], new Map([["MUAY_THAI", two]]));
    expect(p?.axes).toEqual([{ id: "tecnico", now: 5, before: 4 }, { id: "tatico", now: 6, before: 6 }, { id: "fisico", now: 5, before: 5 }]);
    expect(p?.improved).toEqual({ id: "tecnico", diff: 1 });
  });

  it("subidas mínimas não se anunciam", () => {
    expect(computePerformance([ev("2026-08-01", { a: 5, b: 5, c: 5 }), ev("2026-12-01", { a: 5.1, b: 5, c: 5 })], configs)?.improved).toBeNull();
  });

  it("não inventa notas: menos de 3 eixos avaliados não dá radar", () => {
    expect(computePerformance([ev("2026-08-01", { a: 5, b: 5 })], configs)).toBeNull();
    expect(computePerformance([ev("2026-08-01", { a: 5, b: 5, c: 5 })], configs)?.axes.map((x) => x.id)).toEqual(["tecnico", "tatico", "fisico"]);
  });
});

describe("retrospetiva: físico e Arena", () => {
  it("só mostra ganhos; sem comparação fica a melhor marca", () => {
    expect(computePhysical([{ id: "flexoes_1min", date: "2026-08-01", value: 22 }, { id: "flexoes_1min", date: "2026-12-01", value: 31 }])?.gains).toEqual([{ id: "flexoes_1min", from: 22, to: 31 }]);
    expect(computePhysical([{ id: "prancha", date: "2026-08-01", value: 90 }, { id: "prancha", date: "2026-12-01", value: 60 }])).toEqual({ gains: [], best: [{ id: "prancha", value: 90 }] });
    expect(computePhysical([{ id: "exercicio-da-escola", date: "2026-08-01", value: 9 }])).toBeNull();
  });

  it("sem vitórias não há cartão da Arena; rival só com 2 desafios", () => {
    expect(computeArena([{ mode: "CPU", won: false, opponentId: null }])).toBeNull();
    expect(computeArena([{ mode: "DESAFIO", won: true, opponentId: "x" }])?.rivalId).toBeNull();
    expect(computeArena([{ mode: "DESAFIO", won: true, opponentId: "x" }, { mode: "DESAFIO", won: false, opponentId: "x" }])).toEqual({ wins: 1, fights: 2, challenges: 2, rivalId: "x" });
    expect(computeArena([{ mode: "DESAFIO", won: true, opponentId: "escola" }, { mode: "DESAFIO", won: false, opponentId: "escola" }], (id) => id !== "escola")?.rivalId).toBeNull();
  });
});
