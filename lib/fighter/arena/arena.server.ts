import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { loadStudentLevel } from "@/lib/student-xp-total";
import { loadDisplayGrades } from "@/lib/graduation/display-grade";
import { calculateAge } from "@/lib/fighter-card-age";
import { isDemoEmail } from "@/lib/demo";
import { loadFighterAttributes } from "../fighter-attributes.server";
import { loadFighterAvatar, loadFighterTraits } from "../fighter.server";
import { buildFighterLook } from "../look";
import { defaultLookFor, resolveEquipped } from "../catalog";
import { ARENA_DAILY_SCORED_MATCHES, CPU_TIERS, LEGEND_AI, LEGEND_ATTRS, aiFromColleague, arenaAgeGroup, isLegend, specialFromTraits, type ArenaAiProfile, type ArenaAttributes, type ArenaFighterSetup } from "./config";
import type { FighterLook } from "../pixel-fighter";

const NEUTRAL: ArenaAttributes = { tecnico: 5, tatico: 5, fisico: 5, mental: 5, teorico: 5 };

function db(): SupabaseClient {
  const c = getAdminClientOrNull().client;
  if (!c) throw new Error("Configuração do servidor em falta.");
  return c;
}

/** Nome na Arena: a alcunha do aluno, senão «Primeiro N.» (nunca o nome completo). */
function arenaName(fullName: string | null | undefined, nickname: string | null | undefined): string {
  const nick = nickname?.trim();
  if (nick) return nick.slice(0, 16);
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Fighter";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

type StudentCore = { id: string; schoolId: string | null; schoolName: string | null; status: string; name: string; email: string | null; role: string | null; dateOfBirth: string | null; nickname: string | null };

async function loadStudentsCore(ids: string[]): Promise<Map<string, StudentCore>> {
  const out = new Map<string, StudentCore>();
  if (ids.length === 0) return out;
  const c = db();
  const [{ data: students }, { data: profiles }] = await Promise.all([
    c.from("Student").select("id, schoolId, status, School(name), User!Student_userId_fkey(name, email, role)").in("id", ids),
    c.from("StudentProfile").select("studentId, dateOfBirth, nickname").in("studentId", ids),
  ]);
  const prof = new Map(((profiles ?? []) as { studentId: string; dateOfBirth: string | null; nickname: string | null }[]).map((p) => [p.studentId, p]));
  for (const s of (students ?? []) as unknown as { id: string; schoolId: string | null; status: string; School: { name: string | null } | null; User: { name: string | null; email: string | null; role: string | null } | null }[]) {
    const p = prof.get(s.id);
    out.set(s.id, {
      id: s.id, schoolId: s.schoolId, schoolName: s.School?.name ?? null, status: s.status, name: s.User?.name ?? "", email: s.User?.email ?? null, role: s.User?.role ?? null,
      dateOfBirth: p?.dateOfBirth ?? null, nickname: p?.nickname ?? null,
    });
  }
  return out;
}

/** Lutador completo de um aluno (o próprio ou um colega no Desafio). */
export async function loadArenaFighter(studentId: string): Promise<(ArenaFighterSetup & { traits: string[]; schoolId: string | null; schoolName: string; ageGroup: "kids" | "geral" }) | null> {
  const core = (await loadStudentsCore([studentId])).get(studentId);
  if (!core) return null;
  const c = db();
  const [avatar, traits, grades, attrs, level] = await Promise.all([
    loadFighterAvatar(studentId),
    loadFighterTraits(studentId),
    loadDisplayGrades([studentId]),
    loadFighterAttributes(c, studentId),
    loadStudentLevel(c, studentId),
  ]);
  const codes = traits.map((t) => t.code);
  const grade = grades.get(studentId);
  const legend = isLegend(studentId);
  const attributes: ArenaAttributes = attrs
    ? (Object.fromEntries(attrs.scores.map((s) => [s.id, s.value])) as unknown as ArenaAttributes)
    : NEUTRAL;
  return {
    name: arenaName(core.name, core.nickname),
    level: level.level,
    look: buildFighterLook(avatar, codes, grade?.gradeName ? grade.colors : null, { legend }),
    attrs: legend ? LEGEND_ATTRS : { ...NEUTRAL, ...attributes },
    legend,
    special: specialFromTraits(codes),
    traits: codes,
    schoolId: core.schoolId,
    schoolName: core.schoolName ?? "PM Team",
    ageGroup: arenaAgeGroup(calculateAge(core.dateOfBirth)),
  };
}

export { aiFromColleague };

/** CPU que joga com o Fighter de um colega (as Lendas lutam como o Mestre). */
export function opponentAi(f: { legend?: boolean; traits: string[]; attrs: ArenaAttributes }): ArenaAiProfile {
  return f.legend ? LEGEND_AI : aiFromColleague(f.traits, f.attrs);
}

/** Nível mais alto da CPU já vencido (0 = nenhum). */
export async function loadCpuProgress(studentId: string): Promise<number> {
  const { data, error } = await db()
    .from("ArenaMatch")
    .select("cpuTier")
    .eq("studentId", studentId)
    .eq("mode", "CPU")
    .eq("won", true)
    .order("cpuTier", { ascending: false })
    .limit(1);
  if (error) return 0;
  return Number((data?.[0] as { cpuTier?: number } | undefined)?.cpuTier ?? 0);
}

export function isCpuTierUnlocked(tier: number, bestWon: number): boolean {
  return tier >= 1 && tier <= CPU_TIERS.length && tier <= bestWon + 1;
}

export type ChallengeOpponent = { studentId: string; name: string; look: FighterLook; wins: number; losses: number; legend: boolean };

/**
 * Colegas que o aluno pode desafiar: mesma escola, ativos, mesmo escalão (miúdos até 12 anos só entre si),
 * sem contas de administrador. Contas demo só se cruzam com contas demo (a Escola Demo mostra-se a si própria).
 */
export async function listChallengeOpponents(studentId: string, limit = 60): Promise<ChallengeOpponent[]> {
  const me = (await loadStudentsCore([studentId])).get(studentId);
  if (!me?.schoolId) return [];
  const myGroup = arenaAgeGroup(calculateAge(me.dateOfBirth));
  const c = db();
  const { data: rows } = await c.from("Student").select("id").eq("schoolId", me.schoolId).eq("status", "ATIVO").neq("id", studentId).limit(400);
  const ids = ((rows ?? []) as { id: string }[]).map((r) => r.id);
  const core = await loadStudentsCore(ids);
  const eligible = [...core.values()].filter(
    (s) => (s.role !== "ADMIN" || isLegend(s.id)) && isDemoEmail(s.email) === isDemoEmail(me.email) && arenaAgeGroup(calculateAge(s.dateOfBirth)) === myGroup
  );
  if (eligible.length === 0) return [];

  const eIds = eligible.map((s) => s.id);
  const [{ data: avatars }, { data: traitRows }, grades, { data: mine }] = await Promise.all([
    c.from("FighterAvatar").select("studentId, skinTone, hairStyle, hairColor, equipped").in("studentId", eIds),
    c.from("FighterTrait").select("studentId, code").in("studentId", eIds),
    loadDisplayGrades(eIds),
    c.from("ArenaMatch").select("opponentStudentId, won").eq("studentId", studentId).eq("mode", "DESAFIO").in("opponentStudentId", eIds),
  ]);
  const avatarBy = new Map(((avatars ?? []) as { studentId: string; skinTone: string; hairStyle: string; hairColor: string; equipped: Record<string, unknown> }[]).map((a) => [a.studentId, a]));
  const traitsBy = new Map<string, string[]>();
  for (const t of (traitRows ?? []) as { studentId: string; code: string }[]) traitsBy.set(t.studentId, [...(traitsBy.get(t.studentId) ?? []), t.code]);
  const record = new Map<string, { w: number; l: number }>();
  for (const m of (mine ?? []) as { opponentStudentId: string; won: boolean }[]) {
    const r = record.get(m.opponentStudentId) ?? { w: 0, l: 0 };
    if (m.won) r.w++; else r.l++;
    record.set(m.opponentStudentId, r);
  }

  return eligible
    .map((s) => {
      const a = avatarBy.get(s.id);
      const base = a ? { skinTone: a.skinTone, hairStyle: a.hairStyle, hairColor: a.hairColor } : defaultLookFor(s.id);
      const g = grades.get(s.id);
      const r = record.get(s.id) ?? { w: 0, l: 0 };
      return {
        studentId: s.id,
        name: arenaName(s.name, s.nickname),
        look: buildFighterLook({ ...base, equipped: resolveEquipped(a?.equipped ?? {}, null) }, traitsBy.get(s.id) ?? [], g?.gradeName ? g.colors : null, { legend: isLegend(s.id) }),
        legend: isLegend(s.id),
        wins: r.w,
        losses: r.l,
        hasFighter: !!a,
      };
    })
    // Primeiro as Lendas, depois quem já tem Fighter (personalizou o avatar), depois por nome.
    .sort((x, y) => Number(y.legend) - Number(x.legend) || Number(y.hasFighter) - Number(x.hasFighter) || x.name.localeCompare(y.name, "pt"))
    .slice(0, limit)
    .map((o): ChallengeOpponent => ({ studentId: o.studentId, name: o.name, look: o.look, wins: o.wins, losses: o.losses, legend: o.legend }));
}

/** Verifica no servidor se o adversário do Desafio é válido para este aluno. */
export async function canChallenge(studentId: string, opponentId: string): Promise<boolean> {
  if (!opponentId || opponentId === studentId) return false;
  const core = await loadStudentsCore([studentId, opponentId]);
  const me = core.get(studentId), op = core.get(opponentId);
  if (!me || !op || !me.schoolId || me.schoolId !== op.schoolId) return false;
  if (op.status !== "ATIVO" || (op.role === "ADMIN" && !isLegend(op.id)) || isDemoEmail(op.email) !== isDemoEmail(me.email)) return false;
  return arenaAgeGroup(calculateAge(me.dateOfBirth)) === arenaAgeGroup(calculateAge(op.dateOfBirth));
}

export type ArenaSummary = {
  pointsTotal: number;
  pointsToday: number;
  scoredToday: number;
  desafio: { w: number; l: number };
  received: { id: string; fromId: string; fromName: string; challengerWon: boolean; createdAt: string }[];
  ranking: { studentId: string; name: string; points: number; me: boolean }[];
};

function startOfTodayIso(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function loadArenaSummary(studentId: string, schoolId: string | null): Promise<ArenaSummary> {
  const c = db();
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ data: mine, error: mineError }, { data: received }, { data: schoolRows }] = await Promise.all([
    c.from("ArenaMatch").select("mode, won, points, createdAt").eq("studentId", studentId).limit(2000),
    c.from("ArenaMatch").select("id, studentId, won, createdAt").eq("opponentStudentId", studentId).eq("mode", "DESAFIO").order("createdAt", { ascending: false }).limit(8),
    schoolId ? c.from("ArenaMatch").select("studentId, points").eq("schoolId", schoolId).gte("createdAt", since30).gt("points", 0).limit(5000) : Promise.resolve({ data: [] }),
  ]);
  // Sem a tabela (migração por aplicar) a página avisa em vez de mostrar zeros.
  if (mineError) throw new Error(`[arena] ${mineError.message}`);
  const today = startOfTodayIso();
  const rows =(mine ?? []) as { mode: string; won: boolean; points: number; createdAt: string }[];
  const todayRows = rows.filter((r) => r.createdAt >= today);

  const totals = new Map<string, number>();
  for (const r of (schoolRows ?? []) as { studentId: string; points: number }[]) totals.set(r.studentId, (totals.get(r.studentId) ?? 0) + r.points);
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const rec = (received ?? []) as { id: string; studentId: string; won: boolean; createdAt: string }[];
  const names = await loadStudentsCore([...new Set([...top.map(([id]) => id), ...rec.map((r) => r.studentId)])]);
  const nameOf = (id: string) => { const s = names.get(id); return s ? arenaName(s.name, s.nickname) : "Fighter"; };

  return {
    pointsTotal: rows.reduce((s, r) => s + r.points, 0),
    pointsToday: todayRows.reduce((s, r) => s + r.points, 0),
    scoredToday: todayRows.filter((r) => r.points > 0).length,
    desafio: {
      w: rows.filter((r) => r.mode === "DESAFIO" && r.won).length,
      l: rows.filter((r) => r.mode === "DESAFIO" && !r.won).length,
    },
    received: rec.map((r) => ({ id: r.id, fromId: r.studentId, fromName: nameOf(r.studentId), challengerWon: r.won, createdAt: r.createdAt })),
    ranking: top.map(([id, points]) => ({ studentId: id, name: nameOf(id), points, me: id === studentId })),
  };
}

export async function countScoredToday(studentId: string): Promise<number> {
  const { count } = await db()
    .from("ArenaMatch")
    .select("id", { count: "exact", head: true })
    .eq("studentId", studentId)
    .gt("points", 0)
    .gte("createdAt", startOfTodayIso());
  return count ?? 0;
}

export { ARENA_DAILY_SCORED_MATCHES };
