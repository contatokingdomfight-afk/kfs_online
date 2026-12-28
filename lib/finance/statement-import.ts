import type { ExpenseCategory } from "@/lib/retail/constants";

/** Uma saída da conta lida do extrato (CSV) do banco. */
export type StatementOutflow = {
  /** AAAA-MM-DD. */
  date: string;
  /** Sempre positivo, já com a comissão do movimento. */
  amount: number;
  description: string;
  type: string;
};

export type StatementParse = {
  outflows: StatementOutflow[];
  /** Linhas ignoradas, por motivo (para o ecrã explicar). */
  skipped: { incoming: number; notCompleted: number; otherCurrency: number; unreadable: number };
  error: string | null;
};

export type ExistingExpense = { id: string; date: string; amount: number; description: string; category: string; kind: string; paymentMethod: string | null };

export type OutflowMatch = StatementOutflow & {
  /** new = por lançar; maybe = pode já estar lançada ou não ser despesa (vem desmarcada). */
  status: "new" | "maybe";
  note: string | null;
  category: ExpenseCategory;
  fixed: boolean;
};

/** Dias de diferença até dar a despesa como já lançada / como possível repetida. */
const SAME_DAYS = 5;
const MAYBE_DAYS = 15;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** CSV com aspas, separado por vírgula, ponto e vírgula ou tabulação. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.slice(0, src.search(/\r?\n|$/));
  const sep = [",", ";", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** «-1,234.56», «-1.234,56», «−12,30 €». */
export function parseStatementAmount(raw: string): number | null {
  let s = raw.replace(/[\u2212\u2013]/g, "-").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const dec = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  // O último separador só é decimal se tiver 1 ou 2 algarismos a seguir.
  if (dec >= 0 && s.length - dec - 1 <= 2) s = `${s.slice(0, dec).replace(/[.,]/g, "")}.${s.slice(dec + 1)}`;
  else s = s.replace(/[.,]/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const MONTHS = ["jan", "fev|feb", "mar", "abr|apr", "mai|may", "jun", "jul", "ago|aug", "set|sep", "out|oct", "nov", "dez|dec"];

export function parseStatementDate(raw: string): string | null {
  const s = norm(raw);
  const build = (y: string, m: number, d: string) => {
    const out = `${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`;
    const t = new Date(`${out}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === out ? out : null;
  };
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return build(iso[1], Number(iso[2]), iso[3]);
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) return build(dmy[3], Number(dmy[2]), dmy[1]);
  const text = s.match(/^(\d{1,2})(?: de)? ([a-z]{3})[a-z.]*(?: de)?,? (\d{4})/);
  if (text) {
    const m = MONTHS.findIndex((x) => x.split("|").includes(text[2]));
    if (m >= 0) return build(text[3], m + 1, text[1]);
  }
  return null;
}

/** Lê o extrato e devolve só as saídas concluídas, em euros. Reconhece os cabeçalhos da Revolut em inglês e português. */
export function parseStatement(text: string): StatementParse {
  const skipped = { incoming: 0, notCompleted: 0, otherCurrency: 0, unreadable: 0 };
  const fail = (error: string): StatementParse => ({ outflows: [], skipped, error });
  const rows = parseCsv(text);
  if (rows.length === 0) return fail("O ficheiro está vazio.");
  const head = rows[0].map(norm);
  const col = (...tests: RegExp[]) => {
    for (const t of tests) {
      const i = head.findIndex((h) => t.test(h));
      if (i >= 0) return i;
    }
    return -1;
  };
  const cDate = col(/(complet|conclu).*(date|data)|(date|data).*(complet|conclu)/, /(started|inici).*(date|data)|(date|data).*(started|inici)/, /^(date|data)\b/);
  const cTotal = col(/^total amount|^(montante|valor|quantia) total/);
  const cAmount = cTotal >= 0 ? cTotal : col(/^(amount|montante|valor|quantia)\b/);
  const cFee = cTotal >= 0 ? -1 : col(/^(fee|taxa|comissao)$/);
  const cCurrency = col(/^payment currency|^moeda (de|do) pagamento/, /^(currency|moeda)$/);
  const cDesc = col(/^(description|descricao)/);
  const cRef = col(/^(reference|referencia)/);
  const cState = col(/^(state|status|estado)$/);
  const cType = col(/^(type|tipo)$/);
  if (cDate < 0 || cAmount < 0 || cDesc < 0) {
    return fail("Não reconheci este ficheiro. Exporta da Revolut Business o extrato da conta em CSV (não PDF nem Excel).");
  }

  const at = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const outflows: StatementOutflow[] = [];
  for (const r of rows.slice(1)) {
    const state = norm(at(r, cState));
    if (state && !/^(complet|conclu)/.test(state)) {
      skipped.notCompleted++;
      continue;
    }
    const currency = at(r, cCurrency).toUpperCase();
    if (currency && currency !== "EUR") {
      skipped.otherCurrency++;
      continue;
    }
    const value = parseStatementAmount(at(r, cAmount));
    const date = parseStatementDate(at(r, cDate));
    if (value === null || !date) {
      skipped.unreadable++;
      continue;
    }
    const fee = Math.abs(parseStatementAmount(at(r, cFee)) ?? 0);
    if (value > 0 || (value === 0 && fee === 0)) {
      skipped.incoming++;
      continue;
    }
    const desc = at(r, cDesc);
    const ref = at(r, cRef);
    outflows.push({
      date,
      amount: Math.round((Math.abs(value) + fee) * 100) / 100,
      description: (ref && !norm(desc).includes(norm(ref)) ? [desc, ref].filter(Boolean).join(" · ") : desc) || "Saída da conta",
      type: norm(at(r, cType)),
    });
  }
  return { outflows, skipped, error: null };
}

const dayMs = 86_400_000;
const daysApart = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / dayMs;
const cents = (n: number) => Math.round(n * 100);

const STOP = new Set(["para", "pagamento", "transferencia", "transfer", "payment", "from", "lda", "com", "dos", "das", "the", "portugal", "revolut"]);
const words = (s: string) => new Set(norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w)));

function guessCategory(o: StatementOutflow): ExpenseCategory {
  const s = norm(`${o.description} ${o.type}`);
  if (/\b(renda|aluguer|arrendamento|rent)\b/.test(s)) return "RENT";
  if (/\b(nos|meo|vodafone|edp|endesa|galp|iberdrola|goldenergy|smas|agua|luz|gas|internet|eletricidade)\b/.test(s)) return "UTILITIES";
  if (/\b(facebook|meta|google ads|instagram|publicidade|flyers?)\b/.test(s)) return "MARKETING";
  if (/\b(fee|taxa|comissao|subscription fee|plan fee)\b/.test(s)) return "FEES";
  if (/\b(decathlon|ikea|leroy|material|worten|amazon)\b/.test(s)) return "SUPPLIES";
  return "OTHER";
}

/**
 * Compara as saídas do extrato com as despesas já lançadas (mesmo valor, datas próximas).
 * Cada despesa lançada só justifica uma saída: duas compras iguais no mesmo dia precisam de duas despesas.
 */
export function matchOutflows(outflows: StatementOutflow[], expenses: ExistingExpense[]): { missing: OutflowMatch[]; alreadyCount: number } {
  const usedExpense = new Set<string>();
  const done = new Set<number>();
  const maybe = new Map<number, ExistingExpense>();
  // Pares do mais próximo para o mais afastado, para uma saída não «roubar» a despesa de outra.
  const pairs: { i: number; e: ExistingExpense; days: number }[] = [];
  outflows.forEach((o, i) => {
    for (const e of expenses) {
      if (cents(e.amount) !== cents(o.amount)) continue;
      const days = daysApart(o.date, e.date);
      if (days <= MAYBE_DAYS) pairs.push({ i, e, days });
    }
  });
  pairs.sort((a, b) => a.days - b.days);
  for (const pass of ["same", "maybe"] as const) {
    for (const { i, e, days } of pairs) {
      if (done.has(i) || maybe.has(i) || usedExpense.has(e.id)) continue;
      // Uma despesa lançada em espécie não saiu da conta: só serve de aviso.
      const same = days <= SAME_DAYS && e.paymentMethod !== "CASH";
      if (pass === "same" && !same) continue;
      usedExpense.add(e.id);
      if (pass === "same") done.add(i);
      else maybe.set(i, e);
    }
  }

  const history = [...expenses].sort((a, b) => b.date.localeCompare(a.date)).map((e) => ({ e, w: words(e.description) }));
  const missing: OutflowMatch[] = [];
  outflows.forEach((o, i) => {
    if (done.has(i)) return;
    const w = words(o.description);
    const like = history.find((h) => h.e.category !== "FEES" && [...h.w].some((x) => w.has(x)))?.e;
    const dup = maybe.get(i);
    let note: string | null = null;
    if (dup) note = `Pode já estar lançada: «${dup.description}» a ${dup.date.split("-").reverse().join("/")}${dup.paymentMethod === "CASH" ? ", em espécie" : ""}.`;
    else if (/\b(atm|cash withdrawal|levantamento)\b/.test(norm(`${o.type.replace(/_/g, " ")} ${o.description}`))) note = "Levantamento: o dinheiro passou a espécie, não é uma despesa.";
    else if (/exchange|cambio/.test(o.type) || /^(para|to) (euro?|eur)( ·|$)/.test(norm(o.description))) note = "Passagem entre contas tuas, não é uma despesa.";
    else if (/^(fee|taxa|comissao)$/.test(o.type) && /merchant|pagamentos? online|comerciante/.test(norm(o.description))) note = "As taxas dos pagamentos online já são lançadas sozinhas.";
    const category = (like?.category as ExpenseCategory | undefined) ?? guessCategory(o);
    missing.push({ ...o, status: note ? "maybe" : "new", note, category, fixed: like?.kind === "FIXED" });
  });
  missing.sort((a, b) => b.date.localeCompare(a.date));
  return { missing, alreadyCount: done.size };
}
