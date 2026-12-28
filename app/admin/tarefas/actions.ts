"use server";

import { canAccessSchool } from "@/lib/school-scope";
import { getTasksContext, loadTaskPeople, type TasksContext } from "@/lib/admin-tasks";
import {
  COMMENT_MAX,
  canDeleteTask,
  canSeeTask,
  parseTaskPatch,
  withValidAssignee,
  type TaskFields,
} from "@/lib/admin-tasks-rules";

export type TaskActionResult = { error?: string };

const NO_ACCESS = "Não autorizado.";
const GONE = "Esta tarefa já não existe ou não tens acesso a ela.";
const SAVE_FAILED = "Não foi possível guardar. Tenta outra vez.";

type StoredTask = Pick<TaskFields, "status" | "schoolId" | "internal" | "assigneeUserId"> & { createdByUserId: string | null };

async function findTask(ctx: TasksContext, id: unknown): Promise<StoredTask | null> {
  if (typeof id !== "string" || !id) return null;
  const { data } = await ctx.supabase
    .from("AdminTask")
    .select("status, schoolId, internal, assigneeUserId, createdByUserId")
    .eq("id", id)
    .maybeSingle();
  const task = data as StoredTask | null;
  return task && canSeeTask(ctx.viewer, task) ? task : null;
}

function logged(action: string, error: { message: string }): TaskActionResult {
  console.error(`[admin-tasks] ${action}:`, error.message);
  return { error: SAVE_FAILED };
}

export async function createTaskAction(input: unknown): Promise<TaskActionResult> {
  const ctx = await getTasksContext();
  if (!ctx) return { error: NO_ACCESS };
  const { patch, error: invalid } = parseTaskPatch(input);
  if (!patch) return { error: invalid };
  if (!patch.title) return { error: "Escreve um título para a tarefa." };
  if (!patch.area) return { error: "Escolhe a área." };
  if (!patch.schoolId || !canAccessSchool(ctx.scope, patch.schoolId)) return { error: "Escolhe a escola." };
  if (patch.internal && ctx.viewer.schoolIds !== null) return { error: NO_ACCESS };

  const people = patch.assigneeUserId ? await loadTaskPeople(ctx.supabase, ctx.viewer) : [];
  const task = withValidAssignee(
    { schoolId: patch.schoolId, internal: patch.internal ?? false, assigneeUserId: patch.assigneeUserId ?? null },
    people
  );
  const { error } = await ctx.supabase.from("AdminTask").insert({
    ...task,
    title: patch.title,
    description: patch.description ?? null,
    area: patch.area,
    highPriority: patch.highPriority ?? false,
    dueOn: patch.dueOn ?? null,
    createdByUserId: ctx.viewer.userId,
  });
  return error ? logged("criar", error) : {};
}

/** Altera só os campos enviados, para duas pessoas poderem mexer na mesma tarefa sem se atropelarem. */
export async function updateTaskAction(id: string, input: unknown): Promise<TaskActionResult> {
  const ctx = await getTasksContext();
  if (!ctx) return { error: NO_ACCESS };
  const current = await findTask(ctx, id);
  if (!current) return { error: GONE };
  const { patch, error: invalid } = parseTaskPatch(input);
  if (!patch) return { error: invalid };
  if (patch.internal && ctx.viewer.schoolIds !== null) return { error: NO_ACCESS };
  if (patch.schoolId && !canAccessSchool(ctx.scope, patch.schoolId)) return { error: NO_ACCESS };

  const now = new Date().toISOString();
  const update: Record<string, unknown> = { ...patch, updatedAt: now };
  if (patch.status && patch.status !== current.status) update.doneAt = patch.status === "DONE" ? now : null;
  if (patch.schoolId !== undefined || patch.internal !== undefined || patch.assigneeUserId !== undefined) {
    const next = {
      schoolId: patch.schoolId ?? current.schoolId,
      internal: patch.internal ?? current.internal,
      assigneeUserId: patch.assigneeUserId !== undefined ? patch.assigneeUserId : current.assigneeUserId,
    };
    update.assigneeUserId = withValidAssignee(next, next.assigneeUserId ? await loadTaskPeople(ctx.supabase, ctx.viewer) : []).assigneeUserId;
  }
  const { error } = await ctx.supabase.from("AdminTask").update(update).eq("id", id);
  return error ? logged("alterar", error) : {};
}

export async function addTaskCommentAction(taskId: string, text: string): Promise<TaskActionResult> {
  const ctx = await getTasksContext();
  if (!ctx) return { error: NO_ACCESS };
  if (!(await findTask(ctx, taskId))) return { error: GONE };
  const body = typeof text === "string" ? text.trim() : "";
  if (!body) return { error: "Escreve o comentário." };
  if (body.length > COMMENT_MAX) return { error: `O comentário pode ter até ${COMMENT_MAX} caracteres.` };
  const { error } = await ctx.supabase.from("AdminTaskComment").insert({ taskId, body, authorUserId: ctx.viewer.userId });
  return error ? logged("comentar", error) : {};
}

export async function deleteTaskAction(id: string): Promise<TaskActionResult> {
  const ctx = await getTasksContext();
  if (!ctx) return { error: NO_ACCESS };
  const task = await findTask(ctx, id);
  if (!task) return { error: GONE };
  if (!canDeleteTask(ctx.viewer, task)) return { error: "Só quem criou a tarefa ou o Admin Geral a pode apagar." };
  const { error } = await ctx.supabase.from("AdminTask").delete().eq("id", id);
  return error ? logged("apagar", error) : {};
}
