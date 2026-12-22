"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentDbUser } from "@/lib/auth/get-current-user";
import { networkAdminPermissionError } from "@/lib/permissions/network-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type SaveHomeCampaignResult = { error?: string };

const YMD = /^\d{4}-\d{2}-\d{2}$/;

function str(formData: FormData, key: string): string {
  return ((formData.get(key) as string | null) ?? "").trim();
}

/** Cria ou atualiza uma campanha da página inicial e atualiza logo a home (PT e EN). */
export async function saveHomeCampaign(
  _prev: SaveHomeCampaignResult | null,
  formData: FormData
): Promise<SaveHomeCampaignResult> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return { error: "Não autorizado." };
  const permErr = await networkAdminPermissionError("admin:sistema:write");
  if (permErr) return { error: permErr };

  const id = str(formData, "id");
  const row = {
    tag: str(formData, "tag"),
    title: str(formData, "title"),
    text: str(formData, "text"),
    textShort: str(formData, "textShort") || null,
    ctaLabel: str(formData, "ctaLabel"),
    ctaHref: str(formData, "ctaHref"),
    tagEn: str(formData, "tagEn") || null,
    titleEn: str(formData, "titleEn") || null,
    textEn: str(formData, "textEn") || null,
    textShortEn: str(formData, "textShortEn") || null,
    ctaLabelEn: str(formData, "ctaLabelEn") || null,
    startsOn: str(formData, "startsOn"),
    endsOn: str(formData, "endsOn"),
    active: formData.get("active") === "on",
    updatedAt: new Date().toISOString(),
  };

  if (!row.title) return { error: "Falta o título." };
  if (!row.text) return { error: "Falta o texto." };
  if (!row.ctaLabel) return { error: "Falta o texto do botão." };
  if (!row.ctaHref || !(row.ctaHref.startsWith("/") || /^https?:\/\//i.test(row.ctaHref))) {
    return { error: "O link do botão tem de começar por / ou https://." };
  }
  if (!YMD.test(row.startsOn) || !YMD.test(row.endsOn)) return { error: "Escolhe as datas de início e de fim." };
  if (row.endsOn < row.startsOn) return { error: "A data de fim é antes da data de início." };

  const supabase = createAdminClient();
  const { error } = id
    ? await supabase.from("HomeCampaign").update(row).eq("id", id)
    : await supabase.from("HomeCampaign").insert(row);
  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/en");
  revalidatePath("/admin/configuracoes/campanhas");
  redirect("/admin/configuracoes/campanhas?guardado=1");
}

/** Apaga uma campanha (só as que não estão no ar, pelo ecrã). */
export async function deleteHomeCampaign(formData: FormData): Promise<void> {
  const dbUser = await getCurrentDbUser();
  if (!dbUser || dbUser.role !== "ADMIN") return;
  if (await networkAdminPermissionError("admin:sistema:write")) return;
  const id = str(formData, "id");
  if (!id) return;
  await createAdminClient().from("HomeCampaign").delete().eq("id", id);
  revalidatePath("/");
  revalidatePath("/en");
  revalidatePath("/admin/configuracoes/campanhas");
  redirect("/admin/configuracoes/campanhas");
}
