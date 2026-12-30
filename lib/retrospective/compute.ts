import { categoryToGeneralDimension, dimensionCodeToGeneralDimension, GENERAL_PERFORMANCE_AXES, type GeneralPerformanceAxisId, type ModalityConfig } from "@/lib/performance-utils";

/** Contas da retrospetiva, sem base de dados (testáveis). Datas sempre em yyyy-MM-dd. */

export type RetroAttendance = { date: string; modality: string; startTime: string; endTime: string; rpe: number | null };
export type RetroSlot = { weekday: number; time: string; count: number };
export type RetroTraining = {
  classes: number;
  hours: number;
  dates: string[];
  modality: string;
  modalityClasses: number;
  slot: RetroSlot;
  bestStreak: number;
  hardest: { date: string; rpe: number } | null;
};

/** Duração média de um treino, para aulas com horário inválido. */
const DEFAULT_MINUTES = 105;

export function lessonMinutes(start: string, end: string): number {
  const min = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
  const d = min(end) - min(start);
  return Number.isFinite(d) && d > 0 ? d : DEFAULT_MINUTES;
}

/** 1 = segunda … 7 = domingo. */
export function weekdayOf(ymd: string): number {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay() || 7;
}

export function mondayOf(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (weekdayOf(ymd) - 1));
  return d.toISOString().slice(0, 10);
}

