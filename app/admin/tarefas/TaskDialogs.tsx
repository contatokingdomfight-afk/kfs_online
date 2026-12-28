"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import {
  COMMENT_MAX,
  DESCRIPTION_MAX,
  TASK_AREAS,
  TASK_AREA_LABEL,
  TASK_STATUSES,
  TASK_STATUS_LABEL,
  TITLE_MAX,
  canBeAssignee,
  isValidDueOn,
  withValidAssignee,
  type AdminTask,
  type TaskArea,
  type TaskFields,
  type TaskPerson,
  type TaskStatus,
} from "@/lib/admin-tasks-rules";
import s from "./tarefas.module.css";

type School = { id: string; name: string };

/** Painel lateral no computador, ecrã inteiro no telemóvel. `<dialog>` nativo: Esc, foco e fundo já resolvidos. */
function SidePanel({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.panel}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={s.panelInner}>
        <div className={s.panelHead}>
          <span id={titleId}>{title}</span>
          <button type="button" className={s.close} onClick={onClose} aria-label="Fechar"><X size={18} aria-hidden /></button>
        </div>
        <div className={s.panelBody}>{children}</div>
        <div className={s.panelFoot}>{footer}</div>
      </div>
    </dialog>
  );
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={s.field}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  );
}

type DetailValues = Pick<TaskFields, "assigneeUserId" | "dueOn" | "highPriority" | "area" | "schoolId" | "internal">;

