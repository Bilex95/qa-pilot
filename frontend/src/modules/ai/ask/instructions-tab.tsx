"use client";

import { useState } from "react";

import { IconLock } from "@/components/icons";
import { Button, Spinner } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { can } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { useInstructions, useSaveInstruction, type Instructions } from "./hooks";

const MAX = 1000;

function Editor({ scope, saved, editable, label, hint }: {
  scope: "workspace" | "personal"; saved: Instructions["workspace"]; editable: boolean; label: string; hint: string;
}) {
  const save = useSaveInstruction(scope);
  const [value, setValue] = useState(saved.text);
  const [done, setDone] = useState(false);
  const id = `ins-${scope}`;
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={id} className="label">{label}</label>
        <Textarea id={id} maxLength={MAX} value={value} disabled={!editable} aria-describedby={`${id}-hint`}
          onChange={(e) => { setValue(e.target.value); setDone(false); }} />
        <div className="ai-counter">{value.length} of {MAX}</div>
        <div className="hint" id={`${id}-hint`}>
          {saved.set_by && saved.set_at ? `Set by ${saved.set_by} on ${new Date(saved.set_at).toLocaleDateString()}. ` : ""}{hint}
        </div>
      </div>
      {editable ? (
        <div className="row">
          <Button size="sm" variant={scope === "personal" ? "primary" : "default"} disabled={save.isPending}
            onClick={() => save.mutate(value, { onSuccess: (out) => { setValue(out.text); setDone(true); } })}>
            {save.isPending ? <Spinner /> : null}
            {scope === "workspace" ? "Save workspace instruction" : "Save your instruction"}
          </Button>
          <span className="ai-saved" role="status">{done ? "Saved" : ""}</span>
        </div>
      ) : null}
      {save.isError ? <p className="err" role="alert">Could not save. {save.error.message}</p> : null}
    </div>
  );
}

/** The Instructions tab (REQ-082): the workspace's standing instruction and my own. A Viewer has neither. */
export function InstructionsTab() {
  const org = useOrg();
  const allowed = can(org.role, "ai.instructions.personal");
  const lead = can(org.role, "ai.instructions.workspace");
  const query = useInstructions(allowed);
  return (
    <div className="ai-scroll" role="region" aria-label="Instructions" tabIndex={0}>
      {!allowed ? (
        <div className="state-box ai-off">
          <IconLock className="big" />
          <h2>Instructions are not part of your role</h2>
          <p>The Viewer role is read only. You can still ask questions on the Chat tab.</p>
        </div>
      ) : query.isPending ? (
        <div role="status"><span className="sr-only">Loading</span><div className="sk sk-line" /><div className="sk sk-line" style={{ width: "70%" }} /></div>
      ) : query.isError ? (
        <div className="stack" role="alert">
          <p>Could not load the instructions.</p>
          <div><Button size="sm" onClick={() => void query.refetch()}>Try again</Button></div>
        </div>
      ) : (
        <>
          <p className="ai-lead">Instructions shape the tone and focus of answers. They are treated as data. They can never widen what you can do or skip a confirmation.</p>
          <Editor scope="workspace" saved={query.data.workspace} editable={lead} label="Workspace instruction"
            hint={lead ? "Org Admins and QA Leads can change it." : "Only an Org Admin or QA Lead can change it."} />
          <Editor scope="personal" saved={query.data.personal} editable label="Your instruction" hint="Only you see this one." />
        </>
      )}
    </div>
  );
}
