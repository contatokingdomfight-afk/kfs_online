"use client";

import { useActionState, useCallback, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { FormLoadingModal } from "@/components/FormLoadingModal";
import { RpeSlider, rpeScale } from "@/components/training-load/RpeSlider";
import { submitMindLoadAction, submitRpeAction, type RpeFormState } from "./bem-estar/actions";
import { MIND_COLOR, MIND_LOAD_LEVELS, MIND_LOAD_META, type MindLoad } from "@/lib/mind-load";
import { RPE_PERSONAL_HINT, RPE_QUESTION } from "@/lib/rpe-labels";
import { PainPickerModal, type RegisteredPain } from "@/components/training-load/PainPickerModal";
import { painRegionLabel } from "@/lib/body-map/marks";
import type { BodySex } from "@/lib/body-map/measures";

type Props = {
  attendanceId: string;
  subtitle: string;
  /** «Aula tática», se o coach marcou o foco. */
  focusLabel?: string | null;
  minutes: number;
  xpReward: number;
  locale: "pt" | "en";
  /** Figura do «Onde dói?» (masculina/feminina), a partir da ficha física. */
  sex?: BodySex;
};

function SaveButton({ disabled, pt }: { disabled: boolean; pt: boolean }) {
  const { pending } = useFormStatus();
  const off = disabled || pending;
  return (
    <button
      type="submit"
      disabled={off}
      style={{
        minHeight: 48,
        border: 0,
        borderRadius: 12,
        background: off ? "var(--border)" : "var(--primary)",
        color: off ? "var(--text-secondary)" : "#fff",
        font: "inherit",
        fontSize: 15,
        fontWeight: 800,
        cursor: off ? "not-allowed" : "pointer",
      }}
    >
      {pt ? "Guardar" : "Save"}
    </button>
  );
}

/** «Quão cansado saíste do treino?»: slider 1–10 em meios pontos + Guardar. */
export function RpeOneTap({ attendanceId, subtitle, focusLabel, minutes, xpReward, locale, sex = "m" }: Props) {
  const pt = locale !== "en";
  const [rpe, setRpe] = useState<number | null>(null);
  const [state, action] = useActionState(async (prev: RpeFormState, fd: FormData) => {
    const res = await submitRpeAction(prev, fd);
    return res ?? {};
  }, null as RpeFormState);
  const saved = state !== null && !state.error && rpe != null;
  const [pains, setPains] = useState<RegisteredPain[]>([]);
  const [painDone, setPainDone] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const [mind, setMind] = useState<MindLoad | null>(null);
  const [mindError, setMindError] = useState<string | null>(null);
  const [mindPending, startMind] = useTransition();
  const pickMind = (lvl: MindLoad) => {
    const prev = mind;
    setMind(lvl);
    setMindError(null);
    startMind(async () => {
      const res = await submitMindLoadAction(attendanceId, lvl);
      if (res.error) {
        setMind(prev);
        setMindError(res.error);
      }
    });
  };

  if (saved) {
    const answerBtn: React.CSSProperties = {
      flex: 1,
      minHeight: 46,
      borderRadius: 12,
      border: "1px solid var(--border)",
      background: "var(--bg-primary)",
      color: "var(--text-primary)",
      font: "inherit",
      fontSize: 14,
      fontWeight: 700,
      cursor: "pointer",
    };
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: 14, borderRadius: 18, border: "1px solid var(--border)", background: "var(--bg-secondary)" }}>
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <CheckCircle2 size={22} color="var(--success)" aria-hidden />
          <span style={{ fontSize: 14, fontWeight: 700 }}>
            {pt ? `Guardado · carga ${Math.round(rpe * minutes)}` : `Saved · load ${Math.round(rpe * minutes)}`}
            {xpReward > 0 ? <span style={{ marginLeft: 8, color: "var(--primary-text)" }}>+{xpReward} XP</span> : null}
          </span>
        </div>
        {pains.map((p, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13, fontWeight: 600 }}>
            <AlertCircle size={22} color="#ef4444" aria-hidden />
            <span>
              {pt ? "Dor" : "Pain"} · {painRegionLabel(p.key, locale)}
              {p.side ? ` (${p.side === "LEFT" ? (pt ? "esquerdo" : "left") : pt ? "direito" : "right"})` : ""} · {p.intensity}/10
            </span>
          </div>
        ))}
        <div style={{ height: 1, background: "var(--border)" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 800 }}>{pt ? "E a cabeça, quanto puxou?" : "And your mind, how hard did it work?"}</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {pt ? "Concentração, decisões, aprender coisas novas" : "Focus, decisions, learning new things"}
          </span>
        </div>
        <div role="radiogroup" aria-label={pt ? "Carga da cabeça" : "Mental load"} style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
          {MIND_LOAD_LEVELS.map((lvl) => {
            const m = MIND_LOAD_META[lvl];
            const sel = mind === lvl;
            return (
              <button
                key={lvl}
                type="button"
                role="radio"
                aria-checked={sel}
                disabled={mindPending}
                onClick={() => pickMind(lvl)}
                style={{
                  minHeight: mind != null ? 44 : 64,
                  borderRadius: 12,
                  border: `1px solid ${sel ? MIND_COLOR : "var(--border)"}`,
                  boxShadow: sel ? `0 0 0 1px ${MIND_COLOR} inset` : "none",
                  background: sel ? "rgba(167,139,250,0.14)" : "var(--bg-primary)",
                  color: "var(--text-primary)",
                  font: "inherit",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: mind != null ? "row" : "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  padding: 4,
                }}
              >
                <span aria-hidden style={{ fontSize: mind != null ? 16 : 22 }}>{m.emoji}</span>
                {pt ? m.pt : m.en}
              </button>
            );
          })}
        </div>
        {mindError ? <span style={{ fontSize: 13, color: "var(--danger)" }}>{mindError}</span> : null}
        {mind == null ? null : !painDone ? (
          <>
            <div style={{ height: 1, background: "var(--border)" }} />
            <span style={{ fontSize: 15, fontWeight: 800 }}>
              {pains.length ? (pt ? "Mais alguma dor?" : "Any other pain?") : pt ? "Ficaste com alguma dor?" : "Any pain after training?"}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" style={answerBtn} onClick={() => setPainDone(true)}>
                {pains.length ? (pt ? "Não, é tudo" : "No, that's all") : pt ? "Não, tudo bem" : "No, all good"}
              </button>
              <button type="button" style={answerBtn} onClick={() => setPickerOpen(true)}>
                {pt ? "Sim" : "Yes"}
              </button>
            </div>
          </>
        ) : pains.length === 0 ? (
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{pt ? "Ótimo — bom descanso! 💪" : "Great — rest well! 💪"}</span>
        ) : null}
        <PainPickerModal
          open={pickerOpen}
          sex={sex}
          locale={locale}
          previous={pains}
          onClose={closePicker}
          onSaved={(p) => {
            setPains((prev) => [...prev, p]);
            setPickerOpen(false);
          }}
        />
      </div>
    );
  }

  return (
    <form action={action} style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16, borderRadius: 18, border: "1px solid var(--border)", background: "var(--bg-secondary)" }}>
      <FormLoadingModal message={pt ? "A guardar a tua nota…" : "Saving your rating…"} />
      <input type="hidden" name="attendanceId" value={attendanceId} />
      <input type="hidden" name="keepOpen" value="1" />
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 16, fontWeight: 800 }}>{pt ? RPE_QUESTION.pt : RPE_QUESTION.en}</span>
          <span style={{ display: "block", fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
            {subtitle}
            {focusLabel ? (
              <span style={{ marginLeft: 6, padding: "1px 8px", borderRadius: 999, background: "rgba(167,139,250,.15)", color: "#a78bfa", fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>
                {focusLabel}
              </span>
            ) : null}
          </span>
        </span>
        {xpReward > 0 ? (
          <span style={{ flexShrink: 0, padding: "3px 9px", borderRadius: 999, background: "var(--primary)", color: "#fff", fontSize: 12, fontWeight: 800 }}>+{xpReward} XP</span>
        ) : null}
      </div>
      <RpeSlider
        name="rpe"
        value={rpe}
        onChange={setRpe}
        pt={pt}
        ariaLabel={pt ? RPE_QUESTION.pt : RPE_QUESTION.en}
        emptyText={pt ? "Corpo e cabeça: esforço, concentração, decisões" : "Body and mind: effort, focus, decisions"}
        scale={rpeScale(pt)}
      />
      <SaveButton disabled={rpe == null} pt={pt} />
      <span style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.4 }}>
        {pt ? RPE_PERSONAL_HINT.pt : RPE_PERSONAL_HINT.en}{" "}
        <Link href="/dashboard/bem-estar/rpe?info=1#o-que-e-rpe" style={{ color: "var(--text-primary)", fontWeight: 700, textDecoration: "underline", whiteSpace: "nowrap" }}>
          {pt ? "O que é isto?" : "What is this?"}
        </Link>
      </span>
      {state?.error ? <span style={{ fontSize: 13, color: "var(--danger)" }}>{state.error}</span> : null}
    </form>
  );
}
