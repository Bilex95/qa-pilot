"use client";

import { useState, type FormEvent } from "react";

import { Button, Spinner } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { isApiError } from "@/lib/api/errors";

import { FEATURE_NAMES, type SwitchableFeature } from "../labels";
import { useSaveAiSettings, type AiSettings, type SettingsPatch } from "../settings-hooks";

const ABOUT: Record<SwitchableFeature, string> = {
  bug_writer: "Turns rough notes into a bug report you review.",
  explain_log: "Explains what a pasted log shows.",
  triage: "Suggests severity, priority and component.",
  duplicates: "Warns about similar open bugs. Runs on QA Pilot, no model.",
  test_cases: "Drafts test cases from a story.",
  release_summary: "Writes a plain English release risk summary.",
  ask: "The chat panel and its proposal cards.",
  report: "Report drafts arrive in a later release.",
};
const TONES = [["concise", "Concise"], ["neutral", "Neutral"], ["friendly", "Friendly"]] as const;
// the same fixed list as the server (rules.LANGUAGES): no free text reaches the system prompt
const LANGUAGES = ["English", "Spanish", "French", "German", "Portuguese", "Italian", "Dutch", "Polish", "Turkish", "Arabic", "Hindi", "Japanese", "Korean", "Chinese"];
const MAX = 100_000;
const whole = (v: string) => /^\d+$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= MAX;

function Switch({ id, label, about, on, disabled, onChange }: {
  id: string; label: string; about: string; on: boolean; disabled: boolean; onChange: (on: boolean) => void;
}) {
  return (
    <>
      <label className="switch">
        <input type="checkbox" id={id} checked={on} disabled={disabled} aria-describedby={`${id}-h`} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </label>
      <div className="ai-sw-text">
        <label htmlFor={id}>{label}</label>
        <p id={`${id}-h`}>{about}</p>
      </div>
    </>
  );
}

/** Switches and daily limits, tone and language (REQ-093, REQ-095). Saved in one PATCH; the server checks every value again. */
export function FeaturesPanel({ settings }: { settings: AiSettings }) {
  const toast = useToast();
  const save = useSaveAiSettings(() => toast("AI settings saved"));
  const [on, setOn] = useState(settings.ai_enabled);
  const [limit, setLimit] = useState(String(settings.ai_daily_limit));
  const [tone, setTone] = useState(settings.tone);
  const [language, setLanguage] = useState(settings.output_language);
  const [features, setFeatures] = useState(() => settings.features.map((f) => ({ ...f, limit: f.daily_limit === null ? "" : String(f.daily_limit) })));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const change = (feature: string, patch: Partial<(typeof features)[number]>) =>
    setFeatures((now) => now.map((f) => (f.feature === feature ? { ...f, ...patch } : f)));

  function submit(e: FormEvent) {
    e.preventDefault();
    const found: Record<string, string> = {};
    const range = `A whole number from 1 to ${MAX.toLocaleString("en-US")}.`;
    if (!whole(limit)) found.workspace = range;
    for (const f of features) if (f.limit.trim() && !whole(f.limit)) found[f.feature] = range;
    setErrors(found);
    if (Object.keys(found).length) return;
    const body: SettingsPatch = {
      ai_enabled: on, ai_daily_limit: Number(limit), tone, output_language: language,
      features: features.map((f) => ({ feature: f.feature, enabled: f.enabled, daily_limit: f.limit.trim() ? Number(f.limit) : null })),
    };
    save.mutate(body);
  }

  return (
    <section className="panel" data-panel="features">
      <div className="panel-head"><h2>Features and limits</h2></div>
      <form className="panel-body stack" onSubmit={submit} noValidate aria-busy={save.isPending}>
        {save.isError ? <Banner kind="error">{isApiError(save.error) ? save.error.message : "The server did not respond. Check your connection and try again."}</Banner> : null}
        <div>
          <div className="ai-sw">
            <Switch id="sw-all" label="Use AI features in this workspace" on={on} disabled={save.isPending} onChange={setOn}
              about="When off, AI buttons are hidden for everyone and nothing is sent to any model." />
          </div>
          {features.map((f) => (
            <div className="ai-sw" key={f.feature} data-feature={f.feature}>
              <Switch id={`sw-${f.feature}`} label={FEATURE_NAMES[f.feature]} about={ABOUT[f.feature]} on={f.enabled}
                disabled={save.isPending} onChange={(enabled) => change(f.feature, { enabled })} />
              <div className={`ai-sw-limit${errors[f.feature] ? " invalid" : ""}`}>
                <Input type="text" inputMode="numeric" value={f.limit} placeholder="No limit" autoComplete="off" disabled={save.isPending}
                  aria-label={`${FEATURE_NAMES[f.feature]} daily limit`} aria-invalid={errors[f.feature] ? true : undefined}
                  aria-describedby={errors[f.feature] ? `lim-${f.feature}-e` : undefined} onChange={(e) => change(f.feature, { limit: e.target.value })} />
                {errors[f.feature] ? <p className="err" id={`lim-${f.feature}-e`}>{errors[f.feature]}</p> : null}
              </div>
            </div>
          ))}
        </div>
        <div className="grid g2">
          <Field id="lim-ws" label="Daily limit for the workspace" error={errors.workspace}
            hint="Calls per day. Resets at 00:00 UTC. A feature may have its own lower limit above.">
            {(a) => <Input {...a} type="text" inputMode="numeric" value={limit} autoComplete="off" disabled={save.isPending} onChange={(e) => setLimit(e.target.value)} />}
          </Field>
          <div className="grid g2">
            <Field id="ai-tone" label="Tone of answers">
              {(a) => (
                <Select {...a} value={tone} disabled={save.isPending} onChange={(e) => setTone(e.target.value as typeof tone)}>
                  {TONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Select>
              )}
            </Field>
            <Field id="ai-lang" label="Language of answers">
              {(a) => (
                <Select {...a} value={language} disabled={save.isPending} onChange={(e) => setLanguage(e.target.value)}>
                  {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                </Select>
              )}
            </Field>
          </div>
        </div>
        <div><Button type="submit" variant="primary" disabled={save.isPending}>{save.isPending ? <><Spinner />Saving</> : "Save AI settings"}</Button></div>
      </form>
    </section>
  );
}
