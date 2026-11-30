# QA Pilot prototype, version 2: how it is built and how to add screens

The version 2 prototype is ONE self contained file, `design/reference/approved-v2.html`, built from the sources in `design/v2/src/`. Open it from disk; it makes no network requests. The locked version 1 prototype (`design/reference/approved.html`) stays untouched.

## Commands

* Build: `python scripts/build_prototype_v2.py` (writes the file, runs the lint rules).
* Is the built file current: `python scripts/build_prototype_v2.py --check` (exit 1 if not).
* Contrast: `python scripts/check_contrast_v2.py` (3 brand themes x 2 modes, writes `design/CONTRAST_V2.md`).
* Render and accessibility: `cd e2e && node scripts/check-prototype-v2.mjs` (every registered screen and state at 1440 and 390 px, light and dark). Options: `--only=bug-detail,board`, `--widths=390`, `--modes=dark`, `--themes=teal`, `--roles=all`, `--skip-extras`.
* Keyboard and overlays: `cd e2e && node scripts/check-keyboard-v2.mjs` (ten key screens: every control reachable by Tab, order, visible focus; dialogs, drawers, menus, the AI panel and the tour: focus moves in, modal ones trap, Escape closes, focus returns). Reduced motion: `node scripts/check-reduced-motion-v2.mjs` (26 screens and states, media query, Preview switch and both; `--control` must fail). `check-prototype-v2.mjs --extras-only --overlays-only` runs only the overlay extras.
* Screen coverage: `python scripts/check_scr_coverage_v2.py` (reports which SCR ids of the screen inventory are covered, pending per part and unknown; `--final` fails while any is pending or a registered screen has no SCR and no explanation). It reads `design/v2/scr-map.json`: when you build a screen, replace its `null` entry with the registered screen id and the states that show it. A registered screen that is not an SCR of its own is listed under `extras` with the reason.
* Empty states audit (REQ-163): `cd e2e && node scripts/audit-empty-states-v2.mjs` opens every candidate state for an Org Admin and a Viewer and fails when an empty or notice box has no sentence or no link or button (`--list` prints every box, `--only=id` narrows it).
* All of it: `powershell -File scripts/validate-design-v2.ps1`.

## Files

