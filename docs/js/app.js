/* US layoff notice index: data, filters, player and charts.
   Data files sit in data/ and are rebuilt weekly by pipeline/. */
{
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const day = s => s ? +s.slice(8, 10) + ' ' + MON[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4) : '';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const mi = s => +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1;                    // "2024-03" -> month number
const im = i => Math.floor(i / 12) + '-' + String(i % 12 + 1).padStart(2, '0');
const monthName = i => MON[i % 12] + ' ' + Math.floor(i / 12);
const sum = a => a.reduce((t, r) => t + (r.w || 0), 0);
const by = (a, key) => { const o = new Map(); for (const r of a) { const k = key(r); if (k != null) o.set(k, (o.get(k) || 0) + (r.w || 0)); } return o; };
const top = (m, n) => [...m].filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
const short = (s, n = 18) => s.length > n ? s.slice(0, n - 1) + '…' : s;

const TECH = ['Internet & marketplaces', 'Software & cloud', 'Chips & hardware', 'IT services', 'Fintech', 'Electric vehicles'];
const FIN = ['Major banks', 'Other banks', 'Mortgage & lending', 'Insurance', 'Investment & other'];
const COL = { 'Internet & marketplaces': '#7d92ff', 'Software & cloud': '#d9b25f', 'Chips & hardware': '#5fd0b3', 'IT services': '#c08cf0', 'Fintech': '#f08db5', 'Electric vehicles': '#e8825a',
  'Major banks': '#4f9bd9', 'Other banks': '#9fc3e6', 'Mortgage & lending': '#d46a6a', 'Insurance': '#a9b65c', 'Investment & other': '#b59a83' };
const GCOL = { Tech: '#7d92ff', Finance: '#d9b25f' };
const CLCOL = ['#9fc3e6', '#5fd0b3', '#a9b65c', '#d9b25f', '#e8825a', '#f08db5', '#c08cf0', '#7d92ff', '#4f9bd9', '#b59a83'];
const ROLES = { Tech: [['Software Development', 'Data & Analytics', 'IT Systems & Solutions', 'IT Infrastructure, Operations & Support'], ['Electrical Engineering', 'Project Management', 'Marketing', 'Human Resources', 'Loading & Stocking', 'Driving', 'Production & Manufacturing', 'Customer Service']],
  Finance: [['Banking & Finance', 'Insurance', 'Accounting'], ['Customer Service', 'Sales', 'Legal', 'Management']] };
const DIVERGE = [[0, '#e0575b'], [0.25, '#7a3440'], [0.5, '#121831'], [0.75, '#44539f'], [1, '#9fb0ff']];
const HEAT = [[0, '#1b2450'], [0.5, '#5468d6'], [0.8, '#b9a36e'], [1, '#ffe0a0']];

const DEF = { group: 'Tech', sector: '', state: '', company: '', from: 1988, to: 2026, gran: 'year', like: 'all', ix: 'linear', map: 'notices', mx: 'markets', view: 'surface', playMode: 'year', speed: '2.5', floor: 'party' };
const S = { ...DEF, cluster: null, pairA: 'N:Tech', pairB: 'NASDAQCOM', pairAuto: true, dimA: 'Year', dimB: 'Sector', filco: '', filBy: 'sector', filKey: '', filUnit: 'usd', filVar: 'capex', filLag: '0' };
let D = [], ST = [], COV = {}, ASOF = '', Y0 = 1988, Y1 = 2026, END = 0, shown = 50, HIRE = null, MK = null, CL = null, PRES = null;
let REC = [['1990-08', '1991-03'], ['2001-04', '2001-11'], ['2008-01', '2009-06'], ['2020-03', '2020-04']];
const SER = new Map(), RAW = new Map(), FIL = new Map(), P = { on: false, raf: 0, reveal: false, m: 0, f: 0, last: 0 };

/* ---------- Plotly helpers ---------- */
const FONT = 'Instrument Sans, sans-serif';
const LAY = (x = {}) => ({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { family: FONT, size: 13, color: '#969fc4' }, margin: { l: 54, r: 14, t: 14, b: 36 },
  hoverlabel: { bgcolor: '#11162c', bordercolor: 'rgba(160,175,255,.3)', font: { family: FONT, color: '#e4e8ff', size: 13 } },
  legend: { orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom', font: { color: '#c3c9e6' } }, ...x });
const AX = (x = {}) => ({ gridcolor: '#171d36', linecolor: '#2f3759', zerolinecolor: '#2f3759', automargin: true, ...x });
const CFG = { responsive: true, displaylogo: false, topojsonURL: new URL('topojson/', location.href).href, modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d', 'toImage'] };
const windowed = () => S.from !== Y0 || S.to !== Y1;
/* While the player or the year slider is in charge, charts are drawn only up to the month in view. */
const cutAt = () => P.reveal && P.m < END ? P.m : null;
/* Grey recession bands, as on the macro dashboard. They fill in as the player reaches them.
   Otherwise a gold band marks the years in view. */
function bands(start = '1988-01', win = true, yearly = false) {
  const c = cutAt(), lim = c == null ? null : yearly ? Math.min(END, S.to * 12 + 11) + 1 : c, out = [];
  for (const [a, b] of REC) {
    const a0 = a < start ? start : a;
    if (b < start || (lim != null && mi(a0) >= lim)) continue;
    out.push({ type: 'rect', xref: 'x', yref: 'paper', x0: a0 + '-01', x1: im(lim == null ? mi(b) + 1 : Math.min(mi(b) + 1, lim)) + '-01', y0: 0, y1: 1, fillcolor: 'rgba(228,232,255,0.08)', line: { width: 0 }, layer: 'below' });
  }
  if (!win) return out;
  if (c != null) { if (c >= mi(start)) out.push({ type: 'line', xref: 'x', yref: 'paper', x0: im(c) + '-01', x1: im(c) + '-01', y0: 0, y1: 1, line: { color: 'rgba(217,178,95,.6)', width: 1 }, layer: 'below' }); }
  else if (windowed() && S.to >= +start.slice(0, 4)) out.push({ type: 'rect', xref: 'x', yref: 'paper', x0: (S.from + '-01' < start ? start : S.from + '-01') + '-01', x1: (S.to + 1) + '-01-01', y0: 0, y1: 1, fillcolor: 'rgba(217,178,95,0.07)', line: { color: 'rgba(217,178,95,.55)', width: 1 }, layer: 'below' });
  return out;
}
/* Cut each trace off at the month in view. A see-through copy of every whole line holds the axes still,
   and a dot marks the leading end of each line. x is either dates or whole years. */
const xm = x => typeof x === 'number' ? x * 12 : mi(x);
function reveal(traces) {
  const c = cutAt();
  if (c == null) return traces;
  const shownT = [], extra = [];
  for (const t of traces) {
    let n = 0; while (n < t.x.length && xm(t.x[n]) <= c) n++;
    const cut = { ...t, x: t.x.slice(0, n), y: t.y.slice(0, n) };
    if (Array.isArray(t.customdata)) cut.customdata = t.customdata.slice(0, n);
    shownT.push(cut);
    if (t.type === 'bar' || t.visible === 'legendonly') continue;
    extra.push({ x: t.x, y: t.y, yaxis: t.yaxis, mode: 'lines', line: { width: 0 }, opacity: 0, hoverinfo: 'skip', showlegend: false });
    let k = n - 1; while (k >= 0 && t.y[k] == null) k--;
    if (k >= 0) extra.push({ x: [t.x[k]], y: [t.y[k]], yaxis: t.yaxis, mode: 'markers', marker: { size: 8, color: t.line.color, line: { color: '#04050b', width: 1.5 } }, hoverinfo: 'skip', showlegend: false });
  }
  return [...shownT, ...extra];
}
/* A line of text in the middle of a chart whose record has not begun at the month in view. */
const notYet = (startMonth, text) => { const c = cutAt(); return c != null && c < startMonth ? [{ xref: 'paper', yref: 'paper', x: .5, y: .5, text, showarrow: false, font: { size: 14, color: '#969fc4' } }] : []; };
const top1 = (c, max) => c == null ? undefined : [0, max * 1.06 || 1];
function plot(id, traces, layout, onClick) {
  const el = $(id);
  Plotly.react(el, traces, layout, CFG);
  if (onClick && !el._bound) { el._bound = true; el.on('plotly_click', e => onClick(e.points[0])); }
}
const message = (id, text) => plot(id, [], LAY({ xaxis: { visible: false }, yaxis: { visible: false }, annotations: [{ text, showarrow: false, font: { size: 15, color: '#969fc4' } }] }));

/* ---------- filters ---------- */
const inGroup = r => S.group === 'Both' || r.G === S.group;
const hit = (r, skip) => inGroup(r) && (!S.sector || r.g === S.sector) && (skip === 'state' || !S.state || r.s === S.state) && (skip === 'co' || !S.company || r.c === S.company) && (skip === 'year' || (r.y >= S.from && r.y <= S.to));
const secs = () => S.sector ? [S.sector] : S.group === 'Tech' ? TECH : S.group === 'Finance' ? FIN : [...TECH, ...FIN];
const groups = () => S.group === 'Both' ? ['Tech', 'Finance'] : [S.group];
const pick = o => { stop(); P.reveal = false; set(o); };
function set(o) {
  Object.assign(S, o);
  if (o.company && FIL.has(o.company)) { S.filBy = 'company'; S.filco = o.company; }
  if (S.from > S.to) [S.from, S.to] = [S.to, S.from];
  shown = 50; render();
}

/* ---------- series ---------- */
const roll = (v, n, mean) => v.map((_, i) => { if (i < n - 1) return null; let t = 0; for (let j = i - n + 1; j <= i; j++) { if (v[j] == null) return null; t += v[j]; } return mean ? t / n : t; });
const at = (s, i) => { const x = s.v[i - s.i0]; return x == null ? null : x; };
const lastAt = (s, i) => { for (let j = Math.min(i, s.i0 + s.v.length - 1); j >= s.i0; j--) if (s.v[j - s.i0] != null) return [j, s.v[j - s.i0]]; return null; };
const xs = s => s.v.map((_, i) => im(s.i0 + i) + '-01');
const yoy = s => s._y || (s._y = s.v.map((x, i) => { const p = s.v[i - 12]; if (x == null || p == null) return null; return s.how === 'pct' ? (x > 0 && p > 0 ? Math.log(x / p) : null) : x - p; }));
/* Correlation of yearly changes, with B shifted so that it leads A by k months. */
function corr(A, B, k) {
  const a = yoy(A), b = yoy(B), off = A.i0 - k - B.i0; let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x == null) continue; const y = b[i + off]; if (y == null) continue; n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
  if (n < 36) return null;
  const vx = sxx - sx * sx / n, vy = syy - sy * sy / n;
  return vx > 0 && vy > 0 ? { r: (sxy - sx * sy / n) / Math.sqrt(vx * vy), n } : null;
}
function best(A, B, span = 12) { let o = null; for (let k = -span; k <= span; k++) { const c = corr(A, B, k); if (c && (!o || Math.abs(c.r) > Math.abs(o.r))) o = { ...c, k }; } return o; }

function buildSeries() {
  const i0 = mi('1988-01'), n = mi(ASOF.slice(0, 7)) - i0 + 1;
  const notices = (id, name, test) => { const m = new Array(n).fill(0); for (const r of D) if (test(r)) m[mi(r.d) - i0] += r.w || 0; SER.set(id, { id, name, group: 'Layoff notices', unit: 'workers, past 12 months', how: 'pct', i0, v: roll(m, 12), monthly: m }); };
  notices('N:Tech', 'Tech layoff notices', r => r.G === 'Tech'); notices('N:Finance', 'Finance layoff notices', r => r.G === 'Finance');
  [...TECH, ...FIN].forEach(g => notices('N:' + g, 'Notices, ' + g.toLowerCase(), r => r.g === g));
  if (HIRE) {
    const j0 = mi(HIRE.info.months[0]);
    SER.set('P:All', { id: 'P:All', name: 'Job postings, all jobs', group: 'Job postings', unit: 'Feb 2020 = 100', how: 'pct', i0: j0, v: HIRE.info.all });
    for (const [name, o] of HIRE.roles) SER.set('P:' + name, { id: 'P:' + name, name: 'Job postings, ' + name.toLowerCase(), group: 'Job postings', unit: 'Feb 2020 = 100', how: 'pct', i0: j0, v: o.v });
  }
  if (!MK) return;
  for (const o of MK.series) {
    const s = { id: o.id, name: o.name, group: o.group, unit: o.unit, how: o.how, i0: mi(o.start), v: o.v };
    if (o.group === 'Hiring survey') { RAW.set(o.id, s); SER.set(o.id, { ...s, name: o.name + ', 12-month average', v: roll(o.v, 12, true) }); } else SER.set(o.id, s);
  }
  /* Upper-hand score: where hires, openings and quits per layoff sit in each industry's own record. */
  for (const [G, code, label] of [['Tech', '5100', 'information industry'], ['Finance', '5200', 'finance and insurance']]) {
    const g = k => SER.get('JTU' + code + k), H = g('HIL'), L = g('LDL'), J = g('JOL'), Q = g('QUL');
    if (!H || !L || !J || !Q) continue;
    const per = a => a.v.map((x, i) => { const l = at(L, a.i0 + i); return x == null || !l ? null : x / l; });
    const rank = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return a.map(x => { if (x == null) return null; let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; s[m] <= x ? lo = m + 1 : hi = m; } return 100 * (lo - 0.5) / s.length; }); };
    const ratios = [per(H), per(J), per(Q)], ranks = ratios.map(rank);
    const score = ranks[0].map((x, i) => ranks.some(r => r[i] == null) ? null : (ranks[0][i] + ranks[1][i] + ranks[2][i]) / 3);
    SER.set('PW:' + G, { id: 'PW:' + G, name: 'Upper-hand score, ' + label, group: 'Upper hand', unit: '0 to 100', how: 'diff', i0: H.i0, v: score });
    SER.set('HL:' + G, { id: 'HL:' + G, name: 'Hires for each layoff, ' + label, group: 'Upper hand', unit: 'ratio', how: 'pct', i0: H.i0, v: ratios[0], open: ratios[1], quit: ratios[2] });
  }
}

/* ---------- charts ---------- */
function stats(R) {
  const A = D.filter(r => hit(r, 'year')), back = n => (+ASOF.slice(0, 4) - n) + ASOF.slice(4);
  const n1 = sum(A.filter(r => r.d > back(1) && r.d <= ASOF)), n2 = sum(A.filter(r => r.d > back(2) && r.d <= back(1))), ch = n2 ? (n1 / n2 - 1) * 100 : null;
  const big = R.reduce((m, r) => (r.w || 0) > (m ? m.w || 0 : 0) ? r : m, null), span = S.from === S.to ? S.from : S.from + ' to ' + S.to;
  $('stats').innerHTML = [[fmt(sum(R)), 'workers, ' + span], [fmt(R.length), 'notices'], [fmt(new Set(R.map(r => r.c)).size), 'companies'],
    [fmt(n1), 'workers, last 12 months' + (ch == null ? '' : `, ${ch < 0 ? 'down' : 'up'} ${Math.abs(ch).toFixed(0)}% on the year before`)],
    [big ? fmt(big.w) : '0', 'largest single notice' + (big ? `: ${esc(big.c)}, ${big.s}, ${big.y}` : '')]].map(x => `<div class="stat"><b>${x[0]}</b>${x[1]}</div>`).join('');
}

const verdict = v => v >= 60 ? "Employees' market" : v <= 40 ? "Employers' market" : 'Balanced';
function gauges() {
  const end = mi(S.to + '-12');
  $('gauges').innerHTML = ['Tech', 'Finance'].map(G => {
    const s = SER.get('PW:' + G), h = SER.get('HL:' + G), now = s && lastAt(s, end);
    if (!now) return `<div class="gauge"><div class="who">${G}</div><p>The hiring survey starts in December 2000, so there is no score for this period.</p></div>`;
    const [i, v] = now, r = at(h, i), r0 = at(h, i - 12), o = h.open[i - h.i0], q = h.quit[i - h.i0];
    return `<div class="gauge"><div class="who" style="color:${GCOL[G]}">${G}: ${verdict(v)}</div><div class="score"><b>${v.toFixed(0)}</b>out of 100, ${monthName(i)}</div>
      <div class="meter"><i style="left:${v.toFixed(1)}%"></i></div><div class="ends"><span>Employers hold the cards</span><span>Employees hold the cards</span></div>
      <p><b>${r.toFixed(1)}</b> hires for each layoff${r0 ? ` (${r0.toFixed(1)} a year earlier)` : ''}, <b>${o.toFixed(1)}</b> open jobs and <b>${q.toFixed(1)}</b> people quitting by choice.</p></div>`;
  }).join('');
}
function pPower() {
  const tr = ['Tech', 'Finance'].map(G => { const s = SER.get('PW:' + G); return s && { x: xs(s), y: s.v, name: G, mode: 'lines', line: { color: GCOL[G], width: 2.2 }, hovertemplate: '%{y:.0f}' }; }).filter(Boolean);
  const zone = (y0, y1, c) => ({ type: 'rect', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0, y1, fillcolor: c, line: { width: 0 }, layer: 'below' });
  plot('pPower', reveal(tr), LAY({ hovermode: 'x unified', shapes: [zone(60, 100, 'rgba(95,208,179,0.07)'), zone(0, 40, 'rgba(212,106,106,0.08)'), ...bands('2001-11')],
    annotations: [{ xref: 'paper', x: 0.01, y: 96, text: "Employees' market", showarrow: false, xanchor: 'left', font: { size: 12, color: '#5fd0b3' } }, { xref: 'paper', x: 0.01, y: 4, text: "Employers' market", showarrow: false, xanchor: 'left', font: { size: 12, color: '#d98a8a' } }, ...notYet(mi('2001-11'), 'The hiring survey begins in 2001')],
    xaxis: AX({ type: 'date', hoverformat: '%b %Y' }), yaxis: AX({ range: [0, 100], fixedrange: true }) }));
}
function pRatio() {
  const tr = ['Tech', 'Finance'].map(G => { const s = SER.get('HL:' + G); return s && { x: xs(s), y: s.v, name: G, mode: 'lines', line: { color: GCOL[G], width: 2.2 }, hovertemplate: '%{y:.1f} hires for each layoff' }; }).filter(Boolean);
  plot('pRatio', reveal(tr), LAY({ hovermode: 'x unified', shapes: bands('2001-11'), annotations: notYet(mi('2001-11'), 'The hiring survey begins in 2001'), xaxis: AX({ type: 'date', hoverformat: '%b %Y' }), yaxis: AX({ rangemode: 'tozero', fixedrange: true }) }));
}

function pIndex() {
  const one = G => { const s = SER.get('N:' + G), b = at(s, mi('2023-12'));
    return { x: xs(s), y: s.v.map(x => x == null || (S.ix === 'log' && !x) ? null : x / b * 100), customdata: s.v, name: G, mode: 'lines', line: { color: GCOL[G], width: 2.4 }, fill: S.ix === 'log' ? 'none' : 'tozeroy', fillcolor: GCOL[G] + '14', hovertemplate: '%{y:.0f} (%{customdata:,} workers)' }; };
  plot('pIndex', reveal([one('Tech'), one('Finance')]), LAY({ hovermode: 'x unified', uirevision: S.ix, shapes: bands(),
    xaxis: AX({ type: 'date', hoverformat: '12 months to %b %Y', rangeslider: { visible: true, thickness: .09, bgcolor: '#0a0e1d' },
      rangeselector: { visible: innerWidth > 600, x: 1, xanchor: 'right', y: 1.02, yanchor: 'bottom', bgcolor: '#0a0e1d', activecolor: '#6d5a30', bordercolor: '#2f3759', borderwidth: 1, font: { color: '#e4e8ff' }, buttons: [{ count: 5, step: 'year', stepmode: 'backward', label: '5y' }, { count: 10, step: 'year', stepmode: 'backward', label: '10y' }, { step: 'all', label: 'All' }] } }),
    yaxis: AX({ type: S.ix, title: { text: '2023 = 100' }, fixedrange: true }) }));
}

function pTime() {
  const same = S.like === 'same', A = D.filter(r => hit(r, 'year') && (!same || ['GA', 'IL', 'OR'].includes(r.s)));
  const key = r => S.gran === 'year' ? r.y + '-01-01' : S.gran === 'month' ? r.d.slice(0, 7) + '-01' : r.y + '-' + String(Math.floor((+r.d.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0') + '-01';
  const x = [], step = S.gran === 'year' ? 12 : S.gran === 'quarter' ? 3 : 1;
  for (let y = Y0; y <= Y1; y++) for (let m = 1; m <= 12; m += step) x.push(y + '-' + String(m).padStart(2, '0') + '-01');
  const lab = d => S.gran === 'year' ? d.slice(0, 4) : S.gran === 'quarter' ? 'Q' + ((+d.slice(5, 7) + 2) / 3) + ' ' + d.slice(0, 4) : MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
  const cy = cutAt() == null ? null : S.to, yr = d => +d.slice(0, 4), tot = x.map(() => 0);     // cy: last year drawn while the player runs
  const T = secs().map(g => { const m = by(A.filter(r => r.g === g), key); x.forEach((d, i) => { tot[i] += m.get(d) || 0; });
    return { type: 'bar', name: g, x, y: x.map(d => cy != null && yr(d) > cy ? 0 : m.get(d) || 0), customdata: x.map(lab), marker: { color: COL[g], line: { width: 0 }, opacity: x.map(d => yr(d) >= S.from && yr(d) <= S.to ? 1 : cy != null ? .55 : .25) }, hovertemplate: '%{customdata}, ' + esc(g) + ': %{y:,}<extra></extra>' }; }).filter(t => t.y.some(v => v));
  const ys = Object.keys(COV).filter(y => cy == null || +y <= cy), cov = y => same ? Math.min(3, COV[y]) : COV[y];
  T.push({ type: 'bar', x: ys.map(y => y + '-01-01'), y: ys.map(cov), yaxis: 'y2', showlegend: false, marker: { color: '#3b456e' }, width: S.gran === 'year' ? undefined : 3e10, offset: S.gran === 'year' ? undefined : 0, hovertemplate: '%{x|%Y}: %{y} states with records<extra></extra>' });
  plot('pTime', T, LAY({ barmode: 'stack', bargap: .18, uirevision: S.gran, shapes: bands('1988-01', false, true),
    xaxis: AX({ type: 'date', anchor: 'y2', tickformat: '%Y', range: [(Y0 - 1) + '-06-01', (Y1 + 1) + '-01-15'] }), yaxis: AX({ domain: [.24, 1], title: { text: 'Workers' }, fixedrange: true, range: top1(cy, Math.max(...tot)) }), yaxis2: AX({ domain: [0, .15], title: { text: 'States' }, fixedrange: true, nticks: 3, range: top1(cy, Math.max(...Object.keys(COV).map(cov))) }) }),
  p => { const y = +String(p.x).slice(0, 4); pick(S.from === y && S.to === y ? { from: Y0, to: Y1 } : { from: y, to: y }); });
  const pre = D.filter(r => inGroup(r) && r.y < 2000);
  $('covnote').textContent = same ? 'Georgia, Illinois and Oregon are the only states with records in every year since 1989, so this view compares like with like.' : `Before 2000 there are ${pre.length} matching notices covering ${fmt(sum(pre))} workers. Until 1997 only three states' lists survive, so early bars show those states, not the country.`;
}

function pMap() {
  const L = ST.filter(s => s.latest), geo = { scope: 'usa', projection: { type: 'albers usa' }, bgcolor: 'rgba(0,0,0,0)', showlakes: false, showland: true, landcolor: '#080b16', subunitcolor: '#2f3759', showframe: false, showcoastlines: false };
  const edge = { line: { color: L.map(s => s.code === S.state ? '#d9b25f' : '#04050b'), width: L.map(s => s.code === S.state ? 3 : .8) } };
  const click = p => set({ state: S.state === p.location ? '' : p.location });
  if (S.map === 'postings' && HIRE) {
    const H = L.map(s => HIRE.states.get(s.code)), z = H.map(h => h ? h.now : null);
    $('mapnote').textContent = 'Job postings on Indeed for all kinds of work, with February 2020 as 100. Above 100 means more postings than before the pandemic. This layer shows the latest four weeks and does not follow the year filter.';
    plot('pMap', [{ type: 'choropleth', locationmode: 'USA-states', locations: L.map(s => s.code), z, text: L.map((s, i) => H[i] ? `${esc(s.name)}: ${H[i].now.toFixed(0)}${H[i].ago ? `, ${H[i].now >= H[i].ago ? 'up' : 'down'} ${Math.abs((H[i].now / H[i].ago - 1) * 100).toFixed(0)}% on a year ago` : ''}` : esc(s.name)), hovertemplate: '%{text}<extra></extra>',
      colorscale: DIVERGE, zmid: 100, zmin: 60, zmax: 140, colorbar: { orientation: 'h', y: -.08, thickness: 8, len: .8, outlinewidth: 0 }, marker: edge }], LAY({ margin: { l: 0, r: 0, t: 0, b: 30 }, dragmode: false, geo }), click);
    return;
  }
  const m = by(D.filter(r => hit(r, 'state')), r => r.s), z = L.map(s => m.get(s.code) || 0);
  $('mapnote').textContent = 'Workers in notices by state. Click a state to filter.';
  plot('pMap', [{ type: 'choropleth', locationmode: 'USA-states', locations: L.map(s => s.code), z: z.map(v => Math.log10(v + 1)), text: L.map((s, i) => esc(s.name) + ': ' + fmt(z[i]) + ' workers'), hovertemplate: '%{text}<extra></extra>',
    colorscale: [[0, '#121831'], [.45, '#33428f'], [.75, '#7d92ff'], [1, '#f1d28c']], zmin: 0, zmax: 5.3, colorbar: { orientation: 'h', y: -.08, thickness: 8, len: .8, tickvals: [1, 2, 3, 4, 5], ticktext: ['10', '100', '1,000', '10,000', '100,000'], outlinewidth: 0 }, marker: edge }],
  LAY({ margin: { l: 0, r: 0, t: 0, b: 30 }, dragmode: false, geo }), click);
}

function pTop() {
  const A = D.filter(r => hit(r, 'co')), t = top(by(A, r => r.c), 15).reverse(), g = new Map(A.map(r => [r.c, r.g]));
  if (!t.length) return message('pTop', 'No notices in ' + S.to);
  plot('pTop', [{ type: 'bar', orientation: 'h', y: t.map(e => e[0]), x: t.map(e => e[1]), text: t.map(e => fmt(e[1])), textposition: 'auto', insidetextfont: { color: '#04050b' }, outsidetextfont: { color: '#c3c9e6' }, cliponaxis: false, customdata: t.map(e => g.get(e[0])),
    marker: { color: t.map(e => COL[g.get(e[0])]), opacity: t.map(e => !S.company || e[0] === S.company ? 1 : .35) }, hovertemplate: '%{y}: %{x:,} workers<br>%{customdata}<extra></extra>' }],
  LAY({ margin: { l: 10, r: 20, t: 4, b: 30 }, transition: P.on ? { duration: 450, easing: 'cubic-in-out' } : undefined, xaxis: AX({ nticks: 4, fixedrange: true }), yaxis: AX({ type: 'category', fixedrange: true, gridcolor: 'rgba(0,0,0,0)' }) }),
  p => set({ company: S.company === p.y ? '' : p.y }));
}

/* ---------- pairs: layoffs against markets ---------- */
const PAIR_A = ['Layoff notices', 'Job postings', 'Hiring survey', 'Upper hand'], PAIR_B = ['Share prices', 'Liquidity', 'Credit', 'Jobs', ...PAIR_A];
function pairOptions() {
  const opts = list => list.map(g => { const o = [...SER.values()].filter(s => s.group === g); return o.length ? `<optgroup label="${g}">${o.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</optgroup>` : ''; }).join('');
  $('pairA').innerHTML = opts(PAIR_A); $('pairB').innerHTML = opts(PAIR_B);
}
function pPair() {
  const A = SER.get(S.pairA), B = SER.get(S.pairB);
  if (!A || !B) return;
  plot('pPair', reveal([{ x: xs(A), y: A.v, name: A.name, mode: 'lines', line: { color: '#7d92ff', width: 2.2 }, hovertemplate: '%{y:,.3~s}' }, { x: xs(B), y: B.v, name: B.name, yaxis: 'y2', mode: 'lines', line: { color: '#d9b25f', width: 2 }, hovertemplate: '%{y:,.4~g}' }]),
    LAY({ hovermode: 'x unified', shapes: bands(im(Math.max(mi('1989-01'), Math.min(A.i0, B.i0)))), margin: { l: 54, r: 54, t: 14, b: 36 }, xaxis: AX({ type: 'date', hoverformat: '%b %Y', range: [im(Math.max(mi('1989-01'), Math.min(A.i0, B.i0))) + '-01', ASOF] }),
      yaxis: AX({ title: { text: short(A.unit, 30), font: { color: '#7d92ff' } }, fixedrange: true }), yaxis2: AX({ overlaying: 'y', side: 'right', showgrid: false, title: { text: short(B.unit, 30), font: { color: '#d9b25f' } }, fixedrange: true }) }));
  const o = best(A, B, 12), a = A.name.split(',')[0].toLowerCase(), b = B.name.split(',')[0];
  $('pairnote').textContent = !o ? 'These two share too little history to compare.' :
    `Across ${(o.n / 12).toFixed(0)} years of overlap, the strongest link within a year either way is ${o.r.toFixed(2)}, ${o.k === 0 ? 'in the same month' : o.k > 0 ? `with ${b} moving ${o.k} months before ${a}` : `with ${a} moving ${-o.k} months before ${b}`}. ${o.r < 0 ? 'They tend to move in opposite directions.' : 'They tend to move together.'} Both are measured as change on a year earlier. A link over a handful of cycles is a pattern, not proof of cause.`;
}
function pLag() {
  const A = SER.get(S.pairA), B = SER.get(S.pairB);
  if (!A || !B) return;
  const ks = [], rs = []; for (let k = -24; k <= 24; k++) { const c = corr(A, B, k); ks.push(k); rs.push(c ? c.r : null); }
  if (rs.every(r => r == null)) return message('pLag', 'Too little shared history');
  const peak = rs.reduce((m, r, i) => r != null && Math.abs(ks[i]) <= 12 && (m < 0 || Math.abs(r) > Math.abs(rs[m])) ? i : m, -1);
  plot('pLag', [{ type: 'bar', x: ks, y: rs, marker: { color: rs.map((r, i) => i === peak ? '#f1d28c' : r < 0 ? '#d46a6a' : '#7d92ff') }, hovertemplate: '%{x} months: %{y:.2f}<extra></extra>' }],
    LAY({ margin: { l: 44, r: 10, t: 10, b: 52 }, bargap: .15, xaxis: AX({ title: { text: `← ${short(A.name.split(',')[0], 22)} first · ${short(B.name.split(',')[0], 22)} first →`, font: { size: 12 } }, fixedrange: true, dtick: 6 }), yaxis: AX({ range: [-1, 1], fixedrange: true, title: { text: 'Correlation' } }) }));
}
function pPath() {
  const A = SER.get(S.pairA), B = SER.get(S.pairB);
  if (!A || !B) return;
  const x = [], y = [], t = [], lab = [], ax = [], ay = [], c = cutAt(), end = c == null ? Math.min(mi(S.to + '-12'), END) : c;
  for (let i = Math.max(A.i0, B.i0); i <= END; i++) { const a = at(A, i), b = at(B, i); if (a == null || b == null) continue; ax.push(b); ay.push(a); if (i > end) continue; x.push(b); y.push(a); t.push(i); lab.push(monthName(i)); }
  if (x.length < 3) return message('pPath', 'No shared months up to ' + S.to);
  const n = x.length, yr = t.map(i => i % 12 === 0 && Math.floor(i / 12) % (n > 240 ? 5 : 2) === 0 ? String(Math.floor(i / 12)) : '');
  plot('pPath', [{ x, y, mode: 'lines+markers+text', text: yr, textposition: 'top center', textfont: { size: 11, color: '#969fc4' }, line: { color: 'rgba(125,146,255,.45)', width: 1.2 }, marker: { size: 4, color: t, colorscale: [[0, '#33428f'], [1, '#f1d28c']], showscale: false }, customdata: lab, hovertemplate: '%{customdata}<br>%{x:,.4~g} · %{y:,.4~g}<extra></extra>' },
    { x: [x[n - 1]], y: [y[n - 1]], mode: 'markers+text', text: [lab[n - 1]], textposition: 'middle right', textfont: { color: '#f1d28c', size: 12 }, marker: { size: 13, color: '#f1d28c', line: { color: '#04050b', width: 2 } }, hoverinfo: 'skip' },
    ...(c == null ? [] : [{ x: ax, y: ay, mode: 'markers', marker: { size: 1 }, opacity: 0, hoverinfo: 'skip' }])],
  LAY({ showlegend: false, margin: { l: 58, r: 16, t: 10, b: 46 }, xaxis: AX({ title: { text: short(B.name, 44), font: { size: 12 } }, type: B.how === 'pct' ? 'log' : 'linear', dtick: B.how === 'pct' ? 1 : undefined }), yaxis: AX({ title: { text: short(A.name, 34), font: { size: 12 } }, type: A.how === 'pct' ? 'log' : 'linear', dtick: A.how === 'pct' ? 1 : undefined }) }));
}
function pMatrix() {
  const pick = (a, b) => { S.pairAuto = false; set({ pairA: a, pairB: b }); $('pairs').scrollIntoView({ behavior: 'smooth' }); };
  const cell = { xgap: 2, ygap: 2, colorscale: DIVERGE, zmin: -1, zmax: 1, hoverongaps: false, colorbar: { thickness: 8, outlinewidth: 0, tickvals: [-1, -.5, 0, .5, 1] } };
  const lay = (l, b) => LAY({ margin: { l, r: 0, t: 6, b }, xaxis: AX({ type: 'category', tickangle: -40, fixedrange: true, gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 12 } }), yaxis: AX({ type: 'category', fixedrange: true, autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 12 } }) });
  if (S.mx === 'sectors') {
    const L = secs().map(g => SER.get('N:' + g)), z = L.map(a => L.map(b => { const c = a === b ? null : corr(a, b, 0); return c ? c.r : null; }));
    $('matrixnote').textContent = 'How closely each sector\u2019s layoffs track every other\u2019s, comparing yearly changes month by month. Blue means they rise and fall together. Click a cell to open that pair above.';
    if (L.length < 2) return message('pMatrix', 'Pick more than one sector to compare');
    return plot('pMatrix', [{ type: 'heatmap', ...cell, x: L.map(s => s.id.slice(2)), y: L.map(s => s.id.slice(2)), z, text: z.map(r => r.map(v => v == null ? '' : v.toFixed(2))), texttemplate: '%{text}', textfont: { size: 11 }, hovertemplate: '%{y} and %{x}: %{z:.2f}<extra></extra>' }], lay(10, 120),
      p => pick('N:' + p.y, 'N:' + p.x));
  }
  const cols = [...SER.values()].filter(s => ['Share prices', 'Liquidity', 'Credit', 'Jobs'].includes(s.group));
  if (!cols.length) return message('pMatrix', 'Market data is not loaded');
  if (S.mx === 'surface') {
    const A = SER.get(S.pairA), ks = []; for (let k = -24; k <= 24; k++) ks.push(k);
    const z = cols.map(b => ks.map(k => { const c = corr(A, b, k); return c ? c.r : null; }));
    $('matrixnote').textContent = `One ridge for each market measure against ${A.name.toLowerCase()}. Left to right is the gap in months: on the right, the market measure moves first. Height and colour are the strength of the link. Drag to turn it.`;
    const ax = { gridcolor: '#232b4d', color: '#969fc4', showbackground: false, zerolinecolor: '#3b456e' };
    return plot('pMatrix', [{ type: 'surface', x: ks, y: cols.map((_, i) => i), z, colorscale: DIVERGE, cmin: -1, cmax: 1, showscale: false, text: cols.map(b => ks.map(k => `${b.name}<br>${k === 0 ? 'same month' : k > 0 ? `moves ${k} months first` : `moves ${-k} months after`}`)), hovertemplate: '%{text}<br>link %{z:.2f}<extra></extra>',
      contours: { z: { show: true, usecolormap: true, highlightcolor: '#f1d28c', project: { z: false } } } }],
    LAY({ margin: { l: 0, r: 0, t: 0, b: 0 }, uirevision: 'surface', scene: { xaxis: { ...ax, title: { text: 'Months' } }, yaxis: { ...ax, title: { text: '' }, tickvals: cols.map((_, i) => i), ticktext: cols.map(b => short(b.name, 22)), tickfont: { size: 10 } }, zaxis: { ...ax, title: { text: '' }, range: [-1, 1] },
      camera: { eye: { x: 1.7, y: -1.5, z: 0.8 } }, aspectmode: 'manual', aspectratio: { x: 1.3, y: 1.5, z: 0.55 } } }));
  }
  const rows = ['N:Tech', 'N:Finance', 'P:Software Development', 'P:Banking & Finance', 'JTU5100HIL', 'JTU5100LDL', 'JTU5200HIL', 'JTU5200LDL', 'PW:Tech', 'PW:Finance'].map(id => SER.get(id)).filter(Boolean);
  const B = rows.map(a => cols.map(b => best(a, b, 12)));
  $('matrixnote').textContent = 'Each cell is the strongest link between two measures within a year either way, with the gap in months underneath (plus means the market measure moved first). Blue means they move together, red means opposite. Job postings only go back to 2020, so their links rest on a single cycle. Click a cell to open that pair above.';
  plot('pMatrix', [{ type: 'heatmap', ...cell, x: cols.map(s => short(s.name, 26)), y: rows.map(s => short(s.name, 30)), z: B.map(r => r.map(o => o ? o.r : null)), customdata: B.map((r, i) => r.map((o, j) => [rows[i].id, cols[j].id, rows[i].name, cols[j].name, o ? o.k : 0])),
    text: B.map(r => r.map(o => o ? `${o.r.toFixed(2)}<br>${o.k > 0 ? '+' : ''}${o.k}` : '')), texttemplate: innerWidth > 900 ? '%{text}' : '', textfont: { size: 10 }, hovertemplate: '%{customdata[2]}<br>%{customdata[3]}<br>link %{z:.2f}, gap %{customdata[4]} months<extra></extra>' }], lay(10, 150),
  p => pick(p.customdata[0], p.customdata[1]));
}

/* ---------- company money, added up by sector or by cluster ---------- */
const MONEY = [['debt', 'Debt raised', '#d46a6a'], ['capex', 'Capital spending', '#5fd0b3'], ['buyback', 'Share buybacks', '#f08db5'], ['cash', 'Cash held', '#d9b25f'], ['rev', 'Revenue', '#c3c9e6'], ['float', 'Market value of public shares', '#c08cf0']];
const MEASURES = [...MONEY.slice(0, 5).map(m => [m[0], m[1]]), ['w', 'Workers in layoff notices']];
const sym = (a, b) => Math.abs(a) + Math.abs(b) > 0 ? (a - b) / (Math.abs(a) + Math.abs(b)) : null;       // change between two years, from -1 to 1
function pearson(x, y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) { const a = x[i], b = y[i]; if (a == null || b == null) continue; n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b; }
  const vx = sxx - sx * sx / n, vy = syy - sy * sy / n;
  return n >= 8 && vx > 0 && vy > 0 ? { r: (sxy - sx * sy / n) / Math.sqrt(vx * vy), n } : null;
}
/* One family for each stock ticker. A company owned by another (LinkedIn, VMware) shares its owner's filings,
   so its notices are counted with the owner and the owner's money is counted once. */
let FAM = null;
function families() {
  if (FAM) return FAM;
  const total = by(D, r => r.c), sectors = new Map(), cluster = new Map(CL ? CL.cos.map(o => [o.c, o.id]) : []), tick = new Map();
  for (const r of D) { let m = sectors.get(r.c); if (!m) sectors.set(r.c, m = new Map()); m.set(r.g, (m.get(r.g) || 0) + (r.w || 0) + 1e-6); }
  for (const f of FIL.values()) { if (!tick.has(f.tk)) tick.set(f.tk, []); tick.get(f.tk).push(f); }
  FAM = [...tick.values()].filter(list => list.some(f => sectors.has(f.c))).map(list => {
    list = list.filter(f => sectors.has(f.c));
    const named = list.filter(f => f.name && f.name.toLowerCase().includes(f.c.toLowerCase().split(/[ ,/]/)[0]));
    const f = (named.length ? named : list).reduce((a, b) => (total.get(b.c) || 0) > (total.get(a.c) || 0) ? b : a);
    const g = top(sectors.get(f.c), 1)[0][0], names = new Set(list.map(x => x.c));
    return { f, names: [...names], sector: g, G: FIN.includes(g) ? 'Finance' : 'Tech', cluster: cluster.get(f.c), workers: by(D.filter(r => names.has(r.c)), r => r.y), w: sum(D.filter(r => names.has(r.c))) };
  });
  return FAM;
}
/* Add a list of families up by year. sum is in $m; share is each measure as a % of the same companies' revenue;
   d and dw are year-on-year changes, with money compared only across companies that reported in both years. */
function tally(list) {
  let y0 = 9999, y1 = 0; for (const { f } of list) { y0 = Math.min(y0, f.years[0]); y1 = Math.max(y1, f.years[f.years.length - 1]); }
  const idx = list.map(({ f }) => new Map(f.years.map((y, i) => [y, i])));
  const val = (j, k, y) => { const f = list[j].f, i = idx[j].get(y); return f[k] && i != null && f[k][i] != null ? f[k][i] : null; };
  let years = []; for (let y = y0; y <= y1; y++) years.push(y);
  const has = years.map(y => list.filter((_, j) => MONEY.some(m => val(j, m[0], y) != null)).length);
  let end = years.length; while (end > 1 && has[end - 1] < .8 * has[end - 2]) end--;       // leave out years most of the group has not reported yet
  years = years.slice(0, end);
  const o = { years, has: has.slice(0, end), sum: {}, share: {}, d: {}, w: years.map(y => list.reduce((t, m) => t + (m.workers.get(y) || 0), 0)) };
  for (const [k] of MONEY) {
    o.sum[k] = years.map(y => { let t = null; list.forEach((_, j) => { const v = val(j, k, y); if (v != null) t = (t || 0) + v; }); return t; });
    o.share[k] = years.map(y => { let a = 0, b = 0; list.forEach((_, j) => { const v = val(j, k, y), r = val(j, 'rev', y); if (v != null && r > 0) { a += v; b += r; } }); return b > 0 ? a / b * 100 : null; });
    o.d[k] = years.map((y, t) => { if (!t) return null; let a = 0, b = 0, n = 0; list.forEach((_, j) => { const v1 = val(j, k, y), v0 = val(j, k, y - 1); if (v1 != null && v0 != null) { a += v1; b += v0; n++; } }); return n ? sym(a, b) : null; });
  }
  o.dw = years.map((y, t) => t ? sym(o.w[t], o.w[t - 1]) : null);
  return o;
}
/* The sectors or clusters with at least two listed companies, for the index in view. */
function filGroups(kind) {
  const F = families().filter(x => S.group === 'Both' || x.G === S.group);
  const out = kind === 'cluster' && CL ? CL.groups.map(g => ({ key: String(g.id), label: g.label, color: CLCOL[g.id % CLCOL.length], list: F.filter(x => x.cluster === g.id) }))
    : [...TECH, ...FIN].map(g => ({ key: g, label: g, color: COL[g], list: F.filter(x => x.sector === g) }));
  return out.filter(g => g.list.length >= 2);
}
const filKind = () => S.filBy === 'cluster' && CL ? 'cluster' : 'sector';
let filSig = '';
function filControls() {
  if (!FIL.size) return;
  const co = S.filBy === 'company', G = co ? [] : filGroups(filKind());
  if (!co && !G.some(g => g.key === S.filKey)) S.filKey = (G.find(g => g.key === S.sector) || [...G].sort((a, b) => b.list.length - a.list.length)[0] || { key: '' }).key;
  const sig = S.filBy + S.group + FIL.size;
  if (sig !== filSig) {
    filSig = sig;
    $('fillab').textContent = co ? 'Company' : filKind() === 'cluster' ? 'Cluster' : 'Sector';
    $('filco').innerHTML = co ? [...FIL.keys()].sort((a, b) => a.localeCompare(b)).map(c => `<option>${esc(c)}</option>`).join('') : G.map(g => `<option value="${esc(g.key)}">${esc(g.label)} (${g.list.length})</option>`).join('');
  }
  $('filco').value = co ? S.filco : S.filKey; $('filvar').value = S.filVar;
}
const nameList = (a, n = 8) => a.slice(0, n).join(', ') + (a.length > n ? ` and ${a.length - n} more` : '');
function pFil() {
  const co = S.filBy === 'company', f = FIL.get(S.filco), g = co ? null : filGroups(filKind()).find(x => x.key === S.filKey);
  if (co ? !f : !g) return message('pFil', 'No listed companies match');
  const fam = co ? families().find(x => x.names.includes(f.c)) : null, T = tally(co ? [{ f, workers: by(D.filter(r => r.c === f.c), r => r.y) }] : g.list), share = S.filUnit === 'share', c = cutAt(), n = T.years.length;
  const line = (k, name, color, vis) => { const v = share ? T.share[k] : T.sum[k].map(x => x == null ? null : x / 1000); return v.some(x => x != null) && { x: T.years, y: v, name, yaxis: 'y2', mode: 'lines+markers', line: { color, width: 2 }, marker: { size: 5 }, visible: vis ? true : 'legendonly', hovertemplate: share ? '%{y:.1f}% of revenue' : '$%{y:,.1f}bn' }; };
  const label = co ? f.c : g.label;
  $('filingstitle').textContent = `${label}: money raised, held and spent`;
  plot('pFil', reveal([{ type: 'bar', x: T.years, y: T.w, name: 'Workers in layoff notices', marker: { color: 'rgba(125,146,255,.45)' }, hovertemplate: '%{y:,} workers' },
    ...MONEY.filter(m => !share || (m[0] !== 'rev' && m[0] !== 'float')).map(m => line(m[0], m[1], m[2], m[0] !== 'rev' && m[0] !== 'float'))].filter(Boolean)),
  LAY({ hovermode: 'x unified', margin: { l: 54, r: 54, t: 14, b: 36 }, annotations: notYet(T.years[0] * 12, `Filing figures begin in ${T.years[0]}`), xaxis: AX({ dtick: 2, tickformat: 'd', range: c == null ? undefined : [T.years[0] - .6, T.years[n - 1] + .6] }), yaxis: AX({ title: { text: 'Workers' }, fixedrange: true, rangemode: 'tozero', range: top1(c, Math.max(...T.w)) }),
    yaxis2: AX({ overlaying: 'y', side: 'right', showgrid: false, title: { text: share ? '% of revenue' : '$bn a year' }, fixedrange: true, rangemode: 'tozero' }) }));
  const whole = 'Filing figures are for whole companies worldwide and for their financial years, so they will not line up exactly with notices in single US states.';
  $('filnote').textContent = co ? `${f.c} has ${fmt(sum(D.filter(r => r.c === f.c && r.y >= T.years[0])))} workers in notices since ${T.years[0]}.${fam && fam.f.c !== f.c ? ` The money shown is ${fam.f.c}'s, which owns it.` : ''} ${whole} Click names in the legend to add revenue or market value.`
    : `${g.list.length} listed companies: ${nameList([...g.list].sort((a, b) => b.w - a.w).map(x => x.f.c))}. ${share ? 'Each measure is a share of the same companies\u2019 revenue, so the picture is like for like as companies join.' : 'Totals step up in the year a company first reports its figures, so use the like-for-like view to compare across years.'} A company owned by another is counted with its owner. ${whole}`;
}
function pFilCmp() {
  const kind = filKind(), G = filGroups(kind), share = S.filUnit === 'share', k = S.filVar, name = MEASURES.find(m => m[0] === k)[1];
  $('filcmptitle').textContent = `${name}: every ${kind} side by side`;
  if (!G.length) return message('pFilCmp', 'No listed companies match');
  const unit = k === 'w' ? (share ? 'Workers for each $bn of revenue' : 'Workers') : k === 'rev' ? (share ? 'Change on the year before, %' : '$bn') : share ? '% of revenue' : '$bn';
  const tr = G.map(g => { const T = tally(g.list), bn = T.sum.rev.map(x => x == null ? null : x / 1000);
    const y = k === 'w' ? (share ? T.w.map((w, i) => bn[i] ? w / bn[i] : null) : T.w) : k === 'rev' ? (share ? bn.map((x, i) => i && x != null && bn[i - 1] ? (x / bn[i - 1] - 1) * 100 : null) : bn) : share ? T.share[k] : T.sum[k].map(x => x == null ? null : x / 1000);
    return { x: T.years, y, name: short(g.label, 34), mode: 'lines+markers', line: { color: g.color, width: g.key === S.filKey && S.filBy !== 'company' ? 3.4 : 1.8 }, marker: { size: 4 }, hovertemplate: '%{y:,.3~g}' }; });
  plot('pFilCmp', reveal(tr), LAY({ hovermode: 'x unified', margin: { l: 58, r: 14, t: 14, b: 36 }, xaxis: AX({ dtick: 2, tickformat: 'd' }), yaxis: AX({ title: { text: unit }, fixedrange: true, type: !share && ['rev', 'cash', 'capex'].includes(k) ? 'log' : 'linear' }) }));
}
function pFilMx() {
  const kind = filKind(), G = filGroups(kind), lag = +S.filLag;
  if (!G.length) return message('pFilMx', 'No listed companies match');
  const cell = G.map(g => { const T = tally(g.list); return MONEY.map(([k]) => pearson(T.d[k].map((_, t) => T.d[k][t - lag]), T.dw)); });
  plot('pFilMx', [{ type: 'heatmap', x: MONEY.map(m => m[1]), y: G.map(g => short(g.label, 40)), z: cell.map(r => r.map(o => o ? o.r : null)), customdata: cell.map((r, i) => r.map((o, j) => [G[i].label, MONEY[j][1], o ? o.n : 0, G[i].key, MONEY[j][0]])),
    text: cell.map(r => r.map(o => o ? o.r.toFixed(2) : '')), texttemplate: '%{text}', textfont: { size: 12 }, xgap: 2, ygap: 2, colorscale: DIVERGE, zmin: -1, zmax: 1, hoverongaps: false, colorbar: { thickness: 8, outlinewidth: 0, tickvals: [-1, -.5, 0, .5, 1] },
    hovertemplate: '%{customdata[0]}<br>%{customdata[1]}: link %{z:.2f} over %{customdata[2]} yearly changes<extra></extra>' }],
  LAY({ margin: { l: 10, r: 0, t: 6, b: 70 }, xaxis: AX({ type: 'category', fixedrange: true, tickangle: -25, gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 12 } }), yaxis: AX({ type: 'category', fixedrange: true, autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 12 } }) }),
  p => set({ filBy: kind, filKey: p.customdata[3], filVar: MEASURES.some(m => m[0] === p.customdata[4]) ? p.customdata[4] : S.filVar }));
  $('filmxnote').textContent = `Each cell compares the yearly change in a money measure with the yearly change in workers given notice${lag ? ', one year later' : ' in the same year'}, for each ${kind}. Blue: they rise and fall together. Red: layoffs rise when the measure falls. Money is compared only across companies that reported in both years. There are at most ${lag ? 17 : 18} yearly changes behind each cell, so treat these as hints. Blank cells have fewer than eight. Click a cell to open that ${kind} above.`;
}

