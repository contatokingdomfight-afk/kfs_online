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

export type FighterTraitRow = { code: string; kind: string; note: string | null; createdAt: string };

export type LoadedFighterAvatar = FighterAvatarState & {
  /** false = tabela ainda não existe ou não foi possível gravar (aspeto provisório). */
  persisted: boolean;
};

function admin(): SupabaseClient | null {
  return getAdminClientOrNull().client ?? null;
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
    if (!error) return { signatureCode: code, ...look, equipped: resolveEquipped({}, null), persisted: true };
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
    equipped: resolveEquipped((row.equipped as Record<string, unknown>) ?? {}, null),
    persisted: true,
  };
}

/** Aspeto provisório quando a tabela ainda não existe: estável por aluno, sem gravar nada. */
function provisionalAvatar(studentId: string): LoadedFighterAvatar {
  let h = 0;
  for (const ch of studentId) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  let code = h % EMBLEM_CODE_SPACE;
  while (!isGoodEmblemCode(code)) code = (code + 7919) % EMBLEM_CODE_SPACE;
  return { signatureCode: code, ...defaultLookFor(studentId), equipped: resolveEquipped({}, null), persisted: false };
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
  const [level, stats, grades] = await Promise.all([
    loadStudentLevel(db, studentId),
    computeBadgeStats(db, studentId),
    db.from("StudentGrade").select("id").eq("studentId", studentId).limit(1),
  ]);
  return {
    level: level.level,
    totalClasses: stats.totalClasses,
    consecutiveWeeks: stats.consecutiveWeeks,
    hasGrade: (grades.data ?? []).length > 0,
    everything: isLegend(studentId),
  };
}
