/* Reportes: indicadores por mes o año, por tipo de prenda, talla, día, medio de pago, inventario y fardos. */
'use strict';
const MONTHS_FULL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const RP = { mode: 'mes', y: new Date().getFullYear(), m: new Date().getMonth(), catMetric: 'ventas' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const ym = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;

function periodOf(mode, y, m) {
  if (mode === 'año') return { mode, y, m, from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), short: String(y) };
  const last = new Date(y, m + 1, 0).getDate();
  return { mode, y, m, from: `${ym(y, m)}-01`, to: `${ym(y, m)}-${String(last).padStart(2, '0')}`, label: `${cap(MONTHS_FULL[m])} ${y}`, short: MONTHS_FULL[m].slice(0, 3), days: last };
}
function prevPeriod(p) {
  if (p.mode === 'año') return periodOf('año', p.y - 1, 0);
  return p.m === 0 ? periodOf('mes', p.y - 1, 11) : periodOf('mes', p.y, p.m - 1);
}
/** Líneas vendidas en el período, con datos de la prenda (talla, fecha de ingreso). */
function linesIn(p) {
  const out = [];
  for (const s of validSales()) {
    if (s.day < p.from || s.day > p.to) continue;
    for (const l of s.lines) {
      const it = S.items.find(i => i.id === l.id);
      out.push({ ...l, day: s.day, method: s.method, saleId: s.id, size: l.size || (it && it.size) || '', entryDate: it ? it.entryDate : '', category: l.category || (it && it.category) || '' });
    }
  }
  return out;
}
function kpis(p) {
  const lines = linesIn(p);
  const ventas = lines.reduce((a, l) => a + num(l.price), 0);
  const ganancia = lines.reduce((a, l) => a + num(l.price) - num(l.cost), 0);
  const tickets = new Set(lines.map(l => l.saleId)).size;
  const timed = lines.filter(l => l.entryDate);
  const dias = timed.length ? timed.reduce((a, l) => a + Math.max(0, daysBetween(l.entryDate, l.day)), 0) / timed.length : 0;
  return { lines, ventas, ganancia, unidades: lines.length, tickets, ticket: tickets ? ventas / tickets : 0, promedio: lines.length ? ventas / lines.length : 0, margen: ventas ? ganancia / ventas * 100 : 0, dias, hasDias: timed.length > 0 };
}
/** Variación contra el período anterior: flecha + texto, el color no es la única señal. */
function delta(cur, prev, label, { pts = false } = {}) {
  if (pts) {
    const d = Math.round(cur - prev);
    if (!d) return `<span class="delta flat">= igual que ${label}</span>`;
    return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)} pts vs ${label}</span>`;
  }
  if (!prev) return '';
  const d = Math.round((cur - prev) / Math.abs(prev) * 100);
  if (!d) return `<span class="delta flat">= igual que ${label}</span>`;
  return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}% vs ${label}</span>`;
}
function groupBy(lines, keyFn) {
  const g = new Map();
  for (const l of lines) {
    const k = keyFn(l);
    const e = g.get(k) || { key: k, n: 0, ventas: 0, ganancia: 0, dias: 0, timed: 0 };
    e.n++; e.ventas += num(l.price); e.ganancia += num(l.price) - num(l.cost);
    if (l.entryDate) { e.dias += Math.max(0, daysBetween(l.entryDate, l.day)); e.timed++; }
    g.set(k, e);
  }
  return [...g.values()];
}
/** Agrupa todo lo que pase de `max` filas en "Otras". */
function foldOther(rows, max, metric) {
  rows.sort((a, b) => b[metric] - a[metric]);
  if (rows.length <= max) return rows;
  const rest = rows.slice(max - 1);
  const o = rest.reduce((a, r) => ({ key: `Otras (${rest.length})`, n: a.n + r.n, ventas: a.ventas + r.ventas, ganancia: a.ganancia + r.ganancia, dias: a.dias + r.dias, timed: a.timed + r.timed, other: true }), { n: 0, ventas: 0, ganancia: 0, dias: 0, timed: 0 });
  return [...rows.slice(0, max - 1), o];
}

