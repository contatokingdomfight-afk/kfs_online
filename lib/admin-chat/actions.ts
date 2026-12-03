"use server";

import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { searchStudentIdsByQuery } from "@/lib/admin-search-students";
import { filterSchools, getSchoolScope, scopedSchoolIds } from "@/lib/school-scope";

export type ChatStudentSearchResult = { error: string } | { results: Array<{ studentId: string; name: string; email: string }> };

/** Busca de aluno por nome/email/telefone para o assistente do admin (chat). */
export async function searchStudentsForChat(query: string): Promise<ChatStudentSearchResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };

  const q = query.trim();
  if (q.length < 2) return { error: "Indica pelo menos 2 caracteres." };

  const supabase = createAdminClient();
  const ids = await searchStudentIdsByQuery(supabase, q);
  if (ids.length === 0) return { results: [] };

  // Diretor: só alunos da(s) sua(s) escola(s).
  const { data: students } = await filterSchools(
    supabase.from("Student").select("id, userId"),
    scopedSchoolIds(await getSchoolScope())
  ).in("id", ids);
  const userIds = [...new Set((students ?? []).map((s) => s.userId))];
  const { data: users } = await supabase.from("User").select("id, name, email").in("id", userIds);
  const userById = new Map((users ?? []).map((u) => [u.id, u]));

  const results = (students ?? []).map((s) => {
    const u = userById.get(s.userId);
    return {
      studentId: s.id as string,
      name: u?.name ?? u?.email ?? "—",
      email: u?.email ?? "",
    };
  });

  results.sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return { results: results.slice(0, 8) };
}

/**
 * Escolas que este admin pode usar, para o assistente perguntar (ou pular, se só houver uma).
 * Diretor: só as suas escolas. Admin Geral: todas as do backoffice.
 */
export async function getSchoolsForChat(): Promise<{ id: string; name: string }[]> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return [];

  const scope = await getSchoolScope();
  if (scope.kind === "none") return [];
  return [...scope.schools].sort((a, b) => a.name.localeCompare(b.name, "pt")).map(({ id, name }) => ({ id, name }));
}

export type ChatStudentCard = {
  studentId: string;
  name: string;
  status: string | null;
  modality: string | null;
  school: string | null;
  planName: string | null;
  dueDay: number | null;
  lateCount: number;
  lateTotal: number;
};

export type ChatStudentCardsResult =
  | { error: string }
  | { cards: ChatStudentCard[]; others: Array<{ studentId: string; name: string }>; moreCount: number };

const CARD_LIMIT = 3;
const OTHERS_LIMIT = 4;
const LATE_PAYMENT_TYPES = ["TUITION", "LOYALTY_EXIT", "ENROLLMENT", "INSURANCE"];

/**
 * Cartões de aluno para o assistente: quem escreve um nome recebe o estado do aluno e ações rápidas.
 * Com `studentId`, devolve só esse aluno (clique em «Também: …»).
 */
export async function getStudentCardsForChat(input: { query?: string; studentId?: string }): Promise<ChatStudentCardsResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };

  const supabase = createAdminClient();
  let ids: string[];
  if (input.studentId) {
    ids = [input.studentId];
  } else {
    const q = (input.query ?? "").trim();
    if (q.length < 2) return { cards: [], others: [], moreCount: 0 };
    ids = await searchStudentIdsByQuery(supabase, q);
  }
  if (ids.length === 0) return { cards: [], others: [], moreCount: 0 };

  // Diretor: só alunos da(s) sua(s) escola(s).
  const { data: studentsData } = await filterSchools(
    supabase.from("Student").select("id, userId, status, primaryModality, planId, paymentDueDay, schoolId"),
    scopedSchoolIds(await getSchoolScope())
  ).in("id", ids.slice(0, 50));
  const students = (studentsData ?? []) as Array<{
    id: string;
    userId: string;
    status: string | null;
    primaryModality: string | null;
    planId: string | null;
    paymentDueDay: number | null;
    schoolId: string | null;
  }>;
  if (students.length === 0) return { cards: [], others: [], moreCount: 0 };

  const { data: users } = await supabase.from("User").select("id, name, email").in("id", [...new Set(students.map((s) => s.userId))]);
  const userById = new Map((users ?? []).map((u) => [u.id as string, u as { name: string | null; email: string | null }]));
  const named = students
    .map((s) => ({ s, name: userById.get(s.userId)?.name ?? userById.get(s.userId)?.email ?? "—" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt"));

  const top = named.slice(0, CARD_LIMIT);
  const rest = named.slice(CARD_LIMIT);
  const topIds = top.map((t) => t.s.id);
  const planIds = [...new Set(top.map((t) => t.s.planId).filter((x): x is string => !!x))];
  const schoolIds = [...new Set(top.map((t) => t.s.schoolId).filter((x): x is string => !!x))];
  const modalityCodes = [...new Set(top.map((t) => t.s.primaryModality).filter((x): x is string => !!x))];

  const [{ data: late }, { data: plans }, { data: schools }, { data: modalities }] = await Promise.all([
    supabase.from("Payment").select("studentId, amount").in("studentId", topIds).eq("status", "LATE").in("paymentType", LATE_PAYMENT_TYPES),
    planIds.length ? supabase.from("Plan").select("id, name").in("id", planIds) : Promise.resolve({ data: [] }),
    schoolIds.length ? supabase.from("School").select("id, name").in("id", schoolIds) : Promise.resolve({ data: [] }),
    modalityCodes.length ? supabase.from("Modality").select("code, name").in("code", modalityCodes) : Promise.resolve({ data: [] }),
  ]);

  const lateBy = new Map<string, { count: number; total: number }>();
  for (const p of (late ?? []) as Array<{ studentId: string; amount: number | string }>) {
    const amount = Number(p.amount);
    if (!(amount > 0)) continue;
    const cur = lateBy.get(p.studentId) ?? { count: 0, total: 0 };
    lateBy.set(p.studentId, { count: cur.count + 1, total: cur.total + amount });
  }
  const planName = new Map(((plans ?? []) as Array<{ id: string; name: string }>).map((p) => [p.id, p.name]));
  const schoolName = new Map(((schools ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  const modalityName = new Map(((modalities ?? []) as Array<{ code: string; name: string }>).map((m) => [m.code, m.name]));

  const cards: ChatStudentCard[] = top.map(({ s, name }) => ({
    studentId: s.id,
    name,
    status: s.status,
    modality: s.primaryModality ? modalityName.get(s.primaryModality) ?? s.primaryModality : null,
    school: s.schoolId ? schoolName.get(s.schoolId) ?? null : null,
    planName: s.planId ? planName.get(s.planId) ?? null : null,
    dueDay: s.paymentDueDay,
    lateCount: lateBy.get(s.id)?.count ?? 0,
    lateTotal: lateBy.get(s.id)?.total ?? 0,
  }));

  return {
    cards,
    others: rest.slice(0, OTHERS_LIMIT).map(({ s, name }) => ({ studentId: s.id, name })),
    moreCount: Math.max(0, rest.length - OTHERS_LIMIT),
  };
}
