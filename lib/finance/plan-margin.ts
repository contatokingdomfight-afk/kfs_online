import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { loadSchoolCoachModalities, loadSchoolTuitionCharges } from "@/lib/coach-revenue.server";
import { baseWithoutVat, round2, splitCharge } from "@/lib/coach-revenue";

/** O que fica para a escola em cada plano, no mês (mensalidades pagas nesse mês). */
export type PlanMarginRow = {
  planName: string;
  /** Preço de tabela com IVA. */
  listPrice: number;
  students: number;
  /** Recebido de facto (com IVA, depois de descontos). */
  received: number;
  /** Descontos face ao preço de tabela (fidelização, família, cupões). */
  discounts: number;
  /** Recebido sem IVA. */
  net: number;
  /** Parte dos professores (regras do contrato). */
  coaches: number;
  /** net − coaches. */
  school: number;
  /** school ÷ net (0–1). */
  schoolPct: number;
};

export type PlanMarginReport = { rows: PlanMarginRow[]; total: Omit<PlanMarginRow, "planName" | "listPrice">;
  /** Há mensalidades pagas numa escola sem professores com modalidades: a parte deles fica a 0 € e a margem vem alta demais. */
  coachCostsMissing: boolean;
};

export async function loadPlanMargins(db: SupabaseClient, month: string, schoolIds: string[]): Promise<PlanMarginReport> {
  const ids = schoolIds.filter((id) => id !== DEMO_SCHOOL_ID);
  const perSchool = await Promise.all(
    ids.map(async (id) => {
      const [charges, coachMods] = await Promise.all([loadSchoolTuitionCharges(db, id, month), loadSchoolCoachModalities(db, id)]);
      return { charges: charges.filter((c) => c.paid), coachMods };
    })
  );

  const byPlan = new Map<string, PlanMarginRow & { ids: Set<string> }>();
  for (const { charges, coachMods } of perSchool) {
    for (const c of charges) {
      const row =
        byPlan.get(c.plan.name) ??
        { planName: c.plan.name, listPrice: c.plan.price, students: 0, received: 0, discounts: 0, net: 0, coaches: 0, school: 0, schoolPct: 0, ids: new Set<string>() };
      const paid = c.amountPaid ?? c.plan.price;
      row.ids.add(c.studentId);
      row.received += paid;
      row.discounts += Math.max(0, c.plan.price - paid);
      row.net += baseWithoutVat(paid);
      row.coaches += splitCharge(c, coachMods).reduce((a, s) => a + s.amount, 0);
      byPlan.set(c.plan.name, row);
    }
  }

  const finish = <T extends Omit<PlanMarginRow, "planName" | "listPrice">>(r: T): T => {
    r.received = round2(r.received);
    r.discounts = round2(r.discounts);
    r.net = round2(r.net);
    r.coaches = round2(r.coaches);
    r.school = round2(r.net - r.coaches);
    r.schoolPct = r.net > 0 ? r.school / r.net : 0;
    return r;
  };

  const rows = [...byPlan.values()]
    .map(({ ids: set, ...r }) => finish({ ...r, students: set.size }))
    .sort((a, b) => b.net - a.net);
  const total = finish({
    students: rows.reduce((a, r) => a + r.students, 0),
    received: rows.reduce((a, r) => a + r.received, 0),
    discounts: rows.reduce((a, r) => a + r.discounts, 0),
    net: rows.reduce((a, r) => a + r.net, 0),
    coaches: rows.reduce((a, r) => a + r.coaches, 0),
    school: 0,
    schoolPct: 0,
  });
  const coachCostsMissing = perSchool.some((s) => s.charges.length > 0 && s.coachMods.size === 0);
  return { rows, total, coachCostsMissing };
}
