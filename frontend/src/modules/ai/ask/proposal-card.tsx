"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { IconAlert, IconCheck, IconSpark, IconX } from "@/components/icons";
import { Button, Spinner } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { api, unwrap } from "@/lib/api/client";
import { ApiError, isApiError } from "@/lib/api/errors";
import { SEVERITY_NAME, SEVERITY_OPTIONS, STATUS_NAME, STATUS_OPTIONS } from "@/modules/bugs/schemas";
import { useOrg } from "@/modules/shell/org-context";

import { AiExplanation } from "../components/ai-explanation";
import { useAsk, type CardResult } from "./ask-context";
import { useCardBug, useCardProject, type Proposal } from "./hooks";

const KIND: Record<Proposal["action_type"], string> = {
  create_bug: "Create a bug", change_bug_status: "Change a bug status", add_comment: "Add a comment", generate_test_cases: "Generate test cases",
};

/** [label, before (null: new), after]. Exactly the fields the normal endpoint will receive (REQ-079). */
type Row = [string, string | null, string];
type Payload = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v : "");
const cases = (p: Payload) => (Array.isArray(p.cases) ? (p.cases as { title?: string }[]) : []);

function rowsOf(proposal: Proposal, bug: { key: string; status: string } | undefined, project: string | undefined): Row[] {
  const p = proposal.payload as Payload;
  if (proposal.action_type === "create_bug") {
    const steps = Array.isArray(p.steps_to_reproduce) ? (p.steps_to_reproduce as string[]).join("\n") : "";
    const fields: Row[] = [
      ["Project", null, project ?? "A project"], ["Title", null, text(p.title)], ["Severity", null, SEVERITY_NAME[text(p.severity)] ?? ""],
      ["Priority", null, text(p.priority).toUpperCase()], ["Description", null, text(p.description)], ["Steps", null, steps],
      ["Expected", null, text(p.expected_result)], ["Actual", null, text(p.actual_result)],
    ];
    return fields.filter(([, , now]) => now !== "");
  }
  if (proposal.action_type === "change_bug_status") {
    const rows: Row[] = [
      ["Bug", null, bug?.key ?? "A bug"],
      ["Status", bug && proposal.status === "pending" ? (STATUS_NAME[bug.status] ?? bug.status) : null, STATUS_NAME[text(p.to_status)] ?? text(p.to_status)],
    ];
    return text(p.comment) ? [...rows, ["Comment", null, text(p.comment)]] : rows;
  }
  if (proposal.action_type === "add_comment") return [["Bug", null, bug?.key ?? "A bug"], ["Comment", null, text(p.body)]];
  return cases(p).map((c, i): Row => [`Case ${i + 1}`, null, c.title ?? ""]);
}

