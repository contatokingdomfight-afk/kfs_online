import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CalendarClock, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { isKidsModality } from "@/lib/coach-revenue";
import { getSchoolScope, scopedSchoolIds } from "@/lib/school-scope";
import { filterSchools } from "@/lib/school-scope-rules";
import { inChunks } from "@/lib/graduation/queries";
import { BeltSwatch } from "@/components/graduation/BeltSwatch";
import { GradeName } from "@/components/graduation/GradeName";
import { formatExamDate } from "@/components/graduation/ExamStatusChip";

type Candidate = { id: string; eventId: string; studentId: string; gradeId: string; placementAwardedGradeId: string | null; mode: string | null };
type Event = { id: string; title: string; modalityCode: string; scheduledAt: string; resultsRevealAt: string | null };
type Grade = { id: string; name: string; colors: string[] | null; sortOrder: number | null };
type Row = { id: string; name: string; event: Event; grade: Grade | undefined; gradeId: string; placement: boolean; day: string; kids: boolean };
type Group = { key: string; title: React.ReactNode; subtitle: React.ReactNode; href?: string; swatch?: { colors: string[]; modality: string }; rows: Row[] };

export type PorRevelarParams = { q?: string; g?: string; d?: string; o?: string; k?: string };

const ORDERS = [
  { key: "exame", label: "Por exame" },
  { key: "grau", label: "Por grau / cor" },
  { key: "nome", label: "Por nome" },
] as const;

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Dia do exame (AAAA-MM-DD) em Lisboa. */
const lisbonDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Lisbon" });
const formatDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-PT", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Lisbon" });

