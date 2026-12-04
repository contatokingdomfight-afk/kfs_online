/**
 * Registo físico: exercícios e tabelas de referência.
 * Cada exercício tem, por escalão, o valor que vale nota 5 (média) e o que vale nota 10 (excelente).
 * Abaixo do 5 a nota desce até 1; acima do 10 não sobe. Sem sexo conhecido usa-se a média dos dois.
 * Ficheiro sem dependências do servidor: o ecrã do professor calcula a nota em direto.
 */

export type PhysicalExerciseId = "agach_2min" | "agach_total" | "flexoes_1min" | "abdominais_1min" | "prancha" | "burpees_3min" | "corda_1min";
export type PhysicalSex = "M" | "F" | null;
type Ref = [nota5: number, nota10: number];
type Band = { M: Ref; F: Ref };

export type PhysicalExercise = {
  id: PhysicalExerciseId;
  name: string;
  /** Rótulo do valor no formulário. */
  unit: "repetições" | "segundos" | "saltos";
  hint: string;
  /** kids: até 12 anos · teen: 13–17 · adult: 18–49 · senior: 50+ */
  ref: { kids: Band; teen: Band; adult: Band; senior: Band };
};

const b = (m: Ref, f: Ref): Band => ({ M: m, F: f });

export const PHYSICAL_EXERCISES: PhysicalExercise[] = [
  {
    id: "agach_2min", name: "Agachamentos (2 min)", unit: "repetições", hint: "Quantos agachamentos completos em 2 minutos.",
    ref: { kids: b([35, 70], [32, 65]), teen: b([50, 95], [45, 85]), adult: b([60, 110], [50, 95]), senior: b([40, 80], [35, 70]) },
  },
  {
    id: "agach_total", name: "Agachamentos (total da aula)", unit: "repetições", hint: "Total de agachamentos feitos na aula.",
    ref: { kids: b([40, 120], [40, 110]), teen: b([70, 180], [60, 160]), adult: b([80, 200], [70, 180]), senior: b([50, 150], [45, 130]) },
  },
  {
    id: "flexoes_1min", name: "Flexões (1 min)", unit: "repetições", hint: "Flexões completas em 1 minuto.",
    ref: { kids: b([10, 30], [8, 25]), teen: b([18, 45], [10, 30]), adult: b([20, 50], [10, 35]), senior: b([12, 35], [8, 25]) },
  },
  {
    id: "abdominais_1min", name: "Abdominais (1 min)", unit: "repetições", hint: "Abdominais completos em 1 minuto.",
    ref: { kids: b([20, 40], [18, 38]), teen: b([28, 52], [24, 48]), adult: b([30, 55], [25, 50]), senior: b([20, 40], [16, 35]) },
  },
  {
    id: "prancha", name: "Prancha", unit: "segundos", hint: "Tempo máximo em prancha, em segundos.",
    ref: { kids: b([30, 90], [30, 90]), teen: b([50, 150], [45, 140]), adult: b([60, 180], [50, 160]), senior: b([40, 120], [35, 110]) },
  },
  {
    id: "burpees_3min", name: "Burpees (3 min)", unit: "repetições", hint: "Burpees completos em 3 minutos.",
    ref: { kids: b([20, 40], [18, 36]), teen: b([30, 58], [26, 50]), adult: b([35, 65], [30, 55]), senior: b([20, 40], [16, 35]) },
  },
  {
    id: "corda_1min", name: "Corda (1 min)", unit: "saltos", hint: "Saltos à corda em 1 minuto.",
    ref: { kids: b([50, 110], [50, 110]), teen: b([75, 140], [70, 135]), adult: b([80, 150], [75, 140]), senior: b([50, 100], [45, 95]) },
  },
];

export const physicalExercise = (id: string) => PHYSICAL_EXERCISES.find((e) => e.id === id);

/** Peso dos registos no Físico e janela em dias. */
export const PHYSICAL_LOG_WEIGHT = 0.25;
export const PHYSICAL_LOG_DAYS = 30;

function ageBand(age: number | null): keyof PhysicalExercise["ref"] {
  if (age == null) return "adult";
  if (age <= 12) return "kids";
  if (age <= 17) return "teen";
  if (age >= 50) return "senior";
  return "adult";
}

