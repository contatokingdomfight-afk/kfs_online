import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { RETRO_YEAR, showsRetroBanner } from "@/lib/retrospective/config";
import { todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { getAdminClientOrNull } from "@/lib/supabase/admin";

/** Aviso da retrospetiva no «Hoje», para quem a pode ver (`showsRetroBanner`) e treinou no ano. */
export async function HomeRetroCard({ studentId, locale }: { studentId: string; locale: "pt" | "en" }) {
  if (!showsRetroBanner((await getCurrentDbUser())?.role, todayYmdLisbon())) return null;
  const db = getAdminClientOrNull().client;
  if (!db) return null;
  const { count } = await db.from("Attendance").select("id", { count: "exact", head: true }).eq("studentId", studentId).eq("status", "CONFIRMED").gte("occurrenceDate", `${RETRO_YEAR}-01-01`).lte("occurrenceDate", `${RETRO_YEAR}-12-31`);
  if (!count) return null;
  return (
    <Link href="/dashboard/retrospetiva" style={{ display: "flex", alignItems: "center", gap: 14, padding: 16, borderRadius: 14, textDecoration: "none", color: "#fff", background: "radial-gradient(240px 180px at 8% 50%,#c4141f,transparent 80%),#141417" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/retrospetiva/logo.webp" alt="" width={64} height={64} style={{ flex: "none" }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 18 }}>{locale === "en" ? `Your ${RETRO_YEAR} at Kingdom` : `O teu ${RETRO_YEAR} na Kingdom`}</strong>
        <span style={{ fontSize: 14 }}>{locale === "en" ? "See how your year went" : "Vê como foi o teu ano"}</span>
      </span>
      <ChevronRight size={22} aria-hidden />
    </Link>
  );
}
