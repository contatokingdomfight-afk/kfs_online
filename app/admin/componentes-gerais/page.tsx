import Link from "next/link";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { redirect } from "next/navigation";
import { AdicionarDimensionForm } from "./AdicionarDimensionForm";
import { DeleteDimensionButton } from "./DeleteDimensionButton";

export const dynamic = "force-dynamic";

type Dimension = { id: string; code: string; name: string };

const MODALITY_PREFIX: [string, string][] = [
  ["BJJ_", "Jiu-Jitsu"],
  ["MUAY_", "Muay Thai"],
  ["BOX", "Boxe"],
  ["KICK", "Kickboxing"],
  ["MMA_", "MMA"],
];

const listStyle: React.CSSProperties = { listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 };

function DimensionRow({ d }: { d: Dimension }) {
  return (
    <li className="card" style={{ padding: "10px 14px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <span style={{ fontSize: "clamp(15px, 3.8vw, 17px)", fontWeight: 600, color: "var(--text-primary)" }}>{d.name}</span>
      <DeleteDimensionButton dimensionId={d.id} dimensionName={d.name} />
    </li>
  );
}

export default async function AdminComponentesGeraisPage() {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const supabase = result.client;

  const { data: dimensions } = await supabase
    .from("GeneralDimension")
    .select("id, code, name, sortOrder")
    .order("sortOrder", { ascending: true });

  const list = (dimensions ?? []) as Dimension[];
  // As gerais (técnico, tático…) à vista; as de cada modalidade (código BJJ_…, MUAY_…) recolhidas por grupo.
  const groupOf = (code: string) => MODALITY_PREFIX.find(([prefix]) => code.toUpperCase().startsWith(prefix))?.[1] ?? null;
  const general = list.filter((d) => !groupOf(d.code));
  const groups = [...new Set(list.map((d) => groupOf(d.code)).filter((t): t is string => t !== null))].map((title) => ({
    title,
    items: list.filter((d) => groupOf(d.code) === title),
  }));

  return (
    <div style={{ maxWidth: "min(560px, 100%)" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "clamp(12px, 3vw, 16px)",
          marginBottom: "clamp(20px, 5vw, 24px)",
        }}
      >
        <Link
          href="/admin"
          style={{
            color: "var(--text-secondary)",
            fontSize: "clamp(15px, 3.8vw, 17px)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          ← Voltar
        </Link>
        <h1 style={{ margin: 0, fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, color: "var(--text-primary)" }}>
          Componentes gerais
        </h1>
      </div>

      <p style={{ margin: "0 0 clamp(16px, 4vw, 20px) 0", fontSize: "clamp(14px, 3.5vw, 16px)", color: "var(--text-secondary)" }}>
        Estas componentes são padrão em todas as modalidades (Técnico, Tático, Físico, Mental, Teórico). Podes adicionar novas. Em cada modalidade, os critérios dentro de cada componente são configuráveis em <Link href="/admin/avaliacao" style={{ color: "var(--primary-text)", textDecoration: "underline" }}>Critérios de avaliação</Link>.
      </p>

      <ul style={listStyle}>{general.map((d) => <DimensionRow key={d.id} d={d} />)}</ul>

      {groups.map((g) => (
        <details key={g.title} className="card fold" style={{ marginTop: 10, padding: "4px 16px" }}>
          <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
            {g.title}
            <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-secondary)" }}>{g.items.length}</span>
          </summary>
          <ul style={{ ...listStyle, padding: "4px 0 14px" }}>{g.items.map((d) => <DimensionRow key={d.id} d={d} />)}</ul>
        </details>
      ))}

      <AdicionarDimensionForm />
    </div>
  );
}
