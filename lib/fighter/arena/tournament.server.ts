import "server-only";

import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { calculateAge } from "@/lib/fighter-card-age";
import { ARENA_MODALITIES, arenaAgeGroup, isLegend, type ArenaModality } from "./config";
import { arenaName, loadStudentsCore } from "./arena.server";
import { createInAppNotification } from "@/lib/notifications/in-app";
import { isNoTournamentMonth, isReinosMonth } from "./reinos";

/**
 * Torneio do mês da Arena (por pontos).
 * Inscrições do dia 25 ao fim do mês anterior (dezembro de 2026: de 3 a 8); no dia 1 (9) sorteiam-se os pares (16 lutadores com 12 ou
 * mais inscritos, senão 8; menos de 4 = não há torneio). Um só torneio por escola e escalão, com todas
 * as modalidades juntas: cada aluno entra com uma das modalidades que treina e só contam os Pontos de
 * Arena feitos com ela (vitórias a dobrar). Desempate: mais vitórias; depois quem chegou primeiro.
 * Sem tarefas agendadas: a chave avança sozinha quando alguém abre a Arena (como a revelação dos exames).
 */

export const TOURNAMENT_CHAMPION_BONUS = 150;
export const TOURNAMENT_MIN_ENTRIES = 4;
export type AgeGroup = "kids" | "geral";
export type TournamentStatus = "REGISTRATION" | "RUNNING" | "DONE" | "CANCELLED";

function db(): SupabaseClient {
  const c = getAdminClientOrNull().client;
  if (!c) throw new Error("Configuração do servidor em falta.");
  return c;
}

// ------------------------------------------------------------------ datas (hora de Lisboa)

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const monthName = (m0: number) => MONTHS[((m0 % 12) + 12) % 12];

function lisbonOffsetMin(at: Date): number {
  const s = at.toLocaleString("en-US", { timeZone: "Europe/Lisbon", timeZoneName: "shortOffset" });
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(s);
  return m ? Number(m[1]) * 60 + (m[2] ? Math.sign(Number(m[1])) * Number(m[2]) : 0) : 0;
}
/** Meia-noite em Lisboa do dia indicado (o dia pode passar do fim do mês: 32 = dia 1 do seguinte). */
export function lisbonMidnight(y: number, m0: number, day: number): Date {
  const utc = Date.UTC(y, m0, day);
  return new Date(utc - lisbonOffsetMin(new Date(utc)) * 60_000);
}
/** Ano, mês e dia de hoje em Lisboa. */
export function lisbonToday(now = new Date()): { y: number; m0: number; d: number } {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(now).split("-").map(Number);
  return { y: p[0], m0: p[1] - 1, d: p[2] };
}
const lastDay = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
const monthKey = (y: number, m0: number) => `${new Date(Date.UTC(y, m0, 1)).toISOString().slice(0, 10)}`;
const parseMonth = (key: string) => { const [y, m] = key.split("-").map(Number); return { y, m0: m - 1 }; };

/**
 * Meses com calendário próprio (inscrições dentro do próprio mês). O primeiro torneio (dezembro de
 * 2026) abriu a meio do mês: inscrições de 3 a 8, sorteio no dia 9 e fases até 31.
 */
const SPECIAL: Record<string, { regFrom: number; regTo: number; p16: number[][]; p8: number[][] }> = {
  "2026-12-01": { regFrom: 3, regTo: 8, p16: [[9, 14], [15, 20], [21, 26], [27, 31]], p8: [[9, 16], [17, 24], [25, 31]] },
};

/** Fases do mês: [início, fim[ de cada uma. */
export function phaseWindows(y: number, m0: number, size: 8 | 16): { start: Date; end: Date; days: string }[] {
  const L = lastDay(y, m0);
  const sp = SPECIAL[monthKey(y, m0)];
  const ranges = sp ? (size === 16 ? sp.p16 : sp.p8) : size === 16 ? [[1, 8], [9, 16], [17, 23], [24, L]] : [[1, 10], [11, 20], [21, L]];
  return ranges.map(([a, b]) => ({ start: lisbonMidnight(y, m0, a), end: lisbonMidnight(y, m0, b + 1), days: `${a}–${b}` }));
}
export function roundLabel(round: number, total: number): string {
  const fromEnd = total - round;
  return fromEnd === 0 ? "Final" : fromEnd === 1 ? "Meias-finais" : fromEnd === 2 ? "Quartos de final" : "Oitavos de final";
}

/** Dia do sorteio (início da 1.ª fase) do torneio desse mês. */
export const drawDay = (y: number, m0: number) => SPECIAL[monthKey(y, m0)]?.p8[0][0] ?? 1;

