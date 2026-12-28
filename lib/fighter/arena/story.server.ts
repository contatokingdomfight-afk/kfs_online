import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { arenaName, loadStudentsCore } from "./arena.server";
import {
  STORY, allStoryChallenges, chapterStates, challengeChapter, storyChallenge,
  type ChapterState, type StoryChallenge, type StoryProgress,
} from "./story";
import type { StageId } from "./stages";

function db(): SupabaseClient {
  const c = getAdminClientOrNull().client;
  if (!c) throw new Error("Configuração do servidor em falta.");
  return c;
}

/** Desafios automáticos: presenças nas aulas ou nota no registo físico. Grava-os quando ficam cumpridos. */
async function checkAutoChallenges(studentId: string, done: Set<string>, reached: Set<string>): Promise<void> {
  const c = db();
  const pending = allStoryChallenges().filter((ch) => ch.auto && !done.has(ch.id) && reached.has(ch.id));
  if (pending.length === 0) return;
  const today = new Date().toISOString().slice(0, 10);
  for (const ch of pending) {
    let ok = false;
    if (ch.auto!.type === "attendance") {
      const since = new Date(Date.now() - ch.auto!.days * 86_400_000).toISOString().slice(0, 10);
      const { count } = await c.from("Attendance").select("id", { count: "exact", head: true }).eq("studentId", studentId).eq("status", "CONFIRMED").gte("occurrenceDate", since);
      ok = (count ?? 0) >= ch.auto!.count;
    } else {
      const { count } = await c.from("PhysicalTrainingLog").select("id", { count: "exact", head: true }).eq("studentId", studentId).eq("exercise", ch.auto!.exercise).gte("score", ch.auto!.minScore);
      ok = (count ?? 0) > 0;
    }
    if (ok) {
      await c.from("StoryChallengeDone").upsert({ studentId, challengeId: ch.id, doneOn: today, confirmedByUserId: null }, { onConflict: "studentId,challengeId", ignoreDuplicates: true });
      done.add(ch.id);
    }
  }
}

/** Progresso do aluno na história (vitórias por capítulo e passo, desafios cumpridos). */
export async function loadStoryProgress(studentId: string): Promise<{ progress: StoryProgress; states: ChapterState[] }> {
  const c = db();
  const [{ data: ms }, { data: chs }] = await Promise.all([
    c.from("ArenaMatch").select("storyChapter, storyStep").eq("studentId", studentId).eq("mode", "HISTORIA").eq("won", true).limit(2000),
    c.from("StoryChallengeDone").select("challengeId").eq("studentId", studentId),
  ]);
  const wins: StoryProgress["wins"] = {};
  for (const r of (ms ?? []) as { storyChapter: number; storyStep: number }[]) {
    const w = (wins[r.storyChapter] ??= {});
    w[r.storyStep] = (w[r.storyStep] ?? 0) + 1;
  }
  const challenges = new Set(((chs ?? []) as { challengeId: string }[]).map((r) => r.challengeId));
  // Só verifica automáticos de capítulos cujo mestre já foi vencido (o desafio vem depois do mestre).
  let states = chapterStates({ wins, challenges });
  const reached = new Set(STORY.filter((ch) => ch.challenge && states.find((s) => s.n === ch.n)?.beaten).map((ch) => ch.challenge!.id));
  await checkAutoChallenges(studentId, challenges, reached);
  states = chapterStates({ wins, challenges });
  return { progress: { wins, challenges }, states };
}

/** Cenários da história abertos na Arena (um por mestre vencido). */
export async function loadUnlockedStoryStages(studentId: string): Promise<StageId[]> {
  const { data } = await db().from("ArenaMatch").select("storyChapter, storyStep").eq("studentId", studentId).eq("mode", "HISTORIA").eq("won", true).limit(2000);
  const beaten = new Set<number>();
  for (const r of (data ?? []) as { storyChapter: number; storyStep: number }[]) {
    const ch = STORY.find((x) => x.n === r.storyChapter);
    const boss = ch?.foes.find((f) => f.boss);
    if (ch && boss && boss.step === r.storyStep) beaten.add(ch.n);
  }
  return STORY.filter((ch) => beaten.has(ch.n)).map((ch) => ch.stage);
}

