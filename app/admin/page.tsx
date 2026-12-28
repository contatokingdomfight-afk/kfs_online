import type { SupabaseClient } from "@supabase/supabase-js";
import { getSchoolScope, isNetworkScope, resolveSchoolParam } from "@/lib/school-scope";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, CalendarPlus, ChevronRight, KanbanSquare, Receipt, UserPlus, Wallet } from "lucide-react";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { getCachedResolvedAdminAccess } from "@/lib/permissions/get-cached-resolved";
import { canAccessAdminPathname, isGranularRestrictedDashboard } from "@/lib/permissions/paths";
import { adminAccessAllows, hasAllV1AdminPermissions } from "@/lib/permissions/resolve";
import { getAdminDashboardStatsCached } from "@/lib/admin-dashboard-stats";
import { getTodayTrialClassesForAdmin } from "@/lib/today-trial-classes";
import { MODALITY_LABELS } from "@/lib/lesson-utils";
import { getAdminShellNav } from "@/lib/admin-nav-areas";
import { AdminNavSearch } from "@/components/admin/AdminNavSearch";
import { TodayTrialClassesHighlight } from "@/components/TodayTrialClassesHighlight";
import { AdminTodoSummary } from "./dashboard/AdminTodoSummary";
import { AdminHojeToday } from "./AdminHojeToday";
import { LimitedHomeShortcuts } from "./LimitedHomeShortcuts";
import { MyTasksToday } from "./tarefas/MyTasksToday";
import { ShopAcademyTodayCard } from "./ShopAcademyTodayCard";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ school?: string }>;

function euro(n: number) {
  return `${Math.round(n).toLocaleString("pt-PT")} €`;
}