/**
 * Inscrições abertas: devolve o mês do torneio, o último dia de inscrição e o dia do sorteio.
 * Normalmente do dia 25 ao fim do mês (para o mês seguinte); nos meses especiais, dentro do mês.
 */
export function registrationMonth(now = new Date()): { y: number; m0: number; closesDay: number; drawDay: number } | null {
  const t = lisbonToday(now);
  const sp = SPECIAL[monthKey(t.y, t.m0)];
  if (sp && t.d >= sp.regFrom && t.d <= sp.regTo) return { y: t.y, m0: t.m0, closesDay: sp.regTo, drawDay: drawDay(t.y, t.m0) };
  if (t.d < 25) return null;
  const next = t.m0 === 11 ? { y: t.y + 1, m0: 0 } : { y: t.y, m0: t.m0 + 1 };
  // Meses dos Reinos não têm inscrição (quem joga, entra); há meses sem torneio.
  if (isReinosMonth(next.y, next.m0) || isNoTournamentMonth(next.y, next.m0)) return null;
  return { ...next, closesDay: lastDay(t.y, t.m0), drawDay: drawDay(next.y, next.m0) };
}

// ------------------------------------------------------------------ tipos

type TournamentRow = { id: string; schoolId: string; ageGroup: AgeGroup; month: string; status: TournamentStatus; size: 8 | 16 | null; championStudentId: string | null };
type MatchRow = { id: string; tournamentId: string; round: number; slot: number; aStudentId: string | null; bStudentId: string | null; startsAt: string; endsAt: string; aScore: number | null; bScore: number | null; winnerStudentId: string | null };

export type TournamentSide = { studentId: string; name: string; score: number; me: boolean; modality: ArenaModality } | null;
export type TournamentMatchView = { id: string; round: number; slot: number; a: TournamentSide; b: TournamentSide; winnerId: string | null; live: boolean };
export type TournamentView = {
  id: string; ageGroup: AgeGroup;
  /** Dia do sorteio (início da 1.ª fase). */
  drawDay: number;
  /** Modalidade com que entrei (null = não estou inscrito). */
  myModality: ArenaModality | null; monthLabel: string; status: TournamentStatus;
  size: number | null; totalRounds: number; currentRound: number | null;
  rounds: { round: number; label: string; days: string; matches: TournamentMatchView[] }[];
  /** O meu confronto da fase em curso (com os pontos em direto). */
  myMatch: (TournamentMatchView & { label: string; endsAt: string; daysLeft: number }) | null;
  /** Fui eliminado / sou campeão / ainda estou em prova. */
  myState: "in" | "out" | "champion" | "none";
  championName: string | null;
  entries: number;
  /** Todos os inscritos com a modalidade com que entraram. */
  entrants: TournamentEntrant[];
};

// ------------------------------------------------------------------ inscrição

export async function studentContext(studentId: string) {
  const core = (await loadStudentsCore([studentId])).get(studentId);
  if (!core?.schoolId) return null;
  return { schoolId: core.schoolId, ageGroup: arenaAgeGroup(calculateAge(core.dateOfBirth)) as AgeGroup, status: core.status };
}

const CODE_TO_ARENA: Record<string, ArenaModality[]> = {
  MUAY_THAI: ["muaythai"], MTKIDS: ["muaythai"], KICKBOXING: ["muaythai"],
  BOXING: ["boxe"], BJJ: ["bjj"], BJJKIDS: ["bjj"], MMA: ["muaythai", "boxe", "bjj"],
};
/** Modalidades da Arena que o aluno treina (pelo plano e modalidades extra). Se não der para saber, todas. */
export async function trainedArenaModalities(studentId: string): Promise<ArenaModality[]> {
  const all = ARENA_MODALITIES.map((m) => m.id);
  const c = db();
  const { data: s } = await c.from("Student").select("planId, primaryModality, secondaryModality, extraModalities").eq("id", studentId).maybeSingle();
  if (!s) return all;
  const st = s as { planId: string | null; primaryModality: string | null; secondaryModality: string | null; extraModalities: string[] | null };
  const { data: plan } = st.planId ? await c.from("Plan").select("modalityScope").eq("id", st.planId).maybeSingle() : { data: null };
  const scope = (plan as { modalityScope: string | null } | null)?.modalityScope ?? "NONE";
  const codes = [
    ...(scope === "SINGLE" || scope === "DUAL" ? [st.primaryModality] : []),
    ...(scope === "DUAL" ? [st.secondaryModality] : []),
    ...(st.extraModalities ?? []),
  ].filter(Boolean) as string[];
  if (scope !== "SINGLE" && scope !== "DUAL" && codes.length === 0) return all;
  const set = new Set(codes.flatMap((c2) => CODE_TO_ARENA[c2.trim().toUpperCase()] ?? []));
  const out = all.filter((m) => set.has(m));
  return out.length ? out : all;
}