/* ---------- hiring and roles ---------- */
function pHire() {
  if (!HIRE) return message('pHire', 'Job postings data is not loaded');
  const months = HIRE.info.months.map(m => m + '-01'), tr = [], i0 = mi(HIRE.info.months[0]);
  groups().forEach(G => ROLES[G].forEach((list, hidden) => list.forEach(name => { const o = HIRE.roles.get(name); if (o && !tr.some(t => t.name === name)) tr.push({ x: months, y: o.v, name, mode: 'lines', line: { width: 2 }, visible: hidden ? 'legendonly' : true, hovertemplate: '%{y:.0f}' }); })));
  tr.forEach((t, i) => { t.line.color = Object.values(COL)[i % 11]; });
  tr.push({ x: months, y: HIRE.info.all, name: 'All jobs', mode: 'lines', line: { color: '#c3c9e6', width: 1.4, dash: 'dot' }, hovertemplate: '%{y:.0f}' });
  groups().forEach(G => { const s = SER.get('N:' + G); tr.push({ type: 'bar', x: months, y: months.map((_, k) => s.monthly[i0 + k - s.i0] || 0), name: G + ' workers in notices', yaxis: 'y2', marker: { color: GCOL[G], opacity: .28 }, hovertemplate: '%{y:,} workers' }); });
  const tall = Math.max(...months.map((_, k) => groups().reduce((t, G) => { const s = SER.get('N:' + G); return t + (s.monthly[i0 + k - s.i0] || 0); }, 0)));
  plot('pHire', reveal(tr), LAY({ hovermode: 'x unified', barmode: 'stack', shapes: bands(HIRE.info.months[0]), annotations: notYet(i0, 'Job postings begin in ' + HIRE.info.months[0].slice(0, 4)), margin: { l: 54, r: 54, t: 14, b: 36 }, xaxis: AX({ type: 'date', hoverformat: '%b %Y' }), yaxis: AX({ title: { text: 'Postings, Feb 2020 = 100' }, fixedrange: true }), yaxis2: AX({ overlaying: 'y', side: 'right', showgrid: false, title: { text: 'Workers in notices' }, fixedrange: true, range: top1(cutAt(), tall) }) }));
}
function pRoles() {
  if (!HIRE) return message('pRoles', 'Job postings data is not loaded');
  const mine = new Set(groups().flatMap(G => ROLES[G].flat())), rows = [];
  for (const [name, o] of HIRE.roles) { const n = o.v.length, now = o.v[n - 1], ago = o.v[n - 13]; if (now != null && ago) rows.push({ name, now, ch: (now / ago - 1) * 100, titles: o.titles }); }
  rows.sort((a, b) => a.ch - b.ch);
  plot('pRoles', [{ type: 'bar', orientation: 'h', y: rows.map(r => r.name), x: rows.map(r => r.ch), marker: { color: rows.map(r => mine.has(r.name) ? '#d9b25f' : '#3b456e') },
    customdata: rows.map(r => [r.now, r.titles]), hovertemplate: '%{y}: %{x:+.0f}% on a year ago<br>index %{customdata[0]:.0f}, Feb 2020 = 100<br>such as %{customdata[1]}<extra></extra>' }],
  LAY({ margin: { l: 10, r: 10, t: 4, b: 36 }, xaxis: AX({ ticksuffix: '%', fixedrange: true, zerolinecolor: '#969fc4' }), yaxis: AX({ type: 'category', fixedrange: true, dtick: 1, tickfont: { size: 11 }, gridcolor: 'rgba(0,0,0,0)' }) }));
}
function pKind() {
  const R = D.filter(r => hit(r, 'year')), ys = []; for (let y = Y0; y <= Y1; y++) ys.push(y);
  const kinds = [['Closure', '#d46a6a'], ['Layoff', '#7d92ff'], ['', '#3b456e']];
  const cy = cutAt() == null ? null : S.to, all = by(R, r => r.y);
  plot('pKind', kinds.map(([k, c]) => { const m = by(R.filter(r => (r.t || '') === k || (k === 'Layoff' && r.t === 'Relocation')), r => r.y); return { type: 'bar', x: ys, y: ys.map(y => cy != null && y > cy ? 0 : m.get(y) || 0), name: k ? (k === 'Closure' ? 'Site closure' : 'Layoff, site stays open') : 'Not stated', marker: { color: c, opacity: ys.map(y => y >= S.from && y <= S.to ? 1 : cy != null ? .55 : .3) }, hovertemplate: '%{y:,}' }; }),
    LAY({ barmode: 'stack', hovermode: 'x unified', margin: { l: 48, r: 10, t: 30, b: 30 }, xaxis: AX({ tickformat: 'd', fixedrange: true }), yaxis: AX({ fixedrange: true, title: { text: 'Workers' }, range: top1(cy, Math.max(...all.values(), 0)) }) }));
  const V = D.filter(r => hit(r)), n = V.filter(r => r.u).length;
  $('pdfnote').textContent = `${fmt(n)} of the ${fmt(V.length)} notices in view link to the state's copy of the original letter, which sometimes lists job titles. Open them from the table at the foot of the page. What the notices do record for many is the kind of cut, shown here by year.`;
}

