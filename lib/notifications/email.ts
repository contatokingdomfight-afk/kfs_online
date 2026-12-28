/**
 * Envio de emails transacionais (Resend).
 * Usado para: confirmação de presença, lembretes de aulas, aceite de aula experimental.
 */

import { lessonModalityLabel } from "@/lib/lesson-utils";
import { isDemoEmail } from "@/lib/demo";
/** Contas demo (só leitura) nunca recebem emails: o envio é ignorado em silêncio. */
function withoutDemoRecipients<T extends { emails: { send: (...args: any[]) => Promise<any> } }>(resend: T): T {
  const send = resend.emails.send.bind(resend.emails);
  resend.emails.send = ((payload: { to?: string | string[] }, ...rest: unknown[]) => {
    const to = Array.isArray(payload?.to) ? payload.to : [payload?.to];
    if (to.some((e) => isDemoEmail(e))) return Promise.resolve({ data: null, error: null });
    return send(payload, ...rest);
  }) as T["emails"]["send"];
  return resend;
}


function modalityLabel(code: string): string {
  return lessonModalityLabel(code);
}

/** Cor primária da marca (alinhada com app/globals.css) — usar inline nos emails. */
const BRAND_PRIMARY = "#c1121f";

function getFrom(): string {
  const from = process.env.RESEND_FROM_EMAIL;
  if (from) return from;
  return "Kingdom Fight School <onboarding@resend.dev>";
}

/**
 * Layout HTML simples e compatível com clientes de email (estilos inline).
 */
