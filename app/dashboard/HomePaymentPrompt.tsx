import { cookies } from "next/headers";
import Link from "next/link";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { loadStudentPaymentInfo } from "@/lib/school-payment-methods";
import { loadAutoPayForStudent, resolveAutoPayPayer } from "@/lib/autopay/service";
import { latePaymentLabel, listLatePayments } from "@/lib/tuition-checkout/service";
import { isPastDueDay, normalizeDueDay, todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { isPauseActiveOn, loadOpenPause } from "@/lib/tuition-pause";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { HomePayNowButton, HomePayLaterButton } from "./HomePayButtons";
import { PAY_LATER_COOKIE } from "./home-pay-cookie";

function euro(n: number): string {
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2).replace(".", ",")} €`;
}

/**
 * Página inicial: pagamentos por fazer (o primeiro cartão de ação).
 * Vermelho quando já passou o dia de pagamento; amarelo quando ainda está dentro do prazo.
 * «Mais tarde» esconde-o até ao dia seguinte (cookie com a data de hoje).
 */
export async function HomePaymentPrompt({ studentId }: { studentId: string }) {
  const admin = getAdminClientOrNull().client;
  if (!admin) return null;
  const today = todayYmdLisbon();
  if ((await cookies()).get(PAY_LATER_COOKIE)?.value === today) return null;

  const { data: st } = await admin.from("Student").select("schoolId, paymentDueDay").eq("id", studentId).maybeSingle();
  const row = st as { schoolId?: string | null; paymentDueDay?: number | null } | null;
  if (!row || row.schoolId === DEMO_SCHOOL_ID) return null;

  const payer = await resolveAutoPayPayer(admin, studentId);
  // Membro de um grupo: só as taxas dele (inscrição/seguro); a mensalidade aparece ao titular.
  const payingId = payer.isFamilyMember ? studentId : payer.payerStudentId;
  const late = await listLatePayments(admin, payingId);
  if (!late.length) return null;

  const pause = await loadOpenPause(admin, payingId).catch(() => null);
  if (pause && isPauseActiveOn(pause, today)) return null;

  const now = new Date();
  const dueDay = normalizeDueDay(row.paymentDueDay);
  const overdue = late.filter((p) => !p.referenceMonth || isPastDueDay(now, String(p.referenceMonth).slice(0, 7), dueDay));
  // Só dentro do prazo e com pagamento automático: é cobrado sozinho, não há nada a fazer.
  if (!overdue.length) {
    const autopay = await loadAutoPayForStudent(admin, payer.payerStudentId).catch(() => null);
    if (autopay?.state === "ACTIVE") return null;
  }

  const red = overdue.length > 0;
  const total = late.reduce((t, p) => t + p.amount, 0);
  const labels = late.map(latePaymentLabel).join(" · ");
  const { onlineRevolut } = await loadStudentPaymentInfo(payingId);
  const color = red ? "var(--danger)" : "#f5c542";

  return (
    <section
      aria-labelledby="home-pay-title"
      style={{
        borderRadius: 16,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        border: `1px solid color-mix(in srgb, ${color} 50%, transparent)`,
        background: `color-mix(in srgb, ${color} 10%, var(--bg-secondary))`,
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span aria-hidden style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 22, flex: "none", background: `color-mix(in srgb, ${color} 20%, transparent)` }}>
          {red ? "💳" : "🗓️"}
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 id="home-pay-title" style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
            {red ? `Tens ${euro(total)} em atraso` : `${euro(total)} por pagar até dia ${dueDay}`}
          </h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)", textTransform: "capitalize" }}>{labels}</p>
        </div>
      </div>
      {onlineRevolut ? (
        <>
          <HomePayNowButton paymentIds={late.map((p) => p.id)} label={late.length > 1 ? `Pagar ${euro(total)}` : "Pagar agora"} danger={red} />
          <span style={{ fontSize: 11.5, color: "var(--text-secondary)", textAlign: "center" }}>Cartão, Apple Pay ou Revolut · fica pago na hora</span>
        </>
      ) : (
        <Link href="/dashboard/financeiro" className="btn" style={{ minHeight: 46, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, background: color, color: red ? "#fff" : "#111", textDecoration: "none" }}>
          Ver como pagar
        </Link>
      )}
      <HomePayLaterButton today={today} />
    </section>
  );
}