/* ---------- space-time cube: the map lies flat and time rises through it ---------- */
let GEO = null;                       // null = not asked for yet, false = loading
const PARTY = { R: ['#c8473f', 'Republican'], D: ['#3d72d9', 'Democratic'] };
/* How a state voted in the latest presidential election held in or before a year. */
function voted(code, year) {
  if (!PRES) return null;
  let e = null; for (const x of PRES.el) if (x.y <= year) e = x;
  const i = PRES.ix.get(code);
  return e && i != null ? { p: e.win[i], m: e.margin[i], y: e.y } : null;
}
const INSET = { AK: [-121, 26.5], HI: [-111.5, 25.5] };
function loadGeo() {
  if (GEO !== null) return;
  GEO = false;
  Promise.all([fetch('topojson/usa_110m.json').then(r => r.json()), maybe('topojson/usa_floor.json')]).then(([t, floor]) => {
    const [sx, sy] = t.transform.scale, [tx, ty] = t.transform.translate, at = {}, used = new Set(), x = [], y = [];
    for (const g of t.objects.subunits.geometries) {
      at[g.id] = INSET[g.id] || g.properties.ct;
      if (INSET[g.id]) continue;
      (g.type === 'Polygon' ? [g.arcs] : g.arcs).flat(2).forEach(i => used.add(i < 0 ? ~i : i));
    }
    for (const i of used) { let px = 0, py = 0; for (const [dx, dy] of t.arcs[i]) { px += dx; py += dy; x.push(px * sx + tx); y.push(py * sy + ty); } x.push(null); y.push(null); }
    GEO = { at, x, y, floor };
    if (onScreen.has('pCube')) pCube();
  }).catch(() => { GEO = null; });
}
function pCube() {
  loadGeo();
  if (!GEO) return message('pCube', 'Loading the map');
  const base = Y0 - 1.5, R = D.filter(r => hit(r, 'year') && r.y <= S.to && r.w && GEO.at[r.s]), list = secs(), names = new Map(ST.map(s => [s.code, s.name]));
  const F = GEO.floor, party = S.floor === 'party' && PRES && F, v = code => party ? voted(code, S.to) : null, said = (code, o) => `${esc(names.get(code) || code)}: voted ${PARTY[o.p][1]} in ${o.y}, by ${Math.abs(o.m).toFixed(1)} points`;
  const tr = [{ type: 'scatter3d', mode: 'lines', x: GEO.x, y: GEO.y, z: GEO.x.map(v => v == null ? null : base), line: { color: party ? '#0b0f20' : '#4a5690', width: 2 }, hoverinfo: 'skip', showlegend: false },
    { type: 'scatter3d', mode: party ? 'markers+text' : 'text', x: [INSET.AK[0], INSET.HI[0]], y: [INSET.AK[1], INSET.HI[1]], z: [base, base], text: ['Alaska', 'Hawaii'], textposition: 'bottom center', textfont: { color: '#969fc4', size: 10 },
      marker: { symbol: 'square', size: 7, color: ['AK', 'HI'].map(c => v(c) ? PARTY[v(c).p][0] : '#4a5690'), opacity: .8 }, hovertext: ['AK', 'HI'].map(c => v(c) ? said(c, v(c)) : ''), hoverinfo: party ? 'text' : 'skip', showlegend: false }];
  if (party) {
    const o = F.states.map(v);
    tr.push({ type: 'mesh3d', x: F.x, y: F.y, z: F.x.map(() => base - .2), i: F.i, j: F.j, k: F.k, facecolor: F.face.map(s => o[s] ? PARTY[o[s].p][0] : '#232b4d'), opacity: .62, flatshading: true,
      lighting: { ambient: 1, diffuse: 0, specular: 0, fresnel: 0, roughness: 1 }, hoverinfo: 'skip', showlegend: false });
    const e = voted('TX', S.to);
    $('cubekey').innerHTML = `Map colours: how each state voted for president in <b>${e.y}</b>, the latest election by ${S.to}. <i style="background:${PARTY.R[0]}"></i>Republican <i style="background:${PARTY.D[0]}"></i>Democratic`;
  } else $('cubekey').textContent = PRES && F ? '' : 'Election results are not loaded, so the map is plain.';
  list.forEach((g, gi) => {
    const m = by(R.filter(r => r.g === g), r => r.s + '|' + r.y), k = [...m.keys()].map(key => key.split('|'));
    if (!k.length) return;
    tr.push({ type: 'scatter3d', mode: 'markers', name: g, x: k.map(([s]) => GEO.at[s][0] + (gi - (list.length - 1) / 2) * 0.45), y: k.map(([s]) => GEO.at[s][1]), z: k.map(([, y]) => +y),
      text: k.map(([s, y]) => `${esc(names.get(s) || s)}, ${y}<br>${esc(g)}: ${fmt(m.get(s + '|' + y))} workers`), hovertemplate: '%{text}<extra></extra>',
      marker: { color: COL[g], size: k.map(([s, y]) => Math.max(2.5, Math.min(30, Math.sqrt(m.get(s + '|' + y)) / 2.6))), opacity: .82, line: { width: 0 } } });
  });
  if (windowed()) tr.push({ type: 'mesh3d', x: [-126, -65, -65, -126], y: [23, 23, 50.5, 50.5], z: [S.to + .5, S.to + .5, S.to + .5, S.to + .5], i: [0, 0], j: [1, 2], k: [2, 3], color: '#d9b25f', opacity: .1, hoverinfo: 'skip', showlegend: false });
  const flat = { visible: false, showgrid: false, zeroline: false, showbackground: false, title: { text: '' }, showticklabels: false, showspikes: false };
  plot('pCube', tr, LAY({ margin: { l: 0, r: 0, t: 0, b: 0 }, uirevision: 'cube', legend: { orientation: 'h', x: 0, y: 1, yanchor: 'top', font: { color: '#c3c9e6' } },
    scene: { xaxis: { ...flat, range: [-126, -65] }, yaxis: { ...flat, range: [23, 50.5] }, zaxis: { range: [base - .4, Y1 + 1], dtick: 5, tick0: 1990, tickformat: 'd', title: { text: '' }, gridcolor: '#232b4d', color: '#969fc4', showbackground: false, zeroline: false },
      camera: { eye: { x: -0.9, y: -1.9, z: 0.75 }, center: { x: 0, y: 0, z: -0.2 } }, aspectmode: 'manual', aspectratio: { x: 1.7, y: 1, z: 1.25 } } }));
}

