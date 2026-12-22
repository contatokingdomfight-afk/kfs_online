-- Financeiro em 4 separadores: pagar a um professor cria a saída (despesa) e guarda a forma de pagamento.
BEGIN;

-- Forma usada no pagamento (CASH | TRANSFER | MBWAY | DEPOSIT): também serve para sugerir a mesma da próxima vez.
ALTER TABLE public."CoachPayout" ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT;
COMMENT ON COLUMN public."CoachPayout"."paymentMethod" IS 'CASH | TRANSFER | MBWAY | DEPOSIT (forma usada no pagamento ao professor)';

-- Despesa criada automaticamente ao marcar o professor como pago; anular o pagamento apaga-a.
ALTER TABLE public."FinancialExpense"
  ADD COLUMN IF NOT EXISTS "coachPayoutId" TEXT UNIQUE REFERENCES public."CoachPayout"("id") ON DELETE SET NULL;
COMMENT ON COLUMN public."FinancialExpense"."coachPayoutId" IS 'Preenchido quando a despesa vem de «Pagar» a um professor (CoachPayout).';

COMMIT;
