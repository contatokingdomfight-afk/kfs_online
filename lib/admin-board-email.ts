import { progressPercent, toNumber, type AdminGoalMetricType, type AdminGoalStatus } from "@/lib/admin-business-goals";
import { shortDate, TASK_AREA_LABEL, type TaskArea, type TaskStatus } from "@/lib/admin-tasks-rules";
import { BTN, esc, shortName, type TodoEmailCadence } from "@/lib/admin-todo-email";
import { addDaysYmd, daysBetween } from "@/lib/admin-todo-rules";

/** «Concluídas» mostra os últimos N dias. */
export const BOARD_EMAIL_DONE_DAYS = 7;

/** Datas em AAAA-MM-DD, já no fuso de Lisboa. Sem descrição nem comentários: não saem da plataforma. */
export type EmailTask = {
  id: string;
  title: string;
  status: TaskStatus;
  highPriority: boolean;
  area: TaskArea;
  internal: boolean;
  dueOn: string | null;
  doneAt: string | null;
  /** null = sem responsável. */
  assigneeName: string | null;
};

export type EmailGoal = {
  id: string;
  title: string;
  metricType: AdminGoalMetricType;
  targetValue: number | string;
  currentValue: number | string;
  targetEndDate: string;
  status: AdminGoalStatus;
  /** A plataforma não guarda quando a meta foi concluída: usa-se a última alteração. */
  updatedAt: string;
};

export type BoardEmailData = { tasks: EmailTask[]; goals: EmailGoal[]; failed: string[] };
export type BoardEmail = { kind: "tarefas-hoje" | "tarefas-semana" | "metas"; count: number; subject: string; html: string; text: string };