/* ---------- cross any two dimensions ---------- */
const DIMS = { Year: r => r.y, Sector: r => r.g, State: r => r.s, Company: r => r.c, City: r => r.p ? r.p + ', ' + r.s : null, 'Kind of cut': r => r.t === 'Closure' ? 'Site closure' : r.t ? 'Layoff' : 'Not stated' };
function dimKeys(name, R, n = 20, from = S.from) {
  if (name === 'Year') { const k = []; for (let y = from; y <= S.to; y++) k.push(y); return k; }
  const m = by(R, DIMS[name]);
  return name === 'Sector' ? secs().filter(g => m.get(g)) : top(m, n).map(e => e[0]);
}
function pCross() {
  /* With years on one side, the player builds the picture up year by year instead of showing one year alone. */
  const run = cutAt() != null && (S.dimA === 'Year' || S.dimB === 'Year'), from = run ? Y0 : S.from;
  const R = D.filter(r => run ? hit(r, 'year') && r.y <= S.to : hit(r)), fa = DIMS[S.dimA], fb = DIMS[S.dimB], rows = dimKeys(S.dimA, R, 20, from), cols = dimKeys(S.dimB, R, S.view === 'tree' ? 12 : 20, from);
  if (!R.length || !rows.length || !cols.length) return message('pCross', 'No notices match');
  const m = by(R, r => fa(r) + '\u0001' + fb(r)), z = rows.map(a => cols.map(b => m.get(a + '\u0001' + b) || 0));
  if (S.view === 'tree') {
    const ids = [], labels = [], parents = [], values = [], colors = [];
    rows.forEach((a, i) => { const tot = z[i].reduce((s, v) => s + v, 0); if (!tot) return; const c = COL[a] || CLCOL[i % CLCOL.length];
      ids.push('r' + i); labels.push(String(a)); parents.push(''); values.push(tot); colors.push(c);
      cols.forEach((b, j) => { if (z[i][j]) { ids.push('r' + i + 'c' + j); labels.push(String(b)); parents.push('r' + i); values.push(z[i][j]); colors.push(c); } }); });
    return plot('pCross', [{ type: 'treemap', ids, labels, parents, values, branchvalues: 'total', marker: { colors, line: { color: '#04050b', width: 1 } }, textinfo: 'label+value', texttemplate: '%{label}<br>%{value:,}', hovertemplate: '%{label}: %{value:,} workers<extra></extra>', tiling: { pad: 2 }, pathbar: { visible: true, textfont: { color: '#e4e8ff' } }, textfont: { color: '#04050b', family: FONT } }],
      LAY({ margin: { l: 0, r: 0, t: 26, b: 0 }, uirevision: S.dimA + S.dimB }));
  }
  const every = k => Math.ceil(k.length / 10), tv = k => k.map((_, i) => i).filter(i => i % every(k) === 0), tt = k => k.filter((_, i) => i % every(k) === 0).map(v => short(String(v), 20)), idx = k => k.map((_, i) => i);
  if (S.view === 'surface') {
    if (rows.length < 2 || cols.length < 2) return message('pCross', run ? 'The surface starts once there are two years to join' : 'A surface needs at least two rows and two columns. Widen the years or filters.');
    const ax = { gridcolor: '#232b4d', color: '#969fc4', showbackground: false, title: { text: '' }, tickfont: { size: 10 } };
    return plot('pCross', [{ type: 'surface', x: idx(cols), y: idx(rows), z, colorscale: HEAT, showscale: false, text: rows.map(a => cols.map(b => `${a} · ${b}`)), hovertemplate: '%{text}<br>%{z:,} workers<extra></extra>', contours: { z: { show: true, usecolormap: true, highlightcolor: '#f1d28c', project: { z: false } } } }],
      LAY({ margin: { l: 0, r: 0, t: 0, b: 0 }, uirevision: S.dimA + S.dimB, scene: { xaxis: { ...ax, tickvals: tv(cols), ticktext: tt(cols), nticks: 12 }, yaxis: { ...ax, tickvals: tv(rows), ticktext: tt(rows) }, zaxis: { ...ax, title: { text: 'Workers' } }, camera: { eye: { x: 1.6, y: -1.7, z: 0.9 } }, aspectmode: 'manual', aspectratio: { x: 1.5, y: 1.3, z: 0.6 } } }));
  }
  plot('pCross', [{ type: 'heatmap', x: cols.map(String), y: rows.map(String), z: z.map(r => r.map(v => v ? Math.log10(v) : null)), customdata: z, colorscale: HEAT, zmin: 1, zmax: 4, xgap: 1, ygap: 2, hoverongaps: false, colorbar: { thickness: 8, tickvals: [1, 2, 3, 4], ticktext: ['10', '100', '1,000', '10,000'], outlinewidth: 0 }, hovertemplate: '%{y} · %{x}: %{customdata:,} workers<extra></extra>' }],
    LAY({ margin: { l: 10, r: 0, t: 4, b: 40 }, xaxis: AX({ type: 'category', fixedrange: true, gridcolor: 'rgba(0,0,0,0)', tickangle: S.dimB === 'Year' ? 0 : -40, nticks: 14 }), yaxis: AX({ type: 'category', fixedrange: true, dtick: 1, autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 12 } }) }),
  p => { const o = {}; [[S.dimA, p.y], [S.dimB, p.x]].forEach(([d, v]) => { if (d === 'Year') { o.from = +v; o.to = +v; } if (d === 'Company') o.company = v; if (d === 'State') o.state = v; if (d === 'Sector') o.sector = v; }); if (Object.keys(o).length) ('from' in o ? pick : set)(o); });
}

