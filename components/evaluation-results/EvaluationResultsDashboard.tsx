"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import type { PhysicalAvatarCarouselPayload } from "@/lib/build-performance-physical-carousel";
import type { DimensionScore } from "@/lib/evaluation-results-data";
import type { CriterionScoreItem } from "@/lib/evaluation-results-data";
import {
  getStrengthsAndWeaknesses,
  groupByCategory,
  mainCategoryFromCategoryName,
  subLabelFromCategoryName,
} from "@/lib/evaluation-results-data";
import { EvaluationSummary } from "./EvaluationSummary";
import { StrengthsWeaknesses } from "./StrengthsWeaknesses";
import { SkillCategory } from "./SkillCategory";
import { CriteriaMainCategoryChips } from "./CriteriaMainCategoryChips";
import { RadarStats } from "@/components/fighter/RadarStatsDynamic";
import type { RadarAxis } from "@/components/fighter/RadarStatsDynamic";
import { PerformanceRadarAvatarCarousel } from "@/components/fighter/PerformanceRadarAvatarCarousel";
import { ImproveLibraryLink } from "@/components/improve/ImproveLibraryLink";
import { SwipeCarousel, type SwipeCarouselPanel } from "@/components/ui/SwipeCarousel";
import { Target, ListChecks } from "lucide-react";

/** Filtro principal pré-selecionado ao abrir (valor comparado com `mainCategoryOptions`, PT, case-insensitive). */
const INITIAL_MAIN_CATEGORY = "técnico";

type Props = {
  dimensionScores: DimensionScore[];
  criterionScores: CriterionScoreItem[];
  overallScore: number;
  maxScore?: number;
  axes: RadarAxis[];
  scoresForRadar: Record<string, number>;
  modalityLabels?: Record<string, string>;
  /** Médias por dimensão (tecnico, tatico, …) por modalidade — alinha radar e resumo com o filtro. */
  scoresByModality?: Record<string, Record<string, number>>;
  /** Mapa corporal no 2.º painel (última ficha ou convite). */
  physicalAvatarCarousel?: PhysicalAvatarCarouselPayload | null;
  physicalFichaReadOnlyLink?: { href: string; label: string } | null;
  /** Quando o mapa corporal está na secção de dados biométricos, o carrossel mostra só o radar. */
  physicalBodyMapOnlyInWellness?: boolean;
  physicalRadarOnlyHint?: string | null;
  improveSuggestions?: Array<{
    axisId: string;
    axisLabel: string;
    course: { id: string; name: string };
  }>;
  locale?: "pt" | "en";
  /**
   * `carousel` (área do aluno): resumo + radar no topo e o detalhe (pontos fortes/a melhorar,
   * critérios e `extraPanels`) num carrossel com scroll lateral. `stack` (omissão): tudo em coluna.
   */
  layout?: "stack" | "carousel";
  /** Painéis extra do carrossel (ex.: físico e corpo, bem-estar), a seguir aos de avaliação. */
  extraPanels?: SwipeCarouselPanel[];
};

