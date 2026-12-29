import "server-only";

import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { loadStudentLevel } from "@/lib/student-xp-total";
import { computeBadgeStats } from "@/lib/gamification";
import { loadDisplayGrade } from "@/lib/graduation/display-grade";
import {
  EMBLEM_CODE_SPACE,
  defaultLookFor,
  isGoodEmblemCode,
  resolveEquipped,
  type UnlockContext,
} from "./catalog";
import type { FighterAvatarState } from "./look";
import { isLegend } from "./arena/config";
import { resolveStyle } from "./style";

export type FighterTraitRow = { code: string; kind: string; note: string | null; createdAt: string };

export type LoadedFighterAvatar = FighterAvatarState & {
  /** false = tabela ainda não existe ou não foi possível gravar (aspeto provisório). */
  persisted: boolean;
};

function admin(): SupabaseClient | null {
  return getAdminClientOrNull().client ?? null;
}

/** Peças e estilo a partir do que está gravado em "equipped". */
function outfit(raw: Record<string, unknown>) {
  const equipped = resolveEquipped(raw, null);
  return { equipped, style: resolveStyle(raw, equipped) };
}

/** Sorteia uma Marca livre e cria o avatar do aluno (aspeto inicial diferente por aluno). */
async function createAvatar(db: SupabaseClient, studentId: string): Promise<LoadedFighterAvatar | null> {
  const look = defaultLookFor(studentId);
  for (let attempt = 0; attempt < 8; attempt++) {
    let code = randomInt(EMBLEM_CODE_SPACE);
    while (!isGoodEmblemCode(code)) code = randomInt(EMBLEM_CODE_SPACE);
    const { error } = await db
      .from("FighterAvatar")
      .insert({ studentId, signatureCode: code, ...look, equipped: {} });
    if (!error) return { signatureCode: code, ...look, ...outfit({}), persisted: true };
    // 23505 = Marca já usada (ou avatar criado noutro pedido em paralelo): tenta de novo / relê.
    if (error.code !== "23505") {
      console.error("[fighter] createAvatar:", error.message);
      return null;
    }
    const { data: existing } = await db.from("FighterAvatar").select("*").eq("studentId", studentId).maybeSingle();
    if (existing) return rowToAvatar(existing);
  }
  return null;
}

function rowToAvatar(row: Record<string, unknown>): LoadedFighterAvatar {
  return {
    signatureCode: Number(row.signatureCode),
    skinTone: String(row.skinTone),
    hairStyle: String(row.hairStyle),
    hairColor: String(row.hairColor),
    ...outfit((row.equipped as Record<string, unknown>) ?? {}),
    persisted: true,
  };
}

/** Aspeto provisório quando a tabela ainda não existe: estável por aluno, sem gravar nada. */
function provisionalAvatar(studentId: string): LoadedFighterAvatar {
  let h = 0;
  for (const ch of studentId) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  let code = h % EMBLEM_CODE_SPACE;
  while (!isGoodEmblemCode(code)) code = (code + 7919) % EMBLEM_CODE_SPACE;
  return { signatureCode: code, ...defaultLookFor(studentId), ...outfit({}), persisted: false };
}

/** Avatar do aluno; com `create`, cria-o no primeiro acesso. */
export async function loadFighterAvatar(studentId: string, opts: { create?: boolean } = {}): Promise<LoadedFighterAvatar> {
  const db = admin();
  if (!db) return provisionalAvatar(studentId);
  const { data, error } = await db.from("FighterAvatar").select("*").eq("studentId", studentId).maybeSingle();
  if (error) {
    console.error("[fighter] loadFighterAvatar:", error.message);
    return provisionalAvatar(studentId);
  }
  if (data) return rowToAvatar(data);
  if (!opts.create) return provisionalAvatar(studentId);
  return (await createAvatar(db, studentId)) ?? provisionalAvatar(studentId);
}

export async function loadFighterTraits(studentId: string): Promise<FighterTraitRow[]> {
  const db = admin();
  if (!db) return [];
  const { data, error } = await db
    .from("FighterTrait")
    .select("code, kind, note, createdAt")
    .eq("studentId", studentId)
    .order("createdAt", { ascending: true });
  if (error) {
    console.error("[fighter] loadFighterTraits:", error.message);
    return [];
  }
  return (data ?? []) as FighterTraitRow[];
}

/** Cores do grau real (braçadeira do avatar) e nome, quando a modalidade tem graduação publicada. */
export async function loadFighterGrade(studentId: string): Promise<{ name: string | null; colors: string[] | null; modality: string | null }> {
  const grade = await loadDisplayGrade(studentId);
  if (!grade) return { name: null, colors: null, modality: null };
  return {
    name: grade.gradeName,
    colors: grade.gradeName && grade.colors.length > 0 ? grade.colors : null,
    modality: grade.modalityName,
  };
}

/** Progresso real que desbloqueia peças do armário. */
export async function loadUnlockContext(fallback: SupabaseClient, studentId: string): Promise<UnlockContext> {
  const db = admin() ?? fallback;
  const [level, stats, grades, cups] = await Promise.all([
    loadStudentLevel(db, studentId),
    computeBadgeStats(db, studentId),
    db.from("StudentGrade").select("id").eq("studentId", studentId).limit(1),
    db.from("ArenaTournament").select("id", { count: "exact", head: true }).eq("championStudentId", studentId),
  ]);
  return {
    level: level.level,
    totalClasses: stats.totalClasses,
    consecutiveWeeks: stats.consecutiveWeeks,
    hasGrade: (grades.data ?? []).length > 0,
    trophies: cups.count ?? 0,
    everything: isLegend(studentId),
  };
}

/** Graduação recente (até 21 dias) para a cerimónia no Fighter: o último grau atribuído (exame, nivelamento ou manual). */
export type RecentGraduation = { id: string; gradeName: string; colors: string[]; modalityName: string; awardedAt: string };
export async function loadRecentGraduation(studentId: string): Promise<RecentGraduation | null> {
  const db = admin();
  if (!db) return null;
  const since = new Date(Date.now() - 21 * 86_400_000).toISOString();
  const { data: row } = await db
    .from("StudentGrade")
    .select("id, gradeId, modalityCode, awardedAt, source")
    .eq("studentId", studentId)
    .neq("source", "MIGRATION")
    .gte("awardedAt", since)
    .order("awardedAt", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row) return null;
  const [{ data: grade }, { data: modality }] = await Promise.all([
    db.from("GraduationGrade").select("name, colors").eq("id", row.gradeId as string).maybeSingle(),
    db.from("ModalityRef").select("name").eq("code", row.modalityCode as string).maybeSingle(),
  ]);
  if (!grade?.name) return null;
  return {
    id: row.id as string,
    gradeName: grade.name as string,
    colors: (grade.colors as string[] | null) ?? [],
    modalityName: (modality?.name as string | undefined) ?? (row.modalityCode as string),
    awardedAt: row.awardedAt as string,
  };
}
