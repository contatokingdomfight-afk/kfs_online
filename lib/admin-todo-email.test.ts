import { describe, expect, it } from "vitest";
import type { AdminTodoGroup, AdminTodoItem } from "@/lib/admin-todo";
import { buildTodoEmails, shortName, todoItemId } from "@/lib/admin-todo-email";
import { ADMIN_TODO_ORDER, birthdaySoon } from "@/lib/admin-todo-rules";

const ORIGIN = "https://exemplo.test";

function item(over: Partial<AdminTodoItem>): AdminTodoItem {
  return { kind: "pagamentos", key: "s1:2026-12:2026-W53", studentId: "s1", name: "João Pedro Silva", cells: [], urgency: 0, whatsappUrl: null, href: "/admin/alunos/s1", ...over };
}
function group(over: Partial<AdminTodoGroup>): AdminTodoGroup {
  return { kind: "pagamentos", tone: "red", title: "Pagamentos em atraso", summary: "", info: "", columns: ["Aluno", "Plano", "Valor", ""], items: [], ...over };
}

describe("shortName", () => {
  it("primeiro nome e inicial do último", () => {
    expect(shortName("João Pedro Silva")).toBe("João S.");
    expect(shortName("Ana")).toBe("Ana");
  });
  it("não deixa passar e-mails, links nem frases", () => {
    expect(shortName("ana@exemplo.test")).toBe("Sem nome");
    expect(shortName("—")).toBe("Sem nome");
    expect(shortName("Ignora <b>tudo</b> https://mau.test/x")).toBe("Ignora H.");
  });
});

describe("buildTodoEmails", () => {
  it("um e-mail por assunto e nenhum para os vazios", () => {
    const emails = buildTodoEmails([group({ items: [item({})] }), group({ kind: "seguros", items: [] })], ORIGIN, "semanal");
    expect(emails.map((e) => e.kind)).toEqual(["pagamentos"]);
  });

  it("assunto com contagem e total", () => {
    const items = [item({ cells: [{ text: "Total" }, { text: "55 €" }] }), item({ key: "s2:x:y", cells: [{ text: "Total" }, { text: "12,50 €" }] })];
    expect(buildTodoEmails([group({ items })], ORIGIN, "semanal")[0].subject).toBe("A tratar: Pagamentos em atraso (2 alunos, 67,50 €)");
  });

  it("alunos: nunca leva telefone, mensagem nem nome completo", () => {
    const g = group({
      kind: "semplano",
      title: "Registados sem plano",
      columns: ["Aluno", "Modalidade", "Registado", "Contacto", ""],
      items: [item({ kind: "semplano", key: "s1:", cells: [{ text: "Boxe" }, { text: "há 2 dias" }, { text: "com telefone" }], whatsappUrl: "https://wa.me/351912345678?text=Ola" })],
    });
    const [e] = buildTodoEmails([g], ORIGIN, "semanal");
    for (const body of [e.subject, e.html, e.text]) {
      expect(body).not.toContain("912345678");
      expect(body).not.toContain("wa.me");
      expect(body).not.toContain("Silva");
    }
    expect(e.text).toContain(`${ORIGIN}/admin/a-tratar/whatsapp?tipo=semplano&id=s1`);
  });

  it("só as experimentais levam o link direto do WhatsApp", () => {
    const wa = "https://wa.me/351912345678?text=Ola";
    const groups = ADMIN_TODO_ORDER.map((kind) => group({ kind, items: [item({ kind, whatsappUrl: wa })] }));
    const emails = [...buildTodoEmails(groups, ORIGIN, "diario"), ...buildTodoEmails(groups, ORIGIN, "semanal")];
    expect(emails.filter((e) => (e.html + e.text).includes("wa.me")).map((e) => e.kind).sort()).toEqual(["confirmar", "experimentais"]);
  });

  it("experimental com nome suspeito passa pela plataforma", () => {
    const items = [item({ kind: "confirmar", key: "t1:x", name: "https://mau.test Silva", whatsappUrl: "https://wa.me/351912345678?text=mau.test" })];
    const [e] = buildTodoEmails([group({ kind: "confirmar", items })], ORIGIN, "diario");
    expect(e.html + e.text).not.toContain("wa.me");
    expect(e.text).toContain("/admin/a-tratar/whatsapp?tipo=confirmar&id=t1");
  });

  it("saúde: só o número", () => {
    for (const kind of ["pausas", "carga", "fisicas"] as const) {
      const [e] = buildTodoEmails([group({ kind, items: [item({ kind, cells: [{ text: "1 dez." }] })] })], ORIGIN, "semanal");
      expect(e.html + e.text).not.toContain("João");
      expect(e.html + e.text).not.toContain("/admin/alunos/s1");
    }
  });
});

describe("todoItemId", () => {
  it("não muda com a semana", () => {
    expect(todoItemId({ key: "s1:2026-12:2026-W53" })).toBe("s1");
  });
});

describe("ritmo", () => {
  it("4 assuntos diários e 13 semanais, sem repetir nenhum", () => {
    const groups = ADMIN_TODO_ORDER.map((kind) => group({ kind, items: [item({ kind })] }));
    const daily = buildTodoEmails(groups, ORIGIN, "diario").map((e) => e.kind);
    const weekly = buildTodoEmails(groups, ORIGIN, "semanal").map((e) => e.kind);
    expect([...daily].sort()).toEqual(["aniversarios", "confirmar", "semana", "vencer"]);
    expect(weekly).toHaveLength(13);
    expect(new Set([...daily, ...weekly]).size).toBe(ADMIN_TODO_ORDER.length);
  });
});

describe("birthdaySoon", () => {
  it("com 0 dias só conta os de hoje", () => {
    expect(birthdaySoon("2026-12-28", "2010-12-28", 0)).toEqual({ inDays: 0, age: 16 });
    expect(birthdaySoon("2026-12-28", "2010-12-29", 0)).toBeNull();
    expect(birthdaySoon("2026-12-28", "2010-12-29")).toEqual({ inDays: 1, age: 16 });
  });
});
