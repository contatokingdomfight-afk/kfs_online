-- Exercícios da escola mais simples: só nome e medição (quantidade ou minutos). Sem valores de
-- referência, a nota compara com a média da escola nesse exercício (calculada pela app).
alter table "PhysicalExercise" alter column "ref5" drop not null;
alter table "PhysicalExercise" alter column "ref10" drop not null;
alter table "PhysicalExercise" drop constraint if exists "PhysicalExercise_unit_check";
alter table "PhysicalExercise" add constraint "PhysicalExercise_unit_check" check ("unit" in ('repetições', 'minutos', 'segundos', 'saltos', 'metros'));
