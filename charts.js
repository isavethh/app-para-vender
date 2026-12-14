/* Gráficos livianos (SVG + HTML), sin librerías, para que todo funcione sin internet.
   Usan los colores del tema mediante variables CSS. */
'use strict';
const Charts = (() => {
  /* ---------- números de los ejes ---------- */
  function niceTicks(max, count = 4) {
    if (!(max > 0)) return [0, 1];
    const raw = max / count, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw);
    const top = Math.ceil(max / step - 1e-9) * step, t = [];
    for (let v = 0; v <= top + step / 1e6; v += step) t.push(Math.round(v * 1e6) / 1e6);
    return t;
  }
  function trim1(v) { const s = (Math.round(v * 10) / 10).toString(); return S.settings.numFmt === 'us' ? s : s.replace('.', ','); }
  /** Formato corto para ejes: 2.500 / 25K / 1,5M (un solo estilo por eje). */
  function tickFmt(top) {
    if (top >= 1e6) return v => (v ? trim1(v / 1e6) + 'M' : '0');
    if (top >= 1e4) return v => (v ? trim1(v / 1e3) + 'K' : '0');
    return v => fmtNum(v, 0);
  }
  const compactMoney = v => { const a = Math.abs(v); return a >= 1e6 ? S.settings.currency + trim1(v / 1e6) + 'M' : a >= 1e4 ? S.settings.currency + trim1(v / 1e3) + 'K' : money(v); };

  /* ---------- tooltip único (toque o puntero) ---------- */
  let tipEl = null;
  function tip() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    return tipEl;
  }
  function showTip(data, x, y) {
    const t = tip();
    t.textContent = '';
    const h = document.createElement('div'); h.className = 'tip-h'; h.textContent = data.title; t.appendChild(h);
    for (const [name, value, color] of data.rows || []) {
      const r = document.createElement('div'); r.className = 'tip-r';
      const v = document.createElement('b'); v.textContent = value;
      const n = document.createElement('span');
      if (color) { const k = document.createElement('i'); k.style.background = color; n.appendChild(k); }
      n.appendChild(document.createTextNode(name));
      r.append(v, n); t.appendChild(r);
    }
    t.classList.add('show');
    const w = t.offsetWidth, hh = t.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2));
    const top = y - hh - 14 < 8 ? y + 18 : y - hh - 14;
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  function hideTip() { if (tipEl) tipEl.classList.remove('show'); document.querySelectorAll('.chart-hit.on').forEach(e => e.classList.remove('on')); }
  /** Activa los tooltips de los elementos [data-tip] dentro de un contenedor. */
  function bindTips(root, tips) {
    const at = (el, x, y) => {
      const d = tips[+el.dataset.tip]; if (!d) return;
      root.querySelectorAll('.chart-hit.on').forEach(e => e.classList.remove('on'));
      el.classList.add('on');
      showTip(d, x, y);
    };
    root.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el && e.pointerType === 'mouse') at(el, e.clientX, e.clientY); });
    root.addEventListener('pointermove', e => { const el = e.target.closest('[data-tip]'); if (el && e.pointerType === 'mouse') at(el, e.clientX, e.clientY); });
    root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
    root.addEventListener('click', e => {
      const el = e.target.closest('[data-tip]'); if (!el) return;
      e.stopPropagation();
      const r = el.getBoundingClientRect();
      at(el, r.left + r.width / 2, r.top + Math.min(r.height / 2, 40));
    });
    root.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); at(el, r.left + r.width / 2, r.top); } });
    root.addEventListener('focusout', hideTip);
  }
  document.addEventListener('click', hideTip);
  window.addEventListener('scroll', hideTip, { passive: true });

  /* ---------- columnas (simples o apiladas) ---------- */
  function topRounded(x, yTop, w, bottom, r) {
    r = Math.max(0, Math.min(r, w / 2, bottom - yTop));
    return `M${x},${bottom}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + w - r}Q${x + w},${yTop} ${x + w},${yTop + r}V${bottom}Z`;
  }
  /**
   * el: contenedor. o.data: [{label, values:[...], color?, tip:{title, rows}}]
   * o.colors: color CSS por serie. o.ref: {value, label} línea de referencia. o.labelMax: rotular la columna más alta.
   */
  function columns(el, o) {
    const W = Math.max(240, el.clientWidth || 320), H = o.height || 200;
    const padL = 42, padR = 6, padT = 22, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const totals = o.data.map(d => d.values.reduce((a, b) => a + Math.max(0, b), 0));
    const ticks = niceTicks(Math.max(...totals, o.ref ? o.ref.value : 0));
    const top = ticks[ticks.length - 1], tf = tickFmt(top);
    const y = v => padT + plotH - (v / top) * plotH;
    const n = o.data.length, slot = plotW / n, bw = Math.min(24, Math.max(3, slot * 0.64));
    const every = Math.max(1, Math.ceil(n / Math.floor(plotW / (o.labelWidth || 30))));
    let s = `<svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || '')}">`;
    for (const t of ticks) {
      const yy = Math.round(y(t)) + 0.5;
      s += `<line class="${t === 0 ? 'axis' : 'grid'}" x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}"/>`;
      s += `<text class="tick" x="${padL - 6}" y="${yy + 4}" text-anchor="end">${tf(t)}</text>`;
    }
    const maxI = totals.indexOf(Math.max(...totals));
    o.data.forEach((d, i) => {
      const cx = padL + slot * i + slot / 2, x = cx - bw / 2;
      let acc = 0; const segs = [];
      d.values.forEach((v, k) => { if (v > 0) { segs.push({ k, a: acc, b: acc + v }); acc += v; } });
      segs.forEach((sg, j) => {
        const yTop = y(sg.b), bottom = y(sg.a) - (j > 0 ? 2 : 0);
        if (bottom - yTop < 0.5) return;
        const last = j === segs.length - 1, color = d.color || o.colors[sg.k];
        s += last ? `<path d="${topRounded(x, yTop, bw, bottom, 4)}" style="fill:${color}"/>`
          : `<rect x="${x}" y="${yTop}" width="${bw}" height="${bottom - yTop}" style="fill:${color}"/>`;
      });
      if (i % every === 0)
        s +=`<text class="tick" x="${cx}" y="${H - 6}" text-anchor="middle">${esc(d.label)}</text>`;
      if (o.labelMax && i === maxI && totals[i] > 0)
        s += `<text class="val" x="${cx}" y="${y(totals[i]) - 6}" text-anchor="middle">${esc(compactMoney(totals[i]))}</text>`;
      if (d.tip) s += `<rect class="chart-hit" data-tip="${i}" tabindex="0" x="${padL + slot * i}" y="${padT - 8}" width="${slot}" height="${plotH + 8}" rx="6"/>`;
    });
    if (o.ref && o.ref.value > 0) {
      const yy = Math.round(y(o.ref.value)) + 0.5;
      s += `<line class="ref" x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}"/>`;
      s += `<text class="ref-t" x="${W - padR}" y="${yy - 5}" text-anchor="end">${esc(o.ref.label)}</text>`;
    }
    s += '</svg>';
    el.innerHTML = s;
    bindTips(el, o.data.map(d => d.tip));
  }

  /* ---------- barras horizontales ordenadas (HTML) ---------- */
  function hbars(rows, { fmt = v => v, color = 'var(--accent)', max, ref } = {}) {
    if (!rows.length) return '';
    const m = max || Math.max(...rows.map(r => r.value), ref ? ref.value : 0) || 1;
    return `<div class="hb-wrap">${rows.map(r => {
      const p = Math.max(0, r.value) / m;
      return `<div class="hb">
        <div class="hb-l"><span>${esc(r.label)}</span>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>
        <div class="hb-t">${p > 0 ? `<i style="width:calc((100% - 74px) * ${p.toFixed(4)});background:${r.color || color}"></i>` : ''}<b>${esc(fmt(r.value))}</b>
          ${ref ? `<em class="hb-ref" style="left:calc((100% - 74px) * ${(ref.value / m).toFixed(4)})"></em>` : ''}</div>
      </div>`;
    }).join('')}</div>`;
  }

  /* ---------- barra segmentada (partes de un total) ---------- */
  function segbar(parts, fmt) {
    const total = parts.reduce((a, p) => a + p.value, 0);
    if (!total) return '';
    const vis = parts.filter(p => p.value > 0);
    return `<div class="seg-bar" role="img" aria-label="${esc(vis.map(p => `${p.name}: ${fmt(p.value)} (${Math.round(p.value / total * 100)}%)`).join(', '))}">${vis.map(p => {
      const pc = p.value / total * 100;
      return `<div style="flex:${pc} 1 0;background:${p.color}" title="${esc(p.name)}">${pc >= 14 ? `<span>${Math.round(pc)}%</span>` : ''}</div>`;
    }).join('')}</div>
    <div class="legend">${parts.map(p => `<div><i style="background:${p.color}"></i><span>${esc(p.name)}</span><b>${esc(fmt(p.value))}</b><small>${Math.round(p.value / total * 100)}%</small></div>`).join('')}</div>`;
  }

  /* ---------- línea mínima (sparkline) ---------- */
  function sparkline(values, { w = 120, h = 36, cls = 'spark' } = {}) {
    if (values.length < 2) return '';
    const max = Math.max(...values, 1), step = (w - 8) / (values.length - 1);
    const pts = values.map((v, i) => [4 + i * step, h - 4 - (v / max) * (h - 8)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
    const [lx, ly] = pts[pts.length - 1];
    return `<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}"/><circle cx="${lx}" cy="${ly}" r="4"/></svg>`;
  }

  return { columns, hbars, segbar, sparkline, compactMoney, hideTip };
})();
