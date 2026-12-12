"use client";

import type { ReactNode } from "react";

import { IconLock } from "@/components/icons";
import type { Schemas } from "@/lib/api/client";

export type Perm = Schemas["PermissionOut"];
export type GridColumn = { id: string; name: string; keys: ReadonlySet<string> };

/** The keys in the order of the catalogue, grouped by area (API-178). */
export function byArea(permissions: Perm[]): [string, Perm[]][] {
  const groups = new Map<string, Perm[]>();
  for (const p of permissions) groups.set(p.area, [...(groups.get(p.area) ?? []), p]);
  return [...groups.entries()];
}

const yesNo = (on: boolean) => (on ? <span className="yes">Yes</span> : <span className="no">No</span>);

type Edit = {
  selected: ReadonlySet<string>;
  /** Keys the editor cannot change, with the reason shown under the key (reserved, or a key the editor does not hold). */
  why: (p: Perm) => string | undefined;
  /** The whole grid is read only (a built in role). */
  readOnly: boolean;
  onToggle: (key: string, on: boolean) => void;
  onToggleArea: (keys: string[], on: boolean) => void;
};

type Props = {
  permissions: Perm[];
  /** The built in roles first, then custom roles (compare mode only). */
  columns: GridColumn[];
  /** Present in the editor: a checkbox column "This role" and one select all box per area. */
  edit?: Edit;
};

/**
 * The permission grid (SCR-31 compare, SCR-32 edit; REQ-100, REQ-101). A table from 768 px, a list per area under it. Keys the editor
 * lacks or that no custom role may hold are disabled and say why, so the reason is text and not only a grey box (REQ-057).
 */
export function PermissionGrid({ permissions, columns, edit }: Props) {
  const groups = byArea(permissions);
  const cols = 1 + columns.length + (edit ? 1 : 0);
  const locked = (p: Perm) => !!edit && (edit.readOnly || !!edit.why(p));
  const box = (p: Perm, area: string): ReactNode => (
    <label className="checkbox">
      <input type="checkbox" data-perm={p.key} data-area={area} checked={edit!.selected.has(p.key)} disabled={locked(p)}
        onChange={(e) => edit!.onToggle(p.key, e.target.checked)} />
      <span className="sr-only">Allow {p.key}</span>
    </label>
  );
  const areaBox = (area: string, items: Perm[]): ReactNode => {
    if (!edit || edit.readOnly) return null;
    const open = items.filter((p) => !locked(p));
    if (!open.length) return null;
    const all = open.every((p) => edit.selected.has(p.key));
    return (
      <label className="checkbox">
        <input type="checkbox" data-action="perm-area" data-area={area} checked={all} onChange={(e) => edit.onToggleArea(open.map((p) => p.key), e.target.checked)} />
        Select all in {area}
      </label>
    );
  };

  return (
    <>
      <div className="perm-desk">
        <div className="table-wrap" {...(edit && !edit.readOnly ? {} : { tabIndex: 0, role: "region", "aria-label": "Permission grid, scrolls sideways" })}>
          <table className="t perm-t">
            <thead>
              <tr>
                <th scope="col">Permission</th>
                {columns.map((c) => <th key={c.id} className="role" scope="col">{c.name}</th>)}
                {edit ? <th className="role" scope="col">This role</th> : null}
              </tr>
            </thead>
            <tbody>
              {groups.map(([area, items]) => (
                <GroupRows key={area} area={area} cols={cols} head={areaBox(area, items)}>
                  {items.map((p) => (
                    <tr key={p.key} className={edit && locked(p) && !edit.readOnly ? "locked" : undefined}>
                      <td className="pk">
                        <span className="perm-key">{p.key}</span>
                        <div className="small muted">{p.description}</div>
                        {edit && edit.why(p) ? <div className="perm-why"><IconLock aria-hidden="true" /><span>{edit.why(p)}</span></div> : null}
                      </td>
                      {columns.map((c) => <td key={c.id} className="ck">{yesNo(c.keys.has(p.key))}</td>)}
                      {edit ? <td className="ck">{box(p, area)}</td> : null}
                    </tr>
                  ))}
                </GroupRows>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="perm-mob">
        {groups.map(([area, items]) => (
          <section key={area} aria-label={area}>
            <h3>{area}</h3>
            {areaBox(area, items)}
            <ul>
              {items.map((p) => (
                <li key={p.key}>
                  <span className="perm-key">{p.key}</span>
                  <span className="small">{p.description}</span>
                  <span className="small muted">Built in: {columns.filter((c) => c.keys.has(p.key) && c.id.startsWith("builtin:")).map((c) => c.name).join(", ") || "none"}</span>
                  {edit ? (
                    <>
                      <label className="checkbox">
                        <input type="checkbox" data-perm={p.key} data-area={area} checked={edit.selected.has(p.key)} disabled={locked(p)}
                          onChange={(e) => edit.onToggle(p.key, e.target.checked)} />
                        Allow for this role
                      </label>
                      {edit.why(p) ? <span className="perm-why"><IconLock aria-hidden="true" /><span>{edit.why(p)}</span></span> : null}
                    </>
                  ) : (
                    <span className="small">Custom: {columns.filter((c) => c.keys.has(p.key) && !c.id.startsWith("builtin:")).map((c) => c.name).join(", ") || "none"}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function GroupRows({ area, cols, head, children }: { area: string; cols: number; head: ReactNode; children: ReactNode }) {
  return (
    <>
      <tr className="perm-area">
        <th colSpan={cols} scope="colgroup">
          <div className="row between"><span>{area}</span>{head}</div>
        </th>
      </tr>
      {children}
    </>
  );
}