/** Campos comuns à tarefa aberta e à nova tarefa. */
function DetailFields({ values, people, schools, network, before, onChange }: {
  values: DetailValues;
  people: TaskPerson[];
  schools: School[];
  network: boolean;
  before?: ReactNode;
  onChange: (patch: Partial<DetailValues>) => void;
}) {
  return (
    <>
      <div className={s.grid}>
        {before}
        <Field label="Responsável">
          {(id) => (
            <select id={id} className="input" value={values.assigneeUserId ?? ""} onChange={(e) => onChange({ assigneeUserId: e.target.value || null })}>
              <option value="">Sem responsável</option>
              {people.filter((p) => canBeAssignee(p, values)).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Prazo">
          {(id) => (
            <input
              id={id}
              type="date"
              className="input"
              // Não controlado: ao escrever à mão, o browser passa por datas incompletas que não são para gravar.
              defaultValue={values.dueOn ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                if (isValidDueOn(v)) onChange({ dueOn: v });
                else if (!v && !e.target.validity.badInput) onChange({ dueOn: null });
              }}
            />
          )}
        </Field>
        <Field label="Prioridade">
          {(id) => (
            <select id={id} className="input" value={values.highPriority ? "1" : "0"} onChange={(e) => onChange({ highPriority: e.target.value === "1" })}>
              <option value="0">Normal</option>
              <option value="1">Alta</option>
            </select>
          )}
        </Field>
        <Field label="Área">
          {(id) => (
            <select id={id} className="input" value={values.area} onChange={(e) => onChange({ area: e.target.value as TaskArea })}>
              {TASK_AREAS.map((a) => (
                <option key={a} value={a}>{TASK_AREA_LABEL[a]}</option>
              ))}
            </select>
          )}
        </Field>
        {schools.length > 1 ? (
          <Field label="Escola">
            {(id) => (
              <select id={id} className="input" value={values.schoolId} onChange={(e) => onChange({ schoolId: e.target.value })}>
                {schools.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
      </div>
      {network ? (
        <label className={s.check}>
          <input type="checkbox" checked={values.internal} onChange={(e) => onChange({ internal: e.target.checked })} />
          <span>Tarefa interna<small>Só o Admin Geral a vê</small></span>
        </label>
      ) : null}
    </>
  );
}

function TextFields({ title, description, onTitle, onDescription }: { title: string; description: string; onTitle: (v: string) => void; onDescription: (v: string) => void }) {
  return (
    <>
      <Field label="Título">
        {(id) => <input id={id} className="input" value={title} maxLength={TITLE_MAX} required placeholder="O que é preciso fazer?" onChange={(e) => onTitle(e.target.value)} />}
      </Field>
      <Field label="Descrição (opcional)">
        {(id) => <textarea id={id} className="input" rows={4} value={description} maxLength={DESCRIPTION_MAX} onChange={(e) => onDescription(e.target.value)} />}
      </Field>
    </>
  );
}

export function NewTaskDialog({ people, schools, defaultSchoolId, network, onCreate, onClose }: {
  people: TaskPerson[];
  schools: School[];
  defaultSchoolId: string;
  network: boolean;
  /** Devolve a mensagem de erro, ou null se gravou. */
  onCreate: (fields: Omit<TaskFields, "status">) => Promise<string | null>;
  onClose: () => void;
}) {
  const formId = useId();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState<DetailValues>({ assigneeUserId: null, dueOn: null, highPriority: false, area: "aulas", schoolId: defaultSchoolId, internal: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await onCreate({ title, description, ...details });
    if (problem) {
      setError(problem);
      setBusy(false);
    }
  }

  return (
    <SidePanel
      title="Nova tarefa"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>{busy ? "A criar…" : "Criar tarefa"}</button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className={s.form}>
        {error ? <p role="alert" className={s.error}>{error}</p> : null}
        <TextFields title={title} description={description} onTitle={setTitle} onDescription={setDescription} />
        <DetailFields
          values={details}
          people={people}
          schools={schools}
          network={network}
          onChange={(patch) => setDetails((d) => withValidAssignee({ ...d, ...patch }, people))}
        />
      </form>
    </SidePanel>
  );
}

function commentDate(iso: string): string {
  return new Date(iso).toLocaleString("pt-PT", { timeZone: "Europe/Lisbon", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function TaskDialog({ task, people, schools, network, canDelete, error, onUpdate, onComment, onDelete, onClose }: {
  task: AdminTask;
  people: TaskPerson[];
  schools: School[];
  network: boolean;
  canDelete: boolean;
  error: string | null;
  onUpdate: (patch: Partial<TaskFields>) => Promise<boolean>;
  onComment: (body: string) => Promise<boolean>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<{ title: string; description: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const commentId = useId();

  async function saveText(e: FormEvent) {
    e.preventDefault();
    const title = editing?.title.trim();
    if (!editing || !title) return;
    if (await onUpdate({ title, description: editing.description.trim() || null })) setEditing(null);
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    if (await onComment(body)) setText("");
    setSending(false);
  }

  return (
    <SidePanel
      title="Tarefa"
      onClose={onClose}
      footer={
        confirmDelete ? (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>Cancelar</button>
            <button type="button" className="btn btn-danger" onClick={onDelete}>Apagar de vez</button>
          </>
        ) : (
          <>
            {canDelete ? <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(true)}>Apagar</button> : null}
            {task.status === "DONE" ? (
              <button type="button" className="btn btn-secondary" onClick={() => void onUpdate({ status: "TODO" })}>Reabrir</button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  if (await onUpdate({ status: "DONE" })) onClose();
                }}
              >
                Marcar como feita
              </button>
            )}
          </>
        )
      }
    >
      {error ? <p role="alert" className={s.error}>{error}</p> : null}
      {editing ? (
        <form onSubmit={saveText} className={s.form}>
          <TextFields
            title={editing.title}
            description={editing.description}
            onTitle={(title) => setEditing({ ...editing, title })}
            onDescription={(description) => setEditing({ ...editing, description })}
          />
          <div className={s.formActions}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancelar</button>
            <button type="submit" className="btn btn-primary">Guardar</button>
          </div>
        </form>
      ) : (
        <div>
          <h2 className={s.taskTitle}>{task.title}</h2>
          {task.description ? <p className={s.description}>{task.description}</p> : null}
          <button type="button" className={s.textButton} onClick={() => setEditing({ title: task.title, description: task.description ?? "" })}>
            Editar texto
          </button>
        </div>
      )}
      <DetailFields
        values={task}
        people={people}
        schools={schools}
        network={network}
        onChange={(patch) => void onUpdate(patch)}
        before={
          <Field label="Estado">
            {(id) => (
              <select id={id} className="input" value={task.status} onChange={(e) => void onUpdate({ status: e.target.value as TaskStatus })}>
                {TASK_STATUSES.map((st) => (
                  <option key={st} value={st}>{TASK_STATUS_LABEL[st]}</option>
                ))}
              </select>
            )}
          </Field>
        }
      />
      <section className={s.comments} aria-label="Comentários">
        <h3>Comentários</h3>
        {task.comments.length === 0 ? <p className={s.muted}>Ainda não há comentários.</p> : null}
        {task.comments.map((c) => (
          <div key={c.id} className={s.comment}>
            <b>{c.authorName}</b> <small>{commentDate(c.createdAt)}</small>
            <p>{c.body}</p>
          </div>
        ))}
        <form onSubmit={send} className={s.commentForm}>
          <label htmlFor={commentId} className="sr-only">Escrever comentário</label>
          <input id={commentId} className="input" value={text} maxLength={COMMENT_MAX} placeholder="Escrever comentário" onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn btn-secondary" disabled={sending || !text.trim()}>Enviar</button>
        </form>
      </section>
    </SidePanel>
  );
}
