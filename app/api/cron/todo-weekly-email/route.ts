import { NextRequest, NextResponse } from "next/server";
import { loadAdminTodo } from "@/lib/admin-todo";
import { buildTodoEmails, type TodoEmailCadence } from "@/lib/admin-todo-email";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { sendWeeklyTodoEmails } from "@/lib/notifications/email";
import { getPublicOrigin } from "@/lib/site-public-url";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Um e-mail por assunto do «A tratar», de todas as escolas menos a Demo, para TODO_WEEKLY_EMAIL.
 * GET /api/cron/todo-weekly-email               → assuntos semanais (cron de segunda)
 * GET /api/cron/todo-weekly-email?ritmo=diario  → assuntos diários (cron de todos os dias)
 * Com `ensaio=1` só conta, não envia.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ritmo: TodoEmailCadence = request.nextUrl.searchParams.get("ritmo") === "diario" ? "diario" : "semanal";
  const groups = await loadAdminTodo(createAdminClient(), null, { birthdayDays: 0, absoluteDates: true });
  const emails = buildTodoEmails(groups, getPublicOrigin(), ritmo);
  const assuntos = emails.map((e) => ({ kind: e.kind, count: e.count }));

  if (request.nextUrl.searchParams.get("ensaio") === "1") {
    return NextResponse.json({ ok: true, ensaio: true, ritmo, assuntos });
  }

  const result = await sendWeeklyTodoEmails(emails, `${ritmo}-${calendarDateLisbon(new Date())}`);
  if (result.error) return NextResponse.json({ error: result.error, assuntos }, { status: 500 });
  return NextResponse.json({ ok: true, ritmo, sent: result.sent, skipped: result.skipped, assuntos });
}