// ------------------------------------------------------------------ professores e admin

export type PendingChallenge = {
  challenge: StoryChallenge;
  chapter: number;
  students: { studentId: string; name: string; since: string }[];
};

/**
 * Alunos à espera de cada desafio (venceram o mestre do capítulo e ainda não o cumpriram), nas escolas
 * indicadas (null = todas) e, se dado, só entre estes alunos (ex.: presentes numa aula).
 */
export async function loadPendingChallenges(opts: { schoolIds: string[] | null; studentIds?: string[] }): Promise<PendingChallenge[]> {
  const c = db();
  // Só vitórias sobre os mestres, aos blocos: o Supabase devolve no máximo 1000 linhas de cada vez.
  const bosses = STORY.flatMap((ch) => { const b = ch.foes.find((f) => f.boss); return ch.challenge && b ? [`and(storyChapter.eq.${ch.n},storyStep.eq.${b.step})`] : []; }).join(",");
  const data: { studentId: string; storyChapter: number; storyStep: number; createdAt: string }[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    let q = c.from("ArenaMatch").select("studentId, storyChapter, storyStep, createdAt").eq("mode", "HISTORIA").eq("won", true).or(bosses).order("createdAt").order("id").range(from, from + 999);
    if (opts.schoolIds) q = q.in("schoolId", opts.schoolIds);
    if (opts.studentIds) q = q.in("studentId", opts.studentIds.length ? opts.studentIds : ["-"]);
    const { data: rows } = await q;
    data.push(...((rows ?? []) as typeof data));
    if ((rows ?? []).length < 1000) break;
  }
  // Primeira vez que cada aluno venceu o mestre de cada capítulo.
  const beatAt = new Map<string, string>();
  for (const r of data) {
    const boss = STORY.find((x) => x.n === r.storyChapter)?.foes.find((f) => f.boss);
    if (!boss || boss.step !== r.storyStep) continue;
    const k = `${r.studentId}|${r.storyChapter}`;
    if (!beatAt.has(k)) beatAt.set(k, r.createdAt);
  }
  const ids = [...new Set([...beatAt.keys()].map((k) => k.split("|")[0]))];
  if (ids.length === 0) return [];
  const { data: done } = await c.from("StoryChallengeDone").select("studentId, challengeId").in("studentId", ids);
  const doneSet = new Set(((done ?? []) as { studentId: string; challengeId: string }[]).map((r) => `${r.studentId}|${r.challengeId}`));
  const core = await loadStudentsCore(ids);
  const out: PendingChallenge[] = [];
  for (const ch of STORY) {
    if (!ch.challenge) continue;
    const students = ids
      .filter((id) => beatAt.has(`${id}|${ch.n}`) && !doneSet.has(`${id}|${ch.challenge!.id}`) && core.get(id)?.status === "ATIVO")
      .map((id) => { const s = core.get(id)!; return { studentId: id, name: arenaName(s.name, s.nickname), since: beatAt.get(`${id}|${ch.n}`)!.slice(0, 10) }; })
      .sort((a, b) => a.since.localeCompare(b.since));
    if (students.length) out.push({ challenge: ch.challenge, chapter: ch.n, students });
  }
  return out;
}

