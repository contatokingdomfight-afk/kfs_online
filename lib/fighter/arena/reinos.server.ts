import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { calculateAge } from "@/lib/fighter-card-age";
import { createInAppNotification } from "@/lib/notifications/in-app";
import { arenaAgeGroup, isLegend } from "./config";
import { arenaName, loadStudentsCore } from "./arena.server";
import { lisbonMidnight, lisbonToday, monthName, studentContext, type AgeGroup } from "./tournament.server";
import {
  REINOS, REINO_ALL_BONUS, REINO_BONUS, isReinosMonth, reinoProgress, reinosMonthKey,
  type ReinoId, type ReinoProgress,
} from "./reinos";

function db(): SupabaseClient {
  const c = getAdminClientOrNull().client;
  if (!c) throw new Error("Configuração do servidor em falta.");
  return c;
}

type ReinoMatchRow = { studentId: string; realm: ReinoId; realmFoe: number; won: boolean; points: number; stats: { weapons?: Partial<Record<ReinoId, number>> } | null };

/** Mês dos Reinos em curso (ou null). */
export function currentReinosMonth(now = new Date()): { y: number; m0: number; daysLeft: number } | null {
  const t = lisbonToday(now);
  if (!isReinosMonth(t.y, t.m0)) return null;
  const end = lisbonMidnight(t.y, t.m0 + 1, 1);
  return { y: t.y, m0: t.m0, daysLeft: Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86_400_000)) };
}
/** Próximo mês dos Reinos a começar dentro de 7 dias (para o aviso «começa a 1»). */
export function upcomingReinosMonth(now = new Date()): { y: number; m0: number; label: string } | null {
  const t = lisbonToday(now);
  const nx = t.m0 === 11 ? { y: t.y + 1, m0: 0 } : { y: t.y, m0: t.m0 + 1 };
  const days = Math.ceil((lisbonMidnight(nx.y, nx.m0, 1).getTime() - now.getTime()) / 86_400_000);
  return isReinosMonth(nx.y, nx.m0) && days <= 7 ? { ...nx, label: monthName(nx.m0) } : null;
}

async function monthMatches(y: number, m0: number, filter: { studentId?: string; schoolId?: string }): Promise<ReinoMatchRow[]> {
  let q = db().from("ArenaMatch").select("studentId, realm, realmFoe, won, points, stats").eq("mode", "REINO")
    .gte("createdAt", lisbonMidnight(y, m0, 1).toISOString()).lt("createdAt", lisbonMidnight(y, m0 + 1, 1).toISOString()).limit(20000);
  if (filter.studentId) q = q.eq("studentId", filter.studentId);
  if (filter.schoolId) q = q.eq("schoolId", filter.schoolId);
  const { data, error } = await q;
  if (error) return [];
  return (data ?? []) as ReinoMatchRow[];
}

function progressOf(rows: ReinoMatchRow[]): ReinoProgress[] {
  return REINOS.map((r) => reinoProgress(r.id, rows.filter((x) => x.realm === r.id).map((x) => ({ realmFoe: x.realmFoe, won: x.won, weaponHits: Number(x.stats?.weapons?.[r.id] ?? 0) }))));
}
function totalOf(rows: ReinoMatchRow[], prog: ReinoProgress[]): { points: number; conquered: number } {
  const conquered = prog.filter((p) => p.conquered).length;
  const points = rows.reduce((a, x) => a + (x.points || 0), 0) + conquered * REINO_BONUS + (conquered === REINOS.length ? REINO_ALL_BONUS : 0);
  return { points, conquered };
}

/** O meu progresso nos 5 reinos (só no mês dos Reinos). */
export async function loadMyReinos(studentId: string): Promise<ReinoProgress[] | null> {
  const m = currentReinosMonth();
  if (!m) return null;
  return progressOf(await monthMatches(m.y, m.m0, { studentId }));
}

export type ReinoStanding = { pos: number; studentId: string; name: string; points: number; conquered: number; me: boolean };

/** Classificação do mês na escola e escalão (sem Lendas). */
export async function loadReinosStandings(schoolId: string, ageGroup: AgeGroup, y: number, m0: number, studentId: string | null): Promise<ReinoStanding[]> {
  const rows = (await monthMatches(y, m0, { schoolId })).filter((r) => !isLegend(r.studentId));
  const by = new Map<string, ReinoMatchRow[]>();
  for (const r of rows) { const l = by.get(r.studentId) ?? []; l.push(r); by.set(r.studentId, l); }
  const core = await loadStudentsCore([...by.keys()]);
  const list = [...by.entries()]
    .filter(([id]) => { const s = core.get(id); return !!s && arenaAgeGroup(calculateAge(s.dateOfBirth)) === ageGroup; })
    .map(([id, rs]) => { const s = core.get(id)!; const t = totalOf(rs, progressOf(rs)); return { studentId: id, name: arenaName(s.name, s.nickname), ...t, me: id === studentId }; })
    .sort((a, b) => b.points - a.points || b.conquered - a.conquered);
  return list.map((x, i) => ({ pos: i + 1, ...x }));
}