function Diff({ rows }: { rows: Row[] }) {
  return (
    <dl className="ai-diff">
      {rows.map(([label, was, now]) => (
        <div key={label} className="ai-diff-row">
          <dt>{label}</dt>
          <dd>
            {was === null ? null : <span className="ai-was"><span className="ai-tagw">Before</span><span>{was}</span></span>}
            <span className="ai-now"><span className="ai-tagw">{was === null ? "New" : "After"}</span><span>{now}</span></span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The time left of a pending card, ticking once a second. */
function useTimeLeft(expiresAt: string, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  return Math.max(0, new Date(expiresAt).getTime() - now);
}

const LIFETIME_MS = 15 * 60_000;

/** The proposal card (SCR-24): nothing changes until the person presses Confirm. */
export function ProposalCard({ proposal, onChange }: { proposal: Proposal; onChange?: (next: Proposal) => void }) {
  const org = useOrg();
  const client = useQueryClient();
  const { setCard: keep, results } = useAsk();
  // The chat keeps its own copy of the card; a card shown elsewhere (the AI home) is told through `onChange`.
  const setCard = (next: Proposal, result?: CardResult) => {
    keep(next, result);
    onChange?.(next);
  };
  const p = proposal.payload as Payload;
  const bug = useCardBug(text(p.bug_id) || null);
  const project = useCardProject(text(p.project_id) || null);
  const [busy, setBusy] = useState<"confirm" | "decline" | "save" | null>(null);
  const [edit, setEdit] = useState<Payload | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const left = useTimeLeft(proposal.expires_at, proposal.status === "pending");
  const status = proposal.status === "pending" && left === 0 ? "expired" : proposal.status;
  const params = { path: { org_id: org.id, proposal_id: proposal.id } };
  const base = `/o/${encodeURIComponent(org.slug)}`;
  const rows = rowsOf(proposal, bug.data, project.data?.name);

  /** The server's own view of the card after a refusal: it may be failed, expired, or still pending. */
  async function reread(err: unknown) {
    setRefusal(err instanceof ApiError ? err.message : "Something went wrong. Nothing was changed.");
    if (isApiError(err, "proposal_expired")) {
      setCard({ ...proposal, status: "expired" });
      return;
    }
    try {
      setCard(await unwrap(api.GET("/api/v1/orgs/{org_id}/ai/proposals/{proposal_id}", { params })));
    } catch {
      /* the message above stays; the card stays as it was */
    }
  }

  async function confirm() {
    setBusy("confirm");
    setRefusal(null);
    try {
      const done = await unwrap(api.POST("/api/v1/orgs/{org_id}/ai/proposals/{proposal_id}/confirm", { params }));
      setCard(done.proposal, done.result);
      void client.invalidateQueries();
    } catch (err) {
      await reread(err);
    } finally {
      setBusy(null);
    }
  }

  async function decline() {
    setBusy("decline");
    setRefusal(null);
    try {
      await unwrap(api.POST("/api/v1/orgs/{org_id}/ai/proposals/{proposal_id}/decline", { params }));
      setCard({ ...proposal, status: "declined" });
    } catch (err) {
      await reread(err);
    } finally {
      setBusy(null);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit || busy) return;
    setBusy("save");
    setEditError(null);
    try {
      setCard(await unwrap(api.PATCH("/api/v1/orgs/{org_id}/ai/proposals/{proposal_id}", { params, body: { payload: edit } })));
      setEdit(null);
    } catch (err) {
      if (isApiError(err, "validation_error")) setEditError(Object.values(err.fieldErrors())[0] ?? err.message);
      else {
        setEdit(null);
        await reread(err);
      }
    } finally {
      setBusy(null);
    }
  }

  const head = (
    <>
      <div className="ai-kind"><IconSpark />{KIND[proposal.action_type]}</div>
      <h3>{proposal.title}</h3>
    </>
  );
  const set = (key: string, value: unknown) => setEdit((now) => ({ ...now, [key]: value }));
  const id = (name: string) => `${name}-${proposal.id}`;

  if (status !== "pending") {
    const result: CardResult | undefined = results[proposal.id];
    return (
      <div className="ai-prop ai-closed" data-proposal={status}>
        {head}
        <Diff rows={rows} />
        {status === "confirmed" ? (
          <>
            <div className="ai-outcome" role="status">
              <IconCheck />Confirmed by you. <span className="ai-mark"><IconSpark />AI assisted</span>
            </div>
            <ResultLink proposal={proposal} result={result} base={base} />
          </>
        ) : status === "declined" ? (
          <div className="ai-outcome" role="status"><IconX />Dismissed. Nothing was changed.</div>
        ) : status === "expired" ? (
          <>
            <div className="ai-outcome" role="status"><IconAlert />Expired after 15 minutes. Nothing was changed.</div>
            <p className="ai-reason">Ask again to get a new card.</p>
          </>
        ) : (
          <>
            <div className="ai-outcome" role="alert"><IconAlert />Could not apply. {refusal ?? "Nothing was changed."}</div>
            <p className="ai-reason">Reason: {(proposal.failure_code ?? "error").replaceAll("_", " ")}. Nothing was changed.</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="ai-prop" data-proposal={edit ? "editing" : busy === "confirm" ? "confirming" : "pending"}>
      {head}
      {edit ? (
        <form className="stack" onSubmit={save} noValidate>
          {proposal.action_type === "create_bug" ? (
            <>
              <Field id={id("title")} label="Title">{(aria) => <Input {...aria} value={text(edit.title)} maxLength={200} onChange={(e) => set("title", e.target.value)} />}</Field>
              <Field id={id("desc")} label="Description">{(aria) => <Textarea {...aria} value={text(edit.description)} onChange={(e) => set("description", e.target.value)} />}</Field>
              <Field id={id("sev")} label="Severity">
                {(aria) => (
                  <Select {...aria} value={text(edit.severity)} onChange={(e) => set("severity", e.target.value || null)}>
                    <option value="">Not set</option>
                    {SEVERITY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                )}
              </Field>
            </>
          ) : proposal.action_type === "change_bug_status" ? (
            <>
              <Field id={id("to")} label="New status">
                {(aria) => (
                  <Select {...aria} value={text(edit.to_status)} onChange={(e) => set("to_status", e.target.value)}>
                    {STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                )}
              </Field>
              <Field id={id("why")} label="Comment">{(aria) => <Textarea {...aria} value={text(edit.comment)} onChange={(e) => set("comment", e.target.value || null)} />}</Field>
            </>
          ) : proposal.action_type === "add_comment" ? (
            <Field id={id("body")} label="Comment">{(aria) => <Textarea {...aria} value={text(edit.body)} maxLength={5000} onChange={(e) => set("body", e.target.value)} />}</Field>
          ) : (
            cases(edit).map((c, i) => (
              <Field key={i} id={id(`case${i}`)} label={`Case ${i + 1} title`}>
                {(aria) => (
                  <Input {...aria} value={c.title ?? ""} onChange={(e) => set("cases", cases(edit).map((x, n) => (n === i ? { ...x, title: e.target.value } : x)))} />
                )}
              </Field>
            ))
          )}
          {editError ? <p className="err" role="alert">{editError}</p> : null}
          <div className="suggest-actions ai-actions">
            <Button type="submit" variant="primary" size="sm" disabled={busy !== null}>{busy === "save" ? <Spinner /> : null}Save changes</Button>
            <Button size="sm" onClick={() => { setEdit(null); setEditError(null); }}>Cancel</Button>
          </div>
        </form>
      ) : (
        <>
          <Diff rows={rows} />
          <AiExplanation why={proposal.why} inputs_used={proposal.inputs_used} confidence={proposal.confidence} />
          <div className="ai-expiry">
            <span>Expires in {Math.floor(left / 60_000)}:{String(Math.floor((left % 60_000) / 1000)).padStart(2, "0")}. Proposals last 15 minutes.</span>
            <div className="ai-track" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * left) / LIFETIME_MS)}%` }} /></div>
          </div>
          <p className="ai-nothing">Nothing changes until you confirm.</p>
          {refusal ? <p className="err" role="alert">{refusal}</p> : null}
          <div className="suggest-actions ai-actions">
            <Button variant="primary" size="sm" disabled={busy !== null} onClick={() => void confirm()}>
              {busy === "confirm" ? <Spinner /> : <IconCheck />}Confirm
            </Button>
            <Button size="sm" disabled={busy !== null} onClick={() => { setRefusal(null); setEdit({ ...p }); }}>Edit</Button>
            <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void decline()}>{busy === "decline" ? <Spinner /> : null}Discard</Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Where the confirmed change can be seen. */
function ResultLink({ proposal, result, base }: { proposal: Proposal; result: CardResult | undefined; base: string }) {
  const bugId = proposal.result_entity_type === "bug" ? proposal.result_entity_id : (text((proposal.payload as Payload).bug_id) || null);
  const bug = useCardBug(bugId);
  if (proposal.action_type === "generate_test_cases") {
    return <Link className="btn sm" href={`${base}/tests`}>Open test suites{result ? ` (${result.count} added)` : ""}</Link>;
  }
  return bug.data ? <Link className="btn sm" href={`${base}/bugs/${encodeURIComponent(bug.data.key)}`}>Open {bug.data.key}</Link> : null;
}