/** Últimas confirmações (para anular um engano). */
export async function loadRecentConfirmations(schoolIds: string[] | null, limit = 15) {
  const c = db();
  const { data } = await c.from("StoryChallengeDone").select("id, studentId, challengeId, doneOn, partnerStudentId, confirmedByUserId, createdAt").not("confirmedByUserId", "is", null).order("createdAt", { ascending: false }).limit(200);
  const rows = (data ?? []) as { id: string; studentId: string; challengeId: string; doneOn: string; partnerStudentId: string | null; confirmedByUserId: string; createdAt: string }[];
  const core = await loadStudentsCore([...new Set(rows.flatMap((r) => [r.studentId, r.partnerStudentId].filter(Boolean) as string[]))]);
  const inScope = rows.filter((r) => !schoolIds || schoolIds.includes(core.get(r.studentId)?.schoolId ?? "")).slice(0, limit);
  const userIds = [...new Set(inScope.map((r) => r.confirmedByUserId))];
  const { data: us } = userIds.length ? await c.from("User").select("id, name").in("id", userIds) : { data: [] };
  const uname = new Map(((us ?? []) as { id: string; name: string | null }[]).map((u) => [u.id, u.name ?? "Professor"]));
  const nm = (id: string | null) => { const s = id ? core.get(id) : null; return s ? arenaName(s.name, s.nickname) : ""; };
  return inScope.map((r) => ({
    id: r.id, studentName: nm(r.studentId), partnerName: r.partnerStudentId ? nm(r.partnerStudentId) : null,
    challengeTitle: storyChallenge(r.challengeId)?.title ?? r.challengeId, doneOn: r.doneOn, by: uname.get(r.confirmedByUserId) ?? "Professor",
  }));
}

/** Grava desafios cumpridos (um registo por aluno). Em par, liga os dois. */
export async function saveChallengeDone(input: {
  challengeId: string;
  entries: { studentId: string; partnerStudentId?: string | null }[];
  doneOn: string;
  lessonId?: string | null;
  confirmedByUserId: string;
}): Promise<{ saved: number; notified: string[] }> {
  const c = db();
  const ch = storyChallenge(input.challengeId);
  if (!ch) throw new Error("Desafio desconhecido.");
  const rows = new Map<string, { studentId: string; challengeId: string; doneOn: string; partnerStudentId: string | null; lessonId: string | null; confirmedByUserId: string }>();
  for (const e of input.entries) {
    rows.set(e.studentId, { studentId: e.studentId, challengeId: ch.id, doneOn: input.doneOn, partnerStudentId: e.partnerStudentId ?? null, lessonId: input.lessonId ?? null, confirmedByUserId: input.confirmedByUserId });
    // O colega também fica com o desafio cumprido.
    if (ch.kind === "par" && e.partnerStudentId && !rows.has(e.partnerStudentId)) {
      rows.set(e.partnerStudentId, { studentId: e.partnerStudentId, challengeId: ch.id, doneOn: input.doneOn, partnerStudentId: e.studentId, lessonId: input.lessonId ?? null, confirmedByUserId: input.confirmedByUserId });
    }
  }
  const list = [...rows.values()];
  if (list.length === 0) return { saved: 0, notified: [] };
  const { data, error } = await c.from("StoryChallengeDone").upsert(list, { onConflict: "studentId,challengeId", ignoreDuplicates: true }).select("studentId");
  if (error) throw new Error(error.message);
  const fresh = ((data ?? []) as { studentId: string }[]).map((r) => r.studentId);
  // Avisa quem acabou de cumprir: o capítulo seguinte abriu (se já tinha vencido o mestre).
  const n = challengeChapter(ch.id);
  const next = n != null ? STORY.find((x) => x.n === n + 1) : null;
  if (fresh.length && next) {
    const { createInAppNotification } = await import("@/lib/notifications/in-app");
    for (const id of fresh) {
      await createInAppNotification(c, {
        studentId: id, type: "GENERAL", href: "/dashboard/fighter/arena/historia",
        title: `🐉 Desafio cumprido: ${ch.title}`,
        body: `Abriu a ${next.title}: ${next.master}, em ${next.place}.`,
      }).catch(() => undefined);
    }
  }
  return { saved: fresh.length, notified: fresh };
}
