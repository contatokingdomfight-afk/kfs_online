-- Arena: torneio do mês por pontos, ranking mensal por modalidade e revanche.
--  * ArenaMatch ganha a modalidade com que o aluno lutou (ranking por modalidade) e a ligação à
--    derrota que está a vingar (revanche: +50% de pontos, uma vez por derrota, até 7 dias).
--  * Torneio: inscrições de 25 ao fim do mês anterior; no dia 1 os pares são sorteados; em cada fase
--    passa quem fizer mais Pontos de Arena (vitórias a dobrar). Um só torneio por escola e escalão, com
--    todas as modalidades juntas; cada aluno escolhe com que modalidade entra (entre as que treina) e
--    só contam os pontos feitos com ela. Tudo é calculado
--    pelo servidor a partir de ArenaMatch; estas tabelas guardam a chave e os vencedores.
-- Leituras e escritas só pelo servidor (service role): RLS ligado e sem políticas.

alter table "ArenaMatch" add column if not exists "modality" text;
update "ArenaMatch" set "modality" = case
  when "mode" = 'CPU' and "cpuTier" between 11 and 15 then 'boxe'
  when "mode" = 'CPU' and "cpuTier" between 16 and 20 then 'bjj'
  else 'muaythai' end
where "modality" is null;
alter table "ArenaMatch" alter column "modality" set default 'muaythai';
alter table "ArenaMatch" alter column "modality" set not null;
do $$ begin
  alter table "ArenaMatch" add constraint "ArenaMatch_modality_check" check ("modality" in ('muaythai', 'boxe', 'bjj'));
exception when duplicate_object then null; end $$;

alter table "ArenaMatch" add column if not exists "rematchOf" text references "ArenaMatch"("id") on delete set null on update cascade;
create unique index if not exists "ArenaMatch_rematchOf_uidx" on "ArenaMatch" ("rematchOf") where "rematchOf" is not null;
create index if not exists "ArenaMatch_school_modality_idx" on "ArenaMatch" ("schoolId", "modality", "createdAt" desc);

create table if not exists "ArenaTournament" (
  "id" text primary key default (gen_random_uuid())::text,
  "schoolId" text not null references "School"("id") on delete cascade on update cascade,
  "ageGroup" text not null check ("ageGroup" in ('geral', 'kids')),
  -- Primeiro dia do mês do torneio.
  "month" date not null check (extract(day from "month") = 1),
  "status" text not null default 'REGISTRATION' check ("status" in ('REGISTRATION', 'RUNNING', 'DONE', 'CANCELLED')),
  "size" integer check ("size" is null or "size" in (8, 16)),
  "championStudentId" text references "Student"("id") on delete set null on update cascade,
  "createdAt" timestamptz not null default now(),
  unique ("schoolId", "ageGroup", "month")
);

create table if not exists "ArenaTournamentEntry" (
  "tournamentId" text not null references "ArenaTournament"("id") on delete cascade on update cascade,
  "studentId" text not null references "Student"("id") on delete cascade on update cascade,
  -- Modalidade com que o aluno entra: só contam os pontos feitos com ela.
  "modality" text not null check ("modality" in ('muaythai', 'boxe', 'bjj')),
  "createdAt" timestamptz not null default now(),
  primary key ("tournamentId", "studentId")
);
create index if not exists "ArenaTournamentEntry_student_idx" on "ArenaTournamentEntry" ("studentId");

create table if not exists "ArenaTournamentMatch" (
  "id" text primary key default (gen_random_uuid())::text,
  "tournamentId" text not null references "ArenaTournament"("id") on delete cascade on update cascade,
  -- 1 = primeira fase (oitavos com 16, quartos com 8); a última é a final.
  "round" integer not null check ("round" between 1 and 4),
  "slot" integer not null check ("slot" >= 0),
  "aStudentId" text references "Student"("id") on delete set null on update cascade,
  -- null = isento (passa sozinho).
  "bStudentId" text references "Student"("id") on delete set null on update cascade,
  "startsAt" timestamptz not null,
  "endsAt" timestamptz not null,
  "aScore" integer,
  "bScore" integer,
  "winnerStudentId" text references "Student"("id") on delete set null on update cascade,
  unique ("tournamentId", "round", "slot")
);
create index if not exists "ArenaTournamentMatch_a_idx" on "ArenaTournamentMatch" ("aStudentId");
create index if not exists "ArenaTournamentMatch_b_idx" on "ArenaTournamentMatch" ("bStudentId");

alter table "ArenaTournament" enable row level security;
alter table "ArenaTournamentEntry" enable row level security;
alter table "ArenaTournamentMatch" enable row level security;

comment on table "ArenaTournament" is 'Torneio mensal da Arena (por escola e escalão; cada inscrito escolhe a modalidade). Passa quem fizer mais Pontos de Arena em cada fase.';