/* ---------- clusters ---------- */
function pClus() {
  if (!CL) return message('pClus', 'Cluster data is not loaded');
  const shownCo = CL.cos.filter(o => (S.group === 'Both' || o.G === S.group) && (!S.sector || o.g === S.sector) && o.first <= S.to);
  $('clusternote').textContent = `${CL.info.companies} companies with at least ${CL.info.min_workers} workers in notices, sorted into ${CL.info.clusters} groups by when they cut, how large the cuts were and how widely they filed. Each bubble is a company, sized by its total. During play, a company appears in the year of its first notice. Click a bubble to filter to it, or a card to pick out its group.`;
  plot('pClus', CL.groups.map(g => { const m = shownCo.filter(o => o.id === g.id);
    return { x: m.map(o => o.yr), y: m.map(o => o.mid), name: g.label, mode: 'markers', text: m.map(o => `${esc(o.c)}<br>${fmt(o.w)} workers in ${o.n} notices, ${o.s} state${o.s > 1 ? 's' : ''}<br>${esc(g.label)}`), customdata: m.map(o => o.c), hovertemplate: '%{text}<extra></extra>',
      marker: { color: CLCOL[g.id % CLCOL.length], size: m.map(o => Math.max(6, Math.sqrt(o.w) / 3.2)), opacity: S.cluster == null || S.cluster === g.id ? .8 : .12, line: { color: m.map(o => o.c === S.company ? '#fff' : '#04050b'), width: m.map(o => o.c === S.company ? 2.5 : 1) } } }; }),
  LAY({ showlegend: false, hovermode: 'closest', margin: { l: 58, r: 10, t: 10, b: 44 }, shapes: bands('1988-01', false, true).map(s => ({ ...s, x0: +s.x0.slice(0, 4) + (+s.x0.slice(5, 7) - 1) / 12, x1: +s.x1.slice(0, 4) + (+s.x1.slice(5, 7) - 1) / 12 })),
    xaxis: AX({ title: { text: 'Middle year of its layoffs, weighted by workers' }, range: [Y0, Y1 + 1], tickformat: 'd' }), yaxis: AX({ type: 'log', dtick: 1, title: { text: 'Typical notice, workers' } }) }),
  p => set({ company: S.company === p.customdata ? '' : p.customdata, group: 'Both', sector: '' }));
  $('cards').innerHTML = CL.groups.map(g => `<button class="card" data-id="${g.id}" aria-pressed="${S.cluster === g.id}"><b><i style="background:${CLCOL[g.id % CLCOL.length]}"></i>${esc(g.label)}</b><span>${g.n} companies, ${fmt(g.w)} workers. ${g.tech} tech, ${g.fin} finance.</span><span>${g.top.map(esc).join(', ')}</span></button>`).join('');
}

