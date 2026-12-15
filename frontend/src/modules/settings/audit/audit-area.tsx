"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { IconSearch } from "@/components/icons";
import { Button, Spinner } from "@/components/ui/button";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { api, unwrap } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { can } from "@/lib/permissions";
import { AiMark } from "@/modules/ai/components/ai-mark";
import { useOrg } from "@/modules/shell/org-context";

import { ACTION_GROUPS, ago, dayEndUtc, dayStartUtc, describeEvent } from "../audit-format";
import { AI_CHOICES, ENTITY_TYPES, NO_FILTERS, SOURCES, countActive, readFilters, writeFilters, type AuditFilters } from "./audit-filters";

const PAGE_SIZE = 25;
const NARROW = "(max-width: 767px)";
const watchWidth = (change: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

type Actor = { id: string; full_name: string };

/** The search words wait for a pause in typing (350 ms) before they change the address. */
function SearchBox({ committed, onCommit }: { committed: string; onCommit: (q: string) => void }) {
  const [text, setText] = useState(committed);
  useEffect(() => {
    if (text === committed) return;
    const t = setTimeout(() => onCommit(text), 350);
    return () => clearTimeout(t);
  }, [text, committed, onCommit]);
  return (
    <Input type="search" className="search-f" aria-label="Search the log" placeholder="Search action, record or tool" value={text}
      maxLength={100} onChange={(e) => setText(e.target.value)} />
  );
}

/** The query both the page and the export send: the same filters, so the file holds what the page shows (API-150, API-191). */
function toQuery(f: AuditFilters) {
  return {
    action: f.action || undefined, actor_id: f.actor || undefined, entity_type: f.entity || undefined, q: f.q.trim() || undefined,
    source: f.source || undefined, ai_assisted: f.ai === "yes" ? true : f.ai === "no" ? false : undefined,
    from: dayStartUtc(f.from), to: dayEndUtc(f.to),
  };
}

function FilterFields({ filters, actors, onChange }: { filters: AuditFilters; actors: Actor[]; onChange: (next: Partial<AuditFilters>) => void }) {
  return (
    <>
      <Select aria-label="Action" value={filters.action} onChange={(e) => onChange({ action: e.target.value })}>
        {ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
      </Select>
      <Select aria-label="Who" value={filters.actor} onChange={(e) => onChange({ actor: e.target.value })}>
        <option value="">Everyone</option>
        {actors.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
      </Select>
      <Select aria-label="Record" value={filters.entity} onChange={(e) => onChange({ entity: e.target.value })}>
        {ENTITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
      </Select>
      <Select aria-label="AI" value={filters.ai} onChange={(e) => onChange({ ai: e.target.value as AuditFilters["ai"] })}>
        {AI_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </Select>
      <Select aria-label="Source" value={filters.source} onChange={(e) => onChange({ source: e.target.value as AuditFilters["source"] })}>
        {SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </Select>
      <Input type="date" aria-label="From date" value={filters.from} max={filters.to || undefined} onChange={(e) => onChange({ from: e.target.value })} />
      <Input type="date" aria-label="To date" value={filters.to} min={filters.from || undefined} onChange={(e) => onChange({ to: e.target.value })} />
    </>
  );
}

/**
 * SCR-34 Audit log (API-150, API-154, API-191; REQ-111, REQ-112). Filters by who, action, record, AI assisted, source (app, API key,
 * MCP) and dates combine and live in the address, so a view can be shared and survives a reload. The date range is chosen as local
 * days and sent as UTC instants: the "to" day counts to its last millisecond. At phone widths the filters open in a sheet. Export CSV
 * sends the same filters; the file is cut at 50,000 rows and the page says so.
 */
export function AuditArea() {
  const org = useOrg();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const narrow = useSyncExternalStore(watchWidth, () => window.matchMedia(NARROW).matches, () => false);
  // The address is the truth; the view follows it. Two changes in quick succession (a from date, then a to date) must both survive
  // while the address is still catching up, so the view keeps its own copy and takes the address again whenever that changes.
  const urlKey = search.toString();
  const [view, setView] = useState(() => ({ urlKey, ...readFilters(new URLSearchParams(urlKey)) }));
  if (view.urlKey !== urlKey) setView({ urlKey, ...readFilters(new URLSearchParams(urlKey)) });
  const { filters, page } = view;
  const [sheet, setSheet] = useState(false);
  const [cut, setCut] = useState(false);
  const [searchKey, setSearchKey] = useState(0); // a new key empties the search box when the filters are cleared

  const from = dayStartUtc(filters.from);
  const to = dayEndUtc(filters.to);
  const badRange = !!from && !!to && from > to;
  const canExport = can(org, "audit.export");

  function go(next: Partial<AuditFilters>, nextPage = 1) {
    const merged = { ...filters, ...next };
    const qs = writeFilters(merged, nextPage);
    setView({ urlKey: view.urlKey, filters: merged, page: nextPage });
    setCut(false);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  function clear() {
    setSearchKey((k) => k + 1);
    go(NO_FILTERS);
  }

  const actors = useQuery({
    queryKey: ["audit-actors", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/audit-events/actors", { params: { path: { org_id: org.id } } })),
  });

  const events = useQuery({
    queryKey: ["audit-events", org.id, filters, page],
    enabled: !badRange,
    placeholderData: keepPreviousData,
    queryFn: () =>
      unwrap(api.GET("/api/v1/orgs/{org_id}/audit-events", {
        params: { path: { org_id: org.id }, query: { page, page_size: PAGE_SIZE, ...toQuery(filters) } },
      })),
  });

  const exportCsv = useMutation({
    mutationFn: async () => {
      const { data, response, error } = await api.GET("/api/v1/orgs/{org_id}/audit-events/export", {
        params: { path: { org_id: org.id }, query: toQuery(filters) }, parseAs: "blob",
      });
      if (error !== undefined || !response.ok || !data) throw new Error("export failed");
      const url = URL.createObjectURL(data as Blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "audit-log.csv";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return response.headers.get("X-Truncated") === "true";
    },
    onSuccess: (truncated) => {
      setCut(truncated);
      toast(truncated ? "Exported the newest 50,000 events" : "Exported to CSV");
      void events.refetch(); // the export is itself an event
    },
    onError: () => toast("Could not export the audit log. Try again.", "error"),
  });

  if (events.isLoading) return <TableSkeleton rows={7} />;
  if (events.isError && !events.data) {
    return <ErrorState what="the audit log" onRetry={() => void events.refetch()} requestId={isApiError(events.error) ? events.error.requestId : undefined} />;
  }
  const data = events.data;
  const first = data && data.total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = data ? Math.min(page * PAGE_SIZE, data.total) : 0;
  const active = countActive(filters);
  const people = actors.data ?? [];
  const searchBox = <SearchBox key={searchKey} committed={filters.q} onCommit={(q) => go({ q })} />;
  const exportButton = canExport ? (
    <Button size="sm" onClick={() => exportCsv.mutate()} disabled={exportCsv.isPending || badRange} aria-label={exportCsv.isPending ? "Exporting" : "Export CSV"}>
      {exportCsv.isPending ? <Spinner /> : null}
      {exportCsv.isPending ? "Exporting" : "Export CSV"}
    </Button>
  ) : null;

  return (
    <section className="panel" data-audit>
      <div className="filters" role="group" aria-label="Filter the audit log">
        {searchBox}
        {narrow ? (
          <Button size="sm" onClick={() => setSheet(true)} aria-haspopup="dialog">
            Filters{active ? ` (${active})` : ""}
          </Button>
        ) : (
          <FilterFields filters={filters} actors={people} onChange={(next) => go(next)} />
        )}
        {active ? <Button size="sm" variant="ghost" onClick={clear}>Clear filters</Button> : null}
        {exportButton ? <span className="grow" /> : null}
        {exportButton}
      </div>
      {narrow && sheet ? (
        <Sheet title="Filter the audit log" onClose={() => setSheet(false)}>
          <div className="audit-sheet">
            <FilterFields filters={filters} actors={people} onChange={(next) => go(next)} />
            <div className="audit-sheet-actions">
              {active ? <Button variant="ghost" onClick={clear}>Clear filters</Button> : null}
              <Button variant="primary" onClick={() => setSheet(false)}>{data ? `Show ${data.total} ${data.total === 1 ? "event" : "events"}` : "Done"}</Button>
            </div>
          </div>
        </Sheet>
      ) : null}
      {cut ? (
        <div className="banner warn" role="status" data-testid="audit-truncated">
          The file holds the newest 50,000 events that match. Narrow the filters or the dates to get the rest.
        </div>
      ) : null}
      {badRange ? (
        <div className="state-box">
          <IconSearch className="big" />
          <h2>The end date is before the start date</h2>
          <p>Choose an end date on or after the start date.</p>
        </div>
      ) : data && data.items.length ? (
        <>
          <div className="table-wrap">
            <table className="t stackable">
              <thead>
                <tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr>
              </thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e.id}>
                    <td data-label="When" className="small" style={{ whiteSpace: "nowrap" }}>
                      <span title={new Date(e.created_at).toLocaleString()}>{ago(e.created_at)}</span>
                    </td>
                    <td data-label="Who" className="small">{e.actor_name ?? "System"}</td>
                    <td data-label="Action">
                      <span className="mono small">{e.action}</span>
                      {e.ai_assisted ? <AiMark /> : null}
                      {e.source === "mcp" ? <span className="badge" title={e.tool_name ? `MCP tool ${e.tool_name}` : "MCP"}>MCP</span> : null}
                      {e.source === "api_key" ? <span className="badge" title="An API key">API key</span> : null}
                    </td>
                    <td data-label="Details" className="small">
                      {describeEvent(e.action, e.data, e.target_name)}
                      {e.tool_name || e.api_key_prefix ? (
                        <span> {[e.tool_name ? `tool ${e.tool_name}` : "", e.api_key_prefix ? `key ${e.api_key_prefix}...` : ""].filter(Boolean).join(", ")}</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span className="grow" role="status">Showing {first} to {last} of {data.total}</span>
            <Button size="sm" disabled={page <= 1} onClick={() => go({}, page - 1)}>Previous</Button>
            <Button size="sm" disabled={last >= data.total} onClick={() => go({}, page + 1)}>Next</Button>
          </div>
        </>
      ) : (
        <div className="state-box">
          <IconSearch className="big" />
          <h2>{active ? "No events match these filters" : "Nothing in the audit log yet"}</h2>
          <p>{active ? "Try a wider date range, another action or fewer filters." : "Changes to members, settings and bugs appear here as they happen."}</p>
          {active ? <Button size="sm" onClick={clear}>Clear filters</Button> : null}
        </div>
      )}
    </section>
  );
}
