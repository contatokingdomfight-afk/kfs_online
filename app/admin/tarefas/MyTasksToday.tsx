import Link from "next/link";
import { getTasksContext, loadMyDueTasks } from "@/lib/admin-tasks";
import { TASK_AREA_LABEL, taskDue } from "@/lib/admin-tasks-rules";
import { todayYmdLisbon } from "@/lib/lisbon-payment-dates";
import { TaskDoneButton } from "./TaskDoneButton";
import s from "./tarefas.module.css";

/** «As minhas tarefas»: as do quadro atrasadas ou para hoje. Sem nenhuma, não ocupa espaço. */
export async function MyTasksToday() {
  const ctx = await getTasksContext();
  if (!ctx) return null;
  const tasks = await loadMyDueTasks(ctx);
  if (tasks.length === 0) return null;
  const today = todayYmdLisbon();
  return (
    <section aria-labelledby="minhas-tarefas" className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className={s.mineHead}>
        <h2 id="minhas-tarefas">As minhas tarefas ({tasks.length})</h2>
        <Link href="/admin/tarefas">Abrir o quadro</Link>
      </div>
      {tasks.map((t) => {
        const due = taskDue(t, today);
        return (
          <div key={t.id} className={s.mineRow}>
            <Link href={`/admin/tarefas?tarefa=${encodeURIComponent(t.id)}`}>
              <strong>{t.title}</strong>
              <span className={s.meta}>
                <span className={due.tone === "late" ? s.late : s.today}>{due.label}</span>
                <span>{TASK_AREA_LABEL[t.area] ?? t.area}</span>
              </span>
            </Link>
            <TaskDoneButton id={t.id} title={t.title} />
          </div>
        );
      })}
    </section>
  );
}
