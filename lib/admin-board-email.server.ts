import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { BOARD_EMAIL_DONE_DAYS, type BoardEmailData, type EmailGoal, type EmailTask } from "@/lib/admin-board-email";
import { addDaysYmd } from "@/lib/admin-todo-rules";
import type { TodoEmailCadence } from "@/lib/admin-todo-email";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";

const toLisbonYmd = (iso: string | null) => (iso ? calendarDateLisbon(new Date(iso)) : null);

/** Tarefas e metas de todas as escolas menos a Demo. Só para o cron: não verifica sessão nem escola. */
export async function loadBoardEmailData(supabase: SupabaseClient, today: string, cadence: TodoEmailCadence): Promise<BoardEmailData> {
  const failed: string[] = [];
  // Um dia de folga por causa do fuso; o corte exato é feito em buildBoardEmails.
  const since = `${addDaysYmd(today, -(BOARD_EMAIL_DONE_DAYS + 1))}T00:00:00Z`;

  const loadTasks = async (): Promise<EmailTask[]> => {
    const { data, error } = await supabase
      .from("AdminTask")
      .select("id, title, status, highPriority, area, internal, assigneeUserId, dueOn, doneAt")
      .neq("schoolId", DEMO_SCHOOL_ID)
      .or(`status.neq.DONE,doneAt.gte."${since}"`);
    if (error) {
      console.error("[board-email] tarefas:", error.message);
      failed.push("tarefas");
      return [];
    }
    const rows = (data ?? []) as (Omit<EmailTask, "assigneeName"> & { assigneeUserId: string | null })[];
    const ids = [...new Set(rows.map((r) => r.assigneeUserId).filter((x): x is string => Boolean(x)))];
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const { data: users } = await supabase.from("User").select("id, name").in("id", ids);
      for (const u of (users ?? []) as { id: string; name: string | null }[]) names.set(u.id, u.name?.trim() ?? "");
    }
    return rows.map(({ assigneeUserId, ...r }) => ({
      ...r,
      dueOn: r.dueOn ? String(r.dueOn).slice(0, 10) : null,
      doneAt: toLisbonYmd(r.doneAt),
      assigneeName: assigneeUserId ? names.get(assigneeUserId) ?? "" : null,
    }));
  };

  const loadGoals = async (): Promise<EmailGoal[]> => {
    if (cadence !== "semanal") return [];
    const { data, error } = await supabase
      .from("AdminBusinessGoal")
      .select("id, title, metricType, targetValue, currentValue, targetEndDate, schoolId, status, updatedAt")
      .in("status", ["ACTIVE", "COMPLETED"]);
    if (error) {
      console.error("[board-email] metas:", error.message);
      failed.push("metas");
      return [];
    }
    // Sem escola = meta global da rede.
    return ((data ?? []) as (EmailGoal & { schoolId: string | null })[])
      .filter((g) => g.schoolId !== DEMO_SCHOOL_ID)
      .map((g) => ({ ...g, targetEndDate: String(g.targetEndDate).slice(0, 10), updatedAt: toLisbonYmd(g.updatedAt) ?? "" }));
  };

  const [tasks, goals] = await Promise.all([loadTasks(), loadGoals()]);
  return { tasks, goals, failed };
}
