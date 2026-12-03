"use server";

import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSchoolScope, resolveSchoolParam, scopedSchoolIds } from "@/lib/school-scope";
import { filterSchools } from "@/lib/school-scope-rules";
import { loadAdminTodo } from "@/lib/admin-todo";
import { fetchExpandedLessonsInRange, getAdminDashboardStats } from "@/lib/admin-dashboard-stats";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { getCachedModalityRefs } from "@/lib/cached-reference-data";
import { loadModalityReadiness } from "@/lib/graduation/load-modality-readiness";
import { revolutMerchantEnv } from "@/lib/revolut/merchant";
import type { ChatAnswer, ChatAnswerLine, ChatInsightKind } from "./insight-types";

/**
 * Nível 2 do assistente: respostas com números (só leitura), sempre dentro do âmbito de escola do admin.
 * Os números vêm das mesmas funções do «A tratar» e do painel, para baterem certo com essas páginas.
 */

const euro = (n: number) => `${Math.round(n).toLocaleString("pt-PT")} €`;
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

async function context() {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return null;
  const scope = await getSchoolScope();
  return {
    supabase: createAdminClient(),
    scope,
    /** Uma escola (selecionada / do diretor) ou null = Admin Geral em «Todas». */
    schoolId: resolveSchoolParam(scope, null),
    /** Para `.in("schoolId", …)`: null = sem filtro. */
    schoolIds: scopedSchoolIds(scope),
    schoolLabel:
      scope.kind === "none" ? null : scope.selectedSchoolId ? scope.schools.find((s) => s.id === scope.selectedSchoolId)?.name ?? null : "Todas as escolas",
  };
}

export async function getChatInsight(kind: ChatInsightKind): Promise<ChatAnswer | { error: string }> {
  const ctx = await context();
  if (!ctx) return { error: "Não autorizado." };
  if (ctx.scope.kind === "none") return { error: "Não tens nenhuma escola atribuída." };
  try {
    switch (kind) {
      case "today":
        return await today(ctx);
      case "late":
        return await late(ctx);
      case "revenue":
        return await revenue(ctx);
      case "aptos":
        return await aptos(ctx);
      case "exams":
        return await exams(ctx);
      case "autopay":
        return await autopay(ctx);
    }
  } catch (e) {
    console.error("[admin-chat] insight", kind, e);
    return { error: "Não consegui calcular agora. Tenta outra vez daqui a pouco." };
  }
}

type Ctx = NonNullable<Awaited<ReturnType<typeof context>>>;

const todoHref = (ctx: Ctx, tipo: string) => `/admin/a-tratar?tipo=${tipo}${ctx.schoolId ? `&school=${encodeURIComponent(ctx.schoolId)}` : ""}`;

async function today(ctx: Ctx): Promise<ChatAnswer> {
  const day = calendarDateLisbon(new Date());
  const [groups, lessons] = await Promise.all([
    loadAdminTodo(ctx.supabase, ctx.schoolId),
    fetchExpandedLessonsInRange(ctx.supabase, day, day, ctx.schoolId),
  ]);
  const pending = groups.filter((g) => g.items.length > 0);
  const shown = pending.slice(0, 5);
  const lines: ChatAnswerLine[] = shown.map((g) => ({
    label: g.title,
    value: g.kind === "pagamentos" ? `${g.items.length} · ${euro(sumEuros(g.items.map((i) => i.cells[1]?.text)))}` : String(g.items.length),
    tone: g.tone,
    href: todoHref(ctx, g.kind),
  }));

  let trials = 0;
  const lessonIds = [...new Set(lessons.map((l) => l.id))];
  if (lessonIds.length > 0) {
    const { count } = await ctx.supabase.from("TrialClass").select("id", { count: "exact", head: true }).in("lessonId", lessonIds).eq("lessonDate", day);
    trials = count ?? 0;
  }
  if (lessons.length > 0) {
    lines.push({
      label: "Aulas hoje",
      value: `${lessons.length}${trials ? ` · ${trials} exp.` : ""}`,
      tone: "green",
      href: "/admin",
    });
  }

  const weekday = new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "short", timeZone: "Europe/Lisbon" });
  return {
    title: `Hoje · ${weekday}`,
    big: pending.length === 0 ? { value: "Tudo em dia ✅" } : undefined,
    lines,
    foot: pending.length > shown.length ? `Mais ${pending.length - shown.length} tipos em «A tratar»` : ctx.schoolLabel ?? undefined,
    actions: pending.length > 0 ? [{ label: "Abrir «A tratar»", href: "/admin/a-tratar" }] : [],
  };
}

/** «110 €» → 110 (as células do «A tratar» já vêm formatadas). */
function sumEuros(texts: (string | undefined)[]): number {
  return texts.reduce((t, s) => t + (Number(String(s ?? "").replace(/[^\d,.-]/g, "").replace(",", ".")) || 0), 0);
}

