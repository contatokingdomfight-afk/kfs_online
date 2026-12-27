"use client";

import { useEffect, useState, useMemo, useRef, useCallback, useActionState } from "react";
import { createPortal } from "react-dom";
import { useFormStatus } from "react-dom";
import { CheckCircle2, CircleDot, Circle, Phone, AlertTriangle } from "lucide-react";
import { saveCoachStudentEvaluation } from "@/app/coach/save-student-evaluation-action";
import {
  EVALUATION_LABELS_BY_MODALITY,
  GENERAL_PERFORMANCE_AXES,
  categoryToPerformanceAxisId,
  type GeneralPerformanceAxisId,
} from "@/lib/performance-utils";
import { lessonModalityLabel } from "@/lib/lesson-utils";
import type { ModalityEvaluationConfigPayload } from "@/lib/evaluation-config";
import type { CategoryConfig, CriterionConfig } from "@/lib/evaluation-config";
import { getAllCriterionIds } from "@/lib/evaluation-config";
import { rewriteSupabaseLegacyStoragePublicUrl } from "@/lib/supabase/rewrite-storage-public-url";
import { SCORE_ANCHORS } from "@/lib/evaluation-score-anchors";

const SCORES_1_5 = [1, 2, 3, 4, 5];
const SCORES_1_10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MIN_SCORE = 1;
const MAX_SCORE = 10;
/** Acima da MobileAppBottomNav (20_000), sheet «Mais» (20_500) e cookie/PWA (25_000). */
const EVALUATION_MODAL_Z = 26_000;
// Primeira avaliação (sem última avaliação para pré-preencher) começa no mínimo:
// o treinador sobe a partir de 1 os critérios que o aluno já domina.
const DEFAULT_BASELINE = MIN_SCORE;

/** Select nativo 1–10: evita teclado numérico caprichoso e zoom no iOS (vs. input number com texto pequeno). */
function ScoreSelect1to10({
  value,
  onChange,
  "aria-label": ariaLabel,
  className = "",
  innerRef,
  /** Largura confortável em telemóvel (100%); em linha compacta usa largura fixa. */
  fullWidthOnNarrow = false,
}: {
  value: number;
  onChange: (n: number) => void;
  "aria-label": string;
  className?: string;
  innerRef?: (el: HTMLSelectElement | null) => void;
  fullWidthOnNarrow?: boolean;
}) {
  const v = Math.min(MAX_SCORE, Math.max(MIN_SCORE, value));
  return (
    <select
      ref={innerRef}
      aria-label={ariaLabel}
      value={v}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`input min-h-11 text-center font-semibold text-base ${
        fullWidthOnNarrow ? "w-full min-w-0 sm:w-24 sm:shrink-0" : "shrink-0"
      } ${className}`}
      style={fullWidthOnNarrow ? undefined : { width: "4.75rem", maxWidth: "100%" }}
    >
      {SCORES_1_10.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}

function SubmitEvaluationButton({ onClose }: { onClose: () => void }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button
        type="submit"
        className="btn btn-primary min-h-11 px-5 rounded-lg font-medium disabled:opacity-60 w-full sm:w-auto"
        disabled={pending}
      >
        {pending ? "A guardar…" : "Guardar avaliação"}
      </button>
      <button
        type="button"
        onClick={onClose}
        className="btn min-h-11 px-5 rounded-lg w-full sm:w-auto"
        disabled={pending}
      >
        Fechar
      </button>
    </>
  );
}

function FormLoadingBar() {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <div
      className="absolute top-0 left-0 right-0 z-10 h-1 bg-[var(--primary)]/20 overflow-hidden rounded-t-2xl"
      role="progressbar"
      aria-valuetext="A guardar avaliação…"
    >
      <div
        className="h-full w-1/2 bg-[var(--primary)]"
        style={{ animation: "loading-bar 1.2s ease-in-out infinite" }}
      />
      <style>{`
        @keyframes loading-bar {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(100%); }
          100% { transform: translateX(-100%); }
        }
      `}</style>
    </div>
  );
}

export type StudentProfileForModal = {
  name: string | null;
  email: string;
  avatarUrl: string | null;
  phone: string | null;
  weightKg: number | null;
  heightCm: number | null;
  medicalNotes: string | null;
  emergencyContact: string | null;
};

