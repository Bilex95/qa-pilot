import type { Schemas } from "@/lib/api/client";

export type SwitchableFeature = Schemas["FeatureSettingOut"]["feature"];

export const FEATURE_NAMES: Record<SwitchableFeature, string> = {
  bug_writer: "Bug Writer", explain_log: "Explain log", triage: "Triage", duplicates: "Duplicate check",
  test_cases: "Test case generator", release_summary: "Release summary", ask: "Ask QA Pilot", report: "Report draft",
};

export const PROVIDER_NAMES: Record<string, string> = {
  anthropic: "Anthropic", openai: "OpenAI", gemini: "Gemini", openai_compatible: "OpenAI compatible", groq: "Groq", mock: "mock (offline)",
};

export const providerName = (name: string | null | undefined) => (name ? (PROVIDER_NAMES[name] ?? name) : "None");