| File | Holds |
| --- | --- |
| `manifest.json` | the explicit order of css and js files, the font, the output path |
| `src/tokens.css` | every custom property: themes, modes, density, type, space, radii, layers, motion |
| `src/base.css` | reset, typography, focus, reduced motion switches, the font face marker |
| `src/components.css` | every component and layout; tokens only |
| `src/registry.js` | shared state, `registerScreen`, `registerNav`, `registerActions`, `registerAfterRender` (loads first) |
| `src/icons.js` | inline SVG icons, the brand mark |
| `src/data.js` | mock data (fictional Lumen Freight), helpers, roles and permissions |
| `src/components.js` | shared page parts: page head, empty, error and loading states, charts, `slot()`, sparkline |
| `src/screens-core.js` | the 22 version 1 screens SCR-01 to SCR-22 and their registration and navigation entries |
| `src/screens-stubs.js` | stub screens for navigation entries whose real screens arrive later |
| `src/actions-core.js` | toast, menus, dialogs, forms, drag and drop, core actions |
| `src/app.js` | preferences, router, shell, AI panel, preview menu, boot (boots on DOMContentLoaded) |
| `src/data-ai.js`, `components-ai.css`, `screens-ai.js` | part 2: the AI surfaces |
| `src/data-settings.js`, `components-settings.css`, `screens-settings.js`, `screens-members.js` | part 3a: the settings shell, General, Data, Email, import wizard, Audit log, Plan, Members, Roles, Security, two factor setup and sign in step |
| `src/data-work.js`, `components-work.css`, `screens-work.js`, `screens-connect.js`, `screens-personal.js`, `screens-pricing.js` | part 3b: Workflow, Fields and templates, SLAs and quality rules, Integrations (and stubs for the detail screens), API keys, Profile, notifications and appearance, the shortcuts dialog, the notification bell popover and inbox, Pricing, the waitlist dialog, Permission denied |
| `src/data-reports.js`, `components-reports.css`, `screens-reports.js`, `screens-dashboard-v2.js` | part 4a: written reports (list, new dialog, view and editor, versions, share links, schedules, public page), the report card on the release and run pages, dashboard widgets, My work, Requirements and coverage. `rpOverride(id, { wrap })` wraps an earlier screen's render |
| `src/data-testing.js`, `components-testing.css`, `screens-testing.js`, `screens-automated.js`, `screens-annotate.js` | part 4b: test plans, plan detail, milestones, exploratory sessions and the runner, the annotation editor (`anEditor`, also wired into the bug detail and the runner), the automated run changes (runs list, CI run page, unmatched tests) and flaky tests. Plan, milestone, session and CI figures are computed from the shared dataset |
| `src/data-guide.js`, `components-guide.css`, `screens-guide.js` | part 4c, guidance: the written Guide articles and the tour steps (data), Guide centre, Guide article, the first run tour (design review screen `tour`) and the sample project checklist (a panel added to the project overview and the dashboard with `rpOverride`) |
| `src/components-launch.css`, `screens-integrations.js`, `screens-launch.js` | part 4c: integration detail (GitHub, Slack, CI, Jira), webhooks and the delivery log, then demo sign in and the demo banner, restore workspace, public API docs, the browser extension popup (design review screen `ext-popup`) and the New bug from capture states |
| `scr-map.json` | every SCR id mapped to a registered screen and its states, or to the part that will build it |
| `contrast-pairs.json` | the foreground and background pairs the contrast check measures |
| `fonts/` | Inter variable woff2 (latin) and its licence |

## Adding screens (parts 2 to 4)

1. Create `design/v2/src/screens-<group>.js` (for example `screens-ai.js`) and add its name to the `js` list in `manifest.json` after `screens-core.js`. Add no edits to earlier files.
2. Register each screen:

```js
registerScreen({
  id: 'ai-home',                  // unique, kebab case; registering an existing id replaces it (a stub, or an earlier part)
  route: '/o/:org/ai',            // pattern; the address is #/o/lumen/ai
  title: 'AI home',
  roles: ['org_admin', 'qa_lead', 'qa_engineer', 'developer'],   // or 'all'
  states: ['default', 'empty', 'loading', 'error'],              // see state names below
  nav: 'ai',                      // navigation entry to highlight
  sample: '/o/lumen/ai',          // concrete address the checks and the screenshot script open
  checkRoles: ['qa_lead'],        // roles the render check uses (add 'viewer' or 'developer' for gated screens)
  render: p => `...html...`,      // p holds route params, for example p.key
});
```

3. Navigation: `registerNav({ id, group, label, icon, path, order, show, parent, badge, ai })`. `show` is a permission check such as `() => can('member.view')`. Use `parent` for nested entries.
4. Actions (click handlers): `registerActions((el, e) => ({ 'my-action': () => { ... } }))` and put `data-action="my-action"` on the element. Use `registerAfterRender(screenId, fn)` for code that runs after a screen renders.
5. Mock data: add arrays and objects in a new `src/data-<group>.js` file (add it to the manifest before the screen file) or at the top of your screen file. Fictional data only, company Lumen Freight, addresses on `.test` domains. Never real names, brands, keys or local paths.
6. Run the build, the contrast check (if you added colour pairs) and the render check for your screens: `node scripts/check-prototype-v2.mjs --only=<id>`.

## Conventions