function pDots() {
  const c = cutAt(), A = D.filter(r => r.w && (c == null ? hit(r) : hit(r, 'year') && r.y <= S.to));
  const big = c == null ? 0 : Math.max(1, ...D.filter(r => hit(r, 'year')).map(r => r.w || 0));
  plot('pDots', secs().map(g => { const a = A.filter(r => r.g === g); return { type: 'scattergl', mode: 'markers', name: g, x: a.map(r => r.d), y: a.map(r => r.w), text: a.map(r => `${esc(r.c)}<br>${esc(r.p ? r.p + ', ' : '')}${r.s}<br>${fmt(r.w)} workers, ${day(r.d)}`), marker: { color: COL[g], size: a.map(r => Math.max(5, Math.min(26, Math.sqrt(r.w) / 2.2))), opacity: .65, line: { width: 0 } }, hovertemplate: '%{text}<extra></extra>' }; }).filter(t => t.x.length),
    LAY({ hovermode: 'closest', shapes: bands('1988-01', false, true), xaxis: AX({ type: 'date', range: c == null ? undefined : [Y0 + '-06-01', (Y1 + 1) + '-03-01'] }), yaxis: AX({ type: 'log', title: { text: 'Workers' }, tickvals: [1, 10, 100, 1000, 10000], ticktext: ['1', '10', '100', '1,000', '10,000'], range: c == null ? undefined : [-0.15, Math.log10(big) + .25] }) }));
}