type Props = {
  studentId: string;
  lessonId?: string | null;
  modality: string;
  evaluationConfig: ModalityEvaluationConfigPayload | null;
  profile: StudentProfileForModal;
  onClose: () => void;
  onSuccess?: () => void;
  modalities?: { value: string; label: string }[];
  evaluationConfigByModality?: Record<string, ModalityEvaluationConfigPayload | null>;
  initialScoresByModality?: Record<string, Record<string, number>>;
};

type SectionStatus = "complete" | "partial" | "empty";

function getSectionStatus(cat: CategoryConfig, scores: Record<string, number>, touchedIds: Set<string>): SectionStatus {
  const ids = cat.criterios.map((c) => c.id);
  const touched = ids.filter((id) => touchedIds.has(id)).length;
  if (touched === 0) return "empty";
  if (touched === ids.length) return "complete";
  return "partial";
}

function getSectionAverage(cat: CategoryConfig, scores: Record<string, number>): number | null {
  if (cat.criterios.length === 0) return null;
  const sum = cat.criterios.reduce((s, c) => s + (scores[c.id] ?? 0), 0);
  return Math.round((sum / cat.criterios.length) * 10) / 10;
}

export function CoachStudentProfileModal(props: Props) {
  const {
    studentId,
    lessonId,
    modality: initialModality,
    evaluationConfig: initialConfig,
    profile,
    onClose,
    onSuccess,
    modalities = [],
    evaluationConfigByModality = {},
    initialScoresByModality,
  } = props;

  const isStandalone = lessonId == null || lessonId === "";
  const [selectedModality, setSelectedModality] = useState(initialModality);
  const evaluationConfig = isStandalone
    ? (evaluationConfigByModality[selectedModality] ?? null)
    : initialConfig;
  const initialScoresByModalityRef = useRef(initialScoresByModality);
  initialScoresByModalityRef.current = initialScoresByModality;

  const [state, formAction] = useActionState(saveCoachStudentEvaluation, null);
  const [errorDialog, setErrorDialog] = useState<string | null>(null);

  useEffect(() => {
    const err = (state as { error?: string } | null)?.error;
    if (err) setErrorDialog(err);
  }, [state]);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const formRef = useRef<HTMLFormElement>(null);
  const categorySectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const criterionInputRefs = useRef<Record<string, HTMLInputElement | HTMLButtonElement | HTMLSelectElement | null>>({});

  const criterionIds = useMemo(
    () => (evaluationConfig ? getAllCriterionIds(evaluationConfig) : []),
    [evaluationConfig]
  );

  const flatCriterionList = useMemo(() => {
    if (!evaluationConfig) return [];
    const list: { id: string; categoryKey: string }[] = [];
    evaluationConfig.categorias.forEach((cat) => {
      cat.criterios.forEach((c) => list.push({ id: c.id, categoryKey: cat.nome }));
    });
    return list;
  }, [evaluationConfig]);

  const dimensionsForNav = useMemo(() => {
    if (!evaluationConfig) return [];
    const byDim = new Map<string, { label: string; firstCategoryName: string }>();
    for (const cat of evaluationConfig.categorias) {
      const dim = categoryToPerformanceAxisId(cat);
      if (!dim) continue;
      if (!byDim.has(dim)) {
        const axis = GENERAL_PERFORMANCE_AXES.find((a) => a.id === dim);
        byDim.set(dim, {
          label: axis?.label ?? dim,
          firstCategoryName: cat.nome,
        });
      }
    }
    const dims = GENERAL_PERFORMANCE_AXES.filter((a) => byDim.has(a.id)).map((a) => ({
      id: a.id,
      label: a.label,
      firstCategoryName: byDim.get(a.id)!.firstCategoryName,
    }));
    const firstCat = evaluationConfig.categorias[0]?.nome ?? "";
    return [{ id: "todas", label: "Todas", firstCategoryName: firstCat }, ...dims];
  }, [evaluationConfig]);

  const [scores, setScores] = useState<Record<string, number>>(() => {
    const o: Record<string, number> = {};
    criterionIds.forEach((id) => { o[id] = DEFAULT_BASELINE; });
    return o;
  });

  const [touchedIds, setTouchedIds] = useState<Set<string>>(() => new Set());
  const [globalBaseline, setGlobalBaseline] = useState(DEFAULT_BASELINE);
  const [sectionBaselines, setSectionBaselines] = useState<Record<string, number>>({});
  const [openAnchorAxis, setOpenAnchorAxis] = useState<GeneralPerformanceAxisId | null>(null);

  useEffect(() => {
    if (!criterionIds.length) return;
    const initial = initialScoresByModalityRef.current?.[selectedModality];
    const o: Record<string, number> = {};
    criterionIds.forEach((id) => {
      const v = initial && typeof initial[id] === "number" ? initial[id] : DEFAULT_BASELINE;
      o[id] = Math.min(MAX_SCORE, Math.max(MIN_SCORE, v));
    });
    setScores(o);
    // Só gravamos critérios que o treinador mexer nesta sessão; pré-preencher última avaliação não conta como "tocado".
    setTouchedIds(new Set());
  }, [criterionIds.join(","), selectedModality]);

  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;
  const prevHadSuccessRef = useRef(false);

  useEffect(() => {
    const ok = Boolean(state && (state as { success?: boolean }).success);
    if (ok && !prevHadSuccessRef.current) {
      prevHadSuccessRef.current = true;
      const id = requestAnimationFrame(() => {
        onSuccessRef.current?.();
      });
      return () => cancelAnimationFrame(id);
    }
    if (!ok) prevHadSuccessRef.current = false;
  }, [state]);

  const applyBaselineToAll = useCallback(() => {
    const v = Math.min(MAX_SCORE, Math.max(MIN_SCORE, globalBaseline));
    setScores((prev) => {
      const next = { ...prev };
      criterionIds.forEach((id) => { next[id] = v; });
      return next;
    });
    setTouchedIds(new Set(criterionIds));
  }, [globalBaseline, criterionIds]);

  const applyBaselineToSection = useCallback((cat: CategoryConfig, value: number) => {
    const v = Math.min(MAX_SCORE, Math.max(MIN_SCORE, value));
    setScores((prev) => {
      const next = { ...prev };
      cat.criterios.forEach((c) => { next[c.id] = v; });
      return next;
    });
    setTouchedIds((prev) => {
      const next = new Set(prev);
      cat.criterios.forEach((c) => next.add(c.id));
      return next;
    });
  }, []);

  const updateScore = useCallback((criterionId: string, value: number) => {
    setScores((prev) => ({ ...prev, [criterionId]: value }));
    setTouchedIds((prev) => new Set(prev).add(criterionId));

    const idx = flatCriterionList.findIndex((x) => x.id === criterionId);
    if (idx >= 0 && idx < flatCriterionList.length - 1) {
      const next = flatCriterionList[idx + 1];
      requestAnimationFrame(() => {
        const nextEl = criterionInputRefs.current[next.id];
        if (nextEl) {
          nextEl.focus();
          const sectionEl = categorySectionRefs.current[next.categoryKey];
          if (sectionEl) {
            sectionEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }
      });
    }
  }, [flatCriterionList]);

  const defaultLabels = { gas: "Condicionamento", technique: "Técnica", strength: "Força", theory: "Teoria" };
  const labels = EVALUATION_LABELS_BY_MODALITY[selectedModality] ?? defaultLabels;
  const useDynamicForm = Boolean(evaluationConfig?.categorias?.length && criterionIds.length > 0);

  const categoryAverages = useMemo(() => {
    if (!evaluationConfig) return new Map<string, number>();
    const m = new Map<string, number>();
    evaluationConfig.categorias.forEach((cat) => {
      const avg = getSectionAverage(cat, scores);
      if (avg != null) m.set(cat.nome, avg);
    });
    return m;
  }, [evaluationConfig, scores]);

  const focusSuggestions = useMemo(() => {
    if (!evaluationConfig || touchedIds.size < 3) return [];
    const withAvg = evaluationConfig.categorias
      .map((cat) => ({ name: cat.nome, avg: getSectionAverage(cat, scores) ?? 0 }))
      .filter((x) => x.avg > 0);
    withAvg.sort((a, b) => a.avg - b.avg);
    return withAvg.slice(0, 3).map((x) => x.name);
  }, [evaluationConfig, scores, touchedIds.size]);

  const submittedScoresJson = useMemo(() => {
    // Só gravamos se o treinador tocou em algo (evita reavaliação duplicada sem alterações).
    // Quando grava, incluímos os critérios tocados nesta sessão E os já pré-preenchidos da
    // última avaliação (mesma modalidade), para a reavaliação ser um retrato completo e não
    // "comprometer" (perder) os valores anteriores que o treinador não voltou a tocar.
    const o: Record<string, number> = {};
    if (touchedIds.size === 0) return JSON.stringify(o);
    const prior = initialScoresByModalityRef.current?.[selectedModality];
    criterionIds.forEach((id) => {
      const carriedForward = prior != null && typeof prior[id] === "number";
      if (!touchedIds.has(id) && !carriedForward) return;
      const v = scores[id];
      if (typeof v === "number" && !Number.isNaN(v)) o[id] = v;
    });
    return JSON.stringify(o);
  }, [scores, touchedIds, criterionIds, selectedModality]);

  const modal = (
    <>
    <div
      role="dialog"
      aria-modal={true}
      aria-labelledby="modal-title"
      className="coach-profile-modal-overlay fixed inset-0 flex flex-col bg-black/50 sm:items-center sm:justify-center sm:p-4"
      style={{ zIndex: EVALUATION_MODAL_Z }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`card coach-profile-modal-card relative bg-[var(--bg)] border border-[var(--border)] shadow-xl flex flex-col min-h-0 w-full overflow-hidden flex-1 max-h-[100dvh] sm:flex-none sm:max-h-[90vh] sm:rounded-2xl rounded-none ${useDynamicForm ? "sm:max-w-[900px]" : "sm:max-w-[min(480px,100%)]"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <style>{`
          .evaluation-category[open] .evaluation-category-chevron { transform: rotate(180deg); }
          .evaluation-category summary::-webkit-details-marker { display: none; }
        `}</style>

        <div className="flex justify-between items-start shrink-0 p-5 pb-0">
          <h2 id="modal-title" className="m-0 text-lg font-semibold text-[var(--text-primary)]">
            {isStandalone ? "Avaliar performance" : "Perfil e avaliação"}
          </h2>
          <button type="button" onClick={onClose} className="btn w-10 h-10 p-0 flex items-center justify-center rounded-lg" aria-label="Fechar">
            ×
          </button>
        </div>

        <form ref={formRef} action={formAction} className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <FormLoadingBar />
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {useDynamicForm && evaluationConfig && (
            <nav
              className="hidden md:block shrink-0 w-44 py-4 pl-4 pr-2 border-r border-[var(--border)] overflow-y-auto"
              aria-label="Navegação por dimensão"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2 px-2">
                Dimensões
              </p>
              <ul className="space-y-1 list-none m-0 p-0">
                {dimensionsForNav.map((dim) => {
                  const catsInDim =
                    dim.id === "todas"
                      ? evaluationConfig.categorias
                      : evaluationConfig.categorias.filter(
                          (c) => categoryToPerformanceAxisId(c) === dim.id
                        );
                  const statuses = catsInDim.map((c) => getSectionStatus(c, scores, touchedIds));
                  const status: SectionStatus =
                    statuses.every((s) => s === "complete")
                      ? "complete"
                      : statuses.some((s) => s !== "empty")
                        ? "partial"
                        : "empty";
                  const avg =
                    catsInDim.length > 0
                      ? catsInDim.reduce((s, c) => s + (categoryAverages.get(c.nome) ?? 0), 0) / catsInDim.length
                      : null;
                  const StatusIcon = status === "complete" ? CheckCircle2 : status === "partial" ? CircleDot : Circle;
                  return (
                    <li key={dim.id}>
                      <button
                        type="button"
                        className="w-full text-left py-2 px-2 rounded-lg text-sm font-medium transition-colors hover:bg-[var(--bg-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                        onClick={() => {
                          const el = categorySectionRefs.current[dim.firstCategoryName];
                          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                      >
                        <span className="text-[var(--text-primary)] inline-flex align-middle" aria-hidden>
                          <StatusIcon size={14} />
                        </span>
                        <span className="ml-1.5 text-[var(--text-primary)]">{dim.label}</span>
                        {avg != null && !Number.isNaN(avg) && (
                          <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                            média {Math.round(avg * 10) / 10}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

          <div className="flex-1 overflow-y-auto p-5">
            <section className="mb-6">
              <h3 className="text-sm font-semibold text-[var(--text-secondary)] mb-3">Dados do aluno</h3>
              <div className="flex items-center gap-3 mb-2">
                {profile.avatarUrl ? (
                  <img
                    src={rewriteSupabaseLegacyStoragePublicUrl(profile.avatarUrl) ?? profile.avatarUrl}
                    alt=""
                    width={56}
                    height={56}
                    className="rounded-full object-cover border-2 border-[var(--border)]"
                  />
                ) : null}
                <div>
                  <p className="m-0 font-semibold text-[var(--text-primary)] text-base">
                    {profile.name || profile.email || "Aluno"}
                  </p>
                  {profile.name ? <p className="m-0.5 text-sm text-[var(--text-secondary)]">{profile.email}</p> : null}
                  {profile.phone ? (
                    <p className="mt-1 text-sm text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Phone size={13} aria-hidden />
                      {profile.phone}
                    </p>
                  ) : null}
                </div>
              </div>
              {(profile.weightKg != null || profile.heightCm != null) && (
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  {profile.weightKg != null ? `${profile.weightKg} kg` : ""}
                  {profile.weightKg != null && profile.heightCm != null ? " · " : ""}
                  {profile.heightCm != null ? `${profile.heightCm} cm` : ""}
                </p>
              )}
              {profile.medicalNotes && (
                <p className="mt-2 text-sm text-[var(--text-primary)] whitespace-pre-wrap">Notas: {profile.medicalNotes}</p>
              )}
              {profile.emergencyContact && (
                <p className="mt-2 text-sm text-[var(--text-secondary)]">Emergência: {profile.emergencyContact}</p>
              )}
            </section>

            <section className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-[var(--text-secondary)] mb-3">
                {isStandalone ? "Avaliar (escolhe a modalidade)" : `Avaliar nesta aula (${lessonModalityLabel(selectedModality)})`}
              </h3>
              {!isStandalone && (
                <p className="text-xs text-[var(--text-secondary)] -mt-2 mb-2">
                  Podes avaliar apenas os critérios que observaste. Os restantes mantêm a última avaliação.
                </p>
              )}
                {!isStandalone && <input type="hidden" name="lessonId" value={lessonId!} />}
                <input type="hidden" name="studentId" value={studentId} />
                <input type="hidden" name="modality" value={selectedModality} />
                <input type="hidden" name="scoresJson" value={submittedScoresJson} />
                {isStandalone && modalities.length > 1 && (
                  <label className="flex flex-col gap-1">
                    <span className="text-sm text-[var(--text-secondary)]">Modalidade</span>
                    <select
                      className="input min-h-11 rounded-lg"
                      value={selectedModality}
                      onChange={(e) => setSelectedModality(e.target.value)}
                    >
                      {modalities.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </label>
                )}
                {isStandalone && modalities.length === 1 && (
                  <p className="m-0 text-sm text-[var(--text-secondary)]">
                    Modalidade: <span className="font-semibold text-[var(--text-primary)]">{modalities[0].label}</span>
                  </p>
                )}

                {useDynamicForm && evaluationConfig && (
                  <>
                    <label className="md:hidden flex flex-col gap-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Ir para dimensão</span>
                      <select
                        className="input min-h-11 rounded-lg w-full"
                        aria-label="Selecionar dimensão para navegar"
                        defaultValue=""
                        onChange={(e) => {
                          const firstCategoryName = e.target.value;
                          if (!firstCategoryName) return;
                          const el = categorySectionRefs.current[firstCategoryName];
                          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                          e.target.value = "";
                        }}
                      >
                        <option value="" disabled>Selecionar…</option>
                        {dimensionsForNav.map((dim) => {
                          const catsInDim =
                            dim.id === "todas"
                              ? evaluationConfig.categorias
                              : evaluationConfig.categorias.filter(
                                  (c) => categoryToPerformanceAxisId(c) === dim.id
                                );
                          const statuses = catsInDim.map((c) => getSectionStatus(c, scores, touchedIds));
                          const status: SectionStatus =
                            statuses.every((s) => s === "complete")
                              ? "complete"
                              : statuses.some((s) => s !== "empty")
                                ? "partial"
                                : "empty";
                          const avg =
                            catsInDim.length > 0
                              ? catsInDim.reduce((s, c) => s + (categoryAverages.get(c.nome) ?? 0), 0) / catsInDim.length
                              : null;
                          const Icon = status === "complete" ? "✓" : status === "partial" ? "•" : "○";
                          return (
                            <option key={dim.id} value={dim.firstCategoryName}>
                              {Icon} {dim.label}{avg != null && !Number.isNaN(avg) ? ` — média ${Math.round(avg * 10) / 10}` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/5 p-4 space-y-3">
                      <p className="text-sm font-semibold text-[var(--text-primary)] m-0">Valor base da avaliação</p>
                      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                        <ScoreSelect1to10
                          value={globalBaseline}
                          onChange={setGlobalBaseline}
                          aria-label="Valor base"
                        />
                        <button
                          type="button"
                          onClick={applyBaselineToAll}
                          className="btn btn-primary min-h-11 px-4 rounded-lg font-medium w-full sm:w-auto"
                        >
                          Aplicar a todos os critérios
                        </button>
                      </div>
                    </div>

                    {focusSuggestions.length > 0 && (
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--primary)]/5 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                          Sugestão de foco de treino
                        </p>
                        <ol className="list-decimal list-inside text-sm text-[var(--text-primary)] m-0 space-y-0.5">
                          {focusSuggestions.map((name, i) => (
                            <li key={name}>{name}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <div className="flex flex-col gap-4">
                      {evaluationConfig.categorias.map((cat, index) => {
                        const status = getSectionStatus(cat, scores, touchedIds);
                        const avg = getSectionAverage(cat, scores);
                        const StatusIcon = status === "complete" ? CheckCircle2 : status === "partial" ? CircleDot : Circle;
                        const axisId = categoryToPerformanceAxisId(cat);
                        return (
                          <div
                            key={cat.nome}
                            ref={(el) => { categorySectionRefs.current[cat.nome] = el; }}
                            className="rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] overflow-hidden transition-shadow hover:shadow-md"
                          >
                            <details
                              className="evaluation-category"
                              open={false}
                              data-status={status}
                            >
                              <summary className="flex items-center justify-between gap-2 py-3 px-4 cursor-pointer list-none select-none font-semibold text-[var(--text-primary)] text-sm">
                                <span className="flex items-center gap-2">
                                  <span aria-hidden className="inline-flex">
                                    <StatusIcon size={15} />
                                  </span>
                                  <span>{cat.nome}</span>
                                  <span className="text-[var(--text-secondary)] font-normal">
                                    {cat.criterios.length} itens
                                    {avg != null && ` — média: ${avg}`}
                                  </span>
                                </span>
                                <span className="evaluation-category-chevron opacity-70 transition-transform" aria-hidden>▼</span>
                              </summary>
                              <div className="px-4 pb-4 pt-1 flex flex-col gap-5">
                                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 py-2 border-b border-[var(--border)]">
                                  <span className="text-xs text-[var(--text-secondary)] sm:shrink-0">Aplicar valor base à secção:</span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <ScoreSelect1to10
                                      value={sectionBaselines[cat.nome] ?? globalBaseline}
                                      onChange={(n) =>
                                        setSectionBaselines((prev) => ({
                                          ...prev,
                                          [cat.nome]: n,
                                        }))
                                      }
                                      aria-label={`Valor base para ${cat.nome}`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => applyBaselineToSection(cat, sectionBaselines[cat.nome] ?? globalBaseline)}
                                      className="btn min-h-11 px-3 rounded-lg text-sm"
                                    >
                                      Aplicar
                                    </button>
                                  </div>
                                </div>
                                {cat.criterios.map((c) => (
                                  <CriterionRow
                                    key={c.id}
                                    criterion={c}
                                    value={scores[c.id] ?? globalBaseline}
                                    baseline={globalBaseline}
                                    isTouched={touchedIds.has(c.id)}
                                    onValueChange={(v) => updateScore(c.id, v)}
                                    inputRef={(el) => { criterionInputRefs.current[c.id] = el; }}
                                    axisId={axisId}
                                    onShowAnchor={setOpenAnchorAxis}
                                  />
                                ))}
                              </div>
                            </details>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {!useDynamicForm && (
                  (["gas", "technique", "strength", "theory"] as const).map((key) => (
                    <label key={key} className="flex flex-col gap-1">
                      <span className="text-sm text-[var(--text-secondary)]">{labels[key]}</span>
                      <select name={key} className="input min-h-11 rounded-lg" defaultValue="3" required>
                        {SCORES_1_5.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                  ))
                )}

                <label className="flex flex-col gap-1">
                  <span className="text-sm text-[var(--text-secondary)]">Nota (opcional)</span>
                  <textarea name="note" className="input rounded-lg min-h-[56px] resize-y text-base" placeholder="Observações sobre esta avaliação..." rows={2} />
                </label>

                {state && (state as { success?: boolean }).success && (
                  <p className="m-0 text-sm text-[var(--success)]">Avaliação guardada com sucesso.</p>
                )}
            </section>
          </div>
        </div>

        <div
          className="shrink-0 border-t border-[var(--border)] bg-[var(--bg)] px-4 pt-3 flex flex-col-reverse sm:flex-row sm:flex-wrap sm:items-center sm:justify-end gap-3"
          style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))" }}
        >
          <SubmitEvaluationButton onClose={onClose} />
        </div>
        </form>
      </div>
    </div>
    {openAnchorAxis && (
      <ScoreAnchorModal axisId={openAnchorAxis} onClose={() => setOpenAnchorAxis(null)} />
    )}
    {errorDialog && (
      <EvaluationErrorModal message={errorDialog} onClose={() => setErrorDialog(null)} />
    )}
    </>
  );

  if (!portalReady) return null;
  return createPortal(modal, document.body);
}

type CriterionRowProps = {
  criterion: CriterionConfig;
  value: number;
  baseline: number;
  isTouched: boolean;
  onValueChange: (v: number) => void;
  inputRef: (el: HTMLInputElement | HTMLButtonElement | HTMLSelectElement | null) => void;
  axisId: GeneralPerformanceAxisId | null;
  onShowAnchor: (axisId: GeneralPerformanceAxisId) => void;
};

function CriterionRow({ criterion, value, baseline, isTouched, onValueChange, inputRef, axisId, onShowAnchor }: CriterionRowProps) {
  const isUnrated = !isTouched;
  const delta = value - baseline;
  const clamped = (v: number) => Math.min(MAX_SCORE, Math.max(MIN_SCORE, v));

  return (
    <div
      className={`rounded-lg p-3 transition-colors ${
        isUnrated ? "bg-amber-500/10 border border-amber-500/30" : "bg-[var(--bg)]/50 border border-transparent"
      } ${delta !== 0 ? "ring-1 ring-[var(--primary)]/40" : ""}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <span className="text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5">
          {criterion.label}
          {axisId && (
            <button
              type="button"
              onClick={() => onShowAnchor(axisId)}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary-text)]"
              aria-label={`O que significa a nota de ${criterion.label}?`}
              title="O que significa cada nota?"
            >
              ?
            </button>
          )}
        </span>
        <span className="text-sm font-medium text-[var(--text-primary)] tabular-nums">
          {value}
          {delta !== 0 && (
            <span className="ml-1 text-[var(--primary-text)] font-semibold">({delta > 0 ? "+" : ""}{delta})</span>
          )}
        </span>
        {isUnrated && (
          <span className="text-xs text-amber-600 font-medium w-full inline-flex items-center gap-1">
            <AlertTriangle size={12} aria-hidden />
            não avaliado
          </span>
        )}
      </div>
      {criterion.description && (
        <p className="text-xs text-[var(--text-secondary)] mb-2">{criterion.description}</p>
      )}
      <div className="flex flex-col gap-2 mb-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
          <span className="text-xs text-[var(--text-secondary)] shrink-0 sm:sr-only">Nota</span>
          <ScoreSelect1to10
            innerRef={inputRef}
            fullWidthOnNarrow
            value={value}
            onChange={onValueChange}
            aria-label={`${criterion.label}, nota de 1 a 10`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--text-secondary)] sr-only sm:not-sr-only">Ajuste rápido:</span>
          <button
            type="button"
            onClick={() => onValueChange(clamped(value - 1))}
            className="min-w-[3rem] min-h-11 rounded-lg text-base font-medium border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary)]/50 transition-colors touch-manipulation"
            aria-label={`${criterion.label}, menos um`}
          >
            −1
          </button>
          <button
            type="button"
            onClick={() => onValueChange(baseline)}
            className={`min-w-[3.5rem] min-h-11 rounded-lg text-sm font-semibold transition-colors touch-manipulation ${
              value === baseline
                ? "bg-[var(--primary)] text-white border-2 border-[var(--primary)]"
                : "border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary)]/50"
            }`}
            aria-label={`${criterion.label}, valor base ${baseline}`}
          >
            BASE
          </button>
          <button
            type="button"
            onClick={() => onValueChange(clamped(value + 1))}
            className="min-w-[3rem] min-h-11 rounded-lg text-base font-medium border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary)]/50 transition-colors touch-manipulation"
            aria-label={`${criterion.label}, mais um`}
          >
            +1
          </button>
        </div>
      </div>
      <div className="flex items-center gap-3 py-1 min-h-11 touch-manipulation">
        <input
          type="range"
          min={MIN_SCORE}
          max={MAX_SCORE}
          step={1}
          value={value}
          onChange={(e) => onValueChange(Number(e.target.value))}
          className="flex-1 w-full min-h-11 cursor-pointer accent-[var(--primary)] [touch-action:pan-y]"
          aria-label={`${criterion.label}, ajuste fino ${value} de 10`}
        />
        <span className="text-sm font-medium text-[var(--text-primary)] w-9 shrink-0 tabular-nums">{value}/10</span>
      </div>
    </div>
  );
}

