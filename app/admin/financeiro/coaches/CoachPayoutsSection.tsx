import { formatEur } from "@/lib/finance/format";
import { FinanceSection } from "../_components/FinanceUi";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SchoolScope } from "@/lib/school-scope-rules";
import { scopedSchoolIds } from "@/lib/school-scope";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { loadSchoolCoachMonth } from "@/lib/coach-revenue.server";
import { splitPaidLines } from "@/lib/coach-revenue";
import { CoachPayoutRow, type CoachPayoutRowView } from "./CoachPayoutRow";

const eur = formatEur;

export function ym(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string, style: "long" | "short" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("pt-PT", { month: style, year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Total por pagar aos professores (para os números do topo de «Pagar»). */
export type CoachPayoutsTotals = { toPay: number; paid: number; pendingCount: number };

/** Professores do mês fechado: valor pelas regras do contrato e «Pagar» com forma de pagamento. */
export async function loadCoachPayouts(db: SupabaseClient, scope: Exclude<SchoolScope, { kind: "none" }>, month: string, cashOnHand: number, today: string) {
  const now = new Date();
  const current = ym(now);

  const scoped = scopedSchoolIds(scope);
  const schoolIds = (scoped ?? scope.schools.map((s) => s.id)).filter((id) => id !== DEMO_SCHOOL_ID);
  const schoolName = new Map(scope.schools.map((s) => [s.id, s.name ?? s.id]));

  const [summaries, { data: payouts }, { data: refs }] = await Promise.all([
    Promise.all(schoolIds.map(async (id) => ({ schoolId: id, byCoach: await loadSchoolCoachMonth(db, id, month) }))),
    schoolIds.length
      ? db.from("CoachPayout").select("coachId, schoolId, amount, status, paidAt, paidByUserId, paymentMethod").eq("referenceMonth", month).in("schoolId", schoolIds)
      : Promise.resolve({ data: [] as { coachId: string; schoolId: string; amount: number; status: string; paidAt: string | null; paidByUserId: string | null; paymentMethod: string | null }[] }),
    db.from("ModalityRef").select("code, name"),
  ]);

  const coachIds = [...new Set(summaries.flatMap((s) => [...s.byCoach.keys()]))];
  // Forma usada da última vez com cada professor (sugerida no próximo pagamento).
  const { data: lastPaid } = coachIds.length
    ? await db.from("CoachPayout").select("coachId, paymentMethod, paidAt").in("coachId", coachIds).eq("status", "PAID").not("paymentMethod", "is", null).order("paidAt", { ascending: false }).limit(200)
    : { data: [] as { coachId: string; paymentMethod: string | null; paidAt: string | null }[] };
  const lastMethod = new Map<string, string>();
  for (const p of lastPaid ?? []) if (!lastMethod.has(p.coachId as string)) lastMethod.set(p.coachId as string, p.paymentMethod as string);
  const [{ data: coaches }, { data: mods }] = await Promise.all([
    coachIds.length ? db.from("Coach").select("id, userId").in("id", coachIds) : Promise.resolve({ data: [] as { id: string; userId: string }[] }),
    coachIds.length
      ? db.from("CoachModality").select("coachId, schoolId, modalityCode").in("coachId", coachIds)
      : Promise.resolve({ data: [] as { coachId: string; schoolId: string; modalityCode: string }[] }),
  ]);
  const payerIds = (payouts ?? []).map((p) => p.paidByUserId).filter(Boolean) as string[];
  const userIds = [...new Set([...(coaches ?? []).map((c) => c.userId as string), ...payerIds])];
  const { data: users } = userIds.length ? await db.from("User").select("id, name, email").in("id", userIds) : { data: [] as { id: string; name: string | null; email: string }[] };
  const userName = new Map((users ?? []).map((u) => [u.id as string, ((u.name as string | null)?.trim() || (u.email as string)) ?? "—"]));
  const coachUser = new Map((coaches ?? []).map((c) => [c.id as string, c.userId as string]));
  const modName = new Map((refs ?? []).map((r) => [r.code as string, r.name as string]));
  const payoutKey = (coachId: string, schoolId: string) => `${coachId}|${schoolId}`;
  const payoutBy = new Map((payouts ?? []).map((p) => [payoutKey(p.coachId as string, p.schoolId as string), p]));

  const sections = summaries.map(({ schoolId, byCoach }) => {
    const rows: CoachPayoutRowView[] = [...byCoach.values()].map((s) => {
      const p = payoutBy.get(payoutKey(s.coachId, schoolId));
      const isPaid = p?.status === "PAID";
      return {
        coachId: s.coachId,
        schoolId,
        month,
        name: userName.get(coachUser.get(s.coachId) ?? "") ?? "—",
        modalities: (mods ?? [])
          .filter((m) => m.coachId === s.coachId && m.schoolId === schoolId)
          .map((m) => modName.get(m.modalityCode as string) ?? m.modalityCode)
          .join(", "),
        studentCount: s.studentCount,
        received: s.received,
        parts: splitPaidLines(s.lines),
        forecast: s.forecast,
        canMark: month < current,
        lastMethod: lastMethod.get(s.coachId) ?? "TRANSFER",
        cashOnHand,
        today,
        paid: isPaid
          ? { at: p!.paidAt as string, by: userName.get(p!.paidByUserId as string) ?? "—", amount: Number(p!.amount), method: (p!.paymentMethod as string | null) ?? null }
          : null,
      };
    });
    rows.sort((a, b) => Number(Boolean(a.paid)) - Number(Boolean(b.paid)) || b.received - a.received);
    const toPay = rows.filter((r) => !r.paid).reduce((a, r) => a + r.received, 0);
    return { schoolId, name: schoolName.get(schoolId) ?? schoolId, rows, toPay };
  });

  const allRows = sections.flatMap((s) => s.rows);
  const totals: CoachPayoutsTotals = {
    toPay: allRows.filter((r) => !r.paid).reduce((a, r) => a + r.received, 0),
    paid: allRows.filter((r) => r.paid).reduce((a, r) => a + (r.paid?.amount ?? 0), 0),
    pendingCount: allRows.filter((r) => !r.paid && r.received > 0).length,
  };
  return { month, current, sections, totals };
}

export type CoachPayoutsData = Awaited<ReturnType<typeof loadCoachPayouts>>;

/** Professores do mês fechado: valor pelas regras do contrato e «Pagar» com forma de pagamento. */
export function CoachPayoutsSection({ data }: { data: CoachPayoutsData }) {
  const { month, current, sections } = data;
  const multi = sections.length > 1;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <FinanceSection title={`Professores · ${monthLabel(month)}`} right={data.totals.toPay > 0 ? `por pagar ${eur(data.totals.toPay)}` : undefined} />
      <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
        {month < current
          ? "Mês fechado · pagar até dia 10. Ao pagar, a saída entra logo no Extrato."
          : "Mês a decorrer · os valores ainda podem mudar; só se paga depois de o mês fechar."}
      </p>
      {sections.map((s) => (
        <div key={s.schoolId} className="card" style={{ padding: "4px clamp(12px, 3vw, 16px)" }}>
          {multi && (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "10px 0 6px", fontSize: 13.5 }}>
              <strong>{s.name}</strong>
              <span style={{ color: "var(--text-secondary)" }}>
                Por pagar <strong style={{ color: "var(--text-primary)" }}>{eur(s.toPay)}</strong>
              </span>
            </div>
          )}
          {s.rows.length === 0 ? (
            <p style={{ margin: "12px 0", fontSize: 14, color: "var(--text-secondary)" }}>
              Sem professores com modalidades registadas nesta escola. As modalidades e a percentagem das aulas personal definem-se na ficha de cada professor.
            </p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {s.rows.map((r, i) => (
                <CoachPayoutRow key={r.coachId} row={r} first={i === 0 && !multi} />
              ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}