function wrapTransactionalEmail(innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kingdom Fight School</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f5;padding:24px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">
          <tr>
            <td style="background-color:${BRAND_PRIMARY};padding:20px 24px;text-align:center;">
              <span style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.02em;">Kingdom Fight School</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 32px;color:#18181b;font-size:16px;line-height:1.55;">
              ${innerHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 24px;border-top:1px solid #e4e4e7;">
              <p style="margin:16px 0 0;color:#71717a;font-size:12px;line-height:1.5;text-align:center;">
                Este email foi enviado pela plataforma Kingdom Fight School.<br>
                Se não esperavas esta mensagem, podes ignorá-la com segurança.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export type LessonInfo = {
  modality: string;
  date: string;
  startTime: string;
  endTime: string;
};

/**
 * Envia email de confirmação de presença (quando o coach confirma).
 */
export async function sendCheckInConfirmation(
  to: string,
  studentName: string | null,
  lesson: LessonInfo
): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY não definida; email de confirmação não enviado.");
    return {};
  }

  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const modLabel = modalityLabel(lesson.modality);
    const dateFormatted = formatDateForEmail(lesson.date);
    const greeting = studentName ? `Olá ${studentName}` : "Olá";
    const inner = `
        <p style="margin:0 0 16px;">${greeting},</p>
        <p style="margin:0 0 16px;">A tua presença na aula de <strong style="color:${BRAND_PRIMARY};">${modLabel}</strong> foi confirmada.</p>
        <p style="margin:0 0 8px;padding:14px 16px;background-color:#fafafa;border-radius:8px;border-left:4px solid ${BRAND_PRIMARY};">
          <strong>${dateFormatted}</strong><br>
          <span style="color:#52525b;">${lesson.startTime} – ${lesson.endTime}</span>
        </p>
        <p style="margin:20px 0 0;">Até lá!</p>
    `.trim();
    const text = `${greeting},\n\nA tua presença na aula de ${modLabel} foi confirmada.\n${dateFormatted}, ${lesson.startTime} – ${lesson.endTime}.\n\nAté lá!\n\n— Kingdom Fight School`;

    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [to],
      subject: "Presença confirmada – Kingdom Fight School",
      text,
      html: wrapTransactionalEmail(inner),
    });

    if (error) {
      console.error("sendCheckInConfirmation error:", error);
      return { error: String(error.message ?? error) };
    }
    return {};
  } catch (e) {
    console.error("sendCheckInConfirmation exception:", e);
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/**
 * Envia lembrete de aulas (resumo do dia seguinte).
 */
export async function sendLessonReminder(
  to: string,
  studentName: string | null,
  lessons: LessonInfo[]
): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY não definida; email de lembrete não enviado.");
    return {};
  }

  if (lessons.length === 0) return {};

  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));

    const listItems = lessons
      .map((l) => {
        const label = modalityLabel(l.modality);
        const d = formatDateForEmail(l.date);
        return `<li style="margin:0 0 10px;padding:12px 14px;background-color:#fafafa;border-radius:8px;border-left:3px solid ${BRAND_PRIMARY};list-style:none;">
          <strong style="color:${BRAND_PRIMARY};">${label}</strong><br>
          <span style="color:#3f3f46;">${d}, ${l.startTime} – ${l.endTime}</span>
        </li>`;
      })
      .join("");

    const greeting = studentName ? `Olá ${studentName}` : "Olá";
    const inner = `
        <p style="margin:0 0 16px;">${greeting},</p>
        <p style="margin:0 0 16px;">Lembrete das <strong>aulas de amanhã</strong>:</p>
        <ul style="margin:0;padding:0;">${listItems}</ul>
        <p style="margin:20px 0 0;">Até lá!</p>
    `.trim();

    const textLines = lessons
      .map((l) => {
        const label = modalityLabel(l.modality);
        return `• ${label} – ${formatDateForEmail(l.date)}, ${l.startTime} – ${l.endTime}`;
      })
      .join("\n");
    const text = `${greeting},\n\nLembrete das aulas de amanhã:\n\n${textLines}\n\nAté lá!\n\n— Kingdom Fight School`;

    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [to],
      subject: "Lembrete: aulas de amanhã – Kingdom Fight School",
      text,
      html: wrapTransactionalEmail(inner),
    });

    if (error) {
      console.error("sendLessonReminder error:", error);
      return { error: String(error.message ?? error) };
    }
    return {};
  } catch (e) {
    console.error("sendLessonReminder exception:", e);
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

function formatDateForEmail(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("pt-PT", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  } catch {
    return dateStr;
  }
}

export type TrialAcceptanceInfo = {
  modality: string;
  date: string;
  startTime?: string | null;
  endTime?: string | null;
  schoolName?: string | null;
  locationName?: string | null;
};

/** Extrai o primeiro email de um campo contacto (email ou telefone). */
export function extractEmailFromContact(contact: string): string | null {
  const match = contact.trim().match(/[^\s,;]+@[^\s,;]+\.[^\s,;]+/i);
  return match?.[0]?.toLowerCase() ?? null;
}

/**
 * Envia email quando admin/coach aceita um pedido de aula experimental.
 */
export async function sendTrialAcceptanceConfirmation(
  to: string,
  studentName: string | null,
  trial: TrialAcceptanceInfo
): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY não definida; email de aceite experimental não enviado.");
    return {};
  }

  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const modLabel = modalityLabel(trial.modality);
    const dateFormatted = formatDateForEmail(trial.date);
    const greeting = studentName ? `Olá ${studentName}` : "Olá";
    const hasTime = trial.startTime && trial.endTime;
    const timeLine = hasTime
      ? `<span style="color:#52525b;">${trial.startTime} – ${trial.endTime}</span>`
      : "";
    const placeLines = [trial.schoolName, trial.locationName].filter(Boolean).join(" · ");
    const placeHtml = placeLines
      ? `<br><span style="color:#52525b;font-size:14px;">${placeLines}</span>`
      : "";

    const inner = `
        <p style="margin:0 0 16px;">${greeting},</p>
        <p style="margin:0 0 16px;">O teu pedido de <strong>aula experimental</strong> de <strong style="color:${BRAND_PRIMARY};">${modLabel}</strong> foi <strong>confirmado</strong>.</p>
        <p style="margin:0 0 8px;padding:14px 16px;background-color:#fafafa;border-radius:8px;border-left:4px solid ${BRAND_PRIMARY};">
          <strong>${dateFormatted}</strong>${timeLine ? `<br>${timeLine}` : ""}${placeHtml}
        </p>
        <p style="margin:20px 0 0;">Aparece alguns minutos antes. Qualquer dúvida, responde a este email ou contacta-nos.</p>
        <p style="margin:12px 0 0;">Até já no tatame!</p>
    `.trim();

    const textParts = [
      `${greeting},`,
      "",
      `O teu pedido de aula experimental de ${modLabel} foi confirmado.`,
      dateFormatted + (hasTime ? `, ${trial.startTime} – ${trial.endTime}` : ""),
      placeLines || null,
      "",
      "Aparece alguns minutos antes. Qualquer dúvida, contacta-nos.",
      "",
      "Até já no tatame!",
      "",
      "— Kingdom Fight School",
    ]
      .filter((line) => line !== null)
      .join("\n");

    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [to],
      subject: "Aula experimental confirmada – Kingdom Fight School",
      text: textParts,
      html: wrapTransactionalEmail(inner),
    });

    if (error) {
      console.error("sendTrialAcceptanceConfirmation error:", error);
      return { error: String(error.message ?? error) };
    }
    return {};
  } catch (e) {
    console.error("sendTrialAcceptanceConfirmation exception:", e);
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/**
 * Envia email de reengajamento a um aluno inativo há vários dias (cron `reengagement-check`).
 */
export async function sendReengagementEmail(
  to: string,
  studentName: string | null
): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY não definida; email de reengajamento não enviado.");
    return {};
  }

  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const greeting = studentName ? `Olá ${studentName}` : "Olá";
    const inner = `
        <p style="margin:0 0 16px;">${greeting},</p>
        <p style="margin:0 0 16px;">Já não te vemos nos treinos há uns dias. Sentimos a tua falta!</p>
        <p style="margin:0 0 16px;">Que tal marcar a próxima aula e voltar ao tatame?</p>
        <p style="margin:20px 0 0;">Até já!</p>
    `.trim();
    const text = `${greeting},\n\nJá não te vemos nos treinos há uns dias. Sentimos a tua falta!\n\nQue tal marcar a próxima aula e voltar ao tatame?\n\nAté já!\n\n— Kingdom Fight School`;

    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [to],
      subject: "Sentimos a tua falta – Kingdom Fight School",
      text,
      html: wrapTransactionalEmail(inner),
    });

    if (error) {
      console.error("sendReengagementEmail error:", error);
      return { error: String(error.message ?? error) };
    }
    return {};
  } catch (e) {
    console.error("sendReengagementEmail exception:", e);
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/**
 * Email do admin para alertas automáticos (crons). Ordem: variável específica do alerta (se
 * definida) → ADMIN_ALERT_EMAIL genérico → endereço extraído de RESEND_FROM_EMAIL.
 */
function resolveAdminAlertEmail(specificEnvVar?: string): string | undefined {
  return (
    specificEnvVar?.trim() ||
    process.env.ADMIN_ALERT_EMAIL?.trim() ||
    process.env.RESEND_FROM_EMAIL?.match(/<([^>]+)>/)?.[1]
  );
}

/** Alerta semanal ao admin: alunos com seguro a expirar ou expirado. */
export async function sendInsuranceExpiryAlertToAdmin(lines: string[]): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const adminEmail = resolveAdminAlertEmail(process.env.INSURANCE_ALERT_ADMIN_EMAIL);
  if (!apiKey) {
    console.warn("RESEND_API_KEY não definida; alerta de seguro não enviado.");
    return {};
  }
  if (!adminEmail) {
    console.warn("Sem email de admin para alerta de seguro (INSURANCE_ALERT_ADMIN_EMAIL, ADMIN_ALERT_EMAIL ou RESEND_FROM_EMAIL).");
    return {};
  }
  if (lines.length === 0) return {};

  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const listHtml = lines.map((l) => `<li style="margin:0 0 8px;">${l.replace(/</g, "&lt;")}</li>`).join("");
    const inner = `
      <p style="margin:0 0 16px;">Seguros individuais que precisam de renovação:</p>
      <ul style="margin:0;padding-left:20px;">${listHtml}</ul>
      <p style="margin:16px 0 0;font-size:14px;color:#71717a;">Renova em Admin → Alunos → perfil do aluno → Seguro.</p>
    `.trim();
    const text = `Seguros a renovar:\n\n${lines.join("\n")}\n\n— Kingdom Fight School`;

    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [adminEmail],
      subject: `Seguros a renovar (${lines.length}) – Kingdom Fight School`,
      text,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/** Aviso ao admin quando a Revolut regista um reembolso: o KFS não reverte nada sozinho, o admin acerta o estado. */
export async function sendRefundAlertToAdmin(info: {
  orderId: string;
  amountCents: number;
  currency: string;
  reference?: string | null;
}): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const adminEmail = resolveAdminAlertEmail(process.env.FINANCIAL_ALERT_ADMIN_EMAIL);
  if (!apiKey || !adminEmail) {
    console.warn("Reembolso detetado mas sem RESEND_API_KEY/email de admin; aviso não enviado.", info.orderId);
    return {};
  }
  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const amount = `${(info.amountCents / 100).toFixed(2)} ${info.currency}`;
    const ref = info.reference ? info.reference.replace(/</g, "&lt;") : "sem referência (adesão ou cobrança automática)";
    const inner = `
      <p style="margin:0 0 16px;">A Revolut registou um <strong>reembolso de ${amount}</strong>.</p>
      <ul style="margin:0;padding-left:20px;">
        <li style="margin:0 0 8px;">Ordem Revolut: ${info.orderId.replace(/</g, "&lt;")}</li>
        <li style="margin:0 0 8px;">Referência: ${ref}</li>
      </ul>
      <p style="margin:16px 0 0;font-size:14px;color:#71717a;">A plataforma não altera nada automaticamente: confirma o estado da mensalidade ou encomenda correspondente.</p>
    `.trim();
    const text = `Reembolso de ${amount} registado na Revolut.\nOrdem: ${info.orderId}\nReferência: ${info.reference ?? "—"}\n\nA plataforma não altera nada automaticamente: confirma o estado da mensalidade ou encomenda.\n\n— Kingdom Fight School`;
    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [adminEmail],
      subject: `Reembolso registado (${amount}) – Kingdom Fight School`,
      text,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/** Resumo financeiro semanal ao admin (cron `financial-weekly-alert`): receitas/despesas/saldo do mês + inadimplência. */
export async function sendFinancialWeeklyAlertToAdmin(
  lines: string[],
  referenceMonth: string
): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const adminEmail = resolveAdminAlertEmail(process.env.FINANCIAL_ALERT_ADMIN_EMAIL);
  if (!apiKey) {
    console.warn("RESEND_API_KEY não definida; resumo financeiro não enviado.");
    return {};
  }
  if (!adminEmail) {
    console.warn("Sem email de admin para resumo financeiro (FINANCIAL_ALERT_ADMIN_EMAIL, ADMIN_ALERT_EMAIL ou RESEND_FROM_EMAIL).");
    return {};
  }
  if (lines.length === 0) return {};

  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const listHtml = lines.map((l) => `<li style="margin:0 0 8px;">${l.replace(/</g, "&lt;")}</li>`).join("");
    const inner = `
      <p style="margin:0 0 16px;">Resumo financeiro do mês (${referenceMonth}):</p>
      <ul style="margin:0;padding-left:20px;">${listHtml}</ul>
      <p style="margin:16px 0 0;font-size:14px;color:#71717a;">Detalhe completo em Admin → Financeiro → Relatório.</p>
    `.trim();
    const text = `Resumo financeiro (${referenceMonth}):\n\n${lines.join("\n")}\n\n— Kingdom Fight School`;

    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [adminEmail],
      subject: `Resumo financeiro ${referenceMonth} – Kingdom Fight School`,
      text,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/**
 * E-mails semanais «A tratar», um por assunto, num só pedido ao Resend.
 * Só envia para TODO_WEEKLY_EMAIL: sem esta variável não sai nada (sem endereço alternativo, de propósito).
 */
export async function sendWeeklyTodoEmails(
  emails: { subject: string; html: string; text: string }[],
  weekId: string
): Promise<{ sent: number; skipped?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.TODO_WEEKLY_EMAIL?.trim();
  if (!apiKey) return { sent: 0, skipped: "RESEND_API_KEY não definida" };
  if (!to) return { sent: 0, skipped: "TODO_WEEKLY_EMAIL não definida" };
  if (emails.length === 0) return { sent: 0 };
  try {
    const { Resend } = await import("resend");
    const { error } = await new Resend(apiKey).batch.send(
      emails.map((e) => ({ from: getFrom(), to: [to], subject: e.subject, text: e.text, html: wrapTransactionalEmail(e.html) })),
      // Se o cron repetir no mesmo dia, o Resend não volta a enviar.
      { idempotencyKey: `a-tratar-${weekId}` }
    );
    if (error) return { sent: 0, error: String(error.message ?? error) };
    return { sent: emails.length };
  } catch (e) {
    return { sent: 0, error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://kingdomfight.com").replace(/\/$/, "");
}

/** Novo pedido de acesso como professor: avisa os diretores técnicos da escola (e o Admin Geral, se não houver). */
export async function sendCoachAccessRequestToDirectors(info: {
  to: string[];
  coachName: string;
  coachEmail: string;
  schoolName: string;
  modalities: string[];
}): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = [...new Set(info.to.filter(Boolean))];
  if (!apiKey || to.length === 0) return {};
  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const mods = info.modalities.map(modalityLabel).join(", ");
    const link = `${appBaseUrl()}/admin/coaches`;
    const inner = `
      <p style="margin:0 0 16px;"><strong>${escapeHtml(info.coachName)}</strong> (${escapeHtml(info.coachEmail)}) pediu acesso como professor na <strong>${escapeHtml(info.schoolName)}</strong>.</p>
      <p style="margin:0 0 16px;">Modalidades: ${escapeHtml(mods)}</p>
      <p style="margin:0;"><a href="${link}" style="color:${BRAND_PRIMARY};font-weight:600;">Ver o pedido em Admin › Coaches</a></p>
    `.trim();
    const { error } = await resend.emails.send({
      from: getFrom(),
      to,
      subject: `Novo pedido de professor: ${info.coachName}`,
      text: `${info.coachName} (${info.coachEmail}) pediu acesso como professor na ${info.schoolName}.\nModalidades: ${mods}\n\n${link}`,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/** Resposta ao professor: pedido aprovado (próximo passo: contrato) ou recusado. */
export async function sendCoachAccessDecision(info: {
  to: string;
  coachName: string;
  schoolName: string;
  approved: boolean;
  reason?: string | null;
}): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !info.to) return {};
  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const link = `${appBaseUrl()}/coach`;
    const inner = info.approved
      ? `
      <p style="margin:0 0 16px;">Olá ${escapeHtml(info.coachName)},</p>
      <p style="margin:0 0 16px;">O teu acesso como professor na <strong>${escapeHtml(info.schoolName)}</strong> foi aprovado.</p>
      <p style="margin:0;"><a href="${link}" style="color:${BRAND_PRIMARY};font-weight:600;">Entrar na plataforma</a></p>
    `.trim()
      : `
      <p style="margin:0 0 16px;">Olá ${escapeHtml(info.coachName)},</p>
      <p style="margin:0 0 16px;">O teu pedido de acesso como professor na <strong>${escapeHtml(info.schoolName)}</strong> não foi aprovado.</p>
      ${info.reason ? `<p style="margin:0 0 16px;">Motivo: ${escapeHtml(info.reason)}</p>` : ""}
      <p style="margin:0;">Se achas que é um engano, fala com o Diretor Técnico da escola.</p>
    `.trim();
    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [info.to],
      subject: info.approved ? "Acesso de professor aprovado" : "Pedido de professor não aprovado",
      text: info.approved
        ? `O teu acesso como professor na ${info.schoolName} foi aprovado. ${link}`
        : `O teu pedido de acesso como professor na ${info.schoolName} não foi aprovado.${info.reason ? ` Motivo: ${info.reason}` : ""}`,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/** Nova marcação de aula experimental: avisa os diretores técnicos da escola (e o Admin Geral, se não houver). */
export async function sendNewTrialAlertToAdmins(info: {
  to: string[];
  name: string;
  contact: string;
  email: string | null;
  modality: string;
  lessonDate: string;
  startTime: string;
  schoolName: string;
  interestedPlan?: string | null;
}): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = [...new Set(info.to.filter(Boolean))];
  if (!apiKey || to.length === 0) return {};
  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const mod = modalityLabel(info.modality);
    const [y, m, d] = info.lessonDate.split("-");
    const when = `${d}/${m}/${y}${info.startTime ? ` às ${info.startTime.slice(0, 5)}` : ""}`;
    const link = `${appBaseUrl()}/admin/experimentais`;
    const rows: [string, string][] = [
      ["Nome", info.name],
      ["Contacto", info.contact],
      ...(info.email ? [["Email", info.email] as [string, string]] : []),
      ["Modalidade", mod],
      ["Aula", when],
      ["Escola", info.schoolName],
      ...(info.interestedPlan ? [["Plano de interesse", info.interestedPlan] as [string, string]] : []),
    ];
    const inner = `
      <p style="margin:0 0 16px;">Nova marcação de <strong>aula experimental</strong>:</p>
      <ul style="margin:0 0 16px;padding-left:20px;">${rows
        .map(([k, v]) => `<li style="margin:0 0 8px;">${k}: <strong>${escapeHtml(v)}</strong></li>`)
        .join("")}</ul>
      <p style="margin:0;"><a href="${link}" style="color:${BRAND_PRIMARY};font-weight:600;">Ver em Admin › Experimentais</a></p>
    `.trim();
    const { error } = await resend.emails.send({
      from: getFrom(),
      to,
      subject: `Nova aula experimental: ${info.name} – ${mod} (${when})`,
      text: `Nova marcação de aula experimental.\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${link}`,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}

/** Para quem marcou aula experimental (se deixou email): o que levar e como corre a primeira aula. */
export async function sendTrialFirstClassGuide(info: {
  to: string;
  name: string;
  modality: string;
  lessonDate: string;
  startTime: string;
  address: string;
  mapsUrl: string;
  whatsappDisplay: string;
  whatsappUrl: string;
}): Promise<{ error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !info.to) return {};
  try {
    const { Resend } = await import("resend");
    const resend = withoutDemoRecipients(new Resend(apiKey));
    const mod = modalityLabel(info.modality);
    const [y, m, d] = info.lessonDate.split("-");
    const when = `${d}/${m}/${y}${info.startTime ? ` às ${info.startTime.slice(0, 5)}` : ""}`;
    const first = escapeHtml(info.name.split(/\s+/)[0] ?? info.name);
    const tips: [string, string][] = [
      ["Roupa", "confortável de treino (t-shirt e calções ou leggings)."],
      ["Equipamento", "se tiveres luvas, caneleiras ou kimono, traz. Se não tiveres, não há problema: a escola empresta."],
      ["Leva também", "uma garrafa de água e uma toalha."],
      ["Chega", "uns 10 minutos antes, para conheceres o professor e começares sem pressa."],
      ["No treino", "aqueces com a turma e aprendes os movimentos base ao teu ritmo. Ninguém espera que saibas nada."],
    ];
    const inner = `
      <p style="margin:0 0 16px;">Olá, ${first}! A tua <strong>aula experimental de ${escapeHtml(mod)}</strong> está marcada para <strong>${escapeHtml(when)}</strong>.</p>
      <p style="margin:0 0 12px;">Nunca treinaste? É exatamente para ti. Fica aqui o essencial:</p>
      <ul style="margin:0 0 16px;padding-left:20px;">${tips
        .map(([k, v]) => `<li style="margin:0 0 8px;"><strong>${k}:</strong> ${v}</li>`)
        .join("")}</ul>
      <p style="margin:0 0 8px;"><strong>Onde:</strong> ${escapeHtml(info.address)} — <a href="${info.mapsUrl}" style="color:${BRAND_PRIMARY};font-weight:600;">ver no mapa</a></p>
      <p style="margin:0 0 16px;"><strong>Dúvidas ou precisas de remarcar?</strong> Fala connosco no <a href="${info.whatsappUrl}" style="color:${BRAND_PRIMARY};font-weight:600;">WhatsApp ${escapeHtml(info.whatsappDisplay)}</a>.</p>
      <p style="margin:0;">Até já,<br/>Equipa Kingdom Fight School</p>
    `.trim();
    const { error } = await resend.emails.send({
      from: getFrom(),
      to: [info.to],
      subject: `A tua primeira aula de ${mod} — ${when}`,
      text: `Olá, ${info.name}! A tua aula experimental de ${mod} está marcada para ${when}.\n\n${tips
        .map(([k, v]) => `- ${k}: ${v}`)
        .join("\n")}\n\nOnde: ${info.address} (${info.mapsUrl})\nDúvidas ou remarcar: WhatsApp ${info.whatsappDisplay} (${info.whatsappUrl})\n\nAté já,\nEquipa Kingdom Fight School`,
      html: wrapTransactionalEmail(inner),
    });
    if (error) return { error: String(error.message ?? error) };
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erro ao enviar email." };
  }
}
