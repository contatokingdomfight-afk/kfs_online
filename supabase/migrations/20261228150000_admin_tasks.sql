-- Quadro de tarefas do admin (/admin/tarefas): tarefas criadas à mão pela equipa e os seus comentários.
-- Mockup aprovado: DOCS/mockup-quadro-tarefas.html
--  * cada tarefa pertence a uma escola; o diretor só vê as da sua;
--  * "internal" = só o Admin Geral vê.
--
-- Só cria tabelas novas: não altera nem lê dados existentes.
-- RLS sem políticas: só o servidor (service role) lê e escreve; os acessos são validados nas ações.

BEGIN;

CREATE TABLE IF NOT EXISTS public."AdminTask" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'TODO' CHECK ("status" IN ('TODO', 'DOING', 'DONE')),
  "highPriority" BOOLEAN NOT NULL DEFAULT false,
  "area" TEXT NOT NULL,
  "schoolId" TEXT NOT NULL REFERENCES public."School"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "internal" BOOLEAN NOT NULL DEFAULT false,
  "assigneeUserId" TEXT REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "dueOn" DATE,
  "doneAt" TIMESTAMPTZ,
  "createdByUserId" TEXT REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "AdminTask_school_status_idx" ON public."AdminTask" ("schoolId", "status");
CREATE INDEX IF NOT EXISTS "AdminTask_assignee_due_idx" ON public."AdminTask" ("assigneeUserId", "dueOn") WHERE "status" <> 'DONE';
COMMENT ON TABLE public."AdminTask" IS 'Quadro de tarefas do admin. As áreas estão em lib/admin-tasks-rules.ts.';

CREATE TABLE IF NOT EXISTS public."AdminTaskComment" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "taskId" TEXT NOT NULL REFERENCES public."AdminTask"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorUserId" TEXT REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "AdminTaskComment_task_idx" ON public."AdminTaskComment" ("taskId", "createdAt");
COMMENT ON TABLE public."AdminTaskComment" IS 'Comentários das tarefas do admin.';

ALTER TABLE public."AdminTask" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AdminTaskComment" ENABLE ROW LEVEL SECURITY;

COMMIT;