const CHARTS = [];   // gráficos que se dibujan después de insertar el HTML (necesitan medir el ancho)
function vReportes() {
  CHARTS.length = 0;
  const p = periodOf(RP.mode, RP.y, RP.m), pp = prevPeriod(p);
  const now = new Date();
  const isCurrent = p.mode === 'año' ? p.y === now.getFullYear() : p.y === now.getFullYear() && p.m === now.getMonth();
  let prevLbl = p.mode === 'año' ? pp.label : pp.short;
  // Período en curso: se compara contra el mismo tramo del período anterior, para que sea justo.
  if (isCurrent) {
    const md = p.mode === 'año' ? today().slice(5) : String(Math.min(now.getDate(), pp.days)).padStart(2, '0');
    pp.to = p.mode === 'año' ? `${pp.y}-${md}` : `${ym(pp.y, pp.m)}-${md}`;
    prevLbl = p.mode === 'año' ? `${pp.y} a la fecha` : `1–${+md} ${pp.short}`;
  }
  const k = kpis(p), kp = kpis(pp);
  const head = `
  <div class="filters">
    <div class="seg small" id="rp-mode">${['mes', 'año'].map(m => `<button data-act="rpMode" data-m="${m}" class="${RP.mode === m ? 'on' : ''}">${m === 'mes' ? 'Mes' : 'Año'}</button>`).join('')}</div>
    <div class="period">
      <button class="icon-btn round" data-act="rpNav" data-d="-1" aria-label="Período anterior">‹</button>
      <b>${p.label}</b>
      <button class="icon-btn round" data-act="rpNav" data-d="1" aria-label="Período siguiente" ${isCurrent ? 'disabled' : ''}>›</button>
    </div>
  </div>`;

  if (!S.sales.length && !S.items.length) return head + `<div class="card">${empty('Cuando registres prendas y ventas, aquí verás tus indicadores y gráficos.')}</div>`;

  /* --- evolución (día a día o mes a mes) --- */
  let series = [];
  if (p.mode === 'mes') {
    for (let d = 1; d <= p.days; d++) {
      const day = `${ym(p.y, p.m)}-${String(d).padStart(2, '0')}`;
      const ls = k.lines.filter(l => l.day === day);
      series.push({ label: String(d), name: `${d} de ${MONTHS_FULL[p.m]}`, ventas: ls.reduce((a, l) => a + num(l.price), 0), ganancia: ls.reduce((a, l) => a + num(l.price) - num(l.cost), 0), n: ls.length });
    }
  } else {
    for (let m = 0; m < 12; m++) {
      const pre = ym(p.y, m);
      const ls = k.lines.filter(l => l.day.startsWith(pre));
      series.push({ label: MONTHS_FULL[m].charAt(0).toUpperCase(), name: `${cap(MONTHS_FULL[m])} ${p.y}`, ventas: ls.reduce((a, l) => a + num(l.price), 0), ganancia: ls.reduce((a, l) => a + num(l.price) - num(l.cost), 0), n: ls.length });
    }
  }
  const active = series.filter(s => s.n > 0);
  const avg = active.length ? active.reduce((a, s) => a + s.ventas, 0) / active.length : 0;
  const best = series.reduce((a, s) => (s.ventas > a.ventas ? s : a), series[0]);
  CHARTS.push(() => {
    const el = $('#ch-evo'); if (!el) return;
    Charts.columns(el, {
      aria: `Ventas ${p.mode === 'mes' ? 'por día' : 'por mes'} de ${p.label}`,
      colors: ['var(--c-cost)', 'var(--accent)'], labelMax: true, labelWidth: p.mode === 'mes' ? 30 : 20,
      ref: active.length > 1 ? { value: avg, label: `Promedio ${Charts.compactMoney(avg)}` } : null,
      data: series.map(s => ({
        label: s.label,
        values: [Math.min(s.ventas, s.ventas - s.ganancia), Math.max(0, s.ganancia)],
        tip: { title: s.name, rows: [['Ventas', money(s.ventas)], ['Ganancia', money(s.ganancia), 'var(--accent)'], ['Costo', money(s.ventas - s.ganancia), 'var(--c-cost)'], ['Prendas', String(s.n)]] }
      }))
    });
  });

  /* --- por tipo de prenda --- */
  const cats = foldOther(groupBy(k.lines, l => l.category || 'Sin categoría'), 8, RP.catMetric === 'unidades' ? 'n' : RP.catMetric);
  const stockBy = {};
  for (const i of available()) { const c = i.category || 'Sin categoría'; stockBy[c] = (stockBy[c] || 0) + 1; }
  const metricKey = RP.catMetric === 'unidades' ? 'n' : RP.catMetric;
  const metricFmt = RP.catMetric === 'unidades' ? v => plural(v, 'prenda', 'prendas') : v => Charts.compactMoney(v);
  const topCat = cats[0];

  /* --- tallas, días de la semana, medios de pago --- */
  const sizes = foldOther(groupBy(k.lines, l => (l.size || 'Sin talla').toUpperCase()), 8, 'n');
  const wd = [0, 0, 0, 0, 0, 0, 0], wdN = [0, 0, 0, 0, 0, 0, 0];
  for (const l of k.lines) { const [Y, M, D] = l.day.split('-').map(Number); const w = (new Date(Y, M - 1, D).getDay() + 6) % 7; wd[w] += num(l.price); wdN[w]++; }
  if (k.lines.length) CHARTS.push(() => {
    const el = $('#ch-wd'); if (!el) return;
    Charts.columns(el, {
      aria: 'Ventas por día de la semana', height: 170, colors: ['var(--accent)'], labelMax: true,
      data: WEEKDAYS.map((d, i) => ({ label: d, values: [wd[i]], tip: { title: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][i], rows: [['Ventas', money(wd[i])], ['Prendas', String(wdN[i])]] } }))
    });
  });
  const pays = ['Efectivo', 'Transferencia', 'Tarjeta'].map((m, i) => ({ name: m, value: k.lines.filter(l => l.method === m).reduce((a, l) => a + num(l.price), 0), color: `var(--pay${i + 1})` }));
  const bestWd = wd.indexOf(Math.max(...wd));

  /* --- inventario actual --- */
  const av = available(), nd = S.settings.newDays, od = S.settings.oldDays;
  const bins = [
    { label: `0–${nd} d`, name: `Nuevas (0 a ${nd} días)`, test: d => d <= nd, color: 'var(--accent)' },
    { label: `${nd + 1}–${od - 1} d`, name: `En tienda (${nd + 1} a ${od - 1} días)`, test: d => d > nd && d < od, color: 'var(--c-cost)' },
    { label: `${od}–${od * 2 - 1} d`, name: `Sin vender (${od} a ${od * 2 - 1} días)`, test: d => d >= od && d < od * 2, color: 'var(--st-serious)' },
    { label: `+${od * 2} d`, name: `Muy antiguas (${od * 2} días o más)`, test: d => d >= od * 2, color: 'var(--st-critical)' }
  ].map(b => { const its = av.filter(i => b.test(daysSince(i.entryDate))); return { ...b, n: its.length, valor: its.reduce((a, i) => a + effPrice(i), 0) }; });
  if (av.length) CHARTS.push(() => {
    const el = $('#ch-age'); if (!el) return;
    Charts.columns(el, {
      aria: 'Prendas en tienda según días sin venderse', height: 160, colors: ['var(--accent)'], labelWidth: 50,
      data: bins.map(b => ({ label: b.label, values: [b.n], color: b.color, tip: { title: b.name, rows: [['Prendas', String(b.n)], ['Valor en venta', money(b.valor)]] } }))
    });
  });
  const oldN = bins[2].n + bins[3].n;
  const valorVenta = av.reduce((a, i) => a + effPrice(i), 0), invertido = av.reduce((a, i) => a + num(i.cost), 0);

  /* --- fardos --- */
  const fardos = S.fardos.map(f => ({ f, c: calcFardo(f), r: fardoReal(f) })).sort((a, b) => b.r.recovered - a.r.recovered);

  /* --- prendas estrella --- */
  const fastest = k.lines.filter(l => l.entryDate).map(l => ({ ...l, d: Math.max(0, daysBetween(l.entryDate, l.day)) })).sort((a, b) => a.d - b.d || b.price - a.price).slice(0, 5);

  return head + `
  <section class="hero-card">
    <span class="hero-k">Vendido en ${p.mode === 'mes' ? MONTHS_FULL[p.m] : p.y}</span>
    <div class="hero-v">${money(k.ventas)}</div>
    <div class="hero-s">${plural(k.unidades, 'prenda', 'prendas')} · ${plural(k.tickets, 'venta', 'ventas')}</div>
    ${delta(k.ventas, kp.ventas, prevLbl).replace('class="delta', 'class="delta on-hero')}
  </section>

  <div class="stats">
    <div class="stat"><span>Ganancia</span><b class="${k.ganancia >= 0 ? '' : 'neg'}">${money(k.ganancia)}</b>${delta(k.ganancia, kp.ganancia, prevLbl) || '<small>venta menos costo</small>'}</div>
    <div class="stat"><span>Margen</span><b>${k.ventas ? pct(k.margen) : '—'}</b>${k.ventas && kp.ventas ? delta(k.margen, kp.margen, prevLbl, { pts: true }) : '<small>de cada venta es ganancia</small>'}</div>
    <div class="stat"><span>Precio promedio</span><b>${money(k.promedio)}</b><small>por prenda vendida</small></div>
    <div class="stat"><span>Tardan en venderse</span><b>${k.hasDias ? plural(Math.round(k.dias), 'día', 'días') : '—'}</b><small>en promedio</small></div>
  </div>

  <section class="card">
    <div class="card-h"><h3>${p.mode === 'mes' ? 'Ventas día a día' : 'Ventas mes a mes'}</h3></div>
    ${k.lines.length ? `
      <div class="legend inline"><div><i style="background:var(--accent)"></i><span>Ganancia</span></div><div><i style="background:var(--c-cost)"></i><span>Costo de la prenda</span></div><div><i class="dash"></i><span>Promedio</span></div></div>
      <div id="ch-evo" class="chart-box"></div>
      <p class="insight">Tu mejor ${p.mode === 'mes' ? 'día' : 'mes'} fue <b>${best.name}</b> con <b>${money(best.ventas)}</b>.</p>
      <details class="tbl"><summary>Ver como tabla</summary>
        <table class="rep"><tr><th>${p.mode === 'mes' ? 'Día' : 'Mes'}</th><th>Prendas</th><th>Ventas</th><th>Ganancia</th></tr>
        ${series.filter(s => p.mode === 'año' || s.n).map(s => `<tr><td>${esc(s.name)}</td><td>${s.n}</td><td>${money(s.ventas)}</td><td>${money(s.ganancia)}</td></tr>`).join('')}</table>
      </details>` : empty(`No hubo ventas en ${p.label}.`)}
  </section>

  <section class="card">
    <div class="card-h"><h3>Por tipo de prenda</h3></div>
    ${cats.length ? `
      <div class="seg small" style="margin-bottom:12px">${[['ventas', 'Ventas'], ['unidades', 'Unidades'], ['ganancia', 'Ganancia']].map(([m, l]) => `<button data-act="rpCat" data-m="${m}" class="${RP.catMetric === m ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${Charts.hbars(cats.map(c => ({ label: c.key, value: c[metricKey], sub: RP.catMetric === 'unidades' ? money(c.ventas) : plural(c.n, 'prenda', 'prendas') })), { fmt: metricFmt })}
      <p class="insight">${topCat.other ? '' : `<b>${esc(topCat.key)}</b> es lo que más ${RP.catMetric === 'unidades' ? 'se vende' : RP.catMetric === 'ganancia' ? 'ganancia te deja' : 'dinero te trae'}. `}${(() => { const f = cats.filter(c => c.timed && !c.other).sort((a, b) => a.dias / a.timed - b.dias / b.timed)[0]; return f ? `Lo que se vende más rápido: <b>${esc(f.key)}</b> (${plural(Math.round(f.dias / f.timed), 'día', 'días')}).` : ''; })()}</p>
      <div class="tbl-scroll"><table class="rep">
        <tr><th>Tipo</th><th>Vendidas</th><th>Ventas</th><th>Ganancia</th><th>Margen</th><th>Tarda</th><th>En tienda</th></tr>
        ${cats.map(c => `<tr><td>${esc(c.key)}</td><td>${c.n}</td><td>${money(c.ventas)}</td><td>${money(c.ganancia)}</td><td>${c.ventas ? pct(c.ganancia / c.ventas * 100) : '—'}</td><td>${c.timed ? Math.round(c.dias / c.timed) + ' d' : '—'}</td><td>${c.other ? '—' : stockBy[c.key] || 0}</td></tr>`).join('')}
      </table></div>` : empty(`No hubo ventas en ${p.label}.`)}
  </section>

  ${k.lines.length ? `
  <section class="card">
    <div class="card-h"><h3>Tallas más vendidas</h3></div>
    ${Charts.hbars(sizes.map(s => ({ label: s.key, value: s.n, sub: money(s.ventas) })), { fmt: v => plural(v, 'prenda', 'prendas') })}
  </section>

  <section class="card">
    <div class="card-h"><h3>Días que más vendes</h3></div>
    <div id="ch-wd" class="chart-box"></div>
    <p class="insight">El <b>${['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][bestWd]}</b> es tu mejor día. Ten la tienda lista y repón prendas antes.</p>
  </section>

  <section class="card">
    <div class="card-h"><h3>Cómo te pagan</h3></div>
    ${Charts.segbar(pays, v => money(v))}
  </section>` : ''}

  <section class="card">
    <div class="card-h"><h3>Estado de la tienda hoy</h3><span class="muted">${plural(av.length, 'prenda', 'prendas')}</span></div>
    <div class="mini-stats">
      <div><span>Valor en venta</span><b>${Charts.compactMoney(valorVenta)}</b></div>
      <div><span>Invertido</span><b>${Charts.compactMoney(invertido)}</b></div>
      <div><span>Ganancia posible</span><b class="pos">${Charts.compactMoney(valorVenta - invertido)}</b></div>
    </div>
    ${av.length ? `<div class="legend inline">${bins.map(b => `<div><i style="background:${b.color}"></i><span>${b.name}</span></div>`).join('')}</div>
      <div id="ch-age" class="chart-box"></div>
      ${oldN ? `<p class="insight warn">⚠ <b>${plural(oldN, 'prenda lleva', 'prendas llevan')} ${od} días o más</b> sin venderse (${money(bins[2].valor + bins[3].valor)} detenidos). <button class="link" data-act="invFilter" data-f="antiguas">Ver cuáles</button></p>` : '<p class="insight">✓ Ninguna prenda está atrasada.</p>'}` : empty('No hay prendas en tienda.')}
  </section>

  ${fardos.length ? `
  <section class="card">
    <div class="card-h"><h3>Fardos: inversión recuperada</h3></div>
    <p class="hint">La línea marca el 100%: desde ahí el fardo ya es pura ganancia.</p>
    ${Charts.hbars(fardos.map(x => ({ label: x.f.name, value: Math.round(x.r.recovered), sub: `${money(x.r.revenue)} de ${money(x.c.total)}`, color: x.r.recovered >= 100 ? 'var(--st-good)' : 'var(--accent)' })), { fmt: v => v + '%', ref: { value: 100 }, max: Math.max(100, ...fardos.map(x => x.r.recovered)) })}
  </section>` : ''}

  ${fastest.length ? `
  <section class="card">
    <div class="card-h"><h3>Se vendieron más rápido</h3></div>
    <div class="list">${fastest.map(l => `<div class="row" ${S.items.some(i => i.id === l.id) ? `data-act="openItem" data-id="${l.id}"` : ''}>${thumb({ category: l.category, name: l.name, photo: (S.items.find(i => i.id === l.id) || {}).photo })}
      <div class="row-main"><div class="row-title">${esc(l.name)}</div><div class="row-sub">${esc(l.category || 'Sin categoría')}${l.size ? ' · ' + esc(l.size) : ''}</div></div>
      <div class="row-price"><b>${l.d === 0 ? 'el mismo día' : plural(l.d, 'día', 'días')}</b><small class="muted">${money(l.price)}</small></div></div>`).join('')}</div>
  </section>` : ''}`;
}
function drawCharts() { Charts.hideTip(); for (const f of CHARTS) f(); }
let resizeT;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (UI.view === 'reportes') drawCharts(); }, 150); });
