"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { IconAlert, IconCheck } from "@/components/icons";
import { Button, Spinner } from "@/components/ui/button";
import { Banner, ErrorState, LoadingPanel } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/field";
import { api, unwrap, type Schemas } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { formatDateWith, type DateFormat } from "@/lib/format/org-date";
import { useSession } from "@/lib/session/session-provider";
import { initials } from "@/lib/utils";
import { useOrg } from "@/modules/shell/org-context";
import { useOrgLogo } from "@/modules/shell/org-logo";

import { orgNameSchema } from "./schemas";

type OrgDetail = Schemas["OrgWithRoleOut"];
type Accent = OrgDetail["accent_theme"];

const ACCENTS: [Accent, string, string][] = [["indigo", "Indigo", "The default"], ["teal", "Teal", "Calm and cool"], ["coral", "Coral", "Warm and bold"]];
const DATE_FORMATS: DateFormat[] = ["dmy", "mdy", "iso"];
const SAMPLE_DAY = "2026-11-16";
const LANGUAGES: [OrgDetail["language"], string][] = [["en", "English"], ["de", "Deutsch (planned, saved for later)"], ["es", "Espanol (planned, saved for later)"]];
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_LOGO_BYTES = 512 * 1024;

const kb = (bytes: number) => Math.max(1, Math.round(bytes / 1024));

function timeZones(current: string): string[] {
  let all: string[] = [];
  try {
    all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    all = [];
  }
  return Array.from(new Set(["UTC", ...all, current]));
}

/** What is wrong with a chosen logo file, or null. The server checks the first bytes again; this only saves a round trip. */
export function logoProblem(file: { name: string; type: string; size: number }): string | null {
  if (!LOGO_TYPES.includes(file.type)) return `${file.name} was not accepted. SVG files and other types are refused. Use PNG, JPEG or WebP up to 512 KB.`;
  if (file.size > MAX_LOGO_BYTES) return `${file.name} was not accepted. It is ${kb(file.size)} KB and the limit is 512 KB.`;
  if (file.size === 0) return `${file.name} was not accepted. The file is empty.`;
  return null;
}

/** SCR-27 General (API-022, API-164 to API-166; REQ-104). Only an Org Admin reaches it; the API checks again. */
export function GeneralSettings() {
  const org = useOrg();
  const detail = useQuery({
    queryKey: ["org", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}", { params: { path: { org_id: org.id } } })),
  });
  if (detail.isLoading) return <LoadingPanel rows={8} />;
  if (detail.isError || !detail.data) {
    return <ErrorState what="the general settings" onRetry={() => void detail.refetch()} requestId={isApiError(detail.error) ? detail.error.requestId : undefined} />;
  }
  const d = detail.data;
  return <GeneralForm org={d} />;
}

