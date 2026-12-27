import { notFound } from "next/navigation";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getLocaleFromCookies } from "@/lib/theme-locale-server";
import { getTranslations } from "@/lib/i18n";
import { getSchoolScope, isNetworkScope, resolveSchoolParam } from "@/lib/school-scope";
import { getCachedResolvedAdminAccess } from "@/lib/permissions/get-cached-resolved";
import { getTodayTrialClassesForAdmin } from "@/lib/today-trial-classes";
import { getAdminDashboardStatsCached } from "@/lib/admin-dashboard-stats";
import { getAdminShellNav, type AdminAreaId } from "@/lib/admin-nav-areas";
import { AdminNavSearch } from "@/components/admin/AdminNavSearch";
import { NAV_CARD_GRID, NavItemCard } from "../../NavItemCard";
import { ViewAsSwitcher } from "@/components/ViewAsSwitcher";

export const dynamic = "force-dynamic";

const INTRO: Record<AdminAreaId, string> = {
  hoje: "O que tratar hoje.",
  alunos: "Alunos, famílias, experimentais e adesões.",
  aulas: "Turmas, presenças, graduação e eventos.",
  dinheiro: "Pagamentos, planos e loja.",
  configurar: "Escolas, modalidades, coaches, regras e definições.",
};

/** Contagens rápidas (só as baratas) mostradas ao lado de alguns atalhos. */
async function loadBadges(area: AdminAreaId): Promise<Record<string, string>> {
  const client = getAdminClientOrNull().client;
  if (!client) return {};
  const out: Record<string, string> = {};
  if (area === "alunos") {
    // Mesmas contagens de «Hoje», só da escola escolhida no seletor do topo.
    const schoolId = resolveSchoolParam(await getSchoolScope(), null);
    const [{ activeStudents: active }, trials] = await Promise.all([
      getAdminDashboardStatsCached(client, schoolId),
      getTodayTrialClassesForAdmin(client, schoolId),
    ]);
    if (active) out["/admin/alunos"] = `${active} ativos`;
    if (trials.length) out["/admin/experimentais"] = `${trials.length} hoje`;
  }
  if (area === "dinheiro") {
    const { count } = await client.from("RetailOrder").select("id", { count: "exact", head: true }).eq("status", "PENDING_PAYMENT");
    if (count) out["/admin/loja/encomendas"] = `${count} por pagar`;
  }
  return out;
}

export default async function AdminAreaPage({ params }: { params: Promise<{ area: string }> }) {
  const { area: areaId } = await params;
  const locale = (await getLocaleFromCookies()) as "pt" | "en";
  const t = getTranslations(locale);
  const access = await getCachedResolvedAdminAccess();
  const { areas, searchItems } = getAdminShellNav(t, access, isNetworkScope(await getSchoolScope()));
  const area = areas.find((a) => a.id === areaId);
  if (!area || area.id === "hoje") notFound();
  const badges = await loadBadges(area.id);

  return (
    <div style={{ maxWidth: 760, width: "100%", display: "flex", flexDirection: "column", gap: 16 }}>
      <header>
        <h1 style={{ margin: 0, fontSize: "clamp(22px, 5.5vw, 28px)", fontWeight: 800 }}>{area.label}</h1>
        <p style={{ margin: "2px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>{INTRO[area.id]}</p>
      </header>

      <div className="admin-mobile-only">
        <AdminNavSearch items={searchItems} />
      </div>

      <nav aria-label={area.label} style={NAV_CARD_GRID}>
        {area.items.map((it) => (
          <NavItemCard key={it.href} item={it} badge={badges[it.href]} />
        ))}
      </nav>

      {area.id === "configurar" && (
        <section className="card admin-mobile-only" style={{ padding: 14 }}>
          <ViewAsSwitcher />
        </section>
      )}
    </div>
  );
}