export function EvaluationResultsDashboard({
  dimensionScores,
  criterionScores,
  overallScore,
  maxScore = 10,
  axes,
  scoresForRadar,
  modalityLabels = {},
  scoresByModality,
  physicalAvatarCarousel = null,
  physicalFichaReadOnlyLink = null,
  physicalBodyMapOnlyInWellness = false,
  physicalRadarOnlyHint = null,
  improveSuggestions = [],
  locale = "pt",
  layout = "stack",
  extraPanels = [],
}: Props) {
  const pt = locale === "pt";
  const [selectedModality, setSelectedModality] = useState<string | null>(null);
  /** null = mostrar todas as subcategorias; valor = filtrar por prefixo principal (derivado dos dados). */
  const [selectedMainCategory, setSelectedMainCategory] = useState<string | null>(null);
  /** Evita repetir o default após o aluno escolher outro chip na mesma modalidade. */
  const defaultMainCategoryAppliedForModalityKey = useRef<string | null>(null);

  const filteredCriteria = useMemo(() => {
    if (!selectedModality) return criterionScores;
    return criterionScores.filter((c) => c.modality === selectedModality);
  }, [criterionScores, selectedModality]);

  const { strengths, weaknesses } = useMemo(
    () => getStrengthsAndWeaknesses(filteredCriteria, 5),
    [filteredCriteria]
  );

  const byCategory = useMemo(() => groupByCategory(filteredCriteria), [filteredCriteria]);
  const categoryNames = useMemo(() => Array.from(byCategory.keys()).sort(), [byCategory]);

  const mainCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const name of categoryNames) {
      const m = mainCategoryFromCategoryName(name);
      if (m) set.add(m);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt"));
  }, [categoryNames]);

  const filteredCategoryNames = useMemo(() => {
    if (selectedMainCategory == null) return categoryNames;
    return categoryNames.filter(
      (n) => mainCategoryFromCategoryName(n) === selectedMainCategory
    );
  }, [categoryNames, selectedMainCategory]);

  useEffect(() => {
    setSelectedMainCategory((prev) => {
      if (prev == null) return null;
      const valid = new Set(mainCategoryOptions);
      return valid.has(prev) ? prev : null;
    });
  }, [mainCategoryOptions]);

  const modalityKey = selectedModality ?? "__all__";

  useEffect(() => {
    if (defaultMainCategoryAppliedForModalityKey.current === modalityKey) return;
    if (mainCategoryOptions.length === 0) return;

    const defaultLabel = mainCategoryOptions.find(
      (m) => m.trim().toLowerCase() === INITIAL_MAIN_CATEGORY
    );
    if (defaultLabel) {
      setSelectedMainCategory(defaultLabel);
    }
    defaultMainCategoryAppliedForModalityKey.current = modalityKey;
  }, [mainCategoryOptions, modalityKey]);

  const handleSelectMainCategory = (main: string | null) => {
    setSelectedMainCategory(main);
    defaultMainCategoryAppliedForModalityKey.current = modalityKey;
  };

  const modalitySelectOptions = useMemo(() => {
    const codes = new Set<string>();
    for (const c of criterionScores) {
      if (c.modality) codes.add(c.modality);
    }
    if (scoresByModality) {
      for (const k of Object.keys(scoresByModality)) {
        if (k) codes.add(k);
      }
    }
    const sorted = [...codes].sort((a, b) =>
      (modalityLabels[a] ?? a).localeCompare(modalityLabels[b] ?? b, "pt")
    );
    return [
      { value: "" as const, label: "Todas as modalidades" },
      ...sorted.map((code) => ({
        value: code,
        label: modalityLabels[code] ?? code,
      })),
    ];
  }, [criterionScores, scoresByModality, modalityLabels]);

  const showModalityFilter = modalitySelectOptions.length > 1;

  const activeRadarScores = useMemo(() => {
    if (!selectedModality) return scoresForRadar;
    const per = scoresByModality?.[selectedModality];
    if (per && Object.keys(per).length > 0) return per;
    const empty: Record<string, number> = {};
    for (const a of axes) empty[a.id] = 0;
    return empty;
  }, [selectedModality, scoresByModality, scoresForRadar, axes]);

  const activeDimensionScores = useMemo((): DimensionScore[] => {
    return axes.map((a) => ({
      id: a.id,
      label: a.label,
      score: activeRadarScores[a.id] ?? 0,
      maxScore,
    }));
  }, [axes, activeRadarScores, maxScore]);

  const activeOverallScore = useMemo(() => {
    if (activeDimensionScores.length === 0) return 0;
    return (
      activeDimensionScores.reduce((s, d) => s + d.score, 0) / activeDimensionScores.length
    );
  }, [activeDimensionScores]);

  const modalityControls = showModalityFilter ? (
    <div className="w-full space-y-1.5">
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]/90">
        Modalidade
      </span>
      <div
        className="flex max-w-full rounded-xl bg-[var(--bg)]/80 p-1 border border-[var(--border)] gap-0.5 overflow-x-auto scroll-smooth snap-x snap-mandatory [-webkit-overflow-scrolling:touch]"
        role="tablist"
        aria-label="Filtrar desempenho e critérios por modalidade"
      >
        {modalitySelectOptions.map((opt) => {
          const isAll = opt.value === "";
          const active = isAll ? selectedModality === null : selectedModality === opt.value;
          const displayLabel = isAll ? "Todas" : opt.label;
          return (
            <button
              key={isAll ? "all" : opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              title={isAll ? "Todas as modalidades" : opt.label}
              onClick={() => setSelectedModality(isAll ? null : opt.value)}
              className={`snap-start shrink-0 max-w-[min(72vw,240px)] truncate rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[var(--primary)] text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]/90"
              }`}
            >
              {displayLabel}
            </button>
          );
        })}
      </div>
    </div>
  ) : undefined;

  const summaryEl = (
    <EvaluationSummary
      controls={modalityControls}
      dimensionScores={activeDimensionScores}
      overallScore={activeOverallScore}
      maxScore={maxScore}
    />
  );

  // No carrossel, o mapa corporal vive no painel «Físico e corpo»: o radar fica sozinho no topo.
  const radarOnly = layout === "carousel" || physicalBodyMapOnlyInWellness;
  const radarEl = (
    <div className="space-y-2">
      <PerformanceRadarAvatarCarousel
        radar={<RadarStats scores={activeRadarScores} axes={axes} maxScore={maxScore} />}
        payload={physicalAvatarCarousel}
        radarOnly={radarOnly}
        radarOnlyHint={layout === "stack" && physicalBodyMapOnlyInWellness ? physicalRadarOnlyHint : undefined}
      />
      {physicalFichaReadOnlyLink && !radarOnly ? (
        <p className="m-0 text-center text-xs">
          <Link
            href={physicalFichaReadOnlyLink.href}
            className="font-medium text-[var(--primary-text)] no-underline hover:underline"
          >
            {physicalFichaReadOnlyLink.label}
          </Link>
        </p>
      ) : null}
    </div>
  );

  const strengthsEl = <StrengthsWeaknesses strengths={strengths} weaknesses={weaknesses} />;

  const improveEl =
    improveSuggestions.length > 0 ? (
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--bg-secondary)] p-4 shadow-md">
        <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] mb-2">
          {pt ? "Ver como melhorar na biblioteca" : "See how to improve in the library"}
        </h3>
        <ul className="list-none p-0 m-0 space-y-2">
          {improveSuggestions.map((s) => (
            <li key={s.axisId}>
              <ImproveLibraryLink
                courseId={s.course.id}
                courseName={s.course.name}
                axisLabel={s.axisLabel}
                locale={locale}
              />
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  const criteriaListEl = (
    <>
      {mainCategoryOptions.length > 1 && (
        <CriteriaMainCategoryChips
          options={mainCategoryOptions}
          selected={selectedMainCategory}
          onSelect={handleSelectMainCategory}
        />
      )}
      <div key={selectedMainCategory ?? "all"} className="space-y-3">
        {filteredCategoryNames.map((name, i) => (
          <SkillCategory
            key={name}
            categoryName={name}
            headingLabel={selectedMainCategory == null ? undefined : subLabelFromCategoryName(name)}
            items={byCategory.get(name) ?? []}
            defaultOpen={i === 0}
            showTrend={true}
          />
        ))}
      </div>
    </>
  );

  if (layout === "carousel") {
    const panels: SwipeCarouselPanel[] = [
      {
        id: "fortes",
        label: pt ? "Fortes e a melhorar" : "Strengths & focus",
        title: pt ? "Pontos fortes e a melhorar" : "Strengths and focus points",
        subtitle: pt ? "Os teus critérios com nota mais alta e mais baixa" : "Your highest and lowest criteria",
        icon: <Target size={20} />,
        content: (
          <div className="space-y-4">
            {strengthsEl}
            {improveEl}
          </div>
        ),
      },
      ...(criterionScores.length > 0
        ? [
            {
              id: "criterios",
              label: pt ? "Avaliação detalhada" : "Detailed evaluation",
              subtitle: pt ? "Tudo o que o coach avalia, de 1 a 10" : "Everything your coach scores, 1–10",
              icon: <ListChecks size={20} />,
              content: <div className="space-y-3">{criteriaListEl}</div>,
            },
          ]
        : []),
      ...extraPanels,
    ];
    return (
      <div className="space-y-6">
        {summaryEl}
        {radarEl}
        <SwipeCarousel
          title={pt ? "Explora o teu desempenho" : "Explore your performance"}
          ariaLabel={pt ? "Detalhe do desempenho" : "Performance detail"}
          prevLabel={pt ? "Painel anterior" : "Previous panel"}
          nextLabel={pt ? "Painel seguinte" : "Next panel"}
          panels={panels}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {summaryEl}
      {radarEl}
      {strengthsEl}
      {improveEl}
      {criterionScores.length > 0 && (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
            Critérios por categoria
          </h2>
          {criteriaListEl}
        </section>
      )}
    </div>
  );
}