/** Tudo o que a página dos Reinos precisa. */
export async function loadReinosPage(studentId: string) {
  const m = currentReinosMonth();
  const ctx = await studentContext(studentId);
  if (!m || !ctx) return null;
  const [mine, standings] = await Promise.all([loadMyReinos(studentId), loadReinosStandings(ctx.schoolId, ctx.ageGroup, m.y, m.m0, studentId)]);
  return { monthLabel: monthName(m.m0), daysLeft: m.daysLeft, progress: mine ?? [], standings, ageGroup: ctx.ageGroup, legend: isLegend(studentId) };
}

/** Antes e depois de um combate: conquistou o reino agora? */
export async function reinoConqueredNow(studentId: string, realm: ReinoId): Promise<boolean> {
  const m = currentReinosMonth();
  if (!m) return false;
  return progressOf(await monthMatches(m.y, m.m0, { studentId })).find((p) => p.id === realm)?.conquered ?? false;
}

/**
 * Tarefa diária: no dia 1 do mês dos Reinos avisa quem jogou na Arena nos últimos 60 dias; no dia 1
 * do mês seguinte grava o campeão de cada escola e escalão (troféu) e avisa o pódio. Idempotente.
 */
export async function runReinosDaily(now = new Date()): Promise<{ started: number; closed: number }> {
  const c = db();
  const t = lisbonToday(now);
  let started = 0, closed = 0;
  // Começo do mês.
  if (t.d === 1 && isReinosMonth(t.y, t.m0)) {
    const since = new Date(now.getTime() - 60 * 86_400_000).toISOString();
    const { data } = await c.from("ArenaMatch").select("studentId").gte("createdAt", since).limit(20000);
    const ids = [...new Set(((data ?? []) as { studentId: string }[]).map((r) => r.studentId))].filter((id) => !isLegend(id));
    for (const id of ids) {
      const { count } = await c.from("Notification").select("id", { count: "exact", head: true }).eq("studentId", id).like("title", "%5 Reinos%").gte("created_at", lisbonMidnight(t.y, t.m0, 1).toISOString());
      if ((count ?? 0) > 0) continue;
      await createInAppNotification(c, {
        studentId: id, type: "GENERAL", href: "/dashboard/fighter/arena/reinos",
        title: `🏯 Começou o torneio de ${monthName(t.m0)}: Os 5 Reinos`,
        body: "Conquista os reinos dos socos, chutes, cotovelos, joelhos e clinch. Ganha quem fizer mais pontos até ao fim do mês.",
      }).catch(() => undefined);
      started++;
    }
  }
  // Fecho do mês anterior.
  const prev = t.m0 === 0 ? { y: t.y - 1, m0: 11 } : { y: t.y, m0: t.m0 - 1 };
  if (isReinosMonth(prev.y, prev.m0)) {
    const month = reinosMonthKey(prev.y, prev.m0);
    const { data: schools } = await c.from("School").select("id");
    for (const s of (schools ?? []) as { id: string }[]) {
      for (const ag of ["geral", "kids"] as AgeGroup[]) {
        const { data: done } = await c.from("ArenaTournament").select("id").eq("schoolId", s.id).eq("ageGroup", ag).eq("month", month).maybeSingle();
        if (done) continue;
        const st = await loadReinosStandings(s.id, ag, prev.y, prev.m0, null);
        if (st.length === 0) continue;
        const { data: ins } = await c.from("ArenaTournament")
          .upsert({ schoolId: s.id, ageGroup: ag, month, format: "REINOS", status: "DONE", championStudentId: st[0].studentId }, { onConflict: "schoolId,ageGroup,month", ignoreDuplicates: true })
          .select("id");
        if (!ins?.length) continue;
        closed++;
        const medal = ["🏆", "🥈", "🥉"];
        for (const p of st.slice(0, 3)) {
          await createInAppNotification(c, {
            studentId: p.studentId, type: "GENERAL", href: "/dashboard/fighter",
            title: p.pos === 1 ? `🏆 Ganhaste Os 5 Reinos de ${monthName(prev.m0)}!` : `${medal[p.pos - 1]} Ficaste em ${p.pos}.º nos 5 Reinos`,
            body: `${p.points} pontos e ${p.conquered} de 5 reinos conquistados.${p.pos === 1 ? " O troféu já está no teu Fighter." : ""}`,
          }).catch(() => undefined);
        }
      }
    }
  }
  return { started, closed };
}
