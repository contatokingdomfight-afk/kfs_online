"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { saveHomeCampaign, type SaveHomeCampaignResult } from "./actions";

export type HomeCampaignFormValues = {
  id: string;
  tag: string;
  title: string;
  text: string;
  textShort: string;
  ctaLabel: string;
  ctaHref: string;
  tagEn: string;
  titleEn: string;
  textEn: string;
  textShortEn: string;
  ctaLabelEn: string;
  startsOn: string;
  endsOn: string;
  active: boolean;
};

const LINK_PRESETS: { value: string; label: string }[] = [
  { value: "/aula-experimental?modalidade=muay-thai", label: "Aula experimental — Muay Thai" },
  { value: "/aula-experimental?modalidade=jiu-jitsu", label: "Aula experimental — Jiu-Jitsu" },
  { value: "/aula-experimental?modalidade=kids", label: "Aula experimental — Kids" },
  { value: "/aula-experimental", label: "Aula experimental — escolhe a pessoa" },
  { value: "/#plans", label: "Planos (na página inicial)" },
  { value: "/modalidades", label: "Modalidades" },
];
const CUSTOM = "__custom__";

const input: React.CSSProperties = {
  width: "100%",
  padding: "9px 10px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  background: "var(--bg)",
  color: "var(--text-primary)",
  fontSize: 14,
};
const label: React.CSSProperties = { display: "block", fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 };

function Field({ name, title, value, onChange, textarea, hint, type = "text" }: {
  name: string;
  title: string;
  value: string;
  onChange: (v: string) => void;
  textarea?: boolean;
  hint?: string;
  type?: string;
}) {
  return (
    <div>
      <label style={label} htmlFor={name}>
        {title}
        {hint ? <span style={{ opacity: 0.75 }}> — {hint}</span> : null}
      </label>
      {textarea ? (
        <textarea id={name} name={name} rows={3} style={input} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={name} name={name} type={type} style={input} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

export function HomeCampaignForm({ initial }: { initial: HomeCampaignFormValues }) {
  const [state, action, pending] = useActionState<SaveHomeCampaignResult | null, FormData>(saveHomeCampaign, null);
  const [v, setV] = useState(initial);
  const [lang, setLang] = useState<"pt" | "en">("pt");
  const [preset, setPreset] = useState(
    LINK_PRESETS.some((p) => p.value === initial.ctaHref) ? initial.ctaHref : initial.ctaHref ? CUSTOM : LINK_PRESETS[0].value
  );
  const set = (k: keyof HomeCampaignFormValues) => (val: string) => setV((s) => ({ ...s, [k]: val }));
  const href = preset === CUSTOM ? v.ctaHref : preset;

  const en = lang === "en";
  const pv = {
    tag: (en && v.tagEn) || v.tag,
    title: (en && v.titleEn) || v.title,
    text: (en && v.textEn) || v.text,
    textShort: (en ? v.textShortEn : v.textShort) || (en && v.textEn) || v.text,
    cta: (en && v.ctaLabelEn) || v.ctaLabel,
  };

  return (
    <form action={action} className="card" style={{ padding: 16, display: "grid", gap: 12 }}>
      <input type="hidden" name="id" value={v.id} />
      <input type="hidden" name="ctaHref" value={href} />

      <div style={{ display: "flex", gap: 8 }}>
        {(["pt", "en"] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLang(l)}
            className={lang === l ? "btn btn-primary" : "btn btn-secondary"}
            style={{ padding: "6px 12px", fontSize: 13 }}
          >
            {l === "pt" ? "Português" : "Inglês (opcional)"}
          </button>
        ))}
      </div>

      {/* Os dois idiomas ficam sempre no formulário; só se mostra um de cada vez. */}
      <div style={{ display: lang === "pt" ? "grid" : "none", gap: 12 }}>
        <Field name="tag" title="Etiqueta" hint="pequena, a branco (ex.: Natal)" value={v.tag} onChange={set("tag")} />
        <Field name="title" title="Título" value={v.title} onChange={set("title")} />
        <Field name="text" title="Texto (computador)" value={v.text} onChange={set("text")} textarea />
        <Field name="textShort" title="Texto curto (telemóvel)" hint="opcional, senão usa o de cima" value={v.textShort} onChange={set("textShort")} />
        <Field name="ctaLabel" title="Texto do botão" value={v.ctaLabel} onChange={set("ctaLabel")} />
      </div>
      <div style={{ display: lang === "en" ? "grid" : "none", gap: 12 }}>
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
          Para quem tem o site em inglês. O que ficar vazio aparece em português.
        </p>
        <Field name="tagEn" title="Tag" value={v.tagEn} onChange={set("tagEn")} />
        <Field name="titleEn" title="Title" value={v.titleEn} onChange={set("titleEn")} />
        <Field name="textEn" title="Text (desktop)" value={v.textEn} onChange={set("textEn")} textarea />
        <Field name="textShortEn" title="Short text (mobile)" value={v.textShortEn} onChange={set("textShortEn")} />
        <Field name="ctaLabelEn" title="Button text" value={v.ctaLabelEn} onChange={set("ctaLabelEn")} />
      </div>

      <div>
        <label style={label} htmlFor="ctaPreset">O botão leva a…</label>
        <select id="ctaPreset" style={input} value={preset} onChange={(e) => setPreset(e.target.value)}>
          {LINK_PRESETS.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
          <option value={CUSTOM}>Outro link (escrever à mão)</option>
        </select>
        {preset === CUSTOM ? (
          <input
            style={{ ...input, marginTop: 8 }}
            placeholder="/pagina ou https://…"
            value={v.ctaHref}
            onChange={(e) => set("ctaHref")(e.target.value)}
          />
        ) : null}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        <Field name="startsOn" title="Começa" type="date" value={v.startsOn} onChange={set("startsOn")} />
        <Field name="endsOn" title="Termina (inclusive)" type="date" value={v.endsOn} onChange={set("endsOn")} />
      </div>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--text-primary)" }}>
        <input type="checkbox" name="active" checked={v.active} onChange={(e) => setV((s) => ({ ...s, active: e.target.checked }))} />
        Ativa (desliga para esconder sem apagar)
      </label>

      <div>
        <span style={label}>Pré-visualização {en ? "(inglês)" : ""}</span>
        <div style={{ background: "#c1121f", color: "#fff", borderRadius: 10, padding: "12px 14px", display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", minWidth: 0 }}>
            {pv.tag ? (
              <span style={{ background: "#fff", color: "#c1121f", fontSize: 10, fontWeight: 800, padding: "3px 7px", borderRadius: 4, letterSpacing: ".1em", textTransform: "uppercase" }}>
                {pv.tag}
              </span>
            ) : null}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{pv.title || "Título"}</div>
              <div style={{ fontSize: 12, opacity: 0.92 }}>{pv.text || "Texto"}</div>
              <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>Telemóvel: {pv.textShort || "—"}</div>
            </div>
          </div>
          <span style={{ background: "#fff", color: "#c1121f", fontWeight: 800, fontSize: 12, padding: "8px 12px", borderRadius: 7, whiteSpace: "nowrap" }}>
            {pv.cta || "Botão"} →
          </span>
        </div>
      </div>

      {state?.error ? <p style={{ margin: 0, color: "var(--danger, #dc2626)", fontSize: 14 }}>{state.error}</p> : null}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <Link href="/admin/configuracoes/campanhas" className="btn btn-secondary" style={{ padding: "9px 14px" }}>
          Cancelar
        </Link>
        <button type="submit" className="btn btn-primary" disabled={pending} style={{ padding: "9px 14px" }}>
          {pending ? "A guardar…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