function ScoreAnchorModal({ axisId, onClose }: { axisId: GeneralPerformanceAxisId; onClose: () => void }) {
  const axis = GENERAL_PERFORMANCE_AXES.find((a) => a.id === axisId);
  const anchors = SCORE_ANCHORS[axisId];

  return (
    <div
      role="dialog"
      aria-modal={true}
      aria-labelledby="score-anchor-modal-title"
      className="fixed inset-0 flex items-center justify-center bg-black/50 p-4"
      style={{ zIndex: EVALUATION_MODAL_Z + 100 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card w-full max-w-[420px] max-h-[85vh] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 id="score-anchor-modal-title" className="m-0 text-base font-semibold text-[var(--text-primary)]">
            {axis?.label ?? "Critério"} — o que significa cada nota
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="btn shrink-0 h-9 w-9 rounded-full p-0"
          >
            ×
          </button>
        </div>
        <ul className="m-0 list-none p-0 flex flex-col gap-3">
          {anchors.map((a) => (
            <li key={a.range} className="flex gap-3">
              <span className="shrink-0 w-12 text-sm font-semibold tabular-nums text-[var(--primary-text)]">{a.range}</span>
              <span className="text-sm text-[var(--text-primary)]">{a.description}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function EvaluationErrorModal({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div
      role="alertdialog"
      aria-modal={true}
      aria-labelledby="evaluation-error-modal-title"
      aria-describedby="evaluation-error-modal-message"
      className="fixed inset-0 flex items-center justify-center bg-black/50 p-4"
      style={{ zIndex: EVALUATION_MODAL_Z + 100 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card w-full max-w-[380px] rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 shrink-0 text-[var(--danger)]" aria-hidden />
          <div className="flex flex-col gap-1">
            <h3 id="evaluation-error-modal-title" className="m-0 text-base font-semibold text-[var(--text-primary)]">
              Não foi possível guardar
            </h3>
            <p id="evaluation-error-modal-message" className="m-0 text-sm text-[var(--text-secondary)]">
              {message}
            </p>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={onClose} className="btn btn-primary min-h-11 rounded-lg px-5 font-medium" autoFocus>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
