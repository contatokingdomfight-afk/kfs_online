import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { calendarDateLisbon } from "@/lib/lesson-check-in-window";
import { getSchoolScope, isNetworkScope } from "@/lib/school-scope";
import {
  HOME_CAMPAIGN_COLUMNS,
  compareLiveCampaigns,
  homeCampaignStatus,
  type HomeCampaignRow,
  type HomeCampaignStatus,
} from "@/lib/home-campaigns";
import { HomeCampaignForm, type HomeCampaignFormValues } from "./HomeCampaignForm";
import { deleteHomeCampaign } from "./actions";
import { DeleteCampaignButton } from "./DeleteCampaignButton";

const STATUS: Record<HomeCampaignStatus, { label: string; bg: string; fg: string }> = {
  LIVE: { label: "No ar agora", bg: "#14532d", fg: "#86efac" },
  WAITING: { label: "Em espera — está outra no ar", bg: "#713f12", fg: "#fde68a" },
  NEXT: { label: "A seguir", bg: "#1e3a8a", fg: "#bfdbfe" },
  ENDED: { label: "Terminada", bg: "#3f3f46", fg: "#d4d4d8" },
  OFF: { label: "Desligada", bg: "#3f3f46", fg: "#d4d4d8" },
};
const STATUS_ORDER: HomeCampaignStatus[] = ["LIVE", "WAITING", "NEXT", "OFF", "ENDED"];