/** Nota de 1 a 10 (uma casa decimal) para um valor, pela idade e sexo do aluno. */
export function physicalScore(id: string, value: number, age: number | null, sex: PhysicalSex): number | null {
  const ex = physicalExercise(id);
  if (!ex || !Number.isFinite(value) || value <= 0) return null;
  const band = ex.ref[ageBand(age)];
  const [r5, r10] = sex ? band[sex] : [(band.M[0] + band.F[0]) / 2, (band.M[1] + band.F[1]) / 2];
  const s = value < r5 ? 1 + 4 * (value / r5) : 5 + 5 * Math.min(1, (value - r5) / (r10 - r5));
  return Math.round(Math.max(1, Math.min(10, s)) * 10) / 10;
}

/** Média das notas dos últimos 30 dias, contando só o registo mais recente de cada exercício. */
export function physicalLogAverage(logs: { exercise: string; score: number; performedOn: string }[]): number | null {
  const latest = new Map<string, { score: number; performedOn: string }>();
  for (const l of logs) {
    const cur = latest.get(l.exercise);
    if (!cur || l.performedOn > cur.performedOn) latest.set(l.exercise, l);
  }
  if (latest.size === 0) return null;
  const avg = [...latest.values()].reduce((a, l) => a + Number(l.score), 0) / latest.size;
  return Math.round(avg * 10) / 10;
}

/** Físico final: 75% o da avaliação + 25% a média dos registos (se houver). */
export function blendFisico(fisico: number, logAvg: number | null): number {
  if (logAvg == null) return fisico;
  const v = fisico * (1 - PHYSICAL_LOG_WEIGHT) + logAvg * PHYSICAL_LOG_WEIGHT;
  return Math.round(Math.max(1, Math.min(10, v)) * 10) / 10;
}

// ------------------------------------------------------------------ exercícios da escola

/** Exercício criado pela escola: valores de um adulto (homem) para nota 5 e nota 10. */
export type CustomExercise = { id: string; name: string; unit: string; lowerIsBetter: boolean; ref5: number; ref10: number };
/** O que o formulário mostra: tanto os da app como os da escola. */
export type ExerciseOption = { id: string; name: string; unit: string; hint: string; custom: CustomExercise | null };

export const CUSTOM_UNITS = ["repetições", "segundos", "saltos", "metros"] as const;

/** Fatores por escalão e sexo para os exercícios da escola (1 = adulto homem). */
const BAND_FACTOR: Record<keyof PhysicalExercise["ref"], number> = { kids: 0.6, teen: 0.85, adult: 1, senior: 0.7 };
const FEMALE_FACTOR = 0.85;

export function exerciseOptions(custom: CustomExercise[]): ExerciseOption[] {
  return [
    ...PHYSICAL_EXERCISES.map((e) => ({ id: e.id, name: e.name, unit: e.unit, hint: e.hint, custom: null })),
    ...custom.map((c) => ({
      id: c.id, name: c.name, unit: c.unit, custom: c,
      hint: `Exercício da escola: nota 5 com ${c.ref5} e nota 10 com ${c.ref10} ${c.unit} (adulto)${c.lowerIsBetter ? ", menos é melhor" : ""}.`,
    })),
  ];
}

/** Nota de 1 a 10 para um exercício da escola. */
export function customScore(c: CustomExercise, value: number, age: number | null, sex: PhysicalSex): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  // Mais novos, mais velhos e mulheres: a fasquia desce (ou, quando menos é melhor, o tempo sobe).
  let f = BAND_FACTOR[ageBand(age)] * (sex === "F" ? FEMALE_FACTOR : sex == null ? (1 + FEMALE_FACTOR) / 2 : 1);
  if (c.lowerIsBetter) f = 1 / f;
  const r5 = c.ref5 * f, r10 = c.ref10 * f;
  let s: number;
  if (!c.lowerIsBetter) s = value < r5 ? 1 + 4 * (value / r5) : 5 + 5 * Math.min(1, (value - r5) / (r10 - r5));
  else s = value > r5 ? 1 + 4 * (r5 / value) : 5 + 5 * Math.min(1, (r5 - value) / (r5 - r10));
  return Math.round(Math.max(1, Math.min(10, s)) * 10) / 10;
}

/** Nota para qualquer exercício (da app ou da escola). */
export function scoreFor(opt: ExerciseOption, value: number, age: number | null, sex: PhysicalSex): number | null {
  return opt.custom ? customScore(opt.custom, value, age, sex) : physicalScore(opt.id, value, age, sex);
}