async function late(ctx: Ctx): Promise<ChatAnswer> {
  const groups = await loadAdminTodo(ctx.supabase, ctx.schoolId);
  const items = groups.find((g) => g.kind === "pagamentos")?.items ?? [];
  if (items.length === 0) {
    return { title: "Em atraso", big: { value: "Ninguém em atraso ✅" }, lines: [], foot: ctx.schoolLabel ?? undefined, actions: [] };
  }
  const total = sumEuros(items.map((i) => i.cells[1]?.text));
  const top = items.slice(0, 5);
  return {
    title: "Em atraso",
    big: { value: `${items.length} ${items.length === 1 ? "aluno" : "alunos"}`, sub: euro(total) },
    lines: top.map((i) => ({
      label: i.name,
      value: i.cells[1]?.text ?? "",
      note: i.cells[2]?.text ?? undefined,
      tone: "red" as const,
      studentId: i.studentId ?? undefined,
    })),
    foot: items.length > top.length ? `+${items.length - top.length} ${items.length - top.length === 1 ? "aluno" : "alunos"}` : ctx.schoolLabel ?? undefined,
    actions: [
      { label: "Ver todos", href: todoHref(ctx, "pagamentos") },
      { label: "Mensalidades do mês", href: "/admin/financeiro/mensalidades" },
    ],
  };
}

async function revenue(ctx: Ctx): Promise<ChatAnswer> {
  const stats = await getAdminDashboardStats(ctx.supabase, ctx.schoolId);
  const received = stats.receivedThisMonth;
  const projected = stats.projectedMonthlyRevenue;
  const missing = Math.max(0, projected - received);
  const month = MONTHS[Number(calendarDateLisbon(new Date()).slice(5, 7)) - 1] ?? "";
  return {
    title: `Mensalidades de ${month}`,
    big: { value: euro(received), sub: projected > 0 ? `de ${euro(projected)} previstos` : undefined },
    progress: projected > 0 ? Math.min(1, received / projected) : undefined,
    lines: [
      { label: "Falta receber", value: euro(missing), tone: missing > 0 ? "amber" : "green" },
      { label: "Alunos ativos com plano", value: String(stats.activeStudents) },
      { label: "Taxa de atraso", value: `${Math.round(stats.delinquencyRate.percent)}%`, tone: stats.delinquencyRate.percent > 0 ? "red" : "green" },
    ],
    foot: `${ctx.schoolLabel ? `${ctx.schoolLabel} · ` : ""}previsto pelo preço dos planos`,
    actions: [
      { label: "Relatório completo", href: "/admin/financeiro/relatorio" },
      { label: "Mensalidades do mês", href: "/admin/financeiro/mensalidades" },
    ],
  };
}

async function aptos(ctx: Ctx): Promise<ChatAnswer> {
  const [{ data: templates }, modalities] = await Promise.all([
    ctx.supabase.from("GraduationTemplate").select("modalityCode"),
    getCachedModalityRefs(ctx.supabase),
  ]);
  const codes = [...new Set((templates ?? []).map((t) => t.modalityCode as string))];
  const nameOf = (code: string) => modalities.find((m) => m.code === code)?.name ?? code;

  const perModality = await Promise.all(
    codes.map(async (code) => {
      const readiness = await loadModalityReadiness(ctx.supabase, code, undefined, ctx.schoolIds);
      let ready = 0;
      let withoutExam = 0;
      for (const s of readiness?.students ?? []) {
        const p = s.progress;
        if (!p.next) continue;
        const manual = p.manualReadiness?.status;
        const isReady = manual === "READY" || (manual !== "NOT_READY" && p.isReadyForExam);
        if (!isReady) continue;
        ready++;
        if (!s.activeConvocation) withoutExam++;
      }
      return { code, name: nameOf(code), ready, withoutExam };
    })
  );
  const withReady = perModality.filter((m) => m.ready > 0).sort((a, b) => b.ready - a.ready);
  const total = withReady.reduce((t, m) => t + m.ready, 0);
  const totalWithout = withReady.reduce((t, m) => t + m.withoutExam, 0);

  const next = await nextExams(ctx, 1);
  const lines: ChatAnswerLine[] = withReady.map((m) => ({
    label: m.name,
    value: String(m.ready),
    note: m.withoutExam ? `${m.withoutExam} sem exame` : undefined,
    tone: "green" as const,
    href: `/coach/graduacao?tab=aptos&m=${encodeURIComponent(m.code)}`,
  }));
  if (next[0]) lines.push({ label: "Próximo exame", value: next[0].when, note: next[0].title, href: `/coach/graduacao/${next[0].id}` });

  return {
    title: "Alunos aptos",
    big: { value: total === 0 ? "Ninguém apto agora" : `${total} ${total === 1 ? "aluno" : "alunos"}`, sub: totalWithout ? `${totalWithout} sem exame marcado` : undefined },
    lines,
    foot: ctx.schoolLabel ?? undefined,
    actions: [
      { label: "Ver aptos", href: "/coach/graduacao?tab=aptos" },
      { label: "Criar exame", href: "/coach/graduacao/novo" },
    ],
  };
}

