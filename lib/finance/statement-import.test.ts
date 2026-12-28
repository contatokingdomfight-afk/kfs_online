import { describe, expect, it } from "vitest";
import { matchOutflows, parseCsv, parseStatement, parseStatementAmount, parseStatementDate, type ExistingExpense, type StatementOutflow } from "./statement-import";

const out = (date: string, amount: number, description = "Loja", type = "transfer"): StatementOutflow => ({ date, amount, description, type });
const exp = (id: string, date: string, amount: number, extra: Partial<ExistingExpense> = {}): ExistingExpense => ({ id, date, amount, description: "Despesa", category: "OTHER", kind: "VARIABLE", paymentMethod: "TRANSFER", ...extra });

describe("leitura do extrato", () => {
  it("respeita aspas, separadores dentro do texto e BOM", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, y","diz ""olá"""\r\n')).toEqual([["a", "b"], ["x, y", 'diz "olá"']]);
    expect(parseCsv("a;b;c\n1,5;2;3")[1]).toEqual(["1,5", "2", "3"]);
  });
  it("lê valores e datas nos dois formatos", () => {
    expect(["-1,234.56", "-1.234,56", "−12,30 €", "-1,200", "40"].map(parseStatementAmount)).toEqual([-1234.56, -1234.56, -12.3, -1200, 40]);
    expect(["2026-11-05 10:20:00", "05/11/2026", "5 de nov. de 2026", "5 Nov 2026", "31/02/2026"].map(parseStatementDate)).toEqual(["2026-11-05", "2026-11-05", "2026-11-05", "2026-11-05", null]);
  });
  it("extrato em inglês: usa o total e a data de conclusão, só saídas concluídas em euros", () => {
    const r = parseStatement(
      [
        "Date started (UTC),Date completed (UTC),ID,Type,State,Description,Reference,Orig currency,Orig amount,Payment currency,Amount,Fee,Total amount,Balance",
        "2026-11-01,2026-11-02,1,TRANSFER,COMPLETED,Senhorio,Renda nov,EUR,-500,EUR,-500.00,-0.20,-500.20,100",
        "2026-11-03,2026-11-03,2,TOPUP,COMPLETED,Aluno,Mensalidade,EUR,55,EUR,55.00,0,55.00,155",
        "2026-11-04,,3,CARD_PAYMENT,PENDING,Loja,,EUR,-9,EUR,-9.00,0,-9.00,146",
        "2026-11-04,2026-11-04,4,CARD_PAYMENT,COMPLETED,Shop,,USD,-9,USD,-9.00,0,-9.00,146",
      ].join("\n")
    );
    expect(r.error).toBeNull();
    expect(r.outflows).toEqual([{ date: "2026-11-02", amount: 500.2, description: "Senhorio · Renda nov", type: "transfer" }]);
    expect(r.skipped).toEqual({ incoming: 1, notCompleted: 1, otherCurrency: 1, unreadable: 0 });
  });
  it("extrato em português com a comissão à parte", () => {
    const r = parseStatement("Tipo;Data de início;Data de conclusão;Descrição;Montante;Comissão;Moeda;Estado\nTransferência;01/11/2026;02/11/2026;Contabilidade;-184,50;0,20;EUR;Concluído");
    expect(r.outflows).toMatchObject([{ date: "2026-11-02", amount: 184.7, description: "Contabilidade" }]);
  });
  it("ficheiro que não é extrato dá erro", () => {
    expect(parseStatement("nome,telefone\nAna,9").error).toBeTruthy();
    expect(parseStatement("").error).toBeTruthy();
  });
});

describe("comparação com as despesas lançadas", () => {
  it("mesmo valor com poucos dias de diferença já está lançada", () => {
    const r = matchOutflows([out("2026-11-02", 205)], [exp("a", "2026-11-05", 205)]);
    expect(r).toEqual({ missing: [], alreadyCount: 1 });
  });
  it("uma despesa só justifica uma saída igual", () => {
    const r = matchOutflows([out("2026-11-02", 10), out("2026-11-02", 10)], [exp("a", "2026-11-02", 10)]);
    expect(r.alreadyCount).toBe(1);
    expect(r.missing).toHaveLength(1);
  });
  it("a renda do mês anterior não tapa a deste mês", () => {
    const r = matchOutflows([out("2026-11-02", 500, "Renda")], [exp("a", "2026-10-02", 500, { description: "Renda", category: "RENT", kind: "FIXED" })]);
    expect(r.missing).toMatchObject([{ status: "new", category: "RENT", fixed: true }]);
  });
  it("datas mais afastadas ou despesa em espécie só avisam", () => {
    expect(matchOutflows([out("2026-11-02", 30)], [exp("a", "2026-11-12", 30)]).missing[0].status).toBe("maybe");
    expect(matchOutflows([out("2026-11-02", 30)], [exp("a", "2026-11-02", 30, { paymentMethod: "CASH" })]).missing[0].status).toBe("maybe");
  });
  it("levantamentos e passagens entre contas vêm por confirmar; a comissão do plano é despesa", () => {
    const r = matchOutflows([out("2026-11-05", 50, "Multibanco", "atm"), out("2026-11-04", 1, "Para Euro"), out("2026-11-03", 10, "Comissão de manutenção do plano", "fee")], []);
    expect(r.missing.map((m) => m.status)).toEqual(["maybe", "maybe", "new"]);
    expect(r.missing[2].category).toBe("FEES");
  });
});
