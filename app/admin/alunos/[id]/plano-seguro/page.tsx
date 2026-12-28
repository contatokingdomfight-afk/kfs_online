import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { redirect } from "next/navigation";
import { AdminAlunoQuickActions } from "../EditarAlunoForm";
import { StudentPersonalCoachSection } from "../StudentPersonalCoachSection";
import { isPersonalPlan } from "@/lib/kingdom-plans-constants";
import { loadPersonalCoachOptions, loadStudentPersonalCoaches } from "@/lib/personal-training";
import { StudentInsuranceSection } from "../StudentInsuranceSection";
import { StudentDropInSessionsPanel } from "@/components/students/StudentDropInSessionsPanel";
import { getFeeSettingsForStudent } from "@/lib/school-fees";
import { formatInTimeZone } from "date-fns-tz";
import { LISBON_TZ } from "@/lib/lisbon-payment-dates";

type Props = { params: Promise<{ id: string }> };

export default async function AdminAlunoPlanoSeguroPage({ params }: Props) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");

  const { id: studentId } = await params;
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const { data: student } = await supabase
    .from("Student")
    .select("id, userId, planId, schoolId, adminGrantedFullAccess, syntheticLoginEmail")
    .eq("id", studentId)
    .single();

  if (!student) return null;

  const { data: user } = await supabase.from("User").select("role, email").eq("id", student.userId).maybeSingle();

  const { data: plan } = student.planId ? await supabase.from("Plan").select("name").eq("id", student.planId).maybeSingle() : { data: null };
  const schoolId = (student.schoolId as string | null) ?? "";
  const personal = isPersonalPlan(student.planId, plan?.name as string | null | undefined)
    ? await Promise.all([loadPersonalCoachOptions(supabase, [schoolId]), loadStudentPersonalCoaches(supabase, [studentId])])
    : null;

  const [{ data: waiverRow }, { data: agreementRow }, { data: enrollmentRow }, { data: coverageRow }, insuranceSettings] =
    await Promise.all([
      supabase
        .from("StudentWaiver")
        .select("waiverSigned, waiverSignedAt, signatureName, signatureImageUrl")
        .eq("studentId", studentId)
        .maybeSingle(),
      supabase
        .from("StudentMembershipAgreement")
        .select("agreementSigned, agreementSignedAt, signatureName, signatureImageUrl")
        .eq("studentId", studentId)
        .maybeSingle(),
      supabase
        .from("StudentEnrollmentForm")
        .select(
          "formCompleted, formCompletedAt, taxId, idDocument, paymentMethod, debitIban, emergencyContactName, emergencyContactPhone, paymentProofPath, paymentProofFileName, paymentProofUploadedAt"
        )
        .eq("studentId", studentId)
        .maybeSingle(),
      supabase
        .from("StudentInsuranceCoverage")
        .select("covered, coverageStartDate, coverageEndDate, policyReference, notes")
        .eq("studentId", studentId)
        .maybeSingle(),
      getFeeSettingsForStudent(supabase, studentId),
    ]);

  const paymentProofPath = (enrollmentRow as { paymentProofPath?: string | null } | null)?.paymentProofPath ?? null;
  const paymentProofSignedUrl = paymentProofPath
    ? (
        await supabase.storage.from("payment-proofs").createSignedUrl(paymentProofPath, 300)
      ).data?.signedUrl ?? null
    : null;

  const todayYmd = formatInTimeZone(new Date(), LISBON_TZ, "yyyy-MM-dd");

  return (
    <>
      <AdminAlunoQuickActions
        studentId={studentId}
        initialPlanId={student.planId ?? ""}
        initialAdminGrantedFullAccess={Boolean((student as { adminGrantedFullAccess?: boolean }).adminGrantedFullAccess)}
        editedUserRole={user?.role}
        initialLoginEmail={user?.email ?? null}
        initialSyntheticLoginEmail={Boolean((student as { syntheticLoginEmail?: boolean }).syntheticLoginEmail)}
      />

      {personal && (
        <StudentPersonalCoachSection studentId={studentId} coachId={personal[1].get(studentId) ?? null} options={personal[0].get(schoolId) ?? []} />
      )}

      <StudentInsuranceSection
        studentId={studentId}
        waiver={
          waiverRow
            ? {
                waiverSigned: Boolean(waiverRow.waiverSigned),
                waiverSignedAt: (waiverRow.waiverSignedAt as string | null) ?? null,
                signatureName: (waiverRow.signatureName as string | null) ?? null,
                signatureImageUrl: (waiverRow.signatureImageUrl as string | null) ?? null,
              }
            : null
        }
        membershipAgreement={
          agreementRow
            ? {
                agreementSigned: Boolean(agreementRow.agreementSigned),
                agreementSignedAt: (agreementRow.agreementSignedAt as string | null) ?? null,
                signatureName: (agreementRow.signatureName as string | null) ?? null,
                signatureImageUrl: (agreementRow.signatureImageUrl as string | null) ?? null,
              }
            : null
        }
        enrollmentForm={
          enrollmentRow
            ? {
                formCompleted: Boolean(enrollmentRow.formCompleted),
                formCompletedAt: (enrollmentRow.formCompletedAt as string | null) ?? null,
                taxId: (enrollmentRow.taxId as string | null) ?? null,
                idDocument: (enrollmentRow.idDocument as string | null) ?? null,
                paymentMethod: (enrollmentRow.paymentMethod as string | null) ?? null,
                debitIban: (enrollmentRow.debitIban as string | null) ?? null,
                emergencyContactName: (enrollmentRow.emergencyContactName as string | null) ?? null,
                emergencyContactPhone: (enrollmentRow.emergencyContactPhone as string | null) ?? null,
                paymentProofFileName: (enrollmentRow.paymentProofFileName as string | null) ?? null,
                paymentProofUploadedAt: (enrollmentRow.paymentProofUploadedAt as string | null) ?? null,
              }
            : null
        }
        paymentProofSignedUrl={paymentProofSignedUrl}
        coverage={
          coverageRow
            ? {
                covered: Boolean(coverageRow.covered),
                coverageStartDate: (coverageRow.coverageStartDate as string | null) ?? null,
                coverageEndDate: (coverageRow.coverageEndDate as string | null) ?? null,
                policyReference: (coverageRow.policyReference as string | null) ?? null,
                notes: (coverageRow.notes as string | null) ?? null,
              }
            : null
        }
        annualAmount={insuranceSettings.annualAmount}
        defaultPolicyReference={insuranceSettings.policyReference ?? ""}
        todayYmd={todayYmd}
      />

      <StudentDropInSessionsPanel studentId={studentId} />
    </>
  );
}