/** «Hoje»: a página inicial única do admin — o que tratar, atalhos, aulas do dia e o mês em dois números. */
export default async function AdminHojePage({ searchParams }: { searchParams: SearchParams }) {
  const dbUser = await getCurrentDbUser();
  const locale = (await getLocaleFromCookies()) as "pt" | "en";
  const t = getTranslations(locale);
  const { school } = await searchParams;
  const schoolId = resolveSchoolParam(await getSchoolScope(), school);

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const client = result.client;

  const access = await getCachedResolvedAdminAccess();
  const full = !(isGranularRestrictedDashboard(access) && !hasAllV1AdminPermissions(access));
  const can = (href: string) => access.kind !== "granted" || canAccessAdminPathname(access, href);
  const { areas, searchItems } = getAdminShellNav(t, access, isNetworkScope(await getSchoolScope()));

  const todayTrials = can("/admin/experimentais") ? await getTodayTrialClassesForAdmin(client, schoolId) : [];

  const firstName = (dbUser?.name ?? "").trim().split(/\s+/)[0] || "Admin";
  const dateLabel = new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Lisbon" });

  const shortcuts = [
    // Sem `needs`: o quadro é de toda a equipa de admin. No telemóvel é o caminho direto para lá.
    { href: "/admin/tarefas", label: "Tarefas", needs: null, icon: <KanbanSquare size={20} aria-hidden /> },
    { href: "/admin/financeiro/novo", label: "Registar pagamento", needs: "admin:financeiro:write" as const, icon: <Wallet size={20} aria-hidden /> },
    { href: "/admin/alunos/novo", label: "Novo aluno", needs: "admin:alunos:write" as const, icon: <UserPlus size={20} aria-hidden /> },
    { href: "/admin/loja/vendas/novo", label: "Registar venda", needs: "admin:financeiro:write" as const, icon: <Receipt size={20} aria-hidden /> },
    { href: "/admin/experimentais/novo", label: "Aula experimental", needs: "admin:comercial:write" as const, icon: <CalendarPlus size={20} aria-hidden /> },
  ].filter((s) => can(s.href) && (!s.needs || adminAccessAllows(access, s.needs)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "clamp(16px, 4vw, 22px)", minWidth: 0, overflowX: "hidden", maxWidth: 1100 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "clamp(22px, 5.5vw, 28px)", fontWeight: 800 }}>Olá, {firstName}</h1>
          <p className="cap-first" style={{ margin: "2px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>{dateLabel}</p>
        </div>
      </div>

      <div className="admin-mobile-only">
        <AdminNavSearch items={searchItems} />
      </div>

      <Suspense fallback={null}>
        <MyTasksToday />
      </Suspense>

      {full ? (
        <Suspense fallback={<div className="card" style={{ minHeight: 160 }} aria-busy="true" />}>
          <AdminTodoSummary client={client} schoolId={schoolId} />
        </Suspense>
      ) : (
        <LimitedHomeShortcuts areas={areas} />
      )}

      {shortcuts.length > 0 && (
        <nav aria-label="Atalhos" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 10 }}>
          {shortcuts.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="card"
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", minHeight: 52, textDecoration: "none", color: "var(--text-primary)", fontSize: 14, fontWeight: 700 }}
            >
              <span style={{ color: "var(--primary-text)", display: "inline-flex" }}>{s.icon}</span>
              {s.label}
            </Link>
          ))}
        </nav>
      )}

      {todayTrials.length > 0 && (
        <TodayTrialClassesHighlight
          trials={todayTrials}
          modalityLabels={MODALITY_LABELS}
          labels={{
            title: t("todayTrialsTitle"),
            subtitle: t("todayTrialsSubtitle"),
            pendingBadge: t("todayTrialsPending"),
            acceptedBadge: t("todayTrialsAccepted"),
            viewAll: t("todayTrialsViewAll"),
            goToLesson: t("adminViewLesson"),
          }}
          manageHref="/admin/experimentais"
        />
      )}

      {can("/coach/aula") && (
        <Suspense fallback={<div className="card" style={{ minHeight: 120 }} aria-busy="true" />}>
          <AdminHojeToday client={client} schoolId={schoolId} />
        </Suspense>
      )}

      {full && can("/admin/dashboard") ? (
        <Suspense fallback={null}>
          <ShopAcademyTodayCard client={client} schoolId={schoolId} />
        </Suspense>
      ) : null}

      {full ? (
        <Suspense fallback={<div className="card" style={{ minHeight: 76 }} aria-busy="true" />}>
          <MonthNumbers client={client} schoolId={schoolId} />
        </Suspense>
      ) : null}
    </div>
  );
}

/** Alunos ativos e recebido no mês: em separado, para a página abrir sem esperar pelas contas. */
async function MonthNumbers({ client, schoolId }: { client: SupabaseClient; schoolId: string | null }) {
  const stats = await getAdminDashboardStatsCached(client, schoolId);
  return (
    <section aria-label="Este mês" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: 10 }}>
      <Link href="/admin/alunos" className="card" style={{ padding: 14, textDecoration: "none", color: "var(--text-primary)" }}>
        <div style={{ fontSize: 24, fontWeight: 800 }}>{stats.activeStudents}</div>
        <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>alunos ativos</div>
      </Link>
      <Link href="/admin/financeiro" className="card" style={{ padding: 14, textDecoration: "none", color: "var(--text-primary)" }}>
        <div style={{ fontSize: 24, fontWeight: 800 }}>{euro(stats.receivedThisMonth)}</div>
        <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>recebido este mês · faltam {euro(Math.max(0, stats.projectedMonthlyRevenue - stats.receivedThisMonth))}</div>
      </Link>
      <Link href="/admin/dashboard" className="card" style={{ padding: 14, textDecoration: "none", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 10 }}>
        <BarChart3 size={22} aria-hidden style={{ color: "var(--primary-text)" }} />
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: 15, fontWeight: 800 }}>Relatórios</span>
          <span style={{ display: "block", fontSize: 13, color: "var(--text-secondary)" }}>KPIs, alunos, dinheiro e treino</span>
        </span>
        <ChevronRight size={18} aria-hidden style={{ color: "var(--text-secondary)" }} />
      </Link>
    </section>
  );
}
