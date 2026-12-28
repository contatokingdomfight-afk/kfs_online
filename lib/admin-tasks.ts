import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getCachedResolvedAdminAccess } from "@/lib/permissions/get-cached-resolved";
import { canAccessAdminPathname } from "@/lib/permissions/paths";
import { filterSchools, getSchoolScope, hasNoSchool, scopedSchoolIds, type SchoolScope } from "@/lib/school-scope";
import { todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { DONE_VISIBLE_DAYS, type AdminTask, type TaskPerson, type TaskViewer } from "@/lib/admin-tasks-rules";

export type TasksContext = { supabase: SupabaseClient; viewer: TaskViewer; userName: string; scope: SchoolScope };

/** Valida sessão, papel ADMIN, permissão e escola. Null = sem acesso ao quadro. */
export async function getTasksContext(): Promise<TasksContext | null> {
  const user = await getCurrentDbUser();
  if (!user || user.role !== "ADMIN") return null;
  const supabase = getAdminClientOrNull().client;
  if (!supabase) return null;
  const [access, scope] = await Promise.all([getCachedResolvedAdminAccess(), getSchoolScope()]);
  if (!canAccessAdminPathname(access, "/admin/tarefas") || hasNoSchool(scope)) return null;
  return {
    supabase,
    scope,
    userName: user.name?.trim() || "Admin",
    viewer: { userId: user.id, schoolIds: scope.kind === "school" ? scope.schoolIds : null },
  };
}

const TASK_COLUMNS = "id, title, description, status, highPriority, area, schoolId, internal, assigneeUserId, dueOn, doneAt, createdAt, createdByUserId";

type CommentRow = { id: string; body: string; createdAt: string; authorUserId: string | null };
type TaskRow = Omit<AdminTask, "comments"> & { AdminTaskComment: CommentRow[] | null };

/** Tarefas da escola escolhida (ou de todas): por fazer, em curso e as concluídas nos últimos 30 dias. */
export async function loadBoardTasks({ supabase, viewer, scope }: TasksContext): Promise<{ tasks: AdminTask[]; failed: boolean }> {
  const doneSince = new Date(Date.now() - DONE_VISIBLE_DAYS * 86_400_000).toISOString();
  let query = filterSchools(
    supabase.from("AdminTask").select(`${TASK_COLUMNS}, AdminTaskComment(id, body, createdAt, authorUserId)`),
    scopedSchoolIds(scope)
  ).or(`status.neq.DONE,doneAt.gte."${doneSince}"`);
  if (viewer.schoolIds !== null) query = query.eq("internal", false);
  const { data, error } = await query;
  if (error) {
    console.error("[admin-tasks] leitura do quadro falhou:", error.message);
    return { tasks: [], failed: true };
  }

  const rows = (data ?? []) as unknown as TaskRow[];
  const authorIds = [...new Set(rows.flatMap((r) => (r.AdminTaskComment ?? []).map((c) => c.authorUserId)).filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  if (authorIds.length > 0) {
    const { data: users } = await supabase.from("User").select("id, name").in("id", authorIds);
    for (const u of (users ?? []) as { id: string; name: string | null }[]) if (u.name) names.set(u.id, u.name);
  }

  const tasks = rows.map(({ AdminTaskComment, ...t }) => ({
    ...t,
    comments: (AdminTaskComment ?? [])
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt, authorName: names.get(c.authorUserId ?? "") ?? "Antigo admin" })),
  }));
  return { tasks, failed: false };
}

/** Possíveis responsáveis: Admin Geral e os diretores das escolas a que o utilizador tem acesso. */
export async function loadTaskPeople(supabase: SupabaseClient, viewer: TaskViewer): Promise<TaskPerson[]> {
  const [{ data: admins }, { data: links }] = await Promise.all([
    supabase.from("User").select("id, name, isNetworkAdmin").eq("role", "ADMIN"),
    filterSchools(supabase.from("SchoolDirector").select("userId, schoolId"), viewer.schoolIds),
  ]);
  const schoolsByUser = new Map<string, string[]>();
  for (const l of (links ?? []) as { userId: string; schoolId: string }[]) {
    schoolsByUser.set(l.userId, [...(schoolsByUser.get(l.userId) ?? []), l.schoolId]);
  }
  return ((admins ?? []) as { id: string; name: string | null; isNetworkAdmin: boolean | null }[])
    .map((u) => ({ id: u.id, name: u.name?.trim() || "Admin sem nome", network: Boolean(u.isNetworkAdmin), schoolIds: schoolsByUser.get(u.id) ?? [] }))
    .filter((p) => p.network || p.schoolIds.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, "pt"));
}

export type DueTask = Pick<AdminTask, "id" | "title" | "status" | "area" | "dueOn">;

/** Tarefas do utilizador atrasadas ou para hoje («A tratar hoje»). Em caso de erro, lista vazia: não pode partir o início. */
export async function loadMyDueTasks({ supabase, viewer, scope }: TasksContext): Promise<DueTask[]> {
  let query = filterSchools(supabase.from("AdminTask").select("id, title, status, area, dueOn"), scopedSchoolIds(scope))
    .eq("assigneeUserId", viewer.userId)
    .neq("status", "DONE")
    .lte("dueOn", todayYmdLisbon());
  if (viewer.schoolIds !== null) query = query.eq("internal", false);
  const { data, error } = await query.order("dueOn", { ascending: true });
  if (error) {
    console.error("[admin-tasks] tarefas de hoje falharam:", error.message);
    return [];
  }
  return (data ?? []) as DueTask[];
}