async function nextExams(ctx: Ctx, limit: number, untilDays?: number) {
  const now = new Date();
  const until = new Date(now.getTime() + (untilDays ?? 365) * 86_400_000).toISOString();
  const { data } = await filterSchools(
    ctx.supabase.from("GraduationExamEvent").select("id, title, scheduledAt"),
    ctx.schoolIds
  )
    .eq("status", "SCHEDULED")
    .gte("scheduledAt", new Date(now.getTime() - 12 * 3600_000).toISOString())
    .lte("scheduledAt", until)
    .order("scheduledAt", { ascending: true })
    .limit(limit);
  return ((data ?? []) as { id: string; title: string; scheduledAt: string }[]).map((e) => ({
    id: e.id,
    title: e.title,
    when: new Date(e.scheduledAt).toLocaleString("pt-PT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" }),
  }));
}

async function exams(ctx: Ctx): Promise<ChatAnswer> {
  const events = await nextExams(ctx, 10, 7);
  const counts = new Map<string, number>();
  if (events.length > 0) {
    const { data } = await ctx.supabase.from("GraduationExamCandidate").select("eventId").in("eventId", events.map((e) => e.id));
    for (const c of (data ?? []) as { eventId: string }[]) counts.set(c.eventId, (counts.get(c.eventId) ?? 0) + 1);
  }
  return {
    title: "Exames nos próximos 7 dias",
    big: events.length === 0 ? { value: "Nenhum exame marcado" } : { value: `${events.length} ${events.length === 1 ? "exame" : "exames"}` },
    lines: events.map((e) => ({
      label: e.title,
      value: e.when,
      note: `${counts.get(e.id) ?? 0} convocados`,
      href: `/coach/graduacao/${e.id}`,
    })),
    foot: ctx.schoolLabel ?? undefined,
    actions: [
      { label: "Todos os exames", href: "/coach/graduacao" },
      { label: "Criar exame", href: "/coach/graduacao/novo" },
    ],
  };
}

async function autopay(ctx: Ctx): Promise<ChatAnswer> {
  const { data } = await filterSchools(
    ctx.supabase.from("AutoPay").select("studentId, state, amount, nextChargeAt"),
    ctx.schoolIds
  )
    .eq("environment", revolutMerchantEnv)
    .in("state", ["PENDING", "ACTIVE", "OVERDUE"]);
  const rows = ((data ?? []) as { studentId: string; state: string; amount: number | string; nextChargeAt: string | null }[]).map((r) => ({
    ...r,
    amount: Number(r.amount ?? 0),
  }));
  const active = rows.filter((r) => r.state === "ACTIVE");
  const overdue = rows.filter((r) => r.state === "OVERDUE");
  const pending = rows.filter((r) => r.state === "PENDING");
  const now = Date.now();
  const soon = active.filter((r) => r.nextChargeAt && new Date(r.nextChargeAt).getTime() >= now && new Date(r.nextChargeAt).getTime() <= now + 3 * 86_400_000);

  const names = new Map<string, string>();
  if (overdue.length > 0) {
    const { data: st } = await ctx.supabase.from("Student").select("id, userId").in("id", overdue.map((r) => r.studentId));
    const userIds = ((st ?? []) as { id: string; userId: string }[]).map((s) => s.userId);
    const { data: users } = userIds.length ? await ctx.supabase.from("User").select("id, name, email").in("id", userIds) : { data: [] };
    const userName = new Map(((users ?? []) as { id: string; name: string | null; email: string | null }[]).map((u) => [u.id, u.name ?? u.email ?? "—"]));
    for (const s of (st ?? []) as { id: string; userId: string }[]) names.set(s.id, userName.get(s.userId) ?? "—");
  }

  const lines: ChatAnswerLine[] = [
    { label: "Com falha na cobrança", value: String(overdue.length), tone: overdue.length ? "red" : "green" },
    ...overdue.slice(0, 5).map((r) => ({ label: `· ${names.get(r.studentId) ?? "—"}`, value: euro(r.amount), tone: "red" as const, studentId: r.studentId })),
    { label: "Cobranças nos próximos 3 dias", value: soon.length ? `${soon.length} · ${euro(soon.reduce((t, r) => t + r.amount, 0))}` : "0" },
  ];
  if (pending.length) lines.push({ label: "À espera de ativação", value: String(pending.length), tone: "amber" });

  return {
    title: "Pagamento automático",
    big: { value: `${active.length + overdue.length} ${active.length + overdue.length === 1 ? "ativo" : "ativos"}` },
    lines,
    foot: ctx.schoolLabel ?? undefined,
    actions: [{ label: "Mensalidades do mês", href: "/admin/financeiro/mensalidades" }],
  };
}
