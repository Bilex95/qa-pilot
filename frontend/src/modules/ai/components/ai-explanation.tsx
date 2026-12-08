import type { ReactNode } from "react";

/** The three fields every AI suggestion carries (REQ-085): a short why, what it looked at, and how sure it is. */
export type Explanation = { why: string; inputs_used: string[]; confidence: "low" | "medium" | "high" };

const LEVEL: Record<Explanation["confidence"], [number, string]> = { high: [3, "High"], medium: [2, "Medium"], low: [1, "Low"] };

/** What the server calls an input, in words a person reads. A record key (WEB-12) or an unknown name is shown as it is. */
const INPUT_NAME: Record<string, string> = {
  bug_notes: "Your notes", log: "The log you pasted", project_components: "Components of the project", project_environments: "Environments of the project",
  bug_title: "Bug title", bug_description: "Bug description", bug_steps: "Steps to reproduce", bug_actual_result: "Actual result", bug_environment: "Environment",
  component_descriptions: "Component descriptions", story: "Your story", case_count: "Number of cases", release_name: "Release name",
  release_numbers: "Release numbers", readiness_reasons: "Why the release is not ready", open_critical_and_high_bugs: "Open critical and high bugs",
  test_runs: "Test runs of the release", title: "Title", actual_result: "Actual result", steps: "Steps",
  // the read tools of Ask QA Pilot (API-236): chat answers and proposal cards list the ones that ran
  search_bugs: "A search of the bugs", read_bug: "One bug and its comments", list_test_runs: "The list of test runs",
  read_run_results: "The results of a test run", release_readiness: "Release readiness", dashboard_numbers: "Dashboard numbers",
  search_test_cases: "A search of the test cases",
};

/**
 * The one explanation used by the Bug Writer, Explain this log, Triage, Duplicate warning, Test case generator and Release summary panels,
 * and by chat answers and proposal cards (REQ-085). Confidence is a labelled meter: three segments and the word, never colour alone.
 */
export function AiExplanation({ why, inputs_used, confidence, children }: Explanation & { children?: ReactNode }) {
  const [on, word] = LEVEL[confidence];
  return (
    <div className="ai-explain" role="group" aria-label="Why this suggestion">
      <p className="ai-why"><b>Why:</b> {why}</p>
      <span className="ai-conf">
        <span>Confidence</span>
        <span className="ai-conf-bar" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= on ? "on" : ""} />)}</span>
        <b>{word}</b>
      </span>
      {inputs_used.length ? (
        <details className="ai-inputs">
          <summary>What it looked at ({inputs_used.length})</summary>
          <ul>{inputs_used.map((i) => <li key={i}>{INPUT_NAME[i] ?? <span className="mono">{i}</span>}</li>)}</ul>
        </details>
      ) : null}
      {children}
    </div>
  );
}
