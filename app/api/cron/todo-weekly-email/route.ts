import { NextRequest, NextResponse } from "next/server";
import { loadAdminTodo } from "@/lib/admin-todo";
import { buildTodoEmails, TODO_EMAIL_DAYS } from "@/lib/admin-todo-email";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { sendWeeklyTodoEmails } from "@/lib/notifications/email";
import { getPublicOrigin } from "@/lib/site-public-url";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cron semanal (segunda): um e-mail por assunto do «A tratar», de todas as escolas menos a Demo,
 * para TODO_WEEKLY_EMAIL. Com `?ensaio=1` só conta, não envia.
 * GET /api/cron/todo-weekly-email
 */
export async function GET(request: NextRequest) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const groups = await loadAdminTodo(createAdminClient(), null, { upcomingDays: TODO_EMAIL_DAYS, absoluteDates: true });
  const emails = buildTodoEmails(groups, getPublicOrigin());
  const assuntos = emails.map((e) => ({ kind: e.kind, count: e.count }));

  if (request.nextUrl.searchParams.get("ensaio") === "1") {
    return NextResponse.json({ ok: true, ensaio: true, assuntos });
  }

  const result = await sendWeeklyTodoEmails(emails, calendarDateLisbon(new Date()));
  if (result.error) return NextResponse.json({ error: result.error, assuntos }, { status: 500 });
  return NextResponse.json({ ok: true, sent: result.sent, skipped: result.skipped, assuntos });
}
