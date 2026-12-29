import { describe, expect, it } from "vitest";
import { buildBoardEmails, type EmailGoal, type EmailTask } from "@/lib/admin-board-email";

const ORIGIN = "https://exemplo.test";
const TODAY = "2027-01-04";

function task(over: Partial<EmailTask>): EmailTask {
  return { id: "t1", title: "Tarefa", status: "TODO", highPriority: false, area: "aulas", internal: false, dueOn: null, doneAt: null, assigneeName: null, ...over };
}
function goal(over: Partial<EmailGoal>): EmailGoal {
  return { id: "g1", title: "Meta", metricType: "QUANTITY", targetValue: "60", currentValue: "42", targetEndDate: "2027-02-06", status: "ACTIVE", updatedAt: TODAY, ...over };
}
const daily = (tasks: EmailTask[]) => buildBoardEmails({ tasks, goals: [goal({})], failed: [] }, ORIGIN, "diario", TODAY);
const weekly = (tasks: EmailTask[], goals: EmailGoal[] = []) => buildBoardEmails({ tasks, goals, failed: [] }, ORIGIN, "semanal", TODAY);

describe("tarefas de hoje", () => {
  it("só atrasadas e de hoje; metas não saem no diário", () => {
    const [e, ...rest] = daily([
      task({ title: "Velha", dueOn: "2027-01-02" }),
      task({ title: "Agora", dueOn: TODAY, status: "DOING" }),
      task({ title: "Futura", dueOn: "2027-01-05" }),
      task({ title: "Sem prazo" }),
      task({ title: "Feita", dueOn: "2027-01-02", status: "DONE", doneAt: TODAY }),
    ]);
    expect(rest).toEqual([]);
    expect(e.subject).toBe("Tarefas de hoje (1 atrasada, 1 para hoje)");
    expect(e.text).toContain("Velha");
    expect(e.text).toContain("Agora");
    for (const t of ["Futura", "Sem prazo", "Feita"]) expect(e.text).not.toContain(t);
  });

  it("sem nada para hoje, não há e-mail", () => {
    expect(daily([task({ dueOn: "2027-01-05" })])).toEqual([]);
  });
});

describe("tarefas da semana", () => {
  it("separa por estado e só mostra as concluídas dos últimos 7 dias", () => {
    const [e] = weekly([
      task({ title: "Por fazer A" }),
      task({ title: "Em curso B", status: "DOING", assigneeName: "Marta Costa" }),
      task({ title: "Recente C", status: "DONE", doneAt: "2026-12-28" }),
      task({ title: "Antiga D", status: "DONE", doneAt: "2026-12-27" }),
    ]);
    expect(e.subject).toBe("Tarefas da semana (1 por fazer, 1 em curso, 1 concluída)");
    expect(e.text).toContain("Marta C.");
    expect(e.text).not.toContain("Costa");
    expect(e.text).not.toContain("Antiga D");
  });

  it("atrasadas primeiro, depois prioridade alta", () => {
    const [e] = weekly([
      task({ title: "Normal", dueOn: "2027-01-05" }),
      task({ title: "Urgente", dueOn: "2027-01-20", highPriority: true }),
      task({ title: "Atrasada", dueOn: "2027-01-01" }),
    ]);
    const order = ["Atrasada", "Urgente", "Normal"].map((t) => e.text.indexOf(`${t}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("tarefas internas: só o número, nos dois ritmos", () => {
    const secret = task({ id: "x9", title: "Assunto reservado", internal: true, dueOn: TODAY });
    for (const [e] of [daily([secret]), weekly([secret])]) {
      expect(e.text).toContain("1 tarefa interna");
      for (const body of [e.subject, e.html, e.text]) {
        expect(body).not.toContain("Assunto reservado");
        expect(body).not.toContain("x9");
      }
    }
  });
});

describe("metas", () => {
  it("valor, percentagem e dias que faltam", () => {
    const [e] = weekly([], [goal({})]);
    expect(e.subject).toBe("Metas (1 ativa)");
    expect(e.text).toContain("42 de 60 · 70% · faltam 33 dias");
  });

  it("em atraso e concluídas recentes", () => {
    const [e] = weekly([], [goal({ targetEndDate: "2026-12-31" }), goal({ status: "COMPLETED", currentValue: 60 }), goal({ title: "Antiga", status: "COMPLETED", updatedAt: "2026-12-01" })]);
    expect(e.subject).toBe("Metas (1 em atraso, 1 concluída)");
    expect(e.text).not.toContain("Antiga");
  });

  it("escapa HTML nos títulos", () => {
    const [e] = weekly([], [goal({ title: "<b>x</b>" })]);
    expect(e.html).not.toContain("<b>x</b>");
  });
});
