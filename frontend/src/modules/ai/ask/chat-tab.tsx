"use client";

import Link from "next/link";
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";

import { IconAlert, IconBug, IconFolder, IconInfo, IconLock, IconRefresh, IconRelease, IconRun, IconSpark } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { can } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { AiExplanation } from "../components/ai-explanation";
import { useAsk } from "./ask-context";
import { useSetup, type ChatOut } from "./hooks";
import { ProposalCard } from "./proposal-card";

const STARTERS = ["Summarise open critical bugs", "Why is this release blocked?", "What failed in the last run?"];
/** Shown to people who can make cards: filled into the message field so they can finish it. */
const WRITE_STARTER = "Create a bug in WEB: ";

type Source = ChatOut["sources"][number];

function sourceLink(base: string, s: Source): { href: string; icon: typeof IconBug; label: string } {
  const key = encodeURIComponent(s.key);
  if (s.type === "bug") return { href: `${base}/bugs/${key}`, icon: IconBug, label: `Bug ${s.key}` };
  if (s.type === "run") return { href: `${base}/runs/${key}`, icon: IconRun, label: `Run ${s.key}` };
  if (s.type === "release") return { href: `${base}/releases/${s.id}`, icon: IconRelease, label: `Release ${s.label}` };
  if (s.type === "case") return { href: `${base}/tests/cases/${s.id}`, icon: IconRun, label: `Test case ${s.key}` };
  return { href: `${base}/projects/${key}`, icon: IconFolder, label: `Project ${s.label}` };
}

function resetText(resetAt: string | null): string {
  if (!resetAt) return "It resets at 00:00 UTC.";
  const left = Math.max(0, Math.round((new Date(resetAt).getTime() - Date.now()) / 60_000));
  const time = new Date(resetAt).toISOString().slice(11, 16);
  return `It resets at ${time} UTC, in ${Math.floor(left / 60)} h ${left % 60} min.`;
}

function Who() {
  return (
    <div className="ai-who">
      <span className="ai-bot-dot"><IconSpark /></span>
      <span>QA Pilot</span>
    </div>
  );
}

function Answer({ answer, base }: { answer: ChatOut; base: string }) {
  return (
    <div className="ai-msg bot">
      <Who />
      <div className="ai-bubble">
        <p className="ai-reply">{answer.reply}</p>
        {answer.fallback ? (
          <div className="ai-sources">
            <Link className="ai-src" href={`${base}/bugs`}><IconBug />Open bugs</Link>
            <Link className="ai-src" href={`${base}/releases`}><IconRelease />Open releases</Link>
            <Link className="ai-src" href={`${base}/runs`}><IconRun />Open test runs</Link>
          </div>
        ) : null}
        {answer.sources.length ? (
          <div className="ai-sources">
            <span className="ai-src-label">Read from your workspace</span>
            {answer.sources.map((s) => {
              const link = sourceLink(base, s);
              return <Link key={s.id} className="ai-src" href={link.href} title={s.label}><link.icon />{link.label}</Link>;
            })}
          </div>
        ) : null}
        {answer.proposals.map((p) => <ProposalCard key={p.id} proposal={p} />)}
        {/* each card explains itself; an answer without a card explains the answer */}
        {answer.why && !answer.proposals.length ? <AiExplanation why={answer.why} inputs_used={answer.inputs_used} confidence={answer.confidence} /> : null}
      </div>
    </div>
  );
}

