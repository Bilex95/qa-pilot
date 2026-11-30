/* Shared page parts: generic states, page head, charts. */
function skeleton(kind = 'table') {
  if (kind === 'readout') return `<div class="readout" aria-hidden="true">${[1, 2, 3, 4].map(() => `<div><div class="sk" style="height:34px;width:60%"></div><div class="sk sk-line" style="width:80%"></div></div>`).join('')}</div>${skeleton('grid')}`;
  if (kind === 'grid') return `<div class="grid g2">${[1, 2, 3, 4].map(() => `<div class="panel panel-body"><div class="sk" style="height:16px;width:40%"></div><div class="sk" style="height:160px;margin-top:16px"></div></div>`).join('')}</div>`;
  if (kind === 'board') return `<div class="board">${[1, 2, 3, 4, 5].map(() => `<div class="col" style="padding:12px"><div class="sk" style="height:14px;width:50%"></div>${[1, 2, 3].map(() => `<div class="sk" style="height:84px;margin-top:10px"></div>`).join('')}</div>`).join('')}</div>`;
  if (kind === 'detail') return `<div class="split"><div class="panel panel-body">${[90, 70, 100, 60, 85, 40].map(w => `<div class="sk sk-line" style="width:${w}%"></div>`).join('')}<div class="sk" style="height:140px;margin-top:20px"></div></div><div class="panel panel-body">${[1, 2, 3, 4, 5, 6].map(() => `<div class="sk sk-line"></div>`).join('')}</div></div>`;
  return `<div class="panel" aria-hidden="true"><div class="filters"><div class="sk" style="height:34px;width:260px"></div><div class="sk" style="height:34px;width:140px"></div><div class="sk" style="height:34px;width:140px"></div></div>${[1, 2, 3, 4, 5, 6, 7].map(() => `<div style="display:flex;gap:16px;padding:14px 16px;border-bottom:1px solid var(--border)"><div class="sk" style="height:12px;width:60px"></div><div class="sk" style="height:12px;flex:1"></div><div class="sk" style="height:12px;width:80px"></div><div class="sk" style="height:12px;width:100px"></div></div>`).join('')}</div>`;
}
const loadingWrap = (kind) => `<div role="status" aria-live="polite"><span class="sr-only">Loading</span>${skeleton(kind)}</div>`;
function errorBox(what) {
  return `<div class="panel"><div class="state-box error" role="alert">${ic.alert.replace('<svg', '<svg class="big"')}<h2>Could not load ${what}</h2><p>The server did not respond. Check your connection and try again. If it keeps happening, share the request id with your admin.</p><button class="btn primary" data-action="retry">${ic.refresh}Try again</button><div class="err-code">Request id 7f3c9a12</div></div></div>`;
}
/* Empty state (REQ-163): what the screen is for, one next step, and always a way on. A role that gets no create button
   (a Viewer) still gets the guide link, so no empty state is a dead end. */