/** Aprovados cujo resultado ainda não foi revelado (liberado) na plataforma, com filtros e ordenação. */
export async function PorRevelarTab({
  supabase,
  modalities,
  params,
}: {
  supabase: SupabaseClient;
  modalities: { code: string; name: string }[];
  params: PorRevelarParams;
}) {
  const { data: eventsData } = await filterSchools(
    supabase.from("GraduationExamEvent").select("id, title, modalityCode, scheduledAt, resultsRevealAt"),
    scopedSchoolIds(await getSchoolScope())
  );
  const events = (eventsData ?? []) as Event[];
  const eventById = new Map(events.map((e) => [e.id, e]));

  const candidates = await inChunks(
    [...eventById.keys()],
    async (chunk) =>
      ((
        await supabase
          .from("GraduationExamCandidate")
          .select("id, eventId, studentId, gradeId, placementAwardedGradeId, mode")
          .eq("status", "PASSED")
          .is("revealedAt", null)
          .in("eventId", chunk)
      ).data ?? []) as Candidate[]
  );

  const studentIds = [...new Set(candidates.map((c) => c.studentId))];
  const gradeIds = [...new Set(candidates.map((c) => c.placementAwardedGradeId ?? c.gradeId))];
  const [students, grades] = await Promise.all([
    inChunks(studentIds, async (chunk) => ((await supabase.from("Student").select("id, userId, primaryModality").in("id", chunk)).data ?? []) as { id: string; userId: string | null; primaryModality: string | null }[]),
    inChunks(gradeIds, async (chunk) => ((await supabase.from("GraduationGrade").select("id, name, colors, sortOrder").in("id", chunk)).data ?? []) as Grade[]),
  ]);
  const userIds = [...new Set(students.map((s) => s.userId).filter((v): v is string => !!v))];
  const users = await inChunks(userIds, async (chunk) => ((await supabase.from("User").select("id, name").in("id", chunk)).data ?? []) as { id: string; name: string | null }[]);

  const userName = new Map(users.map((u) => [u.id, (u.name ?? "").trim()]));
  const studentName = new Map(students.map((s) => [s.id, (s.userId && userName.get(s.userId)) || "Aluno"]));
  const kidsStudent = new Set(students.filter((s) => s.primaryModality && isKidsModality(s.primaryModality)).map((s) => s.id));
  const gradeById = new Map(grades.map((g) => [g.id, g]));
  const modalityName = new Map(modalities.map((m) => [m.code, m.name]));
  const modName = (code: string) => modalityName.get(code) ?? code;

  const all: Row[] = candidates
    .filter((c) => eventById.has(c.eventId))
    .map((c) => {
      const event = eventById.get(c.eventId)!;
      const gradeId = c.placementAwardedGradeId ?? c.gradeId;
      return {
        id: c.id,
        name: studentName.get(c.studentId) ?? "Aluno",
        event,
        grade: gradeById.get(gradeId),
        gradeId,
        placement: c.mode === "PLACEMENT",
        day: lisbonDay(event.scheduledAt),
        kids: kidsStudent.has(c.studentId) || isKidsModality(event.modalityCode),
      };
    });

  // Opções dos filtros (só o que existe na lista).
  const multiModality = new Set(all.map((r) => r.event.modalityCode)).size > 1;
  const gradeOptions = [...new Map(all.map((r) => [r.gradeId, r])).values()]
    .sort((a, b) => modName(a.event.modalityCode).localeCompare(modName(b.event.modalityCode), "pt") || (a.grade?.sortOrder ?? 0) - (b.grade?.sortOrder ?? 0))
    .map((r) => ({ id: r.gradeId, label: `${r.grade?.name ?? "Grau"}${multiModality ? ` · ${modName(r.event.modalityCode)}` : ""}` }));
  const dayOptions = [...new Set(all.map((r) => r.day))].sort();

  const q = normalize((params.q ?? "").trim());
  const g = params.g && gradeOptions.some((o) => o.id === params.g) ? params.g : "";
  const d = params.d && dayOptions.includes(params.d) ? params.d : "";
  const k = params.k === "kids" || params.k === "adultos" ? params.k : "";
  const hasKidsChoice = all.some((r) => r.kids) && all.some((r) => !r.kids);
  const order = ORDERS.some((o) => o.key === params.o) ? (params.o as (typeof ORDERS)[number]["key"]) : "exame";
  const filtered = all.filter((r) => (!q || normalize(r.name).includes(q)) && (!g || r.gradeId === g) && (!d || r.day === d) && (!k || (k === "kids") === r.kids));
  const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, "pt");

  let groups: Group[];
  if (order === "exame") {
    const map = new Map<string, Row[]>();
    for (const r of filtered) map.set(r.event.id, [...(map.get(r.event.id) ?? []), r]);
    groups = [...map.values()]
      .map((rows) => rows[0].event)
      .sort((a, b) => (a.resultsRevealAt ?? "9999").localeCompare(b.resultsRevealAt ?? "9999") || a.scheduledAt.localeCompare(b.scheduledAt))
      .map((e) => ({
        key: e.id,
        title: e.title,
        subtitle: `${e.resultsRevealAt ? `Revelação: ${formatExamDate(e.resultsRevealAt)}` : "Sem data de revelação"} · ${modName(e.modalityCode)}`,
        href: `/coach/graduacao/${e.id}?separador=aprovados`,
        rows: map.get(e.id)!.sort(byName),
      }));
  } else if (order === "grau") {
    const map = new Map<string, Row[]>();
    for (const r of filtered) map.set(r.gradeId, [...(map.get(r.gradeId) ?? []), r]);
    groups = [...map.values()]
      .sort(
        (a, b) =>
          modName(a[0].event.modalityCode).localeCompare(modName(b[0].event.modalityCode), "pt") ||
          (b[0].grade?.sortOrder ?? 0) - (a[0].grade?.sortOrder ?? 0)
      )
      .map((rows) => ({
        key: rows[0].gradeId,
        title: <GradeName name={rows[0].grade?.name ?? "Grau"} />,
        subtitle: `${modName(rows[0].event.modalityCode)} · ${rows.length} ${rows.length === 1 ? "aluno" : "alunos"}`,
        swatch: { colors: (rows[0].grade?.colors ?? []).filter(Boolean), modality: rows[0].event.modalityCode },
        rows: rows.sort(byName),
      }));
  } else {
    groups = filtered.length ? [{ key: "todos", title: null, subtitle: null, rows: [...filtered].sort(byName) }] : [];
  }

  const hasFilters = !!(q || g || d || k);
  const activeCount = [q, g, d, k, order !== "exame" ? order : ""].filter(Boolean).length;
  const listStyle: React.CSSProperties = { listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" };
  const selectStyle: React.CSSProperties = { flex: "1 1 150px", minWidth: 0 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      {all.length === 0 ? (
        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
          Não há aprovados à espera de revelação. Os resultados aparecem aqui depois de aprovares um aluno e até serem revelados.
        </p>
      ) : (
        <>
          <details open={activeCount > 0 || undefined} className="card" style={{ padding: "var(--space-3)" }}>
            <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, fontSize: "var(--text-sm)", fontWeight: 600, listStyle: "none" }}>
              <SlidersHorizontal size={16} aria-hidden />
              Filtros e ordenação
              {activeCount > 0 && (
                <span style={{ fontSize: "var(--text-xs)", padding: "2px 8px", borderRadius: 999, background: "var(--primary)", color: "#fff" }}>{activeCount}</span>
              )}
              <span style={{ marginLeft: "auto", fontSize: "var(--text-xs)", fontWeight: 500, color: "var(--text-secondary)" }}>mostrar / esconder</span>
            </summary>
          <form action="/coach/graduacao" method="get" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: "var(--space-3)" }}>
            <input type="hidden" name="tab" value="aprovados" />
            <div style={{ display: "flex", gap: 8 }}>
              <input
                name="q"
                type="search"
                defaultValue={params.q ?? ""}
                className="input"
                placeholder="Procurar aluno"
                aria-label="Procurar aluno"
                style={{ flex: 1, minWidth: 0 }}
              />
              <button type="submit" className="btn btn-secondary" aria-label="Aplicar" style={{ flexShrink: 0 }}>
                <Search size={16} aria-hidden />
              </button>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select name="g" defaultValue={g} className="input" aria-label="Filtrar por grau" style={selectStyle}>
                <option value="">Todos os graus</option>
                {gradeOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select name="d" defaultValue={d} className="input" aria-label="Filtrar por dia do exame" style={selectStyle}>
                <option value="">Todos os dias</option>
                {dayOptions.map((day) => (
                  <option key={day} value={day}>
                    {formatDay(day)}
                  </option>
                ))}
              </select>
              {(hasKidsChoice || k) && (
                <select name="k" defaultValue={k} className="input" aria-label="Filtrar KIDS ou adultos" style={selectStyle}>
                  <option value="">KIDS e adultos</option>
                  <option value="kids">Só KIDS</option>
                  <option value="adultos">Sem KIDS</option>
                </select>
              )}
              <select name="o" defaultValue={order} className="input" aria-label="Organizar" style={selectStyle}>
                {ORDERS.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button type="submit" className="btn btn-primary">
                Aplicar
              </button>
              {(hasFilters || order !== "exame") && (
                <Link href="/coach/graduacao?tab=aprovados" style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
                  Limpar
                </Link>
              )}
            </div>
          </form>
          </details>

          <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            {hasFilters
              ? `${filtered.length} de ${all.length} ${all.length === 1 ? "aprovado" : "aprovados"} por revelar.`
              : `${all.length} ${all.length === 1 ? "aluno aprovado ainda não sabe" : "alunos aprovados ainda não sabem"} o resultado. O grau é atribuído e o aluno notificado na data de revelação (ou quando carregas em «Revelar agora» no exame).`}
          </p>
          {filtered.length === 0 && <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>Nenhum aluno encontrado com estes filtros.</p>}
        </>
      )}

      {groups.map((grp) => {
        const header = grp.title ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: "var(--space-2)" }}>
            {grp.swatch && <BeltSwatch colors={grp.swatch.colors} width={36} height={12} modality={grp.swatch.modality} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: "block", fontSize: "var(--text-base)" }}>{grp.title}</strong>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 2, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                {grp.href && <CalendarClock size={13} aria-hidden />}
                {grp.subtitle}
              </span>
            </div>
            {grp.href && <ChevronRight size={18} aria-hidden style={{ color: "var(--text-secondary)", flexShrink: 0 }} />}
          </div>
        ) : null;
        return (
          <section key={grp.key} style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {header && grp.href ? (
              <Link href={grp.href} style={{ textDecoration: "none", color: "var(--text-primary)" }}>
                {header}
              </Link>
            ) : (
              header
            )}
            <ul style={listStyle}>
              {grp.rows.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/coach/graduacao/${r.event.id}?separador=aprovados`}
                    className="card"
                    style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", textDecoration: "none", color: "var(--text-primary)" }}
                  >
                    <BeltSwatch colors={(r.grade?.colors ?? []).filter(Boolean)} width={36} height={12} modality={r.event.modalityCode} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: "block", fontSize: "var(--text-base)", overflowWrap: "anywhere" }}>{r.name}</strong>
                      <span style={{ display: "block", marginTop: 2, fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
                        {r.placement ? "Nivelamento · " : ""}
                        <GradeName name={r.grade?.name ?? "Grau"} />
                        {order !== "exame" && ` · ${modName(r.event.modalityCode)}`}
                      </span>
                      {order !== "exame" && (
                        <span style={{ display: "block", marginTop: 2, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                          {r.event.title} · {formatDay(r.day)}
                          {r.event.resultsRevealAt ? ` · revelação ${formatExamDate(r.event.resultsRevealAt)}` : ""}
                        </span>
                      )}
                    </div>
                    <ChevronRight size={18} aria-hidden style={{ color: "var(--text-secondary)", flexShrink: 0 }} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
