import { IconSpark } from "@/components/icons";

/** The "AI assisted" badge of a record or an activity that came from a confirmed AI card (REQ-080). */
export function AiMark() {
  return <span className="ai-mark"><IconSpark />AI assisted</span>;
}
