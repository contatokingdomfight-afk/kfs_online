import "server-only";
import { loadPhysicalLogAverage } from "@/lib/physical-training/logs.server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getCachedModalityRefs } from "@/lib/cached-reference-data";
import { loadAllEvaluationConfigs } from "@/lib/load-evaluation-config";
import { getCriterionToCategory, getCriterionToDimensionCode } from "@/lib/evaluation-config";
import { buildEvaluationResultsFromAthleteEvaluations } from "@/lib/build-performance-evaluation-results";
import { GENERAL_PERFORMANCE_AXES, getFisicoScoreFromPhysicalAssessment, type ModalityConfig } from "@/lib/performance-utils";
import { normalizePhysicalFormDataJson } from "@/lib/illustrative-body-silhouette";

/** Mesma janela que a página de Performance do aluno (dashboard/performance). */
const GENERAL_LAST_N = 10;

export type FighterAttributes = {
  /** Valores 0–10 por eixo geral (técnico, tático, físico, mental, teórico). */
  scores: { id: string; label: string; value: number }[];
  /** Data da última avaliação de performance (ISO), quando existe. */
  lastEvaluationAt: string | null;
  /** true = só há a avaliação física (os outros eixos ficam a meio, como quem ainda não tem avaliação). */
  physicalOnly: boolean;
};

/**
 * Atributos do Fighter = eixos gerais da avaliação de performance, calculados exatamente como na
 * página «Perfil de atleta» (últimas 10 avaliações + avaliação física para o Físico).
 */
export async function loadFighterAttributes(supabase: SupabaseClient, studentId: string): Promise<FighterAttributes | null> {
  const [modalities, allConfigs, athleteRes, physRes] = await Promise.all([
    getCachedModalityRefs(supabase),
    loadAllEvaluationConfigs(supabase),
    supabase.from("Athlete").select("id").eq("studentId", studentId).maybeSingle(),
    supabase
      .from("StudentPhysicalAssessment")
      .select("formData")
      .eq("studentId", studentId)
      .eq("status", "SUBMITTED")
      .order("assessedAt", { ascending: false })
      .limit(1),
  ]);

  const configsForDetail: { modality: string; config: import("@/lib/evaluation-config").ModalityEvaluationConfigPayload }[] = [];
  const configByModality = new Map<string, ModalityConfig>();
  for (const mod of modalities) {
    const config = allConfigs.get(mod.code);
    if (!config) continue;
    configByModality.set(mod.code, {
      criterionToCategory: getCriterionToCategory(config),
      criterionToDimensionCode: getCriterionToDimensionCode(config),
    });
    configsForDetail.push({ modality: mod.code, config });
  }

  const normalizedPhysicalForm = normalizePhysicalFormDataJson(physRes.data?.[0]?.formData ?? null);
  const athleteId = (athleteRes.data as { id?: string } | null)?.id;

  let general: Record<string, number> | null = null;
  let lastEvaluationAt: string | null = null;
  let physicalOnly = false;

  if (athleteId) {
    const { data: evals } = await supabase
      .from("AthleteEvaluation")
      .select("gas, technique, strength, theory, scores, modality, created_at")
      .eq("athleteId", athleteId)
      .order("created_at", { ascending: false })
      .limit(GENERAL_LAST_N);
    const rows = (evals ?? []).map((e) => ({
      gas: e.gas,
      technique: e.technique,
      strength: e.strength,
      theory: e.theory,
      scores: e.scores as Record<string, number> | null,
      modality: (e.modality as string | null) ?? null,
    }));
    if (rows.length > 0) {
      const bundle = buildEvaluationResultsFromAthleteEvaluations(rows, configsForDetail, configByModality, {
        normalizedPhysicalForm,
        generalLastN: GENERAL_LAST_N,
        physicalLogAverage: await loadPhysicalLogAverage(studentId, supabase),
      });
      general = bundle?.generalPerformanceScores ?? null;
      lastEvaluationAt = (evals![0] as { created_at?: string | null }).created_at ?? null;
    }
  }

  if (!general && normalizedPhysicalForm) {
    const fisico = getFisicoScoreFromPhysicalAssessment(normalizedPhysicalForm);
    if (fisico != null) {
      general = { tecnico: 5, tatico: 5, fisico, mental: 5, teorico: 5 };
      physicalOnly = true;
    }
  }
  if (!general) return null;

  return {
    scores: GENERAL_PERFORMANCE_AXES.map((a) => ({
      id: a.id,
      label: a.label,
      value: Math.max(0, Math.min(10, Number(general![a.id]) || 0)),
    })),
    lastEvaluationAt,
    physicalOnly,
  };
}
