/**
 * The one date helper (REQ-104, I-39): every list and report writes dates through `formatOrgDate`, so the workspace date format
 * preset and time zone apply everywhere. The workspace settings are set once by the org layout (`setOrgFormat`).
 * A plain day (`2026-11-16`) has no time, so it never moves with the time zone; a timestamp is written in the workspace time zone.
 */
export type DateFormat = "dmy" | "mdy" | "iso";

export const DATE_FORMAT_LABELS: Record<DateFormat, string> = { dmy: "day-month-year", mdy: "month-day-year", iso: "iso" };

let preset: DateFormat = "dmy";
let zone = "UTC";

export function setOrgFormat(next: { date_format?: string | null; time_zone?: string | null }): void {
  preset = next.date_format === "mdy" || next.date_format === "iso" ? next.date_format : "dmy";
  zone = next.time_zone || "UTC";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function write(format: DateFormat, y: number, m: number, d: number): string {
  if (format === "iso") return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const month = MONTHS[m - 1] ?? "";
  return format === "mdy" ? `${month} ${d}, ${y}` : `${d} ${month} ${y}`;
}

/** Day parts of a timestamp in a time zone (an unknown zone falls back to UTC). */
function partsIn(date: Date, timeZone: string): [number, number, number] {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date);
  }
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return [n("year"), n("month"), n("day")];
}

/** Format a day (`YYYY-MM-DD`) or an ISO timestamp with a given preset and zone (the arguments exist for tests and the General preview). */
export function formatDateWith(input: string | Date, format: DateFormat, timeZone: string): string {
  if (typeof input === "string") {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
    if (day) return write(format, Number(day[1]), Number(day[2]), Number(day[3]));
  }
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  const [y, m, d] = partsIn(date, timeZone);
  return write(format, y, m, d);
}

export function formatOrgDate(input: string | Date): string {
  return formatDateWith(input, preset, zone);
}
