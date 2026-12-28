/**
 * Regras puras do quadro de tarefas do admin (/admin/tarefas): quem vê, quem pode ser responsável,
 * validação do que chega do browser. A leitura e a escrita estão em `lib/admin-tasks.ts` e nas ações.
 */

export const TASK_STATUSES = ["TODO", "DOING", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = { TODO: "Por fazer", DOING: "Em curso", DONE: "Feito" };

export const TASK_AREAS = ["aulas", "dinheiro", "marketing", "espaco", "alunos"] as const;
export type TaskArea = (typeof TASK_AREAS)[number];
export const TASK_AREA_LABEL: Record<TaskArea, string> = {
  aulas: "Aulas",
  dinheiro: "Dinheiro",
  marketing: "Marketing",
  espaco: "Espaço",
  alunos: "Alunos",
};

/** A coluna «Feito» só mostra os últimos N dias; as mais antigas ficam guardadas. */
export const DONE_VISIBLE_DAYS = 30;
export const TITLE_MAX = 140;
export const DESCRIPTION_MAX = 2000;
export const COMMENT_MAX = 1000;

export type TaskFields = {
  title: string;
  description: string | null;
  status: TaskStatus;
  highPriority: boolean;
  area: TaskArea;
  schoolId: string;
  internal: boolean;
  assigneeUserId: string | null;
  dueOn: string | null;
};

export type TaskComment = { id: string; body: string; createdAt: string; authorName: string };

export type AdminTask = TaskFields & {
  id: string;
  doneAt: string | null;
  createdAt: string;
  createdByUserId: string | null;
  comments: TaskComment[];
};

/** Quem pode ser responsável: Admin Geral, ou diretor das escolas em `schoolIds`. */
export type TaskPerson = { id: string; name: string; network: boolean; schoolIds: string[] };

/** Acesso do utilizador: `schoolIds` null = Admin Geral. */
export type TaskViewer = { userId: string; schoolIds: string[] | null };

export function canSeeTask(viewer: TaskViewer, task: { schoolId: string; internal: boolean }): boolean {
  if (viewer.schoolIds === null) return true;
  return !task.internal && viewer.schoolIds.includes(task.schoolId);
}

/** Apagar: o Admin Geral ou quem criou a tarefa. */
export function canDeleteTask(viewer: TaskViewer, task: { schoolId: string; internal: boolean; createdByUserId: string | null }): boolean {
  return canSeeTask(viewer, task) && (viewer.schoolIds === null || task.createdByUserId === viewer.userId);
}

/** O responsável tem de conseguir ver a tarefa. */
export function canBeAssignee(person: TaskPerson, task: { schoolId: string; internal: boolean }): boolean {
  return person.network || (!task.internal && person.schoolIds.includes(task.schoolId));
}

/** Tira o responsável quando a tarefa muda para uma escola (ou para interna) a que ele não tem acesso. */
export function withValidAssignee<T extends { schoolId: string; internal: boolean; assigneeUserId: string | null }>(task: T, people: TaskPerson[]): T {
  if (!task.assigneeUserId) return task;
  const person = people.find((p) => p.id === task.assigneeUserId);
  return person && canBeAssignee(person, task) ? task : { ...task, assigneeUserId: null };
}

/** Data YYYY-MM-DD que existe mesmo (31 de fevereiro não passa). O ano mínimo apanha datas a meio de escrever. */
export function isValidDueOn(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "2020-01-01") return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Valida campos vindos do browser. Só devolve os que foram enviados; ignora chaves desconhecidas. */
export function parseTaskPatch(input: unknown): { patch: Partial<TaskFields>; error?: undefined } | { error: string; patch?: undefined } {
  if (!input || typeof input !== "object") return { error: "Pedido inválido." };
  const raw = input as Record<string, unknown>;
  const patch: Partial<TaskFields> = {};

  if (raw.title !== undefined) {
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    if (!title) return { error: "Escreve um título para a tarefa." };
    if (title.length > TITLE_MAX) return { error: `O título pode ter até ${TITLE_MAX} caracteres.` };
    patch.title = title;
  }
  if (raw.description !== undefined) {
    const description = typeof raw.description === "string" ? raw.description.trim() : "";
    if (description.length > DESCRIPTION_MAX) return { error: `A descrição pode ter até ${DESCRIPTION_MAX} caracteres.` };
    patch.description = description || null;
  }
  if (raw.status !== undefined) {
    if (!TASK_STATUSES.includes(raw.status as TaskStatus)) return { error: "Estado inválido." };
    patch.status = raw.status as TaskStatus;
  }
  if (raw.area !== undefined) {
    if (!TASK_AREAS.includes(raw.area as TaskArea)) return { error: "Área inválida." };
    patch.area = raw.area as TaskArea;
  }
  if (raw.schoolId !== undefined) {
    if (typeof raw.schoolId !== "string" || !raw.schoolId) return { error: "Escolhe a escola." };
    patch.schoolId = raw.schoolId;
  }
  if (raw.dueOn !== undefined) {
    if (raw.dueOn === null || raw.dueOn === "") patch.dueOn = null;
    else if (typeof raw.dueOn === "string" && isValidDueOn(raw.dueOn)) patch.dueOn = raw.dueOn;
    else return { error: "Prazo inválido." };
  }
  if (raw.assigneeUserId !== undefined) patch.assigneeUserId = typeof raw.assigneeUserId === "string" && raw.assigneeUserId ? raw.assigneeUserId : null;
  if (raw.highPriority !== undefined) patch.highPriority = raw.highPriority === true;
  if (raw.internal !== undefined) patch.internal = raw.internal === true;
  return { patch };
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** «5 jan» (com o ano, se não for o atual). */
export function shortDate(ymd: string, today: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${ymd.slice(0, 4) === today.slice(0, 4) ? "" : ` ${y}`}`;
}

export type TaskDue = { tone: "late" | "today" | "done" | null; label: string };

export function taskDue(task: { status: TaskStatus; dueOn: string | null }, today: string): TaskDue {
  if (task.status === "DONE") return { tone: "done", label: "Concluída" };
  if (!task.dueOn) return { tone: null, label: "Sem prazo" };
  if (task.dueOn < today) return { tone: "late", label: `Atrasada, ${shortDate(task.dueOn, today)}` };
  if (task.dueOn === today) return { tone: "today", label: "Hoje" };
  return { tone: null, label: shortDate(task.dueOn, today) };
}

/** Ordem na coluna: prazo mais próximo primeiro, depois prioridade alta; em «Feito», a última concluída primeiro. */
export function compareTasks(a: AdminTask, b: AdminTask): number {
  if (a.status === "DONE" && b.status === "DONE") return (b.doneAt ?? "").localeCompare(a.doneAt ?? "");
  const byDue = (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999");
  if (byDue !== 0) return byDue;
  if (a.highPriority !== b.highPriority) return a.highPriority ? -1 : 1;
  return a.createdAt.localeCompare(b.createdAt);
}