type Line = { title: string; detail: string; url: string; late?: boolean; high?: boolean; percent?: number };
/** `compact`: uma linha por item, sem botão (concluídas). */
type Section = { title: string; lines: Line[]; compact?: boolean };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function render(o: { title: string; summary: string; sections: Section[]; note?: { title: string; text: string } | null; button: string; buttonUrl: string }): { html: string; text: string } {
  const sections = o.sections.filter((s) => s.lines.length > 0);
  const lineHtml = (l: Line) => `<div style="padding:14px 0 6px;border-top:1px solid #e4e4e7;">
  <strong>${esc(l.title)}</strong>${l.high ? ` <span style="display:inline-block;padding:1px 7px;border-radius:4px;background-color:#fdeced;color:#a30d18;font-size:12px;font-weight:600;">Prioridade alta</span>` : ""}
  <p style="margin:2px 0 10px;font-size:14px;color:${l.late ? "#b00f1a" : "#3f3f46"};">${esc(l.detail)}</p>
  ${l.percent == null ? "" : `<div style="height:8px;margin:0 0 12px;border-radius:4px;background-color:#e4e4e7;"><div style="height:8px;width:${l.percent}%;border-radius:4px;background-color:${l.late ? "#c1121f" : "#0b7a3b"};"></div></div>`}<a href="${esc(l.url)}" style="${BTN}background-color:#ffffff;color:#18181b;border:1px solid #c4c4cb;">Abrir na plataforma</a>
</div>`;
  const compactHtml = (l: Line) => `<p style="margin:0;padding:8px 0;border-top:1px solid #e4e4e7;font-size:14px;color:#3f3f46;">${esc(`${l.title} · ${l.detail}`)}</p>`;

  const html = `<h1 style="margin:0;font-size:21px;line-height:1.25;">${esc(o.title)}</h1>
<p style="margin:4px 0 0;color:#52525b;">${esc(o.summary)}</p>
${sections.map((s) => `<h2 style="margin:22px 0 8px;font-size:15px;">${esc(s.title)}</h2>${s.lines.map(s.compact ? compactHtml : lineHtml).join("")}`).join("\n")}
${o.note ? `<p style="margin:20px 0 0;padding:14px;background-color:#f4f4f5;border-radius:8px;"><strong>${esc(o.note.title)}</strong><br>${esc(o.note.text)}</p>` : ""}
<p style="margin:16px 0 0;"><a href="${esc(o.buttonUrl)}" style="display:block;padding:12px 16px;border-radius:8px;background-color:#18181b;color:#ffffff;font-size:14px;font-weight:600;text-align:center;text-decoration:none;">${esc(o.button)}</a></p>`;

  const text = [
    o.title,
    o.summary,
    ...sections.flatMap((s) => [
      "",
      s.title,
      ...s.lines.map((l, i) => `${i + 1}. ${l.title}${l.high ? " (prioridade alta)" : ""}: ${l.detail}${s.compact ? "" : `\n   Abrir: ${l.url}`}`),
    ]),
    ...(o.note ? ["", `${o.note.title}. ${o.note.text}`] : []),
    "",
    `${o.button}: ${o.buttonUrl}`,
  ].join("\n");
  return { html, text };
}

const isLate = (t: EmailTask, today: string) => t.status !== "DONE" && t.dueOn !== null && t.dueOn < today;

/** Atrasadas primeiro, depois prioridade alta e, por fim, o prazo mais próximo. */
function sortTasks(tasks: EmailTask[], today: string): EmailTask[] {
  return [...tasks].sort(
    (a, b) =>
      Number(isLate(b, today)) - Number(isLate(a, today)) ||
      Number(b.highPriority) - Number(a.highPriority) ||
      (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") ||
      a.title.localeCompare(b.title, "pt")
  );
}

function taskLine(t: EmailTask, today: string, origin: string, last: string): Line {
  const who = t.assigneeName === null ? "sem responsável" : shortName(t.assigneeName);
  return {
    title: t.title,
    detail: [TASK_AREA_LABEL[t.area] ?? t.area, who, last].join(" · "),
    url: `${origin}/admin/tarefas?tarefa=${encodeURIComponent(t.id)}`,
    late: isLate(t, today),
    high: t.highPriority && t.status !== "DONE",
  };
}

const dueText = (t: EmailTask, today: string) =>
  !t.dueOn ? "sem prazo" : t.dueOn < today ? `era para ${shortDate(t.dueOn, today)}` : `até ${shortDate(t.dueOn, today)}`;

/** Tarefas internas (só o Admin Geral as vê): no e-mail vai só o número. */
function internalNote(n: number): { title: string; text: string } | null {
  return n === 0 ? null : { title: plural(n, "tarefa interna", "tarefas internas"), text: "Por privacidade, os títulos só aparecem na plataforma." };
}

function todayTasksEmail(all: EmailTask[], origin: string, today: string): BoardEmail | null {
  const due = all.filter((t) => t.status !== "DONE" && t.dueOn !== null && t.dueOn <= today);
  if (due.length === 0) return null;
  const visible = sortTasks(due.filter((t) => !t.internal), today);
  const internal = due.length - visible.length;
  const late = visible.filter((t) => isLate(t, today));
  const now = visible.filter((t) => !isLate(t, today));
  const parts = [
    late.length ? plural(late.length, "atrasada", "atrasadas") : "",
    now.length ? `${now.length} para hoje` : "",
    internal ? plural(internal, "interna", "internas") : "",
  ].filter(Boolean);
  const state = (t: EmailTask) => (t.status === "DOING" ? "em curso" : "por fazer");
  return {
    kind: "tarefas-hoje",
    count: due.length,
    subject: `Tarefas de hoje (${parts.join(", ")})`,
    ...render({
      title: "Tarefas de hoje",
      summary: parts.join(" · "),
      sections: [
        { title: "Atrasadas", lines: late.map((t) => taskLine(t, today, origin, `${state(t)} · ${dueText(t, today)}`)) },
        { title: "Para hoje", lines: now.map((t) => taskLine(t, today, origin, state(t))) },
      ],
      note: internalNote(internal),
      button: "Abrir o quadro de tarefas",
      buttonUrl: `${origin}/admin/tarefas`,
    }),
  };
}

function weekTasksEmail(all: EmailTask[], origin: string, today: string): BoardEmail | null {
  const since = addDaysYmd(today, -BOARD_EMAIL_DONE_DAYS);
  const recent = all.filter((t) => t.status !== "DONE" || (t.doneAt !== null && t.doneAt >= since));
  if (recent.length === 0) return null;
  const visible = recent.filter((t) => !t.internal);
  const todo = sortTasks(visible.filter((t) => t.status === "TODO"), today);
  const doing = sortTasks(visible.filter((t) => t.status === "DOING"), today);
  const done = visible.filter((t) => t.status === "DONE").sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
  const counts = [`${todo.length} por fazer`, `${doing.length} em curso`, plural(done.length, "concluída", "concluídas")];
  return {
    kind: "tarefas-semana",
    count: recent.length,
    subject: `Tarefas da semana (${counts.join(", ")})`,
    ...render({
      title: "Tarefas da semana",
      summary: `${counts.join(" · ")} nos últimos ${BOARD_EMAIL_DONE_DAYS} dias`,
      sections: [
        { title: `Por fazer (${todo.length})`, lines: todo.map((t) => taskLine(t, today, origin, dueText(t, today))) },
        { title: `Em curso (${doing.length})`, lines: doing.map((t) => taskLine(t, today, origin, dueText(t, today))) },
        { title: `Concluídas (${done.length})`, lines: done.map((t) => taskLine(t, today, origin, shortDate(t.doneAt as string, today))), compact: true },
      ],
      note: internalNote(recent.length - visible.length),
      button: "Abrir o quadro de tarefas",
      buttonUrl: `${origin}/admin/tarefas`,
    }),
  };
}

function goalValue(g: EmailGoal, value: number): string {
  const n = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2 }).format(value);
  return g.metricType === "MONETARY" ? `${n} €` : n;
}

function goalsEmail(all: EmailGoal[], origin: string, today: string): BoardEmail | null {
  const since = addDaysYmd(today, -BOARD_EMAIL_DONE_DAYS);
  const byEnd = (a: EmailGoal, b: EmailGoal) => a.targetEndDate.localeCompare(b.targetEndDate);
  const active = all.filter((g) => g.status === "ACTIVE").sort(byEnd);
  const late = active.filter((g) => g.targetEndDate < today);
  const running = active.filter((g) => g.targetEndDate >= today);
  const done = all.filter((g) => g.status === "COMPLETED" && g.updatedAt >= since).sort(byEnd);
  const count = active.length + done.length;
  if (count === 0) return null;

  const line = (g: EmailGoal): Line => {
    const current = toNumber(g.currentValue);
    const target = toNumber(g.targetValue);
    const percent = progressPercent(current, target);
    const left = daysBetween(today, g.targetEndDate);
    const progress = `${goalValue(g, current)} de ${goalValue(g, target)}`;
    const when = left < 0 ? `terminou a ${shortDate(g.targetEndDate, today)}` : left === 0 ? "termina hoje" : left === 1 ? "falta 1 dia" : `faltam ${left} dias`;
    return {
      title: g.title,
      detail: g.status === "COMPLETED" ? progress : `${progress} · ${percent}% · ${when}`,
      url: `${origin}/admin/metas/${encodeURIComponent(g.id)}`,
      late: left < 0 && g.status === "ACTIVE",
      percent: Math.max(0, percent),
    };
  };
  const counts = [
    running.length ? plural(running.length, "ativa", "ativas") : "",
    late.length ? `${late.length} em atraso` : "",
    done.length ? plural(done.length, "concluída", "concluídas") : "",
  ].filter(Boolean);
  return {
    kind: "metas",
    count,
    subject: `Metas (${counts.join(", ")})`,
    ...render({
      title: "Metas",
      summary: counts.join(" · "),
      sections: [
        { title: "Em atraso", lines: late.map(line) },
        { title: "Ativas", lines: running.map(line) },
        { title: `Concluídas nos últimos ${BOARD_EMAIL_DONE_DAYS} dias`, lines: done.map(line), compact: true },
      ],
      button: "Ver todas as metas",
      buttonUrl: `${origin}/admin/metas`,
    }),
  };
}

/** Diário: tarefas atrasadas e de hoje. Semanal: resumo das tarefas e das metas. Sem nada para mostrar, não há e-mail. */
export function buildBoardEmails(data: BoardEmailData, origin: string, cadence: TodoEmailCadence, today: string): BoardEmail[] {
  const emails = cadence === "diario" ? [todayTasksEmail(data.tasks, origin, today)] : [weekTasksEmail(data.tasks, origin, today), goalsEmail(data.goals, origin, today)];
  return emails.filter((e): e is BoardEmail => e !== null);
}