* **Screen ids and routes.** Ids are kebab case. Routes sit under `#/o/<org>/...` for app screens; auth screens use `#/login`, `#/register`, `#/onboarding/org`, `#/invite/<token>`. Version 1 addresses are kept.
* **State names.** `default`, `empty`, `loading`, `error` are the standard four. Special states use the names version 1 used (`ai`, `failed`, `invite`, `profile`). Open a state with `?state=<name>` after the route. A screen lists the states it supports in `states`; the render check and the screenshot script open every one. Add a new special state by giving it a short lower case name and listing it.
* **Query switches** (they also persist in local storage): `role=org_admin|qa_lead|qa_engineer|developer|viewer`, `theme=indigo|teal|coral`, `mode=light|dark|system`, `density=comfortable|compact`, `motion=reduced|full`, `state=`, `clean=1` (hides the Preview button, for screenshots). Example: `#/o/lumen/dashboard?theme=teal&mode=dark&role=viewer&clean=1`.
* **Role switch, theme switch.** Both live in the Preview menu in the header (design preview only, clearly labelled), and on the auth screens in the top right corner.
* **Screenshot script naming** (used by part 4): `<screen-id>__<state>__<role>__<theme>-<mode>__<width>.png`, for example `bug-detail__ai__qa_lead__indigo-light__1440.png`. State and role names are exactly the strings above.
* **Slots.** Where a later part plugs content in, the screen holds `slot('name', 'short note')`, which renders an element with `data-slot="name"`. The later part replaces the slot by changing the screen render, or by registering the same screen id again.
* **Settings areas.** A settings area is a normal screen whose render calls `settingsPage('<area id>', { body: () => html, tabs, actions, crumb, title, sub, skeleton })` (see `screens-settings.js`). Add the area to `SET_AREAS` in `data-settings.js` (group, roles that see it, who to ask) and register the body in `SET_BODIES.<area id>` so `/settings` can open it first. `settingsPage` draws the list, breadcrumb, head, loading, error and denied states; the body only draws its own sections. Forms that need the save bar carry `data-dirty` and end with `saveBar('')`. Dialogs use `setDialog({ id, title, body, foot })`; they are states of the screen and close with `data-action="set-close"`. Destructive typed confirmations use `data-confirm-word` on the input and `data-confirm-btn` on the button.
* **Label in name (WCAG 2.5.3).** When a control has an `aria-label`, it must start with, or at least contain, its visible text. Example: the org switcher shows "LF Lumen Freight", its name is "LF Lumen Freight, switch organization", and the two spans have a space node between them. Icon only controls have an `aria-label` and no visible text. The render check enforces it, and axe's `label-content-name-mismatch` rule runs too.
* **Target size.** Comfortable density: every interactive element is at least 44 px high (icon only controls 44 x 44). Compact density: at least 32 px at desktop widths (above 1024 px). At 1024 px and below, and at 390 px, targets are 44 px in both densities. Use `min-height: var(--target)` and never a fixed pixel height for a control. Inline links inside a sentence are exempt.
* **Colour carries meaning only.** Severity badges always show a text label and a dot. Status badges show the status name. Never rely on colour alone.
* **AI colours.** The `--ai-*` tokens (violet to cyan gradient) are for AI surfaces only. A rule that uses one must have a selector containing `.ai` (for example `.ai-panel`, `.ai-btn`, `.ai-text`). The build fails otherwise.
* **No raw colours in components.** Use tokens. White on a gradient or on a result fill is the one exception.
* **Motion.** Durations come from `--dur-fast`, `--dur`, `--dur-slow` (150 to 250 ms). Everything animated stops under `prefers-reduced-motion` and under the Preview switch `data-motion="reduced"`.
* **Prose.** No em dashes and no hyphens used as punctuation in UI copy or docs.

## Extracting tokens later

`tokens.css` is the only file with custom property values. Resolution order: `:root`, then `:root[data-mode=M]`, then `:root[data-theme=T]`, then `:root[data-theme=T][data-mode=M]`. `scripts/build_globals_css.py` style extraction can copy this file as is into the frontend `globals.css`.