function GeneralForm({ org }: { org: OrgDetail }) {
  const qc = useQueryClient();
  const { reloadMe } = useSession();
  const [name, setName] = useState(org.name);
  const [accent, setAccent] = useState<Accent>(org.accent_theme);
  const [zone, setZone] = useState(org.time_zone);
  const [dateFormat, setDateFormat] = useState<DateFormat>(org.date_format);
  const [language, setLanguage] = useState<OrgDetail["language"]>(org.language);
  const [picked, setPicked] = useState<File | null>(null);
  const [removed, setRemoved] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const current = useOrgLogo(org.id, org.logo_url);

  const pickedUrl = useMemo(() => (picked ? URL.createObjectURL(picked) : null), [picked]);
  useEffect(() => () => { if (pickedUrl) URL.revokeObjectURL(pickedUrl); }, [pickedUrl]);

  const zones = timeZones(org.time_zone);
  const dirty = name.trim() !== org.name || accent !== org.accent_theme || zone !== org.time_zone || dateFormat !== org.date_format
    || language !== org.language || !!picked || removed;

  const save = useMutation({
    mutationFn: async () => {
      const body: Schemas["GeneralUpdateIn"] = {};
      if (name.trim() !== org.name) body.name = name.trim();
      if (accent !== org.accent_theme) body.accent_theme = accent;
      if (zone !== org.time_zone) body.time_zone = zone;
      if (dateFormat !== org.date_format) body.date_format = dateFormat;
      if (language !== org.language) body.language = language;
      const path = { params: { path: { org_id: org.id } } };
      if (Object.keys(body).length) await unwrap(api.PATCH("/api/v1/orgs/{org_id}/settings/general", { ...path, body }));
      if (picked) {
        const file = picked;
        await unwrap(api.POST("/api/v1/orgs/{org_id}/settings/general/logo", {
          ...path,
          body: { file: file as unknown as string },
          bodySerializer: () => { const form = new FormData(); form.append("file", file); return form; },
        }));
      } else if (removed) {
        await unwrap(api.DELETE("/api/v1/orgs/{org_id}/settings/general/logo", path));
      }
    },
    onSuccess: async () => {
      setFormError(null);
      setPicked(null);
      setRemoved(false);
      setSaved(true);
      await reloadMe(); // the name, the logo, the accent and the date format come from /auth/me: the shell follows
      await qc.invalidateQueries({ queryKey: ["org", org.id] });
    },
    onError: (err) => {
      setSaved(false);
      if (isApiError(err, "file_too_large") || isApiError(err, "unsupported_type")) {
        setLogoError(`${picked?.name ?? "The file"} was not accepted. ${err.message}`);
        return;
      }
      if (isApiError(err) && err.fieldErrors().name) setNameError(err.fieldErrors().name);
      else setFormError(isApiError(err) ? err.message : "The server did not respond. Check your connection and try again.");
    },
  });

  function choose(files: FileList | null) {
    const file = files?.[0];
    if (fileInput.current) fileInput.current.value = ""; // the same file chosen again must still fire a change
    if (!file) return;
    const problem = logoProblem(file);
    setSaved(false);
    if (problem) { setLogoError(problem); return; }
    setLogoError(null);
    setRemoved(false);
    setPicked(file);
  }

  function discard() {
    setName(org.name); setAccent(org.accent_theme); setZone(org.time_zone); setDateFormat(org.date_format); setLanguage(org.language);
    setPicked(null); setRemoved(false); setLogoError(null); setNameError(undefined); setFormError(null);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaved(false);
    const parsed = orgNameSchema.safeParse(name);
    if (!parsed.success) { setNameError(`The name needs 2 to 80 characters. You entered ${name.trim().length}.`); return; }
    setNameError(undefined);
    if (dirty) save.mutate();
  }

  const shownLogo = removed ? null : (pickedUrl ?? current);
  const hasLogo = !!shownLogo;
  const barState = save.isPending ? "saving" : saved ? "saved" : nameError || formError ? "error" : dirty ? "dirty" : "";

  return (
    <form className="set-cards" onSubmit={onSubmit} noValidate aria-busy={save.isPending} data-state={barState || "default"}>
      <section className={`panel${saved ? " just-saved" : ""}`}>
        <div className="panel-head"><h2>Workspace</h2></div>
        <div className="panel-body stack">
          {formError ? <Banner kind="error">{formError}</Banner> : null}
          <Field id="g-name" label="Workspace name" error={nameError} hint="2 to 80 characters. Shown in the top bar and on reports.">
            {(a) => <Input {...a} value={name} maxLength={80} autoComplete="off" disabled={save.isPending}
              onChange={(e) => { setName(e.target.value); setSaved(false); }} />}
          </Field>
          <Field id="g-slug" label="Workspace address" hint="The address cannot be changed after setup.">
            {(a) => <Input {...a} className="mono" value={org.slug} disabled readOnly />}
          </Field>
          <div className="field">
            <span className="label" id="g-logo-l">Logo</span>
            <div className="set-logo" role="group" aria-labelledby="g-logo-l">
              <div className={`set-logo-prev${hasLogo && !logoError ? " has" : ""}`} aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element -- an object URL made in memory */}
                {hasLogo ? <img src={shownLogo ?? undefined} alt="" /> : initials(name || org.name)}
              </div>
              <div className="set-logo-meta">
                {logoError ? (
                  <div className="err" role="alert"><IconAlert width={14} height={14} /><span>{logoError}</span></div>
                ) : (
                  <div className="small" id="g-logo-status">
                    {picked ? <><b>{picked.name}</b>, {kb(picked.size)} KB <span className="muted">(new, not saved yet)</span></>
                      : removed ? <span className="muted">The logo will be removed when you save.</span>
                        : hasLogo ? <b>Current logo</b> : <span className="muted">No logo yet. The workspace initials show instead.</span>}
                  </div>
                )}
                <div className="row">
                  <Button type="button" onClick={() => fileInput.current?.click()} disabled={save.isPending}>
                    {logoError ? "Choose another file" : "Choose a file"}
                  </Button>
                  {hasLogo || picked ? (
                    <Button type="button" variant="ghost" disabled={save.isPending}
                      onClick={() => { setPicked(null); setRemoved(!!org.logo_url); setLogoError(null); setSaved(false); }}>
                      Remove logo
                    </Button>
                  ) : null}
                </div>
                <input ref={fileInput} id="g-logo-file" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1}
                  aria-label="Logo file" onChange={(e) => choose(e.target.files)} />
                <div className="hint">PNG, JPEG or WebP, at most 512 KB. The file type is checked by its content, not its name. Shown in the shell and in reports.</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>Brand accent</h2></div>
        <div className="panel-body stack">
          <fieldset className="set-tiles">
            <legend>Default accent for this workspace</legend>
            {ACCENTS.map(([key, label, note]) => (
              <label key={key} className="set-tile">
                <input type="radio" name="g-accent" value={key} checked={accent === key} disabled={save.isPending}
                  onChange={() => { setAccent(key); setSaved(false); }} />
                <span><b>{label}</b><span className="small">{note}</span></span>
              </label>
            ))}
          </fieldset>
          <p className="hint">The brand colour applies to everyone in the workspace who has not chosen their own. Each person chooses light, dark or system and the density under Profile, notifications and appearance.</p>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>Region</h2></div>
        <div className="panel-body stack">
          <div className="grid g3">
            <Field id="g-tz" label="Time zone">
              {(a) => <Select {...a} value={zone} disabled={save.isPending} onChange={(e) => { setZone(e.target.value); setSaved(false); }}>
                {zones.map((z) => <option key={z} value={z}>{z}</option>)}
              </Select>}
            </Field>
            <Field id="g-df" label="Date format">
              {(a) => <Select {...a} value={dateFormat} disabled={save.isPending} onChange={(e) => { setDateFormat(e.target.value as DateFormat); setSaved(false); }}>
                {DATE_FORMATS.map((f) => <option key={f} value={f}>{formatDateWith(SAMPLE_DAY, f, "UTC")}</option>)}
              </Select>}
            </Field>
            <Field id="g-lang" label="Default language">
              {(a) => <Select {...a} value={language} disabled={save.isPending}
                onChange={(e) => { setLanguage(e.target.value as OrgDetail["language"]); setSaved(false); }}>
                {LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>}
            </Field>
          </div>
          <p className="hint">The time zone sets how times read in lists and reports. Only English is available now. Your choice is stored for later.</p>
        </div>
      </section>

      <div className="set-save" data-state={barState} hidden={!barState} role="status" aria-live="polite">
        <div className="set-save-msg">
          {barState === "saving" ? <Spinner /> : barState === "saved" ? <IconCheck width={18} height={18} /> : <IconAlert width={18} height={18} />}
          <span>
            {barState === "saving" ? "Saving"
              : barState === "saved" ? "Saved. Your changes are live."
                : barState === "error" ? "Could not save. Fix the highlighted fields and try again."
                  : "You have unsaved changes"}
          </span>
        </div>
        {barState !== "saved" ? (
          <div className="row">
            <Button type="button" onClick={discard} disabled={save.isPending}>Discard changes</Button>
            <Button type="submit" variant="primary" disabled={save.isPending}>{save.isPending ? "Saving" : "Save changes"}</Button>
          </div>
        ) : null}
      </div>
    </form>
  );
}