function emptyBox(icon, title, text, action = '') {
  const next = action || `<a class="btn" href="${o('/guide')}">Learn more in the Guide</a>`;
  return `<div class="panel"><div class="state-box">${icon.replace('<svg', '<svg class="big"')}<h2>${title}</h2><p>${text}</p>${next}</div></div>`;
}
function pageHead(title, sub = '', actions = '', crumbs = '') {
  return `${crumbs ? `<div class="crumbs">${crumbs}</div>` : ''}<div class="page-head"><div class="grow"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}
function stateGate(kind, what) {
  if (S.state === 'loading') return loadingWrap(kind);
  if (S.state === 'error') return errorBox(what);
  return null;
}

function hbars(rows, max) {
  max = max || Math.max(1, ...rows.map(r => r.v));
  return `<div class="hbars">${rows.map(r => `<div class="hbar" data-tip="${esc(r.label)}: ${r.v}"><span>${r.labelHtml || esc(r.label)}</span><div class="track"><div class="fill" style="width:${100 * r.v / max}%"></div></div><span class="v">${r.v}</span></div>`).join('')}</div>`;
}
function trendSeries(days = 30) {
  const opened = [], closed = [];
  for (let i = days - 1; i >= 0; i--) {
    const seed = (i * 37 + 11) % 7;
    opened.push(Math.max(0, Math.round(3 + 2 * Math.sin(i / 3) + seed / 3)));
    closed.push(Math.max(0, Math.round(2.6 + 2 * Math.cos(i / 4) + ((i * 13) % 5) / 3)));
  }
  return { opened, closed };
}
function lineChart({ opened, closed }, w = 640, hgt = 220) {
  const pad = { l: 32, r: 76, t: 12, b: 28 };
  const n = opened.length, max = Math.max(...opened, ...closed) + 1;
  const x = i => pad.l + i * (w - pad.l - pad.r) / (n - 1);
  const y = v => pad.t + (hgt - pad.t - pad.b) * (1 - v / max);
  const path = arr => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ticks = [0, Math.round(max / 2), max];
  const day = i => { const d = new Date(NOW); d.setDate(d.getDate() - (n - 1 - i)); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
  const hits = opened.map((v, i) => `<rect x="${x(i) - 8}" y="${pad.t}" width="16" height="${hgt - pad.t - pad.b}" fill="transparent" data-tip="${day(i)}: ${v} opened, ${closed[i]} closed"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Bugs opened and closed per day, last ${n} days">
    ${ticks.map(t => `<line class="grid-l" x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
    ${[0, Math.floor(n / 2), n - 1].map(i => `<text x="${x(i)}" y="${hgt - 8}" text-anchor="middle">${day(i)}</text>`).join('')}
    <path d="${path(opened)}" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round"/>
    <path d="${path(closed)}" fill="none" stroke="var(--series-2)" stroke-width="2" stroke-linejoin="round" stroke-dasharray="6 3"/>
    <circle cx="${x(n - 1)}" cy="${y(opened[n - 1])}" r="4" fill="var(--series-1)" class="dot-halo" stroke-width="2"/>
    <circle cx="${x(n - 1)}" cy="${y(closed[n - 1])}" r="4" fill="var(--series-2)" class="dot-halo" stroke-width="2"/>
    <text x="${x(n - 1) + 10}" y="${y(opened[n - 1]) + 4}">Opened ${opened[n - 1]}</text>
    <text x="${x(n - 1) + 10}" y="${y(closed[n - 1]) + (Math.abs(y(closed[n - 1]) - y(opened[n - 1])) < 14 ? 18 : 4)}">Closed ${closed[n - 1]}</text>
    ${hits}
  </svg>`;
}
const trendLegend = `<div class="legend"><span><i style="background:var(--series-1)"></i>Opened (solid)</span><span><i style="background:var(--series-2)"></i>Closed (dashed)</span></div>`;
/* A clearly marked placeholder that a later part replaces. name is the data-slot value, for example "ai-panel". */
const slot = (name, text) => `<div class="slot" data-slot="${name}"><span class="slot-name">slot: ${name}</span>${text || 'Filled in by a later part of the prototype.'}</div>`;

/* Sparkline and trend for hero metrics. series is an array of numbers; direction good is 'down' or 'up'. */
function sparkline(series) {
  const w = 84, h = 34, max = Math.max(...series), min = Math.min(...series), span = Math.max(1, max - min);
  const pts = series.map((v, i) => `${(i * w / (series.length - 1)).toFixed(1)},${(h - 4 - (v - min) * (h - 8) / span).toFixed(1)}`);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="M${pts.join('L')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="3" fill="currentColor"/></svg>`;
}
function trend(delta, unit, goodWhen) {
  const dir = delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down';
  const tone = dir === 'flat' ? 'flat' : (dir === goodWhen ? 'good' : 'bad');
  const icon = dir === 'flat' ? ic.minus : dir === 'up' ? ic.arrowup : ic.arrowdown;
  const word = dir === 'flat' ? 'No change' : `${dir === 'up' ? 'Up' : 'Down'} ${Math.abs(delta)}${unit}`;
  return `<div class="trend ${tone}">${icon}<span>${word} vs last week</span></div>`;
}
/* Success animation: pulse the first panel after a save */
function flashSaved() { const p = document.querySelector('#main .panel'); if (p) { p.classList.remove('just-saved'); void p.offsetWidth; p.classList.add('just-saved'); } }

function vbars(rows, w = 520, hgt = 200) {
  const pad = { l: 32, r: 8, t: 16, b: 30 }; const max = 100;
  const bw = (w - pad.l - pad.r) / rows.length;
  const y = v => pad.t + (hgt - pad.t - pad.b) * (1 - v / max);
  return `<svg class="chart" viewBox="0 0 ${w} ${hgt}" role="img" aria-label="Pass rate per run">
    ${[0, 50, 100].map(t => `<line class="grid-l" x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}%</text>`).join('')}
    <line class="axis" x1="${pad.l}" x2="${w - pad.r}" y1="${y(80)}" y2="${y(80)}" stroke-dasharray="3 3"/><text x="${w - pad.r}" y="${y(80) - 4}" text-anchor="end">80% gate</text>
    ${rows.map((r, i) => { const bx = pad.l + i * bw + bw * 0.22, bwid = bw * 0.56, top = y(r.v); return `<path d="M${bx},${y(0)} V${top + 4} Q${bx},${top} ${bx + 4},${top} H${bx + bwid - 4} Q${bx + bwid},${top} ${bx + bwid},${top + 4} V${y(0)} Z" class="bar" data-tip="${esc(r.label)}: ${r.v}% pass"/><text x="${bx + bwid / 2}" y="${top - 5}" text-anchor="middle" class="val">${r.v}%</text><text x="${bx + bwid / 2}" y="${hgt - 10}" text-anchor="middle">${esc(r.short)}</text>`; }).join('')}
  </svg>`;
}
