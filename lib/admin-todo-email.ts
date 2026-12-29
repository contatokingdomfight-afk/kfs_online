import type { AdminTodoGroup, AdminTodoItem } from "@/lib/admin-todo";
import type { AdminTodoKind } from "@/lib/admin-todo-rules";

export type TodoEmailCadence = "diario" | "semanal";

/** Perdem o sentido se chegarem tarde: saem todos os dias. Os restantes saem à segunda. */
const DAILY = new Set<AdminTodoKind>(["confirmar", "aniversarios", "vencer", "semana"]);

export function todoEmailCadence(kind: AdminTodoKind): TodoEmailCadence {
  return DAILY.has(kind) ? "diario" : "semanal";
}

/** Dados de saúde: no e-mail vai só o número, sem nomes. */
const COUNT_ONLY = new Set<AdminTodoKind>(["pausas", "carga", "fisicas"]);

/**
 * Link direto para o WhatsApp (telefone e mensagem vão no e-mail). Só nas experimentais, por decisão
 * de 2026-12-29: os contactos dos alunos continuam a passar pela plataforma.
 */
const DIRECT_WHATSAPP = new Set<AdminTodoKind>(["confirmar", "experimentais"]);

/** Colunas que nunca saem da plataforma por e-mail (telefones e idades). */
const HIDDEN_COLUMNS = new Set(["Contacto", "Idade"]);

/** Colunas cujo valor não se percebe sozinho: levam o nome antes. */
const LABELLED_COLUMNS = new Set(["Falta", "Registado", "Inativado", "Feita", "Inscrito", "Último treino", "Antes treinava", "Última avaliação", "Grau atual", "Próximo grau"]);

const NOUN: Record<AdminTodoKind, [string, string]> = {
  pagamentos: ["aluno", "alunos"],
  seguros: ["aluno", "alunos"],
  encomendas: ["encomenda", "encomendas"],
  vencer: ["aluno", "alunos"],
  pausas: ["pausa a rever", "pausas a rever"],
  semana: ["aluno", "alunos"],
  semplano: ["conta", "contas"],
  exame: ["aluno", "alunos"],
  aniversarios: ["aluno", "alunos"],
  risco: ["aluno", "alunos"],
  inativos: ["aluno", "alunos"],
  carga: ["aluno", "alunos"],
  adesao: ["aluno", "alunos"],
  fisicas: ["avaliação", "avaliações"],
  performance: ["aluno", "alunos"],
  confirmar: ["pessoa", "pessoas"],
  experimentais: ["pessoa", "pessoas"],
};

/** Resumos próprios do e-mail (aniversários só do dia; pausas sem referência a saúde). */
const SUMMARY: Partial<Record<AdminTodoKind, string>> = {
  aniversarios: "Fazem anos hoje",
  pausas: "Acompanhar quem está em pausa e quem regressou",
};

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * «João Silva» → «João S.». Só letras: os nomes das experimentais vêm de um formulário público e
 * o e-mail é lido por um assistente, por isso não pode levar links nem frases. E-mails ficam de fora.
 */
export function shortName(name: string): string {
  if (name.includes("@")) return "Sem nome";
  const words = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{M}'’-]/gu, ""))
    .filter((w) => /\p{L}/u.test(w));
  if (words.length === 0) return "Sem nome";
  const first = words[0].slice(0, 20);
  return words.length > 1 ? `${first} ${[...words[words.length - 1]][0].toUpperCase()}.` : first;
}

/** Identificador estável do item (a 1.ª parte da chave «Feito»; o resto muda de semana para semana). */
export function todoItemId(item: Pick<AdminTodoItem, "key">): string {
  return item.key.split(":")[0];
}

