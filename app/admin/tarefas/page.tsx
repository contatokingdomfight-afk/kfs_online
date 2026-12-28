import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { AdminConfigMissing } from "@/components/AdminConfigMissing";
import { getAdminClientOrNull } from "@/lib/supabase/admin";
import { getTasksContext, loadBoardTasks, loadTaskPeople } from "@/lib/admin-tasks";
import { DEMO_SCHOOL_ID } from "@/lib/demo";
import { todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { TaskBoard } from "./TaskBoard";

export const dynamic = "force-dynamic";

export const metadata = { title: "Tarefas" };

type SearchParams = Promise<{ tarefa?: string }>;

/** Quadro de tarefas da equipa: demandas criadas à mão (os alertas automáticos estão em «A tratar hoje»). */
export default async function AdminTarefasPage({ searchParams }: { searchParams: SearchParams }) {
  const result = getAdminClientOrNull();
  if (!result.client) return <AdminConfigMissing errorType={result.error} />;
  const ctx = await getTasksContext();
  if (!ctx) return <p style={{ color: "var(--text-secondary)" }}>Não tens acesso ao quadro de tarefas.</p>;

  const { tarefa } = await searchParams;
  const [{ tasks, failed }, people] = await Promise.all([loadBoardTasks(ctx), loadTaskPeople(ctx.supabase, ctx.viewer)]);
  const { scope, viewer } = ctx;
  const selected = scope.kind === "none" ? null : scope.selectedSchoolId;
  // A Escola Demo só entra se for a escolhida no seletor.
  const schools = (scope.kind === "none" ? [] : scope.schools).filter((s) => s.id !== DEMO_SCHOOL_ID || s.id === selected);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0, paddingBottom: 96 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Link href="/admin" aria-label="Voltar ao início" style={{ width: 40, height: 40, borderRadius: 20, border: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-primary)" }}>
          <ChevronLeft size={20} aria-hidden />
        </Link>
        <h1 style={{ margin: 0, fontSize: "clamp(22px, 5vw, 26px)", fontWeight: 800 }}>Tarefas</h1>
      </header>
      {failed ? (
        <p role="alert" className="card" style={{ padding: 16, margin: 0 }}>
          Não foi possível carregar o quadro. Recarrega a página; se continuar, o quadro ainda pode não estar ativado na base de dados.
        </p>
      ) : (
        <TaskBoard
          initialTasks={tasks}
          people={people}
          schools={schools.map((s) => ({ id: s.id, name: s.name }))}
          selectedSchoolId={selected}
          viewer={viewer}
          userName={ctx.userName}
          today={todayYmdLisbon()}
          initialOpenId={tarefa ?? null}
        />
      )}
    </div>
  );
}
