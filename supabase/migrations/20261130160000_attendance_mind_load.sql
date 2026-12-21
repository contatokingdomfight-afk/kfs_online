-- Carga cognitiva do treino («E a cabeça, quanto puxou?»), dada pelo aluno depois da nota de cansaço.
-- 1 = Leve, 2 = Médio, 3 = Muito, 4 = No limite. NULL = não respondeu.
ALTER TABLE public."Attendance" ADD COLUMN IF NOT EXISTS "mindLoad" smallint;
ALTER TABLE public."Attendance" DROP CONSTRAINT IF EXISTS "Attendance_mindLoad_range";
ALTER TABLE public."Attendance" ADD CONSTRAINT "Attendance_mindLoad_range" CHECK ("mindLoad" IS NULL OR "mindLoad" BETWEEN 1 AND 4);