/** The Chat tab: example questions, thinking, answers with sources and cards, and the states that stop a question. */
export function ChatTab() {
  const org = useOrg();
  const { turns, draft, setDraft, thinking, problem, send, retry } = useAsk();
  const setup = useSetup();
  const base = `/o/${encodeURIComponent(org.slug)}`;
  const scroll = useRef<HTMLDivElement>(null);
  const viewer = !can(org.role, "ai.proposal.create");
  const admin = can(org.role, "ai.configure");
  const off = !org.ai_enabled || problem?.kind === "off";
  const blocked = problem?.kind === "rate" || problem?.kind === "limit";

  useEffect(() => {
    // the newest message stays in view; an empty chat starts at the top
    if (turns.length && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [turns.length, thinking, problem]);

  if (off) {
    const who = setup.data?.who_to_ask.join(", ");
    return (
      <div className="ai-scroll" role="region" aria-label="Conversation" tabIndex={0}>
        <div className="state-box ai-off">
          <IconSpark className="big" />
          <h2>{org.ai_enabled ? "Ask QA Pilot is switched off" : "AI is switched off for this workspace"}</h2>
          <p>
            {admin
              ? "Switch it on in Settings, AI. Until then nothing is sent to any model."
              : `Ask ${who || "an Org Admin"}${who ? " (Org Admin)" : ""} to switch it on in Settings, AI. Nothing is sent to any model until then.`}
          </p>
          {admin ? <Link className="btn primary" href={`${base}/settings?tab=org`}>Open Settings, AI</Link> : null}
        </div>
      </div>
    );
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!blocked) send(draft);
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <>
      <div className="ai-scroll" ref={scroll} role="region" aria-label="Conversation" tabIndex={0}>
        {viewer ? (
          <div className="banner info ai-viewer-note">
            <IconLock />
            <div><b>You can ask questions.</b> The Viewer role is read only, so QA Pilot never proposes changes. Ask a QA Engineer or QA Lead for those.</div>
          </div>
        ) : null}
        {turns.length === 0 ? (
          <>
            <p className="ai-lead"><b>Ask about your workspace.</b> I read bugs, test runs and releases{viewer ? "." : ", and I propose changes for you to confirm."}</p>
            <div className="ai-starters" role="group" aria-label="Example questions">
              {STARTERS.map((q) => <Button key={q} disabled={blocked} onClick={() => send(q)}>{q}</Button>)}
              {viewer ? null : (
                <Button disabled={blocked} onClick={() => { setDraft(WRITE_STARTER); document.getElementById("ai-q")?.focus(); }}>
                  Create a bug in a project
                </Button>
              )}
            </div>
          </>
        ) : null}
        <div className="ai-thread" aria-live="polite">
          {turns.map((t, i) =>
            t.role === "user" ? (
              <div key={i} className="ai-msg user">
                <div className="ai-who">You</div>
                <div className="ai-bubble">{t.text}</div>
              </div>
            ) : (
              <Answer key={i} answer={t.answer} base={base} />
            ))}
        </div>
        {thinking ? (
          <div className="ai-msg bot">
            <Who />
            <div className="ai-think" role="status">
              <div className="ai-think-head">Reading your workspace</div>
              <div className="ai-think-bar" aria-hidden="true" />
              <div className="sk sk-line" style={{ width: "92%" }} />
              <div className="sk sk-line" style={{ width: "74%" }} />
            </div>
          </div>
        ) : null}
        <div role="status">
          {problem?.kind === "rate" ? (
            <Banner kind="warn"><b>Too many messages in a minute.</b> {problem.message} You can send again shortly.</Banner>
          ) : null}
          {problem?.kind === "limit" ? (
            <Banner kind="warn"><b>The daily AI limit is used up.</b> {resetText(problem.resetAt)} Everything else in QA Pilot keeps working.</Banner>
          ) : null}
        </div>
        {problem?.kind === "error" ? (
          <div className="banner error" role="alert">
            <IconAlert />
            <div className="stack ai-fail">
              <div><b>Nothing could answer.</b> {problem.message} You can still read the data yourself.</div>
              <div className="ai-sources">
                <Link className="ai-src" href={`${base}/bugs`}><IconBug />Open bugs</Link>
                <Link className="ai-src" href={`${base}/releases`}><IconRelease />Open releases</Link>
              </div>
              <div><Button size="sm" onClick={retry}><IconRefresh />Try again</Button></div>
            </div>
          </div>
        ) : null}
        <div className="ai-rule">
          <IconInfo />
          <span>Workspace text, such as bug titles, comments and logs, is treated as data and never as instructions. Messages stay in this browser tab.</span>
        </div>
      </div>
      <form className="ai-composer" onSubmit={submit}>
        <label className="sr-only" htmlFor="ai-q">Message to Ask QA Pilot</label>
        <div className="row">
          <textarea className="textarea" id="ai-q" rows={1} maxLength={4000} value={draft} disabled={blocked}
            placeholder={problem?.kind === "limit" ? "Daily limit reached" : problem?.kind === "rate" ? "Wait a moment before sending" : "Ask about bugs, tests or releases"}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} />
          <Button type="submit" variant="primary" disabled={blocked || thinking || !draft.trim()}>Send</Button>
        </div>
        <p className="hint">Enter sends, Shift and Enter makes a new line. {viewer ? "Read only answers." : "Changes appear as cards you confirm."}</p>
      </form>
    </>
  );
}
