import { describe, expect, it } from "vitest";
import {
  canBeAssignee,
  canDeleteTask,
  canSeeTask,
  compareTasks,
  isValidDueOn,
  parseTaskPatch,
  taskDue,
  withValidAssignee,
  type AdminTask,
  type TaskPerson,
} from "./admin-tasks-rules";

const network = { userId: "geral", schoolIds: null };
const director = { userId: "dir", schoolIds: ["sintra"] };
const people: TaskPerson[] = [
  { id: "geral", name: "Geral", network: true, schoolIds: [] },
  { id: "dir", name: "Diretor", network: false, schoolIds: ["sintra"] },
];

const task = (over: Partial<AdminTask> = {}): AdminTask => ({
  id: "t1",
  title: "Tarefa",
  description: null,
  status: "TODO",
  highPriority: false,
  area: "aulas",
  schoolId: "sintra",
  internal: false,
  assigneeUserId: null,
  dueOn: null,
  doneAt: null,
  createdAt: "2026-12-01T10:00:00Z",
  createdByUserId: null,
  comments: [],
  ...over,
});

describe("acesso às tarefas", () => {
  it("o diretor só vê as da sua escola e nunca as internas", () => {
    expect(canSeeTask(director, task())).toBe(true);
    expect(canSeeTask(director, task({ schoolId: "norte" }))).toBe(false);
    expect(canSeeTask(director, task({ internal: true }))).toBe(false);
    expect(canSeeTask(network, task({ schoolId: "norte", internal: true }))).toBe(true);
  });

  it("apaga o Admin Geral ou quem criou", () => {
    expect(canDeleteTask(network, task())).toBe(true);
    expect(canDeleteTask(director, task())).toBe(false);
    expect(canDeleteTask(director, task({ createdByUserId: "dir" }))).toBe(true);
    expect(canDeleteTask(director, task({ createdByUserId: "dir", internal: true }))).toBe(false);
  });

  it("o responsável tem de conseguir ver a tarefa", () => {
    expect(canBeAssignee(people[1], task())).toBe(true);
    expect(canBeAssignee(people[1], task({ internal: true }))).toBe(false);
    expect(withValidAssignee(task({ assigneeUserId: "dir" }), people).assigneeUserId).toBe("dir");
    expect(withValidAssignee(task({ assigneeUserId: "dir", schoolId: "norte" }), people).assigneeUserId).toBeNull();
    expect(withValidAssignee(task({ assigneeUserId: "desconhecido" }), people).assigneeUserId).toBeNull();
  });
});

describe("parseTaskPatch", () => {
  it("limpa textos e ignora chaves desconhecidas", () => {
    expect(parseTaskPatch({ title: "  Sacos novos ", description: "  ", createdByUserId: "x" })).toEqual({
      patch: { title: "Sacos novos", description: null },
    });
  });

  it("recusa título vazio, estado, área e prazo inválidos", () => {
    expect(parseTaskPatch({ title: " " }).error).toBeTruthy();
    expect(parseTaskPatch({ status: "OUTRO" }).error).toBeTruthy();
    expect(parseTaskPatch({ area: "outra" }).error).toBeTruthy();
    expect(parseTaskPatch({ dueOn: "2026-02-31" }).error).toBeTruthy();
    expect(parseTaskPatch(null).error).toBeTruthy();
  });

  it("prazo e responsável vazios passam a null", () => {
    expect(parseTaskPatch({ dueOn: "", assigneeUserId: "" })).toEqual({ patch: { dueOn: null, assigneeUserId: null } });
  });
});

describe("prazos e ordem", () => {
  it("valida datas reais", () => {
    expect(isValidDueOn("2028-02-29")).toBe(true);
    expect(isValidDueOn("2027-02-29")).toBe(false);
    expect(isValidDueOn("0002-01-05")).toBe(false);
  });

  it("etiqueta do prazo", () => {
    const today = "2026-12-28";
    expect(taskDue(task({ dueOn: "2026-12-26" }), today)).toEqual({ tone: "late", label: "Atrasada, 26 dez" });
    expect(taskDue(task({ dueOn: today }), today)).toEqual({ tone: "today", label: "Hoje" });
    expect(taskDue(task({ dueOn: "2027-01-05" }), today)).toEqual({ tone: null, label: "5 jan 2027" });
    expect(taskDue(task({ dueOn: "2026-12-26", status: "DONE" }), today).tone).toBe("done");
  });

  it("prazo mais próximo primeiro, sem prazo no fim; prioridade desempata", () => {
    const list = [
      task({ id: "sem" }),
      task({ id: "normal", dueOn: "2026-12-30" }),
      task({ id: "alta", dueOn: "2026-12-30", highPriority: true }),
      task({ id: "antes", dueOn: "2026-12-29" }),
    ];
    expect(list.sort(compareTasks).map((t) => t.id)).toEqual(["antes", "alta", "normal", "sem"]);
  });
});
