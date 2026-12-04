-- Arena: «Os 5 Reinos» (torneio de janeiro de 2027).
--  * ArenaMatch ganha o modo REINO, com o reino (arma) e o lutador (1–3, 4 = guardião). Os golpes
--    com a arma do reino ficam em stats.weapons.
--  * ArenaTournament ganha o formato: KNOCKOUT (chave por fases) ou REINOS (classificação do mês).
--    No fim de janeiro grava-se uma linha REINOS por escola e escalão com o campeão (troféu).

alter table "ArenaMatch" add column if not exists "realm" text;
alter table "ArenaMatch" add column if not exists "realmFoe" integer;
do $$ begin
  alter table "ArenaMatch" add constraint "ArenaMatch_realm_check" check ("realm" is null or "realm" in ('socos', 'chutes', 'cotovelos', 'joelhos', 'clinch'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table "ArenaMatch" add constraint "ArenaMatch_realmFoe_check" check ("realmFoe" is null or "realmFoe" between 1 and 4);
exception when duplicate_object then null; end $$;

alter table "ArenaMatch" drop constraint if exists "ArenaMatch_mode_check";
alter table "ArenaMatch" add constraint "ArenaMatch_mode_check" check ("mode" in ('CPU', 'DESAFIO', 'REINO'));
alter table "ArenaMatch" drop constraint if exists "ArenaMatch_check";
alter table "ArenaMatch" add constraint "ArenaMatch_check" check (
  ("mode" = 'CPU' and "cpuTier" is not null)
  or ("mode" = 'DESAFIO' and "opponentStudentId" is not null)
  or ("mode" = 'REINO' and "realm" is not null and "realmFoe" is not null)
);
create index if not exists "ArenaMatch_reino_idx" on "ArenaMatch" ("schoolId", "mode", "createdAt" desc) where "mode" = 'REINO';

alter table "ArenaTournament" add column if not exists "format" text not null default 'KNOCKOUT';
do $$ begin
  alter table "ArenaTournament" add constraint "ArenaTournament_format_check" check ("format" in ('KNOCKOUT', 'REINOS'));
exception when duplicate_object then null; end $$;