function fmt(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

function emptyValues(today: string): HomeCampaignFormValues {
  return {
    id: "",
    tag: "",
    title: "",
    text: "",
    textShort: "",
    ctaLabel: "Marcar aula experimental",
    ctaHref: "/aula-experimental?modalidade=muay-thai",
    tagEn: "",
    titleEn: "",
    textEn: "",
    textShortEn: "",
    ctaLabelEn: "",
    startsOn: today,
    endsOn: today,
    active: true,
  };
}

function toValues(c: HomeCampaignRow): HomeCampaignFormValues {
  return {
    id: c.id,
    tag: c.tag,
    title: c.title,
    text: c.text,
    textShort: c.textShort ?? "",
    ctaLabel: c.ctaLabel,
    ctaHref: c.ctaHref,
    tagEn: c.tagEn ?? "",
    titleEn: c.titleEn ?? "",
    textEn: c.textEn ?? "",
    textShortEn: c.textShortEn ?? "",
    ctaLabelEn: c.ctaLabelEn ?? "",
    startsOn: c.startsOn.slice(0, 10),
    endsOn: c.endsOn.slice(0, 10),
    active: c.active,
  };
}

/** Admin › Configurações › Campanhas da página inicial (faixa por baixo do topo da home). Só o Admin Geral. */
export default async function HomeCampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ editar?: string; nova?: string; duplicar?: string; guardado?: string }>;
}) {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") redirect("/dashboard");
  const canEdit = isNetworkScope(await getSchoolScope());

  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const params = await searchParams;
  const today = calendarDateLisbon(new Date());

  const { data, error } = await result.client
    .from("HomeCampaign")
    .select(HOME_CAMPAIGN_COLUMNS)
    .order("startsOn", { ascending: false });
  const withStatus = ((data ?? []) as HomeCampaignRow[]).map((c) => ({ ...c, status: homeCampaignStatus(c, today) }));
  // Só uma vai para o site (mesma regra da home); as outras dentro das datas ficam «Em espera».
  const liveWinner = withStatus.filter((c) => c.status === "LIVE").sort(compareLiveCampaigns)[0];
  const rows = withStatus.map((c) =>
    c.status === "LIVE" && c.id !== liveWinner?.id ? { ...c, status: "WAITING" as HomeCampaignStatus } : c
  );
  rows.sort((a, b) => {
    const s = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
    if (s !== 0) return s;
    return a.status === "ENDED" ? b.endsOn.localeCompare(a.endsOn) : a.startsOn.localeCompare(b.startsOn);
  });

  let formValues: HomeCampaignFormValues | null = null;
  let formTitle = "";
  if (canEdit) {
    if (params.nova) {
      formValues = emptyValues(today);
      formTitle = "Nova campanha";
    } else if (params.editar || params.duplicar) {
      const src = rows.find((r) => r.id === (params.editar ?? params.duplicar));
      if (src) {
        formValues = toValues(src);
        if (params.duplicar) {
          formValues = { ...formValues, id: "", startsOn: today, endsOn: today, active: true };
          formTitle = `Nova campanha (cópia de «${src.title}»)`;
        } else {
          formTitle = `Editar: ${src.title}`;
        }
      }
    }
  }

  return (
    <div style={{ maxWidth: "min(760px, 100%)" }}>
      <div style={{ marginBottom: 16 }}>
        <Link href="/admin/configuracoes" style={{ color: "var(--text-secondary)", fontSize: 15, textDecoration: "none", fontWeight: 500 }}>
          ← Configurações
        </Link>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
        <h1 style={{ margin: 0, fontSize: "clamp(20px, 5vw, 24px)", fontWeight: 600, color: "var(--text-primary)" }}>
          Campanhas da página inicial
        </h1>
        {canEdit && !formValues ? (
          <Link href="/admin/configuracoes/campanhas?nova=1" className="btn btn-primary" style={{ padding: "9px 14px", fontSize: 14 }}>
            + Nova campanha
          </Link>
        ) : null}
      </div>
      <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--text-secondary)" }}>
        A faixa vermelha por baixo do topo do site. Aparece uma de cada vez: a que está ativa e dentro das datas. Se houver
        várias, aparece a que termina primeiro e as outras ficam «Em espera» até essa acabar. Ao guardar, o site atualiza logo; a troca entre datas acontece até 1 h depois.
      </p>
      {!canEdit ? (
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--text-secondary)" }}>
          Só o Admin Geral pode alterar as campanhas (o site é de toda a rede).
        </p>
      ) : null}
      {params.guardado ? (
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "#16a34a", fontWeight: 600 }}>Campanha guardada. O site já foi atualizado.</p>
      ) : null}
      {error ? (
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "#dc2626" }}>
          Não foi possível ler as campanhas ({error.message}). A tabela HomeCampaign já existe na base de dados?
        </p>
      ) : null}

      {formValues ? (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ margin: "0 0 10px", fontSize: 16, fontWeight: 600, color: "var(--text-primary)" }}>{formTitle}</h2>
          <HomeCampaignForm key={formValues.id || "nova"} initial={formValues} />
        </section>
      ) : null}

      <div style={{ display: "grid", gap: 10 }}>
        {rows.length === 0 && !error ? (
          <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>Ainda não há campanhas.</p>
        ) : null}
        {rows.map((c) => {
          const st = STATUS[c.status];
          return (
            <div key={c.id} className="card" style={{ padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, fontWeight: 800, padding: "3px 8px", borderRadius: 999, background: st.bg, color: st.fg, whiteSpace: "nowrap", textTransform: "uppercase" }}>
                {st.label}
              </span>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text-primary)" }}>{c.title}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                  {fmt(c.startsOn.slice(0, 10))} → {fmt(c.endsOn.slice(0, 10))} · botão: {c.ctaHref}
                </div>
              </div>
              {canEdit ? (
                <div style={{ display: "flex", gap: 8 }}>
                  {c.status === "ENDED" ? null : (
                    <Link href={`/admin/configuracoes/campanhas?editar=${c.id}`} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }}>
                      Editar
                    </Link>
                  )}
                  <Link href={`/admin/configuracoes/campanhas?duplicar=${c.id}`} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: 13 }}>
                    Duplicar
                  </Link>
                  {c.status === "LIVE" ? null : (
                    <form action={deleteHomeCampaign}>
                      <input type="hidden" name="id" value={c.id} />
                      <DeleteCampaignButton title={c.title} />
                    </form>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
