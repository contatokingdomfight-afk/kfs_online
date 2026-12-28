import { describe, expect, it } from "vitest";
import type { AdminTodoGroup, AdminTodoItem } from "@/lib/admin-todo";
import { buildTodoEmails, shortName, todoItemId } from "@/lib/admin-todo-email";
import { birthdaySoon, tuitionDueSoon } from "@/lib/admin-todo-rules";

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
    const emails = buildTodoEmails([group({ items: [item({})] }), group({ kind: "seguros", items: [] })], ORIGIN);
    expect(emails.map((e) => e.kind)).toEqual(["pagamentos"]);
  });

  it("assunto com contagem e total", () => {
    const items = [item({ cells: [{ text: "Total" }, { text: "55 €" }] }), item({ key: "s2:x:y", cells: [{ text: "Total" }, { text: "12,50 €" }] })];
    expect(buildTodoEmails([group({ items })], ORIGIN)[0].subject).toBe("A tratar: Pagamentos em atraso (2 alunos, 67,50 €)");
  });

  it("nunca leva telefone, mensagem nem nome completo", () => {
    const g = group({
      kind: "experimentais",
      title: "Experimentais por converter",
      columns: ["Nome", "Aula", "Quando", "Contacto", ""],
      items: [item({ kind: "experimentais", key: "t1:", cells: [{ text: "Boxe" }, { text: "há 2 dias" }, { text: "912345678" }], whatsappUrl: "https://wa.me/351912345678?text=Ola" })],
    });
    const [e] = buildTodoEmails([g], ORIGIN);
    for (const body of [e.subject, e.html, e.text]) {
      expect(body).not.toContain("912345678");
      expect(body).not.toContain("wa.me");
      expect(body).not.toContain("Silva");
    }
    expect(e.text).toContain(`${ORIGIN}/admin/a-tratar/whatsapp?tipo=experimentais&id=t1`);
  });

  it("saúde: só o número", () => {
    for (const kind of ["pausas", "carga", "fisicas"] as const) {
      const [e] = buildTodoEmails([group({ kind, items: [item({ kind, cells: [{ text: "1 dez." }] })] })], ORIGIN);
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

describe("janela de 7 dias", () => {
  it("só alarga quando pedida", () => {
    expect(birthdaySoon("2026-12-28", "2010-01-01")).toBeNull();
    expect(birthdaySoon("2026-12-28", "2010-01-01", 7)).toEqual({ inDays: 4, age: 17 });
    expect(tuitionDueSoon("2027-01-01", "2027-01", 8)).toBeNull();
    expect(tuitionDueSoon("2027-01-01", "2027-01", 8, 7)).toEqual({ daysLeft: 7 });
  });
});