function rows(R) {
  $('count').textContent = fmt(R.length) + (R.length === 1 ? ' notice matches' : ' notices match') + ' the filters above. A blank worker count means the notice gave none.';
  const same = r => r.f.toLowerCase().replace(/[.,]|\b(inc|llc|corp|corporation|co|company|ltd)\b/g, '').trim() === r.c.toLowerCase();
  $('rows').innerHTML = R.slice(0, shown).map(r => `<tr><td class="d">${day(r.d)}</td><td>${esc(r.c)}${r.f && !same(r) ? `<small>Filed as ${esc(r.f)}</small>` : ''}</td><td class="n">${r.w == null ? '' : fmt(r.w)}</td><td>${r.s}</td><td>${esc(r.p)}</td><td class="d">${day(r.e)}</td><td>${esc(r.g)}</td><td>${r.u && /^https:\/\//.test(r.u) ? `<a href="${esc(r.u)}" target="_blank" rel="noopener">Letter</a>` : ''}</td></tr>`).join('');
  $('more').hidden = R.length <= shown;
}

/* ---------- drawing only what is on screen ---------- */
/* While the player runs, 'line' charts are redrawn every month and 'light' charts every year; the rest wait until play stops. */
const CHARTS = [
  ['pPower', pPower, 'line'], ['pRatio', pRatio, 'line'], ['pIndex', pIndex, 'line'], ['pTime', pTime, 'light'], ['pMap', pMap, 'light'], ['pTop', pTop, 'light'],
  ['pPair', pPair, 'line'], ['pLag', pLag, ''], ['pPath', pPath, 'line'], ['pMatrix', pMatrix, ''], ['pFil', pFil, 'light'], ['pFilCmp', pFilCmp, 'light'], ['pFilMx', pFilMx, ''], ['pHire', pHire, 'line'], ['pRoles', pRoles, ''], ['pKind', pKind, 'light'],
  ['pCube', pCube, 'light'], ['pCross', pCross, 'light'], ['pClus', pClus, 'light'], ['pDots', pDots, 'light']];
const onScreen = new Set(), stale = new Set();
const watcher = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return onScreen.delete(e.target.id);
  onScreen.add(e.target.id);
  if (stale.delete(e.target.id)) CHARTS.find(c => c[0] === e.target.id)[1]();
}), { rootMargin: '250px' });
function draw(level) {                // level: undefined = everything, 'year' or 'month' = a player step
  for (const [id, fn, mode] of CHARTS) {
    if ($(id).closest('[hidden]')) continue;
    if (level && (!mode || (level === 'month' && mode !== 'line'))) continue;
    if (!onScreen.has(id)) { stale.add(id); continue; }
    fn();
  }
}
function controls() {
  document.querySelectorAll('.seg').forEach(s => s.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(S[s.dataset.k]) === b.dataset.v)));
  const list = S.group === 'Finance' ? FIN : S.group === 'Tech' ? TECH : [...TECH, ...FIN];
  $('sector').innerHTML = '<option value="">All sectors</option>' + list.map(x => `<option>${esc(x)}</option>`).join('');
  $('sector').value = S.sector; $('state').value = S.state; $('company').value = S.company; $('from').value = S.from; $('to').value = S.to;
  $('scrub').value = S.to; $('playyear').textContent = windowed() ? (S.from === S.to || S.from === Y0 ? S.to : S.from + '–' + S.to) : 'All';
  $('play').textContent = P.on ? 'Pause' : 'Play through time'; $('play').setAttribute('aria-pressed', P.on);
  $('pairA').value = S.pairA; $('pairB').value = S.pairB; $('dimA').value = S.dimA; $('dimB').value = S.dimB; filControls();
}
function render(level) {
  if (S.pairAuto) { S.pairA = 'N:' + (S.group === 'Finance' ? 'Finance' : 'Tech'); S.pairB = S.group === 'Finance' && SER.has('NASDAQBANK') ? 'NASDAQBANK' : SER.has('NASDAQCOM') ? 'NASDAQCOM' : S.pairB; }
  controls();
  const R = D.filter(r => hit(r));
  stats(R); gauges(); draw(level);
  if (!level) rows(R);
}