async function getOrCreateTournament(schoolId: string, ageGroup: AgeGroup, month: string): Promise<TournamentRow | null> {
  const c = db();
  const find = () => c.from("ArenaTournament").select("*").eq("schoolId", schoolId).eq("ageGroup", ageGroup).eq("month", month).maybeSingle();
  const { data } = await find();
  if (data) return data as TournamentRow;
  await c.from("ArenaTournament").upsert({ schoolId, ageGroup, month }, { onConflict: "schoolId,ageGroup,month", ignoreDuplicates: true });
  return ((await find()).data as TournamentRow | null) ?? null;
}

/** Inscreve com a modalidade escolhida (ou muda de modalidade); null = sair do torneio. */
export async function enrollInTournament(studentId: string, modality: ArenaModality | null): Promise<{ ok: boolean; error?: string }> {
  if (modality && !ARENA_MODALITIES.some((m) => m.id === modality)) return { ok: false, error: "Modalidade inválida." };
  if (isLegend(studentId)) return { ok: false, error: "As Lendas não entram no torneio." };
  const reg = registrationMonth();
  if (!reg) return { ok: false, error: "As inscrições abrem no dia 25." };
  const ctx = await studentContext(studentId);
  if (!ctx || ctx.status !== "ATIVO") return { ok: false, error: "Só alunos ativos podem entrar no torneio." };
  if (modality && !(await trainedArenaModalities(studentId)).includes(modality)) return { ok: false, error: "Só podes entrar com uma modalidade que treinas." };
  const t = await getOrCreateTournament(ctx.schoolId, ctx.ageGroup, monthKey(reg.y, reg.m0));
  if (!t || t.status !== "REGISTRATION") return { ok: false, error: "As inscrições deste torneio já fecharam." };
  const c = db();
  const { error } = modality
    ? await c.from("ArenaTournamentEntry").upsert({ tournamentId: t.id, studentId, modality }, { onConflict: "tournamentId,studentId" })
    : await c.from("ArenaTournamentEntry").delete().eq("tournamentId", t.id).eq("studentId", studentId);
  if (error) { console.error("[arena] enroll:", error.message); return { ok: false, error: "Não foi possível guardar a inscrição." }; }
  return { ok: true };
}

export type TournamentRegistrationState = {
  monthLabel: string; closesDay: number; drawDay: number; count: number;
  /** Modalidade com que estou inscrito (null = não estou). */
  enrolled: ArenaModality | null;
  /** Modalidades que posso escolher (as que treino). */
  options: { id: ArenaModality; name: string; icon: string }[];
  /** Torneio já criado (há pelo menos uma inscrição). */
  tournamentId: string | null;
  /** Lendas: só acompanham (sem inscrição). */
  spectator: boolean;
  /** Quem já se inscreveu (por ordem de chegada). */
  entrants: TournamentEntrant[];
};
export type TournamentEntrant = { studentId: string; name: string; modality: ArenaModality; me: boolean };
/** Estado das inscrições (dia 25 ao fim do mês) para o aluno. */
export async function loadRegistration(studentId: string): Promise<TournamentRegistrationState | null> {
  const reg = registrationMonth();
  if (!reg) return null;
  const spectator = isLegend(studentId);
  const ctx = await studentContext(studentId);
  if (!ctx || (!spectator && ctx.status !== "ATIVO")) return null;
  const c = db();
  // Cria já o torneio (vazio) para se poder ver a chave e as datas antes da primeira inscrição.
  const [tour, trained] = await Promise.all([
    getOrCreateTournament(ctx.schoolId, ctx.ageGroup, monthKey(reg.y, reg.m0)),
    trainedArenaModalities(studentId),
  ]);
  const tid = tour?.id;
  const { data: entries } = tid ? await c.from("ArenaTournamentEntry").select("studentId, modality").eq("tournamentId", tid).order("createdAt") : { data: [] };
  const rows = (entries ?? []) as { studentId: string; modality: ArenaModality }[];
  const core = await loadStudentsCore(rows.map((r) => r.studentId));
  return {
    tournamentId: tid ?? null,
    spectator,
    entrants: rows.map((r) => { const s = core.get(r.studentId); return { studentId: r.studentId, name: s ? arenaName(s.name, s.nickname) : "Fighter", modality: r.modality, me: r.studentId === studentId }; }),
    monthLabel: monthName(reg.m0),
    closesDay: reg.closesDay,
    drawDay: reg.drawDay,
    count: rows.length,
    enrolled: rows.find((r) => r.studentId === studentId)?.modality ?? null,
    options: spectator ? [] : ARENA_MODALITIES.filter((m) => trained.includes(m.id)).map((m) => ({ id: m.id, name: m.name, icon: m.icon })),
  };
}

