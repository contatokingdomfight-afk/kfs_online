import { createClient } from "@/lib/supabase/server";
import { calendarDateLisbon, minutesSinceMidnightLisbon } from "@/lib/lesson-check-in-window";
import { MODALITY_LABELS } from "@/lib/lesson-utils";
import { WellnessTodayForm } from "./WellnessTodayForm";

const toMin = (s: string | null | undefined) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * «Como estás hoje?» na Home: uma vez por dia, até o aluno responder (haja aula ou não).
 * Se tiver uma aula de hoje marcada («Vou» ou check-in) que ainda não acabou, a resposta fica ligada a essa
 * aula para o coach a ver antes do treino; senão fica como registo diário. Respondido, só volta no dia seguinte.
 */
export async function HomeWellnessPrompt({ studentId, locale }: { studentId: string; locale: "pt" | "en" }) {
  const pt = locale !== "en";
  const supabase = await createClient();
  const now = new Date();
  const today = calendarDateLisbon(now);
  const nowMin = minutesSinceMidnightLisbon(now);

  const [{ count: doneToday }, { data: att }] = await Promise.all([
    supabase.from("PreLessonWellness").select("id", { count: "exact", head: true }).eq("studentId", studentId).eq("occurrenceDate", today),
    supabase.from("Attendance").select("lessonId").eq("studentId", studentId).eq("occurrenceDate", today).in("status", ["PENDING", "CONFIRMED"]),
  ]);
  if ((doneToday ?? 0) > 0) return null;

  const lessonIds = ((att ?? []) as { lessonId: string }[]).map((a) => a.lessonId);
  let next: { id: string; modality: string; startTime: string | null } | undefined;
  if (lessonIds.length > 0) {
    const { data: lessons } = await supabase.from("Lesson").select("id, modality, startTime, endTime").in("id", lessonIds);
    next = ((lessons ?? []) as { id: string; modality: string; startTime: string | null; endTime: string | null }[])
      .filter((l) => {
        const end = toMin(l.endTime);
        return end == null || end > nowMin;
      })
      .sort((a, b) => (toMin(a.startTime) ?? 0) - (toMin(b.startTime) ?? 0))[0];
  }

  const subtitle = next
    ? `${MODALITY_LABELS[next.modality] ?? next.modality} ${pt ? "hoje às" : "today at"} ${(next.startTime ?? "").slice(0, 5)} · ${pt ? "o teu coach vê isto antes da aula" : "your coach sees this before class"}`
    : pt
      ? "Sono, corpo e cabeça · 1 vez por dia"
      : "Sleep, body and mind · once a day";
  return <WellnessTodayForm lessonId={next?.id ?? null} occurrenceDate={today} subtitle={subtitle} locale={locale} />;
}
