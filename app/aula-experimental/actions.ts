"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { weekdayFromYmd } from "@/lib/lesson-occurrences";
import { sendNewTrialAlertToAdmins, sendTrialFirstClassGuide } from "@/lib/notifications/email";
import { isTrialBookingBlockedDate } from "@/lib/trial-booking-rules";
import { SCHOOL_PUBLIC_CONTACT, formatSchoolPhoneForDisplay, getSchoolMapsUrl } from "@/lib/school-contact";

export type SubmitTrialResult = { error?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Menos do que isto entre abrir o formulário e enviar (3 passos) só é possível a um robô. */
const MIN_FILL_MS = 5000;

/** Nome «aleatório» de robô, ex.: «CkpBxitxfGJhEdbcScjOWi» — uma só palavra longa com maiúsculas no meio. */
function looksLikeBotName(name: string): boolean {
  if (/\s/.test(name) || name.length < 12) return false;
  return (name.slice(1).match(/[A-Z]/g) ?? []).length >= 2;
}

export async function submitTrialRequest(
  _prev: SubmitTrialResult | null,
  formData: FormData
): Promise<SubmitTrialResult> {
  const name = (formData.get("name") as string)?.trim();
  const contact = (formData.get("contact") as string)?.trim();
  const email = (formData.get("email") as string)?.trim() || null;
  const modality = (formData.get("modality") as string)?.trim();
  const schoolId = (formData.get("schoolId") as string)?.trim();
  const lessonSlot = (formData.get("lessonSlot") as string)?.trim() ?? "";
  const referrerStudentId = (formData.get("referrerStudentId") as string)?.trim() || null;
  const interestedPlan = (formData.get("interestedPlanName") as string)?.trim() || null;
  const honeypot = (formData.get("website") as string)?.trim() ?? "";
  const elapsedMs = Number(formData.get("elapsedMs"));

  if (!name) return { error: "Nome é obrigatório." };
  if (!contact) return { error: "Telefone é obrigatório." };
  if (email && !EMAIL_RE.test(email)) return { error: "Email inválido." };
  if (!modality) return { error: "Escolhe uma modalidade." };
  if (!schoolId) return { error: "Escolhe o local / escola." };
  if ((contact.match(/\d/g) ?? []).length < 9) return { error: "Telefone inválido." };

  const slotParts = lessonSlot.split("::");
  const lessonId = slotParts[0]?.trim() ?? "";
  const occurrenceYmd = slotParts[1]?.trim() ?? "";
  if (!lessonId || !occurrenceYmd || !/^\d{4}-\d{2}-\d{2}$/.test(occurrenceYmd)) {
    return { error: "Escolhe a data e hora da aula." };
  }
  if (isTrialBookingBlockedDate(occurrenceYmd)) {
    return { error: "Não há aulas experimentais aos sábados nem em feriados. Escolhe outro dia." };
  }

  // Anti-spam: campo escondido preenchido, envio rápido demais ou nome aleatório → finge sucesso
  // (sem gravar), para o robô não perceber que foi bloqueado.
  const isSpam = Boolean(honeypot) || !Number.isFinite(elapsedMs) || elapsedMs < MIN_FILL_MS || looksLikeBotName(name);

  let supabase;
  try {
    supabase = createAdminClient();
  } catch {
    return { error: "Configuração do servidor em falta. A inscrição não pôde ser guardada. Contacta a escola." };
  }

  const { data: lesson } = await supabase
    .from("Lesson")
    .select("id, date, modality, weekday, schoolId, isOneOff, offerTrialBooking, startTime")
    .eq("id", lessonId)
    .single();

  if (!lesson) return { error: "Aula selecionada não encontrada. Tenta novamente." };
  if ((lesson as { offerTrialBooking?: boolean }).offerTrialBooking === false) {
    return { error: "Esta aula já não está disponível para inscrição experimental. Escolhe outro horário." };
  }
  if ((lesson as { schoolId?: string }).schoolId !== schoolId) {
    return { error: "A aula não corresponde ao local escolhido." };
  }
  if ((lesson.modality ?? "") !== modality) return { error: "A aula não corresponde à modalidade escolhida." };

  const isOneOff = Boolean((lesson as { isOneOff?: boolean }).isOneOff);
  if (isOneOff) {
    const d = typeof lesson.date === "string" ? lesson.date.slice(0, 10) : "";
    if (d !== occurrenceYmd) return { error: "Data da aula inválida para esta inscrição." };
  } else {
    const wd = (lesson as { weekday?: number | null }).weekday;
    if (wd == null) return { error: "Esta aula não tem horário recorrente válido." };
    if (weekdayFromYmd(occurrenceYmd) !== wd) {
      return { error: "Data da aula inválida para esta inscrição." };
    }
  }

  const { data: cancelled } = await supabase
    .from("LessonCancellation")
    .select("id")
    .eq("lessonId", lessonId)
    .eq("date", occurrenceYmd)
    .maybeSingle();
  if (cancelled) return { error: "Esta data foi cancelada. Escolhe outra aula." };

  if (isSpam) {
    console.warn("[aula-experimental] pedido bloqueado como spam", { honeypot: Boolean(honeypot), elapsedMs });
    const startTime = (lesson as { startTime?: string | null }).startTime ?? "";
    redirect(`/aula-experimental?${new URLSearchParams({ sucesso: "1", data: occurrenceYmd, hora: startTime, escola: schoolId }).toString()}`);
  }

  let validReferrerId: string | null = null;
  if (referrerStudentId) {
    const { data: referrer } = await supabase.from("Student").select("id").eq("id", referrerStudentId).maybeSingle();
    validReferrerId = referrer?.id ?? null;
  }

  const id = crypto.randomUUID();
  const { error } = await supabase.from("TrialClass").insert({
    id,
    name,
    contact,
    email,
    modality,
    lessonDate: occurrenceYmd,
    lessonId,
    convertedToStudent: false,
    referredByStudentId: validReferrerId,
    interestedPlan,
  });

  if (error) return { error: error.message };

  const startTime = (lesson as { startTime?: string | null }).startTime ?? "";

  // Avisa por email os diretores técnicos da escola; sem diretor, o Admin Geral. Uma falha não bloqueia a marcação.
  try {
    const [{ data: school }, { data: directors }] = await Promise.all([
      supabase.from("School").select("name").eq("id", schoolId).maybeSingle(),
      supabase.from("SchoolDirector").select("userId").eq("schoolId", schoolId),
    ]);
    const directorIds = (directors ?? []).map((d) => d.userId as string);
    const { data: recipients } = directorIds.length
      ? await supabase.from("User").select("email").in("id", directorIds)
      : await supabase.from("User").select("email").eq("role", "ADMIN").eq("isNetworkAdmin", true);
    const res = await sendNewTrialAlertToAdmins({
      to: (recipients ?? []).map((r) => r.email as string),
      name,
      contact,
      email,
      modality,
      lessonDate: occurrenceYmd,
      startTime,
      schoolName: (school?.name as string | undefined) ?? "—",
      interestedPlan,
    });
    if (res.error) console.warn("[aula-experimental] aviso ao admin falhou", res.error);
  } catch (e) {
    console.warn("[aula-experimental] aviso ao admin falhou", e);
  }

  // Quem deixou email recebe o guia da primeira aula (o que levar, onde, WhatsApp). Falha não bloqueia.
  if (email) {
    try {
      const phoneDigits = SCHOOL_PUBLIC_CONTACT.phone.replace(/\D/g, "");
      const res = await sendTrialFirstClassGuide({
        to: email,
        name,
        modality,
        lessonDate: occurrenceYmd,
        startTime,
        address: SCHOOL_PUBLIC_CONTACT.address,
        mapsUrl: getSchoolMapsUrl(),
        whatsappDisplay: formatSchoolPhoneForDisplay(SCHOOL_PUBLIC_CONTACT.phone),
        whatsappUrl: `https://wa.me/${phoneDigits}`,
      });
      if (res.error) console.warn("[aula-experimental] guia da 1.ª aula falhou", res.error);
    } catch (e) {
      console.warn("[aula-experimental] guia da 1.ª aula falhou", e);
    }
  }

  revalidatePath("/aula-experimental");
  // A escola segue para o ecrã de sucesso: o WhatsApp de confirmação vai para o telefone dela.
  const params = new URLSearchParams({ sucesso: "1", data: occurrenceYmd, hora: startTime, escola: schoolId });
  if (interestedPlan) params.set("planoNome", interestedPlan);
  redirect(`/aula-experimental?${params.toString()}`);
}
