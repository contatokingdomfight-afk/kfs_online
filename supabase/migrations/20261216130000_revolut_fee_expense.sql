-- Taxas da Revolut: cada pagamento online liquidado gera uma despesa «Taxa Revolut» (categoria FEES), uma só vez por ordem.
BEGIN;
ALTER TABLE public."FinancialExpense" ADD COLUMN IF NOT EXISTS "revolutOrderId" TEXT UNIQUE;
COMMENT ON COLUMN public."FinancialExpense"."revolutOrderId" IS 'Ordem da Revolut Merchant cuja taxa (acquiring) esta despesa regista.';
COMMIT;