// ------------------------------------------------------------------ pontos de cada fase

type Score = { score: number; wins: number; lastAt: string | null };
/** Pontos de cada um na fase, só com a modalidade com que entrou no torneio. */
async function phaseScores(ids: string[], modOf: Map<string, ArenaModality>, start: string, end: string): Promise<Map<string, Score>> {
  const out = new Map<string, Score>(ids.map((id) => [id, { score: 0, wins: 0, lastAt: null }]));
  if (ids.length === 0) return out;
  const { data } = await db().from("ArenaMatch").select("studentId, won, points, createdAt, modality")
    .in("studentId", ids).gte("createdAt", start).lt("createdAt", end).gt("points", 0).order("createdAt").limit(5000);
  for (const r of (data ?? []) as { studentId: string; won: boolean; points: number; createdAt: string; modality: ArenaModality }[]) {
    if (r.modality !== (modOf.get(r.studentId) ?? "muaythai")) continue;
    const s = out.get(r.studentId)!;
    s.score += r.points * (r.won ? 2 : 1);
    if (r.won) s.wins++;
    s.lastAt = r.createdAt;
  }
  return out;
}
function decide(a: string, b: string, sa: Score, sb: Score): string {
  if (sa.score !== sb.score) return sa.score > sb.score ? a : b;
  if (sa.wins !== sb.wins) return sa.wins > sb.wins ? a : b;
  if (sa.lastAt && sb.lastAt && sa.lastAt !== sb.lastAt) return sa.lastAt < sb.lastAt ? a : b;
  return a;
}

// ------------------------------------------------------------------ avanço da chave

// ------------------------------------------------------------------ avisos (notificação + push)

