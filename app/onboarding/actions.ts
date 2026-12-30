"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentStudentId } from "@/lib/auth/get-current-student";
import { invalidateStudentGateCache } from "@/lib/student-gate-cache";
import { isTestEmail } from "@/lib/demo";

export type CompleteOnboardingResult = { error?: string };

export async function completeOnboarding(formData: FormData): Promise<CompleteOnboardingResult> {
  const studentId = await getCurrentStudentId();
  if (!studentId) return { error: "Sessão inválida. Faz login como aluno." };

  const dateOfBirth = (formData.get("dateOfBirth") as string)?.trim() || null;
  const weightRaw = (formData.get("weightKg") as string)?.trim();
  const heightRaw = (formData.get("heightCm") as string)?.trim();
  const goalsRaw = formData.get("goals") as string; // JSON array
  const schoolId = (formData.get("schoolId") as string)?.trim() || null;

  if (!dateOfBirth) return { error: "Data de nascimento é obrigatória." };

  const weightKg = weightRaw === "" ? null : Number(weightRaw);
  const heightCm = heightRaw === "" ? null : Number(heightRaw);
  if (weightRaw && (Number.isNaN(Number(weightRaw)) || Number(weightRaw) <= 0)) return { error: "Peso inválido." };
  if (heightRaw && (Number.isNaN(Number(heightRaw)) || Number(heightRaw) <= 0)) return { error: "Altura inválida." };

  let goals: string[] | null = null;
  if (goalsRaw) {
    try {
      const parsed = JSON.parse(goalsRaw) as unknown;
      goals = Array.isArray(parsed) ? parsed.filter((g): g is string => typeof g === "string") : null;
    } catch {
      goals = null;
    }
  }

  const supabase = await createClient();

  // Contas de teste ficam sempre na Escola Demo (ver isTestEmail).
  const { data: authData } = await supabase.auth.getUser();
  if (schoolId && !isTestEmail(authData.user?.email)) {
    // Só escolas abertas (não a Demo) e só antes de ter plano: depois disso a mudança é do admin.
    // Service role: o RLS de Student não deixa o aluno mudar a escola e falhava em silêncio (0 linhas, sem erro).
    const admin = createAdminClient();
    const [{ data: school }, { data: student }] = await Promise.all([
      admin.from("School").select("id").eq("id", schoolId).eq("isActive", true).neq("id", "demo-school").maybeSingle(),
      admin.from("Student").select("schoolId, planId").eq("id", studentId).maybeSingle(),
    ]);
    if (!school) return { error: "Escola indisponível." };
    if (student && !student.planId && student.schoolId !== schoolId) {
      const { error: studentError } = await admin.from("Student").update({ schoolId }).eq("id", studentId);
      if (studentError) return { error: studentError.message };
    }
  }

  const { data: existing } = await supabase
    .from("StudentProfile")
    .select("id")
    .eq("studentId", studentId)
    .maybeSingle();

  const row = {
    dateOfBirth: dateOfBirth || null,
    weightKg,
    heightCm,
    goals: goals && goals.length > 0 ? goals : null,
    hasCompletedOnboarding: true,
    updatedAt: new Date().toISOString(),
  };

  if (existing) {
    const { error } = await supabase.from("StudentProfile").update(row).eq("id", existing.id);
    if (error) return { error: error.message };
  } else {
    const id = crypto.randomUUID();
    const { error } = await supabase.from("StudentProfile").insert({ id, studentId, ...row });
    if (error) return { error: error.message };
  }

  // O middleware cacheia onboardingDone ~10s; sem invalidar, /dashboard volta a /onboarding.
  await invalidateStudentGateCache(studentId);

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
  revalidatePath("/adesao");
  revalidatePath("/escolher-plano");
  redirect("/dashboard");
}
