import { NextRequest, NextResponse } from "next/server";
import { buildBoardEmails } from "@/lib/admin-board-email";
import { loadBoardEmailData } from "@/lib/admin-board-email.server";
import { loadAdminTodo } from "@/lib/admin-todo";
import { buildTodoEmails, type TodoEmailCadence } from "@/lib/admin-todo-email";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { sendWeeklyTodoEmails } from "@/lib/notifications/email";
import { getPublicOrigin } from "@/lib/site-public-url";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * E-mails do admin para TODO_WEEKLY_EMAIL, de todas as escolas menos a Demo: um por assunto do
 * «A tratar», mais as tarefas da equipa (de hoje e da semana) e as metas (à segunda).
 * GET /api/cron/todo-weekly-email               → assuntos semanais (cron de segunda)
 * GET /api/cron/todo-weekly-email?ritmo=diario  → assuntos diários (cron de todos os dias)
 * Com `ensaio=1` só conta, não envia.
 */
export async function GET(request: NextRequest) {
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ritmo: TodoEmailCadence = request.nextUrl.searchParams.get("ritmo") === "diario" ? "diario" : "semanal";
  const supabase = createAdminClient();
  const today = calendarDateLisbon(new Date());
  const [groups, board] = await Promise.all([
    loadAdminTodo(supabase, null, { birthdayDays: 0, absoluteDates: true }),
    loadBoardEmailData(supabase, today, ritmo),
  ]);
  const origin = getPublicOrigin();
  const emails = [...buildBoardEmails(board, origin, ritmo, today), ...buildTodoEmails(groups, origin, ritmo)];
  const assuntos = emails.map((e) => ({ kind: e.kind, count: e.count }));

  if (request.nextUrl.searchParams.get("ensaio") === "1") {
    return NextResponse.json({ ok: true, ensaio: true, ritmo, assuntos, falhas: board.failed });
  }

  const result = await sendWeeklyTodoEmails(emails, `${ritmo}-${today}`);
  if (result.error) return NextResponse.json({ error: result.error, assuntos }, { status: 500 });
  // Se as tarefas ou as metas falharem, os outros e-mails saem na mesma, mas o cron fica registado como erro.
  if (board.failed.length > 0) return NextResponse.json({ error: `Leitura falhou: ${board.failed.join(", ")}`, sent: result.sent, assuntos }, { status: 500 });
  return NextResponse.json({ ok: true, ritmo, sent: result.sent, skipped: result.skipped, assuntos });
}