/* ---------- player ---------- */
/* The player moves a month at a time so lines draw in smoothly; year-by-year charts change when the year does.
   A year takes 1.3 seconds at normal speed. When it reaches today it rests, then shows every year again. */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function showYear(y) { P.reveal = true; P.m = Math.min(END, y * 12 + 11); S.to = y; S.from = S.playMode === 'year' ? y : Y0; }
function stop() { if (!P.on) return; P.on = false; cancelAnimationFrame(P.raf); }
function frame(now) {
  if (!P.on) return;
  P.raf = requestAnimationFrame(frame);
  P.f += Math.min(250, now - P.last) / (1300 / +S.speed) * 12; P.last = now;
  if (P.f > END + 18) { stop(); P.reveal = false; S.from = Y0; S.to = Y1; render(); return; }
  const m = Math.min(END, Math.floor(P.f));
  if (m === P.m) return;
  P.m = m;
  const y = Math.floor(m / 12);
  if (y === S.to) return draw('month');
  const w = G => sum(D.filter(r => inGroup(r) && r.y === G));
  if (window.Sky && w(y) > 1.6 * w(y - 1) && w(y) > 5000) Sky.burst();
  S.to = y; S.from = S.playMode === 'year' ? y : Y0; render('year');
}
function play() {
  if (P.on) { stop(); render(); return; }
  if (cutAt() == null) { P.reveal = true; P.m = Y0 * 12; S.to = Y0; S.from = Y0; }
  P.on = true; P.f = P.m; P.last = performance.now();
  render('year');
  P.raf = requestAnimationFrame(frame);
}

/* ---------- start ---------- */
const need = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); });
const maybe = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
Promise.all([need('data/notices.json'), need('data/meta.json'), maybe('data/clusters.json'), maybe('data/hiring.json'), maybe('data/markets.json'), maybe('data/filings.json'), maybe('data/president.json')]).then(([n, m, cl, hi, mk, fil, pres]) => {
  ASOF = m.find(x => x.k === 'asof').v; Y1 = +ASOF.slice(0, 4); DEF.to = S.to = Y1; END = mi(ASOF.slice(0, 7));
  D = n; D.forEach(r => { r.y = +r.d.slice(0, 4); r.G = FIN.includes(r.g) ? 'Finance' : 'Tech'; });
  m.filter(x => x.k === 'cov').forEach(x => { COV[x.y] = x.v; }); ST = m.filter(x => x.k === 'state');
  if (cl) CL = { info: cl.find(x => x.k === 'info'), groups: cl.filter(x => x.k === 'cluster'), cos: cl.filter(x => x.k === 'co') };
  if (hi) HIRE = { info: hi.find(x => x.k === 'info'), roles: new Map(hi.filter(x => x.k === 'role').map(x => [x.name, x])), states: new Map(hi.filter(x => x.k === 'state').map(x => [x.code, x])) };
  if (mk) { MK = { info: mk.find(x => x.k === 'info'), series: mk.filter(x => x.k === 'series') }; if (MK.info.recessions) REC = MK.info.recessions.filter(s => s[1] >= '1988-01'); }
  if (fil) fil.filter(x => x.k === 'co').forEach(x => FIL.set(x.c, x));
  if (pres) { const info = pres.find(x => x.k === 'info'); PRES = { ix: new Map(info.states.map((c, i) => [c, i])), el: pres.filter(x => x.k === 'election').sort((a, b) => a.y - b.y) }; }
  if (!PRES) document.querySelector('[data-k=floor]').hidden = true;
  buildSeries();

  $('state').innerHTML = '<option value="">All states</option>' + ST.filter(s => s.latest).map(s => `<option value="${s.code}">${esc(s.name)}</option>`).join('');
  const years = []; for (let y = Y0; y <= Y1; y++) years.push(`<option>${y}</option>`);
  $('from').innerHTML = $('to').innerHTML = years.join(''); $('scrub').min = Y0; $('scrub').max = Y1; $('scrub').step = 1;
  $('cos').innerHTML = [...new Set(D.map(r => r.c))].sort((a, b) => a.localeCompare(b)).map(c => `<option value="${esc(c)}">`).join('');
  $('dimA').innerHTML = $('dimB').innerHTML = Object.keys(DIMS).map(d => `<option>${d}</option>`).join('');
  pairOptions();
  if (FIL.size) { $('filings').hidden = false; $('filvar').innerHTML = MEASURES.map(m => `<option value="${m[0]}">${m[1]}</option>`).join(''); S.filco = FIL.has('Amazon') ? 'Amazon' : FIL.keys().next().value; if (!CL) document.querySelector('[data-k=filBy] [data-v=cluster]').hidden = true; }
  else document.querySelector('nav a[href="#filings"]').hidden = true;
  if (!SER.has('PW:Tech')) $('power').hidden = true;
  if (!MK) { $('pairs').hidden = true; S.mx = 'sectors'; document.querySelectorAll('[data-k=mx] button:not([data-v=sectors])').forEach(b => { b.hidden = true; }); }
  if (!HIRE) { $('hiring').hidden = true; document.querySelector('[data-k=map]').hidden = true; }
  $('srows').innerHTML = ST.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.status)}</td><td class="d">${s.first ? s.first.slice(0, 4) : ''}</td><td class="d">${day(s.latest)}</td><td>${/^https:\/\//.test(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Open</a>` : ''}</td></tr>`).join('');

  const last12 = G => { const a = D.filter(r => r.G === G), b = k => (+ASOF.slice(0, 4) - k) + ASOF.slice(4), x = sum(a.filter(r => r.d > b(1) && r.d <= ASOF)), y = sum(a.filter(r => r.d > b(2) && r.d <= b(1))); return [fmt(x), (x < y ? 'down ' : 'up ') + Math.abs((x / y - 1) * 100).toFixed(0) + '%']; };
  const t = last12('Tech'), f = last12('Finance'), pw = ['Tech', 'Finance'].map(G => { const s = SER.get('PW:' + G), v = s && lastAt(s, 1e9); return v ? `${G === 'Tech' ? "tech's wider industry" : 'finance'} is ${v[1] >= 60 ? "an employees' market" : v[1] <= 40 ? "an employers' market" : 'balanced'}` : ''; }).filter(Boolean);
  $('lede').innerHTML = `In the last 12 months US tech employers gave notice to <b>${t[0]}</b> workers, ${t[1]} on the year before. Finance gave notice to <b>${f[0]}</b>, ${f[1]}.${pw.length ? ` On the official hiring survey, ${pw.join(' and ')}.` : ''}`;
  $('foot').textContent = `US layoff notice index. Notices to ${day(ASOF)}. Check the state's own page before relying on any one notice.`;

  document.querySelectorAll('.seg button').forEach(b => { b.onclick = () => {
    const k = b.parentNode.dataset.k, o = { [k]: b.dataset.v };
    if (k === 'group') { o.sector = ''; o.company = ''; }
    if (k === 'playMode' && windowed()) { o.from = b.dataset.v === 'year' ? S.to : Y0; }
    set(o);
  }; });
  ['sector', 'state'].forEach(k => { $(k).onchange = e => set({ [k]: e.target.value }); });
  ['from', 'to'].forEach(k => { $(k).onchange = e => pick({ [k]: +e.target.value }); });
  $('company').onchange = e => {
    const v = e.target.value.trim().toLowerCase();
    if (!v) return set({ company: '' });
    const h = D.find(r => r.c.toLowerCase() === v) || D.find(r => r.c.toLowerCase().startsWith(v)) || D.find(r => r.c.toLowerCase().includes(v));
    if (!h) { e.target.setCustomValidity('No company matches'); e.target.reportValidity(); e.target.setCustomValidity(''); return; }
    set({ company: h.c, sector: '', group: S.group === 'Both' || S.group === h.G ? S.group : h.G });
  };
  $('reset').onclick = () => { S.pairAuto = true; pick({ ...DEF, group: S.group, speed: S.speed, playMode: S.playMode, floor: S.floor, cluster: null }); };
  $('more').onclick = () => { shown += 50; rows(D.filter(r => hit(r))); };
  $('play').onclick = play;
  $('scrub').oninput = e => { stop(); showYear(+e.target.value); render('year'); };
  $('scrub').onchange = () => render();
  $('pairA').onchange = e => { S.pairAuto = false; set({ pairA: e.target.value }); };
  $('pairB').onchange = e => { S.pairAuto = false; set({ pairB: e.target.value }); };
  $('dimA').onchange = e => set({ dimA: e.target.value, dimB: e.target.value === S.dimB ? Object.keys(DIMS).find(d => d !== e.target.value) : S.dimB });
  $('dimB').onchange = e => set({ dimB: e.target.value, dimA: e.target.value === S.dimA ? Object.keys(DIMS).find(d => d !== e.target.value) : S.dimA });
  $('filco').onchange = e => set(S.filBy === 'company' ? { filco: e.target.value } : { filKey: e.target.value });
  $('filvar').onchange = e => set({ filVar: e.target.value });
  $('cards').onclick = e => { const c = e.target.closest('.card'); if (c) set({ cluster: S.cluster === +c.dataset.id ? null : +c.dataset.id }); };

  CHARTS.forEach(c => { stale.add(c[0]); watcher.observe($(c[0])); });
  render();
  if (!calm) play();                  // start the run through time straight away, on fast

  if (window.Sky) {
    const thin = (v, n = 90) => { const a = v.filter(x => x != null), k = Math.max(1, Math.floor(a.length / n)); return a.filter((_, i) => i % k === 0); };
    const yearly = G => { const m = by(D.filter(r => r.G === G), r => r.y), a = []; for (let y = 1995; y <= Y1; y++) a.push(m.get(y) || 0); return a; };
    const feed = [{ label: 'tech notices', v: thin(SER.get('N:Tech').v) }, { label: 'finance notices', v: thin(SER.get('N:Finance').v), gold: true }, { label: 'tech by year', kind: 'bars', v: yearly('Tech') }, { label: 'finance by year', kind: 'bars', v: yearly('Finance'), gold: true }];
    [['NASDAQCOM', 'nasdaq'], ['PW:Tech', 'upper hand, tech'], ['P:Software Development', 'software postings'], ['BAA10Y', 'credit spread'], ['HL:Finance', 'hires per layoff'], ['FEDFUNDS', 'fed funds']].forEach(([id, label], i) => { const s = SER.get(id); if (s) feed.push({ label, v: thin(s.v.map(x => x == null ? null : Math.max(0, x))), gold: i % 2 === 1 }); });
    Sky.setData(feed);
  }
}).catch(e => { console.error(e); $('lede').textContent = 'The data did not load. Reload the page to try again.'; });
}