function countBy<T>(rows: T[], key: (r: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Maior número de semanas seguidas (segunda a domingo) com pelo menos um treino. */
export function longestWeekStreak(dates: string[]): number {
  const weeks = [...new Set(dates.map(mondayOf))].sort();
  let best = 0, run = 0, prev = 0;
  for (const w of weeks) {
    const t = Date.parse(`${w}T12:00:00Z`);
    run = t - prev === 7 * 86_400_000 ? run + 1 : 1;
    prev = t;
    best = Math.max(best, run);
  }
  return best;
}

export function topSlots(rows: Pick<RetroAttendance, "date" | "startTime">[], n: number): RetroSlot[] {
  return countBy(rows, (r) => `${weekdayOf(r.date)}|${r.startTime.slice(0, 5)}`)
    .slice(0, n)
    .map(([k, count]) => { const [d, time] = k.split("|"); return { weekday: Number(d), time, count }; });
}

export function totalHours(rows: Pick<RetroAttendance, "startTime" | "endTime">[]): number {
  return Math.round(rows.reduce((s, r) => s + lessonMinutes(r.startTime, r.endTime), 0) / 60);
}

export function computeTraining(rows: RetroAttendance[]): RetroTraining | null {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const [modality, modalityClasses] = countBy(sorted, (r) => r.modality)[0];
  const hardest = sorted.reduce<RetroTraining["hardest"]>((best, r) => (r.rpe != null && (!best || r.rpe > best.rpe) ? { date: r.date, rpe: r.rpe } : best), null);
  return {
    classes: sorted.length,
    hours: totalHours(sorted),
    dates: sorted.map((r) => r.date),
    modality,
    modalityClasses,
    slot: topSlots(sorted, 1)[0],
    bestStreak: longestWeekStreak(sorted.map((r) => r.date)),
    hardest,
  };
}

/* ---------- Rivais ---------- */

/** Colega com quem partilhou aulas: treinos juntos e total de treinos dele no ano. */
export type RetroMate = { id: string; shared: number; total: number };

/** Menos do que isto não é rivalidade, é coincidência. */
export const RIVAL_MIN_SHARED = 5;

/**
 * Os colegas com quem mais treinou. Entre quem tem números próximos (até 20% do primeiro) ganha
 * aquele cujos treinos mais coincidem com os do aluno; senão, os mais assíduos da escola seriam
 * os rivais de toda a gente.
 */
export function pickRivals(myClasses: number, mates: RetroMate[], count = 2): RetroMate[] {
  const match = (m: RetroMate) => m.shared / Math.max(1, myClasses + m.total - m.shared);
  let pool = mates.filter((m) => m.shared >= RIVAL_MIN_SHARED);
  const out: RetroMate[] = [];
  while (out.length < count && pool.length > 0) {
    const top = Math.max(...pool.map((m) => m.shared));
    const best = pool.filter((m) => m.shared >= top * 0.8).sort((a, b) => match(b) - match(a) || b.shared - a.shared || a.id.localeCompare(b.id))[0];
    out.push(best);
    pool = pool.filter((m) => m !== best);
  }
  return out.sort((a, b) => b.shared - a.shared);
}

/* ---------- Performance ---------- */

export type RetroEvaluation = { date: string; modality: string | null; scores: Record<string, number> | null };
export type RetroPerformance = {
  axes: { id: GeneralPerformanceAxisId; now: number; before: number | null }[];
  firstDate: string | null;
  lastDate: string;
  /** Eixo que mais subiu (null = sem comparação ou sem subida). */
  improved: { id: GeneralPerformanceAxisId; diff: number } | null;
  strongest: GeneralPerformanceAxisId;
  focus: GeneralPerformanceAxisId;
};

const round1 = (v: number) => Math.round(v * 10) / 10;
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** Subidas mais pequenas do que isto não se anunciam. */
const MIN_IMPROVEMENT = 0.3;

function axisOf(criterion: string, cfg: ModalityConfig): GeneralPerformanceAxisId | null {
  const code = cfg.criterionToDimensionCode?.get(criterion), name = cfg.criterionToCategory.get(criterion);
  return (code ? dimensionCodeToGeneralDimension(code) : null) ?? (name ? categoryToGeneralDimension(name) : null);
}

/** Notas 1–10 por critério, agrupadas por eixo. Só o que foi mesmo avaliado: não inventa notas. */
function byAxis(scores: Map<string, number>, cfg: ModalityConfig) {
  const out = new Map<GeneralPerformanceAxisId, Map<string, number>>();
  for (const [id, v] of scores) {
    const axis = axisOf(id, cfg);
    if (axis) out.set(axis, (out.get(axis) ?? new Map<string, number>()).set(id, v));
  }
  return out;
}

/**
 * Como o aluno começou e como acabou o ano, na modalidade mais avaliada. Uma avaliação parcial só
 * atualiza os critérios que traz, e a evolução compara apenas critérios avaliados nas duas alturas.
 * Precisa de 3 eixos para desenhar o radar.
 */
export function computePerformance(evals: RetroEvaluation[], configs: Map<string, ModalityConfig>): RetroPerformance | null {
  const valid = evals.filter((e) => e.scores && Object.keys(e.scores).length > 0 && configs.has(e.modality ?? "")).sort((a, b) => a.date.localeCompare(b.date));
  if (valid.length === 0) return null;
  const main = countBy(valid, (e) => e.modality!)[0][0], cfg = configs.get(main)!;

  const state = new Map<string, number>();
  const initial = new Map<string, number>();
  let firstDate: string | null = null, lastDate = "";
  for (const e of valid.filter((x) => x.modality === main)) {
    for (const [id, v] of Object.entries(e.scores!)) {
      if (typeof v !== "number" || v < 1 || v > 10) continue;
      state.set(id, v);
      // O ponto de partida fecha no primeiro dia em que já havia 3 eixos avaliados.
      if (firstDate === null || firstDate === e.date) initial.set(id, v);
    }
    if (firstDate === null && byAxis(state, cfg).size >= 3) firstDate = e.date;
    lastDate = e.date;
  }
  const end = byAxis(state, cfg), start = byAxis(initial, cfg);
  if (end.size < 3 || firstDate === null) return null;

  const compare = lastDate > firstDate;
  const rows = GENERAL_PERFORMANCE_AXES.filter((a) => end.has(a.id)).map((a) => {
    const now = end.get(a.id)!, before = start.get(a.id);
    const shared = compare && before ? [...before.keys()] : [];
    return shared.length
      ? { id: a.id, now: round1(mean(shared.map((id) => now.get(id)!))), before: round1(mean([...before!.values()])) as number | null }
      : { id: a.id, now: round1(mean([...now.values()])), before: null };
  });
  const top = rows.filter((a) => a.before != null).map((a) => ({ id: a.id, diff: round1(a.now - a.before!) })).sort((a, b) => b.diff - a.diff)[0];
  const improved = top && top.diff >= MIN_IMPROVEMENT ? top : null;
  const byScore = [...rows].sort((a, b) => b.now - a.now);
  return {
    // Sem subida não se mostra o «antes»: o cartão passa a falar do ponto forte.
    axes: rows.map((a) => ({ ...a, before: improved ? a.before : null })),
    firstDate: improved ? firstDate : null,
    lastDate,
    improved,
    strongest: byScore[0].id,
    focus: byScore[byScore.length - 1].id,
  };
}

/* ---------- Físico ---------- */

export type RetroPhysicalId = "flexoes_1min" | "abdominais_1min" | "agach_2min" | "agach_1min" | "burpees_3min" | "corda_1min" | "prancha";
export const RETRO_PHYSICAL_IDS: RetroPhysicalId[] = ["flexoes_1min", "abdominais_1min", "agach_2min", "agach_1min", "burpees_3min", "corda_1min", "prancha"];
export type RetroPhysicalEntry = { id: string; date: string; value: number };
export type RetroPhysical = {
  /** Exercícios que melhoraram, do maior ganho para o menor. */
  gains: { id: RetroPhysicalId; from: number; to: number }[];
  /** Melhor marca de cada exercício, para quem ainda não tem comparação. */
  best: { id: RetroPhysicalId; value: number }[];
};

export function computePhysical(entries: RetroPhysicalEntry[]): RetroPhysical | null {
  const gains: RetroPhysical["gains"] = [], best: RetroPhysical["best"] = [];
  for (const id of RETRO_PHYSICAL_IDS) {
    const rows = entries.filter((e) => e.id === id && e.value > 0).sort((a, b) => a.date.localeCompare(b.date));
    if (rows.length === 0) continue;
    const top = Math.max(...rows.map((r) => r.value));
    best.push({ id, value: top });
    const later = rows.filter((r) => r.date > rows[0].date).map((r) => r.value);
    if (later.length && Math.max(...later) > rows[0].value) gains.push({ id, from: rows[0].value, to: Math.max(...later) });
  }
  if (best.length === 0) return null;
  gains.sort((a, b) => b.to / b.from - a.to / a.from);
  return { gains, best };
}

/* ---------- Arena ---------- */

export type RetroMatch = { mode: string; won: boolean; opponentId: string | null };
export type RetroArena = { wins: number; fights: number; challenges: number; rivalId: string | null };

/** `canBeRival`: o perfil da escola e a equipa contam nos combates, mas não são o rival de ninguém. */
export function computeArena(rows: RetroMatch[], canBeRival: (id: string) => boolean = () => true): RetroArena | null {
  const wins = rows.filter((r) => r.won).length;
  if (wins === 0) return null;
  const challenges = rows.filter((r) => r.mode === "DESAFIO");
  const rivals = countBy(challenges.filter((r) => r.opponentId && canBeRival(r.opponentId)), (r) => r.opponentId!);
  return { wins, fights: rows.length, challenges: challenges.length, rivalId: rivals[0] && rivals[0][1] >= 2 ? rivals[0][0] : null };
}