/** «nos quartos de final», «nas meias-finais», «na final». */
function roundIn(round: number, total: number): string {
  const l = roundLabel(round, total).toLowerCase();
  return l === "final" ? "na final" : l.startsWith("meias") ? `nas ${l}` : `nos ${l}`;
}
const tourHref = (id: string) => `/dashboard/fighter/arena/torneio/${id}`;
async function namesOf(ids: (string | null)[]): Promise<Map<string, string>> {
  const core = await loadStudentsCore([...new Set(ids.filter(Boolean) as string[])]);
  return new Map([...core.values()].map((s) => [s.id, arenaName(s.name, s.nickname)]));
}
async function notify(studentId: string, title: string, body: string, href: string) {
  try { await createInAppNotification(db(), { studentId, type: "GENERAL", title, body, href }); }
  catch (e) { console.error("[arena] aviso:", e instanceof Error ? e.message : e); }
}
/** Avisa os dois lados de cada confronto novo (sorteio ou fase seguinte). */
async function notifyPairs(t: TournamentRow, rows: { round: number; aStudentId: string | null; bStudentId: string | null; endsAt: string }[], total: number) {
  if (rows.length === 0) return;
  const { m0 } = parseMonth(t.month);
  const names = await namesOf(rows.flatMap((r) => [r.aStudentId, r.bStudentId]));
  for (const r of rows) {
    const until = new Date(new Date(r.endsAt).getTime() - 1).toLocaleDateString("pt-PT", { day: "numeric", timeZone: "Europe/Lisbon" });
    for (const [me, op] of [[r.aStudentId, r.bStudentId], [r.bStudentId, r.aStudentId]] as const) {
      if (!me) continue;
      const first = r.round === 1;
      if (!op) await notify(me, `🏆 Torneio de ${monthName(m0)}: passas sem adversário ${roundIn(r.round, total)}`, "Avanças diretamente para a fase seguinte.", tourHref(t.id));
      else await notify(
        me,
        first ? `🏆 Sorteio feito! ${roundIn(r.round, total)[0].toUpperCase()}${roundIn(r.round, total).slice(1)} contra ${names.get(op) ?? "um colega"}` : `🏆 Passaste! Agora ${roundIn(r.round, total)} contra ${names.get(op) ?? "um colega"}`,
        `Passa quem fizer mais Pontos de Arena até dia ${until}. As vitórias contam a dobrar.`,
        tourHref(t.id),
      );
    }
  }
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

async function entryModalities(tournamentId: string): Promise<Map<string, ArenaModality>> {
  const { data } = await db().from("ArenaTournamentEntry").select("studentId, modality").eq("tournamentId", tournamentId);
  return new Map(((data ?? []) as { studentId: string; modality: ArenaModality }[]).map((r) => [r.studentId, r.modality]));
}

/** Faz avançar o torneio até ao momento atual (sorteio, fecho de fases, campeão). Idempotente. */
export async function syncTournament(t: TournamentRow, now = new Date()): Promise<TournamentRow> {
  const c = db();
  const { y, m0 } = parseMonth(t.month);
  if (t.status === "DONE" || t.status === "CANCELLED") return t;
  if (t.status === "REGISTRATION") {
    if (now < lisbonMidnight(y, m0, drawDay(y, m0))) return t;
    const { data: e } = await c.from("ArenaTournamentEntry").select("studentId, createdAt").eq("tournamentId", t.id).order("createdAt");
    const entries = ((e ?? []) as { studentId: string }[]).map((r) => r.studentId).filter((id) => !isLegend(id));
    if (entries.length < TOURNAMENT_MIN_ENTRIES) {
      const { data: upd } = await c.from("ArenaTournament").update({ status: "CANCELLED" }).eq("id", t.id).eq("status", "REGISTRATION").select("id");
      if (upd?.length) for (const id of entries) await notify(id, `Torneio de ${monthName(m0)} cancelado`, `Houve menos de ${TOURNAMENT_MIN_ENTRIES} inscritos. As inscrições do próximo abrem no dia 25.`, "/dashboard/fighter/arena");
      return { ...t, status: "CANCELLED" };
    }
    const size: 8 | 16 = entries.length >= 12 ? 16 : 8;
    const players = shuffle(entries.slice(0, size));
    const pairs = size / 2, byes = size - players.length;
    const w = phaseWindows(y, m0, size)[0];
    // Os isentos ficam espalhados: cada par tem no máximo um lugar vazio.
    const slots: [string, string | null][] = [];
    let i = 0;
    for (let p = 0; p < pairs; p++) slots.push(p < byes ? [players[i++], null] : [players[i++], players[i++]]);
    const rows = shuffle(slots).map(([a, b], slot) => ({
      tournamentId: t.id, round: 1, slot, aStudentId: a, bStudentId: b, startsAt: w.start.toISOString(), endsAt: w.end.toISOString(), winnerStudentId: b ? null : a,
    }));
    const { error } = await c.from("ArenaTournamentMatch").upsert(rows, { onConflict: "tournamentId,round,slot", ignoreDuplicates: true });
    if (error) { console.error("[arena] draw:", error.message); return t; }
    const { data: upd } = await c.from("ArenaTournament").update({ status: "RUNNING", size }).eq("id", t.id).eq("status", "REGISTRATION").select("id");
    t = { ...t, status: "RUNNING", size };
    if (upd?.length) {
      // Lê a chave gravada (se dois pedidos sortearam ao mesmo tempo, vale a que ficou na base de dados).
      const { data: drawn } = await c.from("ArenaTournamentMatch").select("round, aStudentId, bStudentId, endsAt").eq("tournamentId", t.id).eq("round", 1);
      await notifyPairs(t, (drawn ?? []) as MatchRow[], phaseWindows(y, m0, size).length);
    }
  }
  if (t.status !== "RUNNING" || !t.size) return t;
  const modOf = await entryModalities(t.id);
  const windows = phaseWindows(y, m0, t.size);
  const totalRounds = windows.length;
  for (let round = 1; round <= totalRounds; round++) {
    const { data } = await c.from("ArenaTournamentMatch").select("*").eq("tournamentId", t.id).eq("round", round).order("slot");
    const matches = (data ?? []) as MatchRow[];
    if (matches.length === 0) return t;
    // Fecha os confrontos cuja fase acabou.
    for (const m of matches) {
      if (m.winnerStudentId || now < new Date(m.endsAt)) continue;
      const a = m.aStudentId, b = m.bStudentId;
      if (!a || !b) { m.winnerStudentId = a ?? b; }
      else {
        const sc = await phaseScores([a, b], modOf, m.startsAt, m.endsAt);
        m.aScore = sc.get(a)!.score; m.bScore = sc.get(b)!.score;
        m.winnerStudentId = decide(a, b, sc.get(a)!, sc.get(b)!);
      }
      const { data: closed } = await c.from("ArenaTournamentMatch").update({ aScore: m.aScore, bScore: m.bScore, winnerStudentId: m.winnerStudentId }).eq("id", m.id).is("winnerStudentId", null).select("id");
      const loser = a && b ? (m.winnerStudentId === a ? b : a) : null;
      if (closed?.length && loser) {
        const names = await namesOf([m.winnerStudentId]);
        const mine = loser === a ? m.aScore : m.bScore, theirs = loser === a ? m.bScore : m.aScore;
        await notify(
          loser,
          round === totalRounds ? `🥈 És vice-campeão do torneio de ${monthName(m0)}!` : `Ficaste ${roundIn(round, totalRounds)} do torneio`,
          `${names.get(m.winnerStudentId!) ?? "O teu adversário"} fez ${theirs} pontos e tu ${mine}. No próximo mês há mais: as inscrições abrem no dia 25.`,
          tourHref(t.id),
        );
      }
    }
    if (matches.some((m) => !m.winnerStudentId)) return t;
    if (round === totalRounds) {
      const champ = matches[0].winnerStudentId;
      const { data: upd } = await c.from("ArenaTournament").update({ status: "DONE", championStudentId: champ }).eq("id", t.id).eq("status", "RUNNING").select("id");
      if (upd?.length && champ) await notify(champ, `🏆 És o campeão do torneio de ${monthName(m0)}!`, `Ganhaste o troféu e +${TOURNAMENT_CHAMPION_BONUS} pontos no ranking do mês.`, tourHref(t.id));
      return { ...t, status: "DONE", championStudentId: champ };
    }
    // Cria a fase seguinte (se ainda não existir).
    const w = windows[round];
    const next = [];
    for (let s = 0; s < matches.length / 2; s++) {
      const a = matches[s * 2].winnerStudentId, b = matches[s * 2 + 1]?.winnerStudentId ?? null;
      next.push({ tournamentId: t.id, round: round + 1, slot: s, aStudentId: a, bStudentId: b, startsAt: w.start.toISOString(), endsAt: w.end.toISOString(), winnerStudentId: a && b ? null : a ?? b });
    }
    // Só os confrontos que este pedido criou voltam (os repetidos são ignorados): avisa-os uma vez.
    const { data: created } = await c.from("ArenaTournamentMatch").upsert(next, { onConflict: "tournamentId,round,slot", ignoreDuplicates: true }).select("round, aStudentId, bStudentId, endsAt");
    await notifyPairs(t, (created ?? []) as MatchRow[], totalRounds);
  }
  return t;
}

/**
 * Tarefa diária: faz avançar os torneios em curso (mesmo sem ninguém abrir a Arena) e, a 2 dias do
 * fim de cada fase, avisa quem vai atrás no seu confronto.
 */
export async function runTournamentDaily(now = new Date()): Promise<{ synced: number; reminded: number }> {
  const c = db();
  const t = lisbonToday(now);
  const prev = new Date(Date.UTC(t.y, t.m0 - 1, 1));
  const { data } = await c.from("ArenaTournament").select("*").eq("format", "KNOCKOUT").in("status", ["REGISTRATION", "RUNNING"])
    .in("month", [monthKey(t.y, t.m0), monthKey(prev.getUTCFullYear(), prev.getUTCMonth())]);
  let synced = 0, reminded = 0;
  for (const row of (data ?? []) as TournamentRow[]) {
    const s = await syncTournament(row, now);
    synced++;
    if (s.status !== "RUNNING" || !s.size) continue;
    const { data: ms } = await c.from("ArenaTournamentMatch").select("*").eq("tournamentId", s.id).is("winnerStudentId", null).lte("startsAt", now.toISOString()).gt("endsAt", now.toISOString());
    const live = ((ms ?? []) as MatchRow[]).filter((m) => m.aStudentId && m.bStudentId && Math.ceil((new Date(m.endsAt).getTime() - now.getTime()) / 86_400_000) === 2);
    if (live.length === 0) continue;
    const modOf = await entryModalities(s.id);
    const total = phaseWindows(parseMonth(s.month).y, parseMonth(s.month).m0, s.size).length;
    for (const m of live) {
      const a = m.aStudentId!, b = m.bStudentId!;
      const sc = await phaseScores([a, b], modOf, m.startsAt, m.endsAt);
      const sa = sc.get(a)!.score, sb = sc.get(b)!.score;
      if (sa === sb) continue;
      const behind = sa < sb ? a : b, gap = Math.abs(sa - sb);
      const href = tourHref(s.id);
      // Uma vez por fase (se a tarefa correr duas vezes no mesmo dia, não repete).
      const { count } = await c.from("Notification").select("id", { count: "exact", head: true }).eq("studentId", behind).eq("href", href).gte("created_at", m.startsAt).like("title", "%pontos atrás%");
      if ((count ?? 0) > 0) continue;
      await notify(behind, `⏳ Estás ${gap} pontos atrás ${roundIn(m.round, total)}`, "Faltam 2 dias para fechar a fase. Uma vitória vale o dobro: vai à Arena!", href);
      reminded++;
    }
  }
  return { synced, reminded };
}

// ------------------------------------------------------------------ leitura

function toView(t: TournamentRow, matches: MatchRow[], live: Map<string, Score>, names: Map<string, string>, studentId: string, modOf: Map<string, ArenaModality>, now = new Date()): TournamentView {
  const { y, m0 } = parseMonth(t.month);
  // Antes do sorteio mostra a chave prevista (16 com 12 ou mais inscritos, senão 8), ainda vazia.
  const windows = t.size ? phaseWindows(y, m0, t.size) : t.status === "REGISTRATION" ? phaseWindows(y, m0, modOf.size >= 12 ? 16 : 8) : [];
  const totalRounds = windows.length;
  const side = (id: string | null, stored: number | null, isLive: boolean): TournamentSide =>
    id ? { studentId: id, name: names.get(id) ?? "Fighter", score: isLive ? live.get(id)?.score ?? 0 : stored ?? 0, me: id === studentId, modality: modOf.get(id) ?? "muaythai" } : null;
  const rounds = windows.map((w, i) => {
    const round = i + 1;
    return {
      round, label: roundLabel(round, totalRounds), days: w.days,
      matches: matches.filter((m) => m.round === round).sort((a, b) => a.slot - b.slot).map((m): TournamentMatchView => {
        const isLive = !m.winnerStudentId && now >= new Date(m.startsAt) && now < new Date(m.endsAt);
        return { id: m.id, round, slot: m.slot, a: side(m.aStudentId, m.aScore, isLive), b: side(m.bStudentId, m.bScore, isLive), winnerId: m.winnerStudentId, live: isLive };
      }),
    };
  });
  const current = rounds.find((r) => r.matches.some((m) => m.live)) ?? null;
  const mine = current?.matches.find((m) => m.a?.me || m.b?.me) ?? null;
  const myMatchRow = mine ? matches.find((m) => m.id === mine.id)! : null;
  const inAny = matches.some((m) => m.aStudentId === studentId || m.bStudentId === studentId);
  const lostAny = matches.some((m) => m.winnerStudentId && m.winnerStudentId !== studentId && (m.aStudentId === studentId || m.bStudentId === studentId));
  return {
    id: t.id, ageGroup: t.ageGroup, drawDay: drawDay(y, m0), myModality: modOf.get(studentId) ?? null,
    monthLabel: monthName(m0), status: t.status, size: t.size, totalRounds, currentRound: current?.round ?? null, rounds,
    myMatch: mine && myMatchRow ? { ...mine, label: roundLabel(mine.round, totalRounds), endsAt: myMatchRow.endsAt, daysLeft: Math.max(0, Math.ceil((new Date(myMatchRow.endsAt).getTime() - now.getTime()) / 86_400_000)) } : null,
    myState: t.championStudentId === studentId ? "champion" : !inAny ? "none" : lostAny ? "out" : "in",
    championName: t.championStudentId ? names.get(t.championStudentId) ?? "Fighter" : null,
    entries: modOf.size,
    entrants: [...modOf.entries()].map(([id, mod]) => ({ studentId: id, name: names.get(id) ?? "Fighter", modality: mod, me: id === studentId })),
  };
}

async function buildViews(rows: TournamentRow[], studentId: string): Promise<TournamentView[]> {
  if (rows.length === 0) return [];
  const c = db();
  const synced = [];
  for (const r of rows) synced.push(await syncTournament(r));
  const ids = synced.map((t) => t.id);
  const [{ data: m }, { data: e }] = await Promise.all([
    c.from("ArenaTournamentMatch").select("*").in("tournamentId", ids),
    c.from("ArenaTournamentEntry").select("tournamentId, studentId, modality").in("tournamentId", ids),
  ]);
  const matches = (m ?? []) as MatchRow[];
  const entries = (e ?? []) as { tournamentId: string; studentId: string; modality: ArenaModality }[];
  const people = new Set<string>();
  for (const x of matches) { if (x.aStudentId) people.add(x.aStudentId); if (x.bStudentId) people.add(x.bStudentId); }
  for (const t of synced) if (t.championStudentId) people.add(t.championStudentId);
  for (const x of entries) people.add(x.studentId);
  const core = await loadStudentsCore([...people]);
  const names = new Map([...core.values()].map((s) => [s.id, arenaName(s.name, s.nickname)]));
  const now = new Date();
  const views: TournamentView[] = [];
  for (const t of synced) {
    const tm = matches.filter((x) => x.tournamentId === t.id);
    const modOf = new Map(entries.filter((x) => x.tournamentId === t.id).map((x) => [x.studentId, x.modality]));
    const liveRows = tm.filter((x) => !x.winnerStudentId && now >= new Date(x.startsAt) && now < new Date(x.endsAt));
    const live = new Map<string, Score>();
    for (const x of liveRows) {
      const ids2 = [x.aStudentId, x.bStudentId].filter(Boolean) as string[];
      for (const [k, v] of await phaseScores(ids2, modOf, x.startsAt, x.endsAt)) live.set(k, v);
    }
    views.push(toView(t, tm, live, names, studentId, modOf, now));
  }
  return views;
}

/** Torneio deste mês da escola e escalão do aluno (lista com 0 ou 1). */
export async function loadCurrentTournaments(studentId: string): Promise<TournamentView[]> {
  const ctx = await studentContext(studentId);
  if (!ctx) return [];
  const t = lisbonToday();
  const { data } = await db().from("ArenaTournament").select("*").eq("schoolId", ctx.schoolId).eq("ageGroup", ctx.ageGroup).eq("month", monthKey(t.y, t.m0)).eq("format", "KNOCKOUT");
  const views = await buildViews((data ?? []) as TournamentRow[], studentId);
  return views.filter((v) => v.status !== "REGISTRATION").sort((a, b) => Number(b.myState !== "none") - Number(a.myState !== "none"));
}

export async function loadTournament(id: string, studentId: string): Promise<TournamentView | null> {
  const ctx = await studentContext(studentId);
  if (!ctx) return null;
  const { data } = await db().from("ArenaTournament").select("*").eq("id", id).eq("schoolId", ctx.schoolId).maybeSingle();
  if (!data) return null;
  return (await buildViews([data as TournamentRow], studentId))[0] ?? null;
}

/** Quantos torneios o aluno já ganhou (troféus no Fighter). */
export async function countChampionships(studentId: string): Promise<number> {
  const { count } = await db().from("ArenaTournament").select("id", { count: "exact", head: true }).eq("championStudentId", studentId);
  return count ?? 0;
}

// ------------------------------------------------------------------ ranking do mês

export type RankingRow = { pos: number; studentId: string; name: string; points: number; me: boolean };
export async function loadMonthlyRanking(opts: { studentId: string; schoolId: string | null; modality: ArenaModality; ageGroup: AgeGroup; y: number; m0: number }): Promise<{ rows: RankingRow[]; mine: RankingRow | null }> {
  const c = db();
  const start = lisbonMidnight(opts.y, opts.m0, 1).toISOString();
  const end = lisbonMidnight(opts.y, opts.m0 + 1, 1).toISOString();
  let q = c.from("ArenaMatch").select("studentId, points").eq("modality", opts.modality).gte("createdAt", start).lt("createdAt", end).gt("points", 0).limit(20000);
  if (opts.schoolId) q = q.eq("schoolId", opts.schoolId);
  let tq = c.from("ArenaTournament").select("id, championStudentId").eq("ageGroup", opts.ageGroup).eq("month", monthKey(opts.y, opts.m0)).eq("status", "DONE");
  if (opts.schoolId) tq = tq.eq("schoolId", opts.schoolId);
  const [{ data }, { data: done }] = await Promise.all([q, tq]);
  // O bónus do campeão conta no ranking da modalidade com que entrou no torneio.
  const doneRows = ((done ?? []) as { id: string; championStudentId: string | null }[]).filter((t) => t.championStudentId);
  const { data: champEntries } = doneRows.length
    ? await c.from("ArenaTournamentEntry").select("tournamentId, studentId, modality").in("tournamentId", doneRows.map((t) => t.id))
    : { data: [] };
  const champs = doneRows.filter((t) => ((champEntries ?? []) as { tournamentId: string; studentId: string; modality: string }[])
    .some((e) => e.tournamentId === t.id && e.studentId === t.championStudentId && e.modality === opts.modality));
  const totals = new Map<string, number>();
  for (const r of (data ?? []) as { studentId: string; points: number }[]) if (!isLegend(r.studentId)) totals.set(r.studentId, (totals.get(r.studentId) ?? 0) + r.points);
  for (const t of champs) if (t.championStudentId) totals.set(t.championStudentId, (totals.get(t.championStudentId) ?? 0) + TOURNAMENT_CHAMPION_BONUS);
  const core = await loadStudentsCore([...totals.keys()]);
  const sorted = [...totals.entries()]
    .filter(([id]) => { const s = core.get(id); return !!s && arenaAgeGroup(calculateAge(s.dateOfBirth)) === opts.ageGroup; })
    .sort((a, b) => b[1] - a[1]);
  const rows = sorted.map(([id, points], i): RankingRow => { const s = core.get(id)!; return { pos: i + 1, studentId: id, name: arenaName(s.name, s.nickname), points, me: id === opts.studentId }; });
  return { rows, mine: rows.find((r) => r.me) ?? null };
}
