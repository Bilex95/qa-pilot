/* ==========================================================================
   Part 4b, SCR-65 annotation editor. One modal editor (anEditor) opened from the bug detail attachments, from the comment box,
   from the exploratory runner and from a capture draft. The design review screen "annotation-editor" shows every state of it.
   Keyboard path: the toolbar is a labelled toolbar; every shape is focusable; arrow keys move the selected shape, Alt plus arrow keys
   resize it; the list of annotations beside the canvas is the accessible alternative, with alt text per annotation.
   ========================================================================== */
const AN_STATES = ['default', 'selected', 'blur', 'loading', 'too-large', 'unsupported', 'saving', 'saved', 'error', 'discard', 'replace', 'comment', 'capture'];
const AN_SHORTCUTS = [['V, A, B, T, U', 'Select, arrow, box, text, blur'], ['Tab', 'Move to the image, the list and the buttons'], ['Enter on the image', 'Place the active tool in the centre'], ['Arrow keys on the image', 'Move the selected shape 1 pixel'], ['Shift + arrow keys', 'Move 10 pixels'], ['Alt + arrow keys', 'Resize a box or a blur'], ['Delete', 'Delete the selected shape'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'], ['+, -, 0', 'Zoom in, zoom out, fit']];
const AN_FROM = { bug: 'Attachment on bug WEB-142', comment: 'Image pasted in a comment on WEB-142', runner: 'Screenshot from exploratory session ex1', capture: 'Capture draft from the browser extension' };
const AN_SHORT = { select: 'Select', arrow: 'Arrow', box: 'Box', text: 'Text', blur: 'Blur' };
const anIcon = { select: tic.cursor, arrow: tic.arrow, box: tic.box, text: tic.text, blur: tic.blur };
const anS = (x, own) => own ? x : (x === 'default' ? 'default' : x === 'annotate' ? 'annotate' : 'annotate-' + x);

function anBlurGrid(s) {
  let out = ''; const cs = 8;
  for (let i = 0; i < Math.ceil(s.w / cs); i++) for (let j = 0; j < Math.ceil(s.h / cs); j++) {
    out += `<rect class="an-blur" x="${s.x + i * cs}" y="${s.y + j * cs}" width="${Math.min(cs, s.w - i * cs)}" height="${Math.min(cs, s.h - j * cs)}" fill-opacity="${(0.45 + ((i * 7 + j * 3) % 5) * 0.12).toFixed(2)}"/>`;
  }
  return out;
}
function anBox(s) {
  if (s.kind === 'arrow') return { x: Math.min(s.x1, s.x2) - 6, y: Math.min(s.y1, s.y2) - 6, w: Math.abs(s.x2 - s.x1) + 12, h: Math.abs(s.y2 - s.y1) + 12 };
  if (s.kind === 'text') return { x: s.x - 4, y: s.y - 18, w: s.text.length * 9.4 + 8, h: 26 };
  return { x: s.x - 3, y: s.y - 3, w: s.w + 6, h: s.h + 6 };
}
function anShape(s, i, sel, sw) {
  const cls = `an-s-${s.color}`; let inner = '';
  if (s.kind === 'box') inner = `<rect class="${cls}" x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" stroke-width="${sw}" rx="3"/>`;
  else if (s.kind === 'arrow') {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, hx = s.x2 - ux * 16, hy = s.y2 - uy * 16;
    inner = `<line class="${cls}" x1="${s.x1}" y1="${s.y1}" x2="${hx}" y2="${hy}" stroke-width="${sw}" stroke-linecap="round"/><polygon class="an-f-${s.color}" points="${s.x2},${s.y2} ${hx - uy * 8},${hy + ux * 8} ${hx + uy * 8},${hy - ux * 8}"/>`;
  } else if (s.kind === 'text') inner = `<text class="an-t-${s.color}" x="${s.x}" y="${s.y}" font-size="18" font-weight="700">${esc(s.text)}</text>`;
  else inner = anBlurGrid(s);
  const b = anBox(s), n = i + 1;
  const selBox = `<g class="an-selbox"><rect class="an-sel" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>${[[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => `<rect class="an-handle" x="${x - 5}" y="${y - 5}" width="10" height="10"/>`).join('')}</g>`;
  return `<g class="an-shape" data-id="${s.id}" data-kind="${s.kind}" data-sel="${sel}"><title>Annotation ${n}, ${AN_SHORT[s.kind].toLowerCase()}: ${esc(s.alt)}</title>${inner}${selBox}</g>`;
}
/* The sample screenshot is drawn with page tokens so it reads in light and dark. The shipper email below is private data, which the blur hides. */
function anScene() {
  const row = (y, l, r, extra = '') => `<text class="an-shot-t" x="40" y="${y}" font-size="15" ${extra}>${l}</text><text class="an-shot-t" x="600" y="${y}" font-size="15" text-anchor="end" ${extra}>${r}</text>`;
  return `<rect class="an-shot-bg" x="0" y="0" width="640" height="360"/><rect class="an-shot-box" x="0" y="0" width="640" height="36"/><text class="an-shot-t" x="16" y="23" font-size="14" font-weight="700">Lumen Freight, Checkout</text>
    <text class="an-shot-t" x="40" y="80" font-size="22" font-weight="700">Order summary</text>${row(118, '1 parcel, Berlin to Lyon', '42.00')}<text class="an-shot-m" x="40" y="174" font-size="15" font-style="italic">Discount line is empty</text><text class="an-shot-m" x="600" y="174" font-size="15" text-anchor="end" font-style="italic">not applied</text>${row(206, 'Shipping', '8.00')}<line class="an-shot-line" x1="40" y1="222" x2="600" y2="222"/>${row(248, 'Total', '95.00', 'font-weight="700"')}<text class="an-shot-m" x="56" y="292" font-size="14">ana.ferreira@shipper.test</text>`;
}
function anToolbar(v, hasSel, own) {
  const dis = ['loading', 'too-large', 'unsupported', 'saving', 'saved'].includes(v) ? 'disabled' : '';
  const tool = ([k, l, key]) => `<button class="an-tool" data-action="an-tool" data-tool="${k}" aria-pressed="${k === 'select'}" aria-label="${AN_SHORT[k]} tool, key ${key}" ${dis}>${anIcon[k]}<span class="lbl">${AN_SHORT[k]}</span></button>`;
  const col = ([k, name]) => `<button class="an-tool" data-action="an-color" data-color="${k}" aria-pressed="${k === 'danger'}" aria-label="${name} colour" ${dis}><span class="an-sw ${k}"></span><span class="lbl">${name}</span></button>`;
  const stroke = (name, w) => `<button class="an-tool" data-action="an-stroke" aria-pressed="${name === 'Medium'}" aria-label="${name} stroke" ${dis}><svg viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/></svg><span class="lbl">${name}</span></button>`;
  return `<div class="an-tools" role="toolbar" aria-label="Annotation tools">
    <div class="an-grp" role="group" aria-label="Tool">${AN_TOOLS.map(tool).join('')}</div>
    <div class="an-grp" role="group" aria-label="Colour">${AN_COLORS.map(col).join('')}</div>
    <div class="an-grp" role="group" aria-label="Stroke size">${stroke('Thin', 2)}${stroke('Medium', 4)}${stroke('Thick', 7)}</div>
    <div class="an-grp" role="group" aria-label="History and delete"><button class="an-tool" data-action="an-do" data-msg="Undone" aria-label="Undo, Ctrl Z" ${dis}>${tic.undo}<span class="lbl">Undo</span></button><button class="an-tool" data-action="an-do" data-msg="Redone" aria-label="Redo, Ctrl Y" disabled>${tic.redo}<span class="lbl">Redo</span></button><button class="an-tool" data-action="an-do" data-msg="Annotation deleted" aria-label="Delete selected annotation" ${hasSel && !dis ? '' : 'disabled'}>${ic.trash}<span class="lbl">Delete</span></button></div>
    <div class="an-grp" role="group" aria-label="Zoom"><button class="an-tool" data-action="an-zoom" data-z="-25" aria-label="Zoom out" ${dis}>${tic.zoomout}</button><span class="an-zoom small" id="an-zoom" role="status">100%</span><button class="an-tool" data-action="an-zoom" data-z="25" aria-label="Zoom in" ${dis}>${tic.zoomin}</button><button class="an-tool" data-action="an-zoom" data-z="0" aria-label="Fit to window" ${dis}>${tic.fit}</button></div>
    <details class="help-pop"><summary aria-label="Keyboard shortcuts for the editor">${tic.keyboard}<span class="lbl">Shortcuts</span></summary><div class="help-body" role="group" aria-label="Keyboard shortcuts"><p><b>Every tool works from the keyboard.</b></p><table class="t" style="margin-top:8px"><tbody>${AN_SHORTCUTS.map(([k, t]) => `<tr><td><kbd class="tt-kbd">${k}</kbd></td><td>${t}</td></tr>`).join('')}</tbody></table></div></details></div>`;
}
function anList(shapes, selId) {
  return `<section aria-labelledby="an-list-h"><h3 id="an-list-h">Annotations (${shapes.length})</h3><p class="an-hint">The list is the full alternative to drawing. Select an annotation here, then focus the image (Tab) and use the arrow keys to move it. Alt plus arrow keys resize a box. Edit the alt text or delete from the list.</p>
    <ol class="an-list">${shapes.map((s, i) => `<li class="an-item ${s.id === selId ? 'sel' : ''}"><div class="top"><b>${i + 1}. ${AN_SHORT[s.kind]}</b>${s.id === selId ? '<span class="badge tt-st tt-progress">' + ic.check + 'Selected</span>' : ''}</div>
      <div class="field"><label for="an-alt-${s.id}">Alt text for annotation ${i + 1}</label><input class="input" id="an-alt-${s.id}" value="${esc(s.alt)}"></div>
      <div class="xs muted">${s.kind === 'arrow' ? `From ${s.x1}, ${s.y1} to ${s.x2}, ${s.y2}` : s.kind === 'text' ? `At ${s.x}, ${s.y}` : `At ${s.x}, ${s.y}, size ${s.w} by ${s.h}`}</div>
      <div class="row"><button class="btn sm" data-action="an-select" data-id="${s.id}" aria-pressed="${s.id === selId}" aria-label="Select annotation ${i + 1}">Select</button><button class="btn sm" data-action="an-do" data-msg="Annotation ${i + 1} deleted" aria-label="Delete annotation ${i + 1}">${ic.trash}Delete</button></div></li>`).join('')}</ol></section>`;
}
function anConfirm(v, own) {
  if (v === 'discard') return `<div class="an-confirm"><div class="an-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="anc-h" aria-describedby="anc-d"><h2 id="anc-h">Discard your annotations?</h2><p id="anc-d">You drew 3 annotations. Closing now loses them. The original image stays as it is.</p><div class="row" style="justify-content:flex-end">${ttState('Keep editing', anS('default', own))}${ttDo('Discard annotations', 'data-msg="Annotations discarded" data-state="default"', 'btn danger-solid')}</div></div></div>`;
  if (v === 'replace') return `<div class="an-confirm"><div class="an-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="anc-h" aria-describedby="anc-d"><h2 id="anc-h">Replace the original attachment?</h2><p id="anc-d">The annotated image takes the place of the original everywhere it is shown, including comments and reports. The original is kept in a restricted copy that only you, QA Leads and Org Admins can open, and it can be deleted.</p><div class="row" style="justify-content:flex-end">${ttState('Cancel', anS('default', own))}${ttDo('Replace attachment', 'data-msg="Attachment replaced with the annotated image" data-state="default"', 'btn primary')}</div></div></div>`;
  return '';
}
function anEditor({ from = 'bug', file = 'checkout-summary.png', v = 'default', own = false } = {}) {
  if (!can('attachment.annotate')) return setDialog({ id: 'ann', title: 'Annotate a screenshot', body: `<div class="banner info">${ic.lock}<div><b>Your role cannot annotate images.</b> Viewers read attachments. Developers, QA Engineers, QA Leads and Org Admins can annotate.</div></div>`, foot: `<button class="btn" data-action="set-close">Close</button>` });
  const blur = ['blur', 'saving', 'saved'].includes(v);
  const shapes = AN_SHAPES.filter(s => s.kind !== 'blur' || blur);
  const selId = v === 'selected' ? 'a1' : v === 'blur' ? 'a4' : '';
  const ro = ['loading', 'too-large', 'unsupported'].includes(v);
  const busy = v === 'saving', done = v === 'saved';
  const stage = v === 'loading' ? `<div class="an-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span><h3>Loading the image</h3><p class="an-hint">Reading ${esc(file)}. Large images can take a few seconds.</p></div>`
    : v === 'too-large' ? `<div class="an-state" role="alert">${ic.alert.replace('<svg', '<svg class="big"')}<h3>This image is too large</h3><p class="an-hint">${esc(file)} is 14.2 MB. The limit is 10 MB. Crop or resize it, then try again. The server answered 413.</p><div class="row">${ttDo('Choose another file', 'data-msg="File picker opened"', 'btn primary')}${ttState('Cancel', 'default')}</div></div>`
    : v === 'unsupported' ? `<div class="an-state" role="alert">${ic.alert.replace('<svg', '<svg class="big"')}<h3>This file type cannot be annotated</h3><p class="an-hint">diagram.svg is not an image the editor can draw on. Use PNG, JPG, GIF or WEBP. The server answered 415.</p><div class="row">${ttDo('Choose another file', 'data-msg="File picker opened"', 'btn primary')}${ttState('Cancel', 'default')}</div></div>`
    : `<div class="an-stage" id="an-stage" tabindex="0" role="region" aria-label="Image canvas. Scroll to see the whole image."><svg class="an-canvas" id="an-canvas" viewBox="0 0 640 360" role="img" aria-label="Screenshot of the checkout summary with ${shapes.length} annotations. The list of annotations has the same content."><title>Screenshot of the checkout summary</title>${anScene()}${shapes.map((s, i) => anShape(s, i, s.id === selId, 4)).join('')}</svg></div>`;
  const blurNote = blur && !ro ? `<div class="banner warn" ${v === 'blur' ? 'role="alert"' : ''} style="margin:var(--sp-3) var(--sp-4) 0">${ic.alert}<div><b>Blurred areas cannot be recovered after you save.</b> The blur is flattened into the saved image. The original stays on the attachment, visible only to you, QA Leads and Org Admins, and it can be deleted. Share links and public reports show only the flattened copy.<label class="checkbox"><input type="checkbox"> Delete the original after saving</label></div></div>` : '';
  const msg = busy ? `<span class="ex-save" role="status"><span class="spinner" aria-hidden="true"></span>Saving the annotated image</span>`
    : done ? `<span class="ex-save" role="status">${ic.check}Saved as a new attachment: checkout-summary-annotated.png</span>`
    : v === 'error' ? `<span class="ex-save err" role="alert">${ic.alert}Could not save. The server did not answer. Your annotations are kept. Try again.</span>`
    : `<span class="an-hint">${from === 'capture' ? 'From a capture draft. Saving adds the image to the draft.' : 'The original is kept either way.'}</span>`;
  const foot = done ? `<div class="grow">${msg}</div>${ttDo('Done', 'data-msg="Closed the editor" data-state="default"', 'btn primary')}`
    : ro ? `<div class="grow"></div>${ttState('Cancel', 'default')}`
    : `<div class="grow">${msg}</div>${ttState('Cancel', anS('discard', own), 'btn')}<button class="btn" data-action="tt-state" data-state="${anS('replace', own)}" ${busy ? 'disabled aria-disabled="true"' : ''}>Replace original</button><button class="btn primary" data-action="an-save" data-next="${anS('saving', own)}" data-after="${anS('saved', own)}" ${busy ? 'disabled aria-disabled="true"' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span>Saving' : 'Save as new attachment'}</button>`;
  return `<div class="modal-back an-back" data-action="an-noop"><div class="modal an" role="dialog" aria-modal="true" aria-labelledby="an-h" data-stop>
    <div class="an-head"><div class="grow"><h2 id="an-h">Annotate screenshot</h2><div class="small muted">${esc(file)}. ${AN_FROM[from]}</div></div><button class="btn ghost icon-btn" data-action="tt-state" data-state="${anS('discard', own)}" aria-label="Close the editor">${ic.x}</button></div>
    ${anToolbar(v, !!selId, own)}${blurNote}
    <div class="an-body">${stage}<aside class="an-side" aria-label="Annotation list">${ro ? '<p class="an-hint">No annotations yet.</p>' : anList(shapes, selId)}</aside></div>
    <div class="an-foot">${foot}</div>${anConfirm(v, own)}</div></div>`;
}
const anHostVariant = () => { const s = S.state; if (s.startsWith('annotate-')) { const r = s.slice(9); return r === 'comment' ? 'default' : r; } return 'default'; };

/* ---- Design review screen: the editor over a neutral page, every state ---------------------------------------------------------------- */
function scrAnnotate() {
  const st = S.state;
  const head = pageHead('Annotation editor', 'Draw on a screenshot before it becomes an attachment. This page opens the editor in each of its states for design review.', '', `<a href="${o('/bugs')}">Bugs</a> / Annotation editor`);
  const from = st === 'comment' ? 'comment' : st === 'capture' ? 'capture' : 'bug';
  const body = `<section class="panel"><div class="panel-body stack"><p>The editor opens from four places: the attachments of a bug, the comment box, the exploratory session runner and a capture draft. Close it to return here.</p><div class="row">${ttState('Open the editor', 'default', 'btn primary')}${ttState('Capture draft', 'capture')}${ttState('From a comment', 'comment')}</div></div></section>`;
  return head + body + anEditor({ from, v: ['comment', 'capture'].includes(st) ? 'default' : st, own: true, file: st === 'unsupported' ? 'diagram.svg' : st === 'too-large' ? 'full-page-capture.png' : 'checkout-summary.png' });
}
registerScreen({ id: 'annotation-editor', route: '/o/:org/annotate', title: 'Annotation editor', nav: 'bugs', states: AN_STATES, sample: '/o/lumen/annotate', checkRoles: ['qa_lead', 'developer', 'viewer'], render: () => scrAnnotate() });

/* ---- Wire the annotate action into the bug detail attachments and the comment box ----------------------------------------------------- */
rpOverride('bug-detail', { states: ['default', 'ai', 'loading', 'error', 'annotate', 'annotate-comment', 'comment-image'], wrap: html => {
  if (S.state === 'loading' || S.state === 'error') return html;
  const canA = can('attachment.annotate');
  let out = html;
  if (canA) {
    out = out.replace('checkout-summary.png <span class="muted xs">412 KB</span></span>', `checkout-summary.png <span class="muted xs">412 KB</span></span><button class="btn sm" data-action="tt-state" data-state="annotate" aria-label="Annotate checkout-summary.png">${tic.arrow}Annotate</button>`);
    out = out.replace(`${ic.clip}Attach file</button>`, `${ic.clip}Attach file</button><span class="xs muted">Paste an image with Ctrl and V to annotate it first.</span>`);
    const pasted = S.state === 'comment-image' ? `<div class="an-paste" aria-label="Image attached to this comment"><span class="ex-thumb"><span class="pic" role="img" aria-label="Pasted image thumbnail">${ic.img}</span><span class="small">pasted-image.png, 96 KB</span>${ttState('Annotate', 'annotate-comment', 'btn sm')}${ttDo('Remove', 'data-msg="Image removed from the comment" data-state="default" aria-label="Remove pasted-image.png"', 'btn ghost sm')}</span></div>` : '';
    out = out.replace('<div><button class="btn primary" type="submit">Post comment</button></div>', `${pasted}<div class="row"><button class="btn primary" type="submit">Post comment</button>${ttState(tic.camera + 'Attach screenshot', 'comment-image')}</div>`);
  }
  const v = anHostVariant();
  if (S.state === 'annotate' || S.state.startsWith('annotate-')) out += anEditor({ from: S.state === 'annotate-comment' ? 'comment' : 'bug', v });
  return out;
} });
registerActions((el, e) => ({
  'an-noop': () => {},
  'an-save': () => { const to = el.dataset.next, after = el.dataset.after; setState(to); setTimeout(() => { if (parse().params.get('state') === to) setState(after); }, 1100); },
  'an-do': () => toast(el.dataset.msg),
  'an-select': () => { anSelect(el.dataset.id); toast('Annotation selected. Focus the image and use the arrow keys.'); },
  'an-tool': () => { el.closest('.an-tools').querySelectorAll('[data-action="an-tool"]').forEach(b => b.setAttribute('aria-pressed', String(b === el))); toast(`${AN_SHORT[el.dataset.tool]} tool. Press Enter on the image to place it in the centre.`); },
  'an-color': () => { el.closest('.an-grp').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); },
  'an-stroke': () => { el.closest('.an-grp').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === el))); },
  'an-zoom': () => {
    const c = document.getElementById('an-canvas'), z = document.getElementById('an-zoom'); if (!c || !z) return;
    const d = parseInt(el.dataset.z, 10); let cur = parseInt(z.textContent, 10) || 100; cur = d === 0 ? 100 : Math.max(50, Math.min(300, cur + d));
    z.textContent = cur + '%'; c.style.maxWidth = cur === 100 ? '' : 'none'; c.style.width = cur === 100 ? '' : (cur * 9) + 'px';
  },
}));
const anSelect = id => {
  document.querySelectorAll('.an-shape').forEach(x => x.setAttribute('data-sel', String(x.dataset.id === id)));
  document.querySelectorAll('[data-action="an-select"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
};
document.addEventListener('click', e => { const g = e.target.closest && e.target.closest('.an-shape'); if (g) { anSelect(g.dataset.id); toast('Annotation selected. Focus the image and use the arrow keys.'); } });
document.addEventListener('keydown', e => {
  const stage = e.target && e.target.id === 'an-stage' ? e.target : null;
  const g = stage ? stage.querySelector('.an-shape[data-sel="true"]') : null;
  if (g && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1, dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    const r = g.querySelector('rect:not(.an-sel):not(.an-handle)');
    if (e.altKey && r && g.dataset.kind === 'box') { r.setAttribute('width', Math.max(10, parseFloat(r.getAttribute('width')) + dx)); r.setAttribute('height', Math.max(10, parseFloat(r.getAttribute('height')) + dy)); }
    else { const m = (g.getAttribute('transform') || '').match(/translate\((-?[\d.]+) (-?[\d.]+)\)/); g.setAttribute('transform', `translate(${(m ? +m[1] : 0) + dx} ${(m ? +m[2] : 0) + dy})`); }
  }
  if (stage && e.key === 'Enter') { e.preventDefault(); const t = document.querySelector('.an-tool[aria-pressed="true"][data-tool]'); toast(`${t ? AN_SHORT[t.dataset.tool] : 'Select'} placed in the centre. Press Tab to reach it, then use the arrow keys.`); }
});