/** O nome vem de um formulário público e entra na mensagem: só vai no link direto se for mesmo um nome. */
function isPlainFirstName(name: string): boolean {
  return /^[\p{L}\p{M}'’-]{1,30}$/u.test(name.trim().split(" ")[0]);
}

function whatsappHref(item: AdminTodoItem, origin: string): string | null {
  if (!item.whatsappUrl) return null;
  if (DIRECT_WHATSAPP.has(item.kind) && isPlainFirstName(item.name)) return item.whatsappUrl;
  return `${origin}/admin/a-tratar/whatsapp?tipo=${item.kind}&id=${encodeURIComponent(todoItemId(item))}`;
}

function details(group: AdminTodoGroup, item: AdminTodoItem): string {
  return item.cells
    .map((cell, i) => ({ column: group.columns[i + 1] ?? "", text: cell.text }))
    .filter((c) => c.text && c.text !== "—" && !HIDDEN_COLUMNS.has(c.column))
    .map((c) => (LABELLED_COLUMNS.has(c.column) ? `${c.column}: ${c.text}` : c.text))
    .join(" · ");
}

/** Soma da coluna «Valor» (ex.: «55 €», «12,50 €»), ou null se o assunto não tiver valores. */
function totalAmount(group: AdminTodoGroup): string | null {
  const col = group.columns.indexOf("Valor");
  if (col < 1) return null;
  const total = group.items.reduce((sum, it) => sum + (parseFloat((it.cells[col - 1]?.text ?? "").replace(",", ".")) || 0), 0);
  return `${total % 1 === 0 ? total.toFixed(0) : total.toFixed(2).replace(".", ",")} €`;
}

export const BTN = "display:inline-block;padding:11px 16px;border-radius:8px;font-size:14px;font-weight:600;text-decoration:none;margin:0 8px 8px 0;";

export type TodoEmail = { kind: AdminTodoKind; count: number; subject: string; html: string; text: string };

/** Um e-mail por assunto desse ritmo com itens por tratar. Telefones só nas experimentais (ver DIRECT_WHATSAPP). */
export function buildTodoEmails(groups: AdminTodoGroup[], origin: string, cadence: TodoEmailCadence): TodoEmail[] {
  return groups
    .filter((g) => g.items.length > 0 && todoEmailCadence(g.kind) === cadence)
    .map((g) => {
      const n = g.items.length;
      const count = `${n} ${NOUN[g.kind][n === 1 ? 0 : 1]}`;
      const amount = totalAmount(g);
      const subject = `A tratar: ${g.title} (${count}${amount ? `, ${amount}` : ""})`;
      const summary = SUMMARY[g.kind] ?? g.summary;
      const listUrl = `${origin}/admin/a-tratar?tipo=${g.kind}`;
      const countOnly = COUNT_ONLY.has(g.kind);

      const items = countOnly
        ? []
        : g.items.map((it) => ({
            name: shortName(it.name),
            details: details(g, it),
            whatsapp: whatsappHref(it, origin),
            open: it.href ? `${origin}${it.href}` : null,
          }));

      const itemsHtml = countOnly
        ? `<p style="margin:0;padding:14px;background-color:#f4f4f5;border-radius:8px;"><strong>${esc(count)}</strong><br>Por privacidade, os nomes só aparecem na plataforma.</p>`
        : items
            .map(
              (it) => `<div style="padding:14px 0 6px;border-top:1px solid #e4e4e7;">
  <strong>${esc(it.name)}</strong>
  <p style="margin:2px 0 10px;font-size:14px;color:#3f3f46;">${esc(it.details)}</p>
  ${it.whatsapp ? `<a href="${esc(it.whatsapp)}" style="${BTN}background-color:#0b7a3b;color:#ffffff;">WhatsApp</a>` : ""}${it.open ? `<a href="${esc(it.open)}" style="${BTN}background-color:#ffffff;color:#18181b;border:1px solid #c4c4cb;">Abrir na plataforma</a>` : ""}
</div>`
            )
            .join("");

      const html = `<h1 style="margin:0;font-size:21px;line-height:1.25;">${esc(g.title)}</h1>
<p style="margin:4px 0 16px;color:#52525b;">${esc(summary)}</p>
${itemsHtml}
<p style="margin:16px 0 0;"><a href="${esc(listUrl)}" style="display:block;padding:12px 16px;border-radius:8px;background-color:#18181b;color:#ffffff;font-size:14px;font-weight:600;text-align:center;text-decoration:none;">${countOnly ? "Ver na plataforma" : "Ver a lista completa"}</a></p>`;

      const text = [
        g.title,
        summary,
        "",
        ...(countOnly
          ? [`${count}. Por privacidade, os nomes só aparecem na plataforma.`]
          : items.map((it, i) =>
              [`${i + 1}. ${it.name}: ${it.details}`, it.whatsapp ? `   WhatsApp: ${it.whatsapp}` : "", it.open ? `   Abrir: ${it.open}` : ""].filter(Boolean).join("\n")
            )),
        "",
        `Lista completa: ${listUrl}`,
      ].join("\n");

      return { kind: g.kind, count: n, subject, html, text };
    });
}
