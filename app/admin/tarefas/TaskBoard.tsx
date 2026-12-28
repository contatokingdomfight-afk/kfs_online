"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, CalendarDays, Lock, MessageSquare, Plus } from "lucide-react";
import {
  TASK_AREAS,
  TASK_AREA_LABEL,
  TASK_STATUSES,
  TASK_STATUS_LABEL,
  canDeleteTask,
  compareTasks,
  taskDue,
  withValidAssignee,
  type AdminTask,
  type TaskArea,
  type TaskFields,
  type TaskPerson,
  type TaskStatus,
  type TaskViewer,
} from "@/lib/admin-tasks-rules";
import { addTaskCommentAction, createTaskAction, deleteTaskAction, updateTaskAction, type TaskActionResult } from "./actions";
import { NewTaskDialog, TaskDialog } from "./TaskDialogs";
import s from "./tarefas.module.css";

type Props = {
  initialTasks: AdminTask[];
  people: TaskPerson[];
  schools: { id: string; name: string }[];
  /** Escola do seletor do topo; null = todas. */
  selectedSchoolId: string | null;
  viewer: TaskViewer;
  userName: string;
  today: string;
  initialOpenId: string | null;
};

const TONE_CLASS = { late: s.late, today: s.today, done: s.doneText };

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function TaskBoard({ initialTasks, people, schools, selectedSchoolId, viewer, userName, today, initialOpenId }: Props) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initialTasks);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const [area, setArea] = useState<TaskArea | "">("");
  const [tab, setTab] = useState<TaskStatus>("TODO");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overLane, setOverLane] = useState<TaskStatus | null>(null);

  // Alterações a caminho do servidor: enquanto houver, os dados recebidos podem já estar desatualizados.
  const inFlight = useRef(0);
  const serverTasks = useRef(initialTasks);
  useEffect(() => {
    serverTasks.current = initialTasks;
    if (inFlight.current === 0) setTasks(initialTasks);
  }, [initialTasks]);

  // Só depois de montar: o diálogo nativo abre-se no browser.
  useEffect(() => {
    if (initialOpenId) setOpenId(initialOpenId);
  }, [initialOpenId]);

  /** Mostra logo a alteração, grava e volta a ler do servidor. Se falhar, repõe o que estava. */
  async function save(apply: (list: AdminTask[]) => AdminTask[], action: () => Promise<TaskActionResult>): Promise<boolean> {
    setError(null);
    setTasks(apply);
    inFlight.current += 1;
    let result: TaskActionResult;
    try {
      result = await action();
    } catch {
      result = { error: "Não foi possível guardar. Verifica a ligação e tenta outra vez." };
    }
    inFlight.current -= 1;
    if (result.error) {
      setError(result.error);
      if (inFlight.current === 0) setTasks(serverTasks.current);
    }
    if (inFlight.current === 0) router.refresh();
    return !result.error;
  }

  function update(id: string, patch: Partial<TaskFields>) {
    return save(
      (list) =>
        list.map((t) => {
          if (t.id !== id) return t;
          const doneAt = patch.status && patch.status !== t.status ? (patch.status === "DONE" ? new Date().toISOString() : null) : t.doneAt;
          return withValidAssignee({ ...t, ...patch, doneAt }, people);
        }),
      () => updateTaskAction(id, patch)
    );
  }

  function comment(id: string, body: string) {
    const draft = { id: `novo-${Date.now()}`, body, createdAt: new Date().toISOString(), authorName: userName };
    return save(
      (list) => list.map((t) => (t.id === id ? { ...t, comments: [...t.comments, draft] } : t)),
      () => addTaskCommentAction(id, body)
    );
  }

  async function create(fields: Omit<TaskFields, "status">): Promise<string | null> {
    try {
      const result = await createTaskAction(fields);
      if (result.error) return result.error;
    } catch {
      return "Não foi possível guardar. Verifica a ligação e tenta outra vez.";
    }
    setCreating(false);
    setTab("TODO");
    // Tira os filtros que esconderiam a tarefa acabada de criar.
    if (mine && fields.assigneeUserId !== viewer.userId) setMine(false);
    if (area && fields.area !== area) setArea("");
    router.refresh();
    return null;
  }

  function closeTask() {
    setOpenId(null);
    // Tira o ?tarefa= para não reabrir ao recarregar.
    if (initialOpenId) window.history.replaceState(null, "", "/admin/tarefas");
  }

  const visible = tasks.filter((t) => (!mine || t.assigneeUserId === viewer.userId) && (!area || t.area === area)).sort(compareTasks);
  const late = visible.filter((t) => taskDue(t, today).tone === "late").length;
  const open = tasks.find((t) => t.id === openId) ?? null;
  const schoolName = new Map(schools.map((x) => [x.id, x.name]));
  const personName = new Map(people.map((p) => [p.id, p.name]));
  const showSchool = !selectedSchoolId && schools.length > 1;

  function drop(status: TaskStatus) {
    const task = tasks.find((t) => t.id === draggingId);
    if (task && task.status !== status) void update(task.id, { status });
    setDraggingId(null);
    setOverLane(null);
  }

  return (
    <div className={s.root}>
      <div className={s.toolbar}>
        <div className={s.segment} role="group" aria-label="Tarefas a mostrar">
          <button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>Todas</button>
          <button type="button" aria-pressed={mine} onClick={() => setMine(true)}>As minhas</button>
        </div>
        <select className={`input ${s.areaFilter}`} aria-label="Área" value={area} onChange={(e) => setArea(e.target.value as TaskArea | "")}>
          <option value="">Todas as áreas</option>
          {TASK_AREAS.map((a) => (
            <option key={a} value={a}>{TASK_AREA_LABEL[a]}</option>
          ))}
        </select>
        {late > 0 ? <span className={`${s.late} ${s.lateCount}`}>{late} {late === 1 ? "atrasada" : "atrasadas"}</span> : null}
        <button type="button" className={`btn btn-primary ${s.newButton}`} onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden /> Nova tarefa
        </button>
      </div>

      {error && !open ? <p role="alert" className={s.error}>{error}</p> : null}

      <div className={s.tabs} role="group" aria-label="Coluna">
        {TASK_STATUSES.map((st) => (
          <button key={st} type="button" aria-pressed={tab === st} onClick={() => setTab(st)}>
            {TASK_STATUS_LABEL[st]} ({visible.filter((t) => t.status === st).length})
          </button>
        ))}
      </div>

      <div className={s.board}>
        {TASK_STATUSES.map((st) => {
          const lane = visible.filter((t) => t.status === st);
          return (
            <section
              key={st}
              aria-label={TASK_STATUS_LABEL[st]}
              className={`${s.lane} ${tab === st ? s.laneActive : ""} ${overLane === st ? s.laneOver : ""}`}
              onDragOver={(e) => {
                if (!draggingId) return;
                e.preventDefault();
                if (overLane !== st) setOverLane(st);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(st);
              }}
            >
              <h2 className={s.laneTitle}>
                {TASK_STATUS_LABEL[st]} <span>{lane.length}</span>
              </h2>
              {lane.length === 0 ? <p className={s.empty}>{mine || area ? "Nenhuma tarefa com estes filtros." : "Nenhuma tarefa aqui."}</p> : null}
              {lane.map((t) => {
                const due = taskDue(t, today);
                const assignee = t.assigneeUserId ? personName.get(t.assigneeUserId) ?? "Outro admin" : null;
                return (
                  <article
                    key={t.id}
                    className={`${s.card} ${draggingId === t.id ? s.cardDragging : ""}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", t.id);
                      e.dataTransfer.effectAllowed = "move";
                      setDraggingId(t.id);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setOverLane(null);
                    }}
                  >
                    <button type="button" className={s.cardOpen} onClick={() => { setError(null); setOpenId(t.id); }}>
                      <strong className={t.status === "DONE" ? s.muted : undefined}>{t.title}</strong>
                      <span className={s.meta}>
                        <span className={due.tone ? TONE_CLASS[due.tone] : undefined}>
                          {due.tone !== "done" && t.dueOn ? <CalendarDays size={13} aria-hidden /> : null}
                          {due.label}
                        </span>
                        {t.highPriority && t.status !== "DONE" ? <span><ArrowUp size={13} aria-hidden />Prioridade alta</span> : null}
                        <span>{TASK_AREA_LABEL[t.area] ?? t.area}</span>
                        {showSchool ? <span>{schoolName.get(t.schoolId)}</span> : null}
                        {t.internal ? <span><Lock size={13} aria-hidden />Interna</span> : null}
                      </span>
                      <span className={s.cardFoot}>
                        <span className={s.who}>
                          {assignee ? <><span className={s.avatar} aria-hidden>{initials(assignee)}</span>{assignee}</> : "Sem responsável"}
                        </span>
                        {t.comments.length > 0 ? (
                          <span className={s.who} aria-label={`${t.comments.length} ${t.comments.length === 1 ? "comentário" : "comentários"}`}>
                            <MessageSquare size={13} aria-hidden />{t.comments.length}
                          </span>
                        ) : null}
                      </span>
                    </button>
                    {t.status !== "DONE" ? (
                      <button type="button" className={s.cardNext} onClick={() => void update(t.id, { status: t.status === "TODO" ? "DOING" : "DONE" })}>
                        {t.status === "TODO" ? "Começar" : "Concluir"}
                      </button>
                    ) : null}
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>

      {open ? (
        <TaskDialog
          key={open.id}
          task={open}
          people={people}
          schools={schools}
          network={viewer.schoolIds === null}
          canDelete={canDeleteTask(viewer, open)}
          error={error}
          onUpdate={(patch) => update(open.id, patch)}
          onComment={(body) => comment(open.id, body)}
          onDelete={async () => {
            const id = open.id;
            closeTask();
            await save((list) => list.filter((t) => t.id !== id), () => deleteTaskAction(id));
          }}
          onClose={closeTask}
        />
      ) : null}
      {creating ? (
        <NewTaskDialog
          people={people}
          schools={schools}
          defaultSchoolId={selectedSchoolId ?? schools[0]?.id ?? ""}
          network={viewer.schoolIds === null}
          onCreate={create}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </div>
  );
}
