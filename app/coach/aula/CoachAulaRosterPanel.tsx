"use client";

import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import type { CoachLessonStudentRow } from "@/lib/coach-lesson-eligible-students";
import type { ModalityEvaluationConfigPayload } from "@/lib/evaluation-config";
import { AttendanceRow } from "./AttendanceRow";
import { CoachClassRpeBulk } from "./CoachClassRpeBulk";
import { CoachClassPhysicalLog } from "./CoachClassPhysicalLog";
import type { CustomExercise } from "@/lib/physical-training/exercises";
import { StoryChallengeConfirm, type PendingForUi } from "@/components/story/StoryChallengeConfirm";
import { CoachClassLoadSummary } from "./CoachClassLoadSummary";
import { CoachClassMindSummary } from "./CoachClassMindSummary";
import { CoachLessonFocusPicker } from "./CoachLessonFocusPicker";
import type { LessonFocus } from "@/lib/rpe-labels";

type RosterFilter = "all" | "no_rsvp" | "pending";

type Props = {
  students: CoachLessonStudentRow[];
  lessonId: string;
  occurrenceDate: string;
  modality: string;
  evaluationConfig: ModalityEvaluationConfigPayload | null;
  canEvaluate: boolean;
  focus?: LessonFocus[];
  /** Registo físico: presentes (com idade e sexo) e registos já feitos hoje. */
  /** Modo História: desafios que os presentes têm por fazer. */
  story?: PendingForUi[];
  physical?: { students: { studentId: string; name: string; age: number | null; sex: "M" | "F" | null }[]; existing: { studentId: string; exercise: string; value: number }[]; custom: CustomExercise[] };
};

export function CoachAulaRosterPanel({
  students,
  lessonId,
  occurrenceDate,
  modality,
  evaluationConfig,
  canEvaluate,
  focus = [],
  physical,
  story = [],
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RosterFilter>("all");

  const counts = useMemo(() => {
    const confirmed = students.filter((s) => s.status === "CONFIRMED").length;
    const pending = students.filter((s) => s.status === "PENDING").length;
    const noRsvp = students.filter((s) => s.status == null).length;
    const absent = students.filter((s) => s.status === "ABSENT").length;
    return { confirmed, pending, noRsvp, absent, total: students.length };
  }, [students]);

  // Presentes ainda sem nota de esforço (para o «Esforço da aula»).
  const unratedAttendanceIds = useMemo(
    () => students.filter((s) => s.status === "CONFIRMED" && s.attendanceId && s.rpe == null).map((s) => s.attendanceId as string),
    [students]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (filter === "no_rsvp" && s.status != null) return false;
      if (filter === "pending" && s.status !== "PENDING") return false;
      if (!q) return true;
      const name = (s.name ?? "").toLowerCase();
      const email = s.email.toLowerCase();
      return name.includes(q) || email.includes(q);
    });
  }, [students, query, filter]);

  const filterBtn = (key: RosterFilter, label: string) => (
    <button
      key={key}
      type="button"
      className={filter === key ? "btn btn-primary" : "btn btn-secondary"}
      style={{ fontSize: 13, padding: "6px 12px" }}
      onClick={() => setFilter(key)}
    >
      {label}
    </button>
  );

  return (
    <div>
      <CoachClassLoadSummary students={students} />
      <CoachClassMindSummary students={students} focus={focus} />
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 12,
          fontSize: "clamp(13px, 3.2vw, 15px)",
          color: "var(--text-secondary)",
        }}
      >
        <span>
          <strong style={{ color: "var(--text-primary)" }}>{counts.total}</strong> elegíveis
        </span>
        <span>·</span>
        <span>{counts.confirmed} presentes</span>
        <span>·</span>
        <span>{counts.pending} marcaram Vou</span>
        <span>·</span>
        <span>{counts.noRsvp} sem pré-confirmação</span>
      </div>

      <CoachLessonFocusPicker lessonId={lessonId} occurrenceDate={occurrenceDate} initial={focus} />

      {unratedAttendanceIds.length > 0 ? (
        <CoachClassRpeBulk lessonId={lessonId} occurrenceDate={occurrenceDate} attendanceIds={unratedAttendanceIds} />
      ) : null}

      {physical && physical.students.length > 0 ? (
        <CoachClassPhysicalLog lessonId={lessonId} occurrenceDate={occurrenceDate} students={physical.students} existing={physical.existing} custom={physical.custom} />
      ) : null}

      {story.length > 0 && physical ? (
        <section style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-lg, 12px)", background: "var(--surface)", padding: 12, marginBottom: 12 }}>
          <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 700 }}>📖 Desafios da história</h3>
          <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--text-secondary)" }}>Presentes que precisam de um desafio feito na escola para avançar no Modo História.</p>
          <StoryChallengeConfirm pending={story} partners={physical.students.map((s) => ({ studentId: s.studentId, name: s.name }))} lessonId={lessonId} today={occurrenceDate} compact />
        </section>
      ) : null}

      <label style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
        <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text-primary)" }}>Pesquisar aluno</span>
        <input
          type="search"
          className="input"
          placeholder="Nome ou email"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </label>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        {filterBtn("all", "Todos")}
        {filterBtn("no_rsvp", "Sem pré-confirmação")}
        {filterBtn("pending", "Marcaram Vou")}
      </div>

      {filtered.length === 0 ? (
        <div className="coach-aula-empty-list">
          <span className="coach-aula-empty-icon" aria-hidden>
            <Users size={32} />
          </span>
          <p>Nenhum aluno encontrado com estes filtros.</p>
          <p className="coach-aula-empty-hint">
            A lista inclui alunos ativos da escola elegíveis para esta modalidade (ou todas, no plano FULL).
          </p>
        </div>
      ) : (
        <ul className="coach-aula-attendance-list" role="list">
          {filtered.map((s) => (
            <AttendanceRow
              key={s.studentId}
              attendanceId={s.attendanceId}
              studentId={s.studentId}
              studentName={s.name}
              studentEmail={s.email}
              status={s.status}
              checkedInAt={s.checkedInAt}
              lessonId={lessonId}
              occurrenceDate={occurrenceDate}
              modality={modality}
              evaluationConfig={evaluationConfig}
              evaluatedInThisLesson={s.evaluatedInThisLesson}
              lastEvalScoresByModality={s.lastEvalScoresByModality}
              preLessonWellness={s.preLessonWellness}
              trainingLoad={s.trainingLoad ?? null}
              rpe={s.rpe}
              rpeRecordedAt={s.rpeRecordedAt}
              rpeSource={s.rpeSource}
              coachRpe={s.coachRpe}
              monthlyLimit={s.monthlyLimit}
              isCrossModality={s.isCrossModality}
              feesDue={s.feesDue}
              tuitionLate={s.tuitionLate ?? false}
              profile={{
                name: s.name,
                email: s.email,
                avatarUrl: s.avatarUrl,
                phone: s.phone,
                weightKg: s.weightKg,
                heightCm: s.heightCm,
                medicalNotes: s.medicalNotes,
                emergencyContact: s.emergencyContact,
              }}
              canEvaluate={canEvaluate}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
