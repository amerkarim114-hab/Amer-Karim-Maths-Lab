(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const f4 = v => String(+Number(v).toFixed(4));
  const sg = v => (v < 0 ? ' − ' + f4(-v) : ' + ' + f4(v));
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const steps = arr => '<ol>' + arr.map(s => '<li dir="auto">' + esc(s) + '</li>').join('') + '</ol>';
  const redraws = {};

  // ---------- navigation & themes ----------
  function show(tab) {
    document.querySelectorAll('.tab').forEach(s => s.classList.toggle('on', s.id === tab));
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    if (redraws[tab]) redraws[tab]();
    try { history.replaceState(null, '', '#' + tab); } catch (e) { }
  }
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => show(b.dataset.tab));
  document.querySelectorAll('[data-go]').forEach(c => c.onclick = () => show(c.dataset.go));
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('akml-theme', t); } catch (e) { }
    document.querySelectorAll('.themes button').forEach(b => b.classList.toggle('on', b.dataset.set === t));
    const cur = document.querySelector('.tab.on'); if (cur && redraws[cur.id]) redraws[cur.id]();
  }
  document.querySelectorAll('.themes button').forEach(b => b.onclick = () => setTheme(b.dataset.set));

  // ---------- canvas helpers ----------
  function ctxOf(id) { const c = $(id); const x = c.getContext('2d'); x.direction = 'ltr'; x.textAlign = 'left'; x.clearRect(0, 0, c.width, c.height); x.fillStyle = css('--plot-bg'); x.fillRect(0, 0, c.width, c.height); return { c, x }; }
  function axes(x, W, H, X, Y, xmin, xmax, ymin, ymax) {
    x.strokeStyle = css('--grid'); x.lineWidth = 1; x.fillStyle = css('--muted'); x.font = '12px sans-serif';
    const sx = niceStep((xmax - xmin) / 10), sy = niceStep((ymax - ymin) / 6);
    for (let v = Math.ceil(xmin / sx) * sx; v <= xmax; v += sx) { x.beginPath(); x.moveTo(X(v), 0); x.lineTo(X(v), H); x.stroke(); x.fillText(f4(v), X(v) + 2, Math.min(H - 4, Math.max(12, Y(0) + 12))); }
    for (let v = Math.ceil(ymin / sy) * sy; v <= ymax; v += sy) { x.beginPath(); x.moveTo(0, Y(v)); x.lineTo(W, Y(v)); x.stroke(); x.fillText(f4(v), Math.max(2, Math.min(W - 40, X(0) + 3)), Y(v) - 2); }
    x.strokeStyle = css('--text'); x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(0, Y(0)); x.lineTo(W, Y(0)); x.moveTo(X(0), 0); x.lineTo(X(0), H); x.stroke();
  }
  function niceStep(r) { const p = Math.pow(10, Math.floor(Math.log10(r))); const m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
  function curve(x, f, X, Y, xmin, xmax, W, ymin, ymax, color, lw) {
    x.strokeStyle = color; x.lineWidth = lw || 3; x.beginPath(); let pen = false;
    for (let i = 0; i <= W; i++) {
      const xv = xmin + (xmax - xmin) * i / W; const yv = f(xv);
      if (!isFinite(yv) || Math.abs(yv) > 1e6 || yv < ymin - 50 * (ymax - ymin) || yv > ymax + 50 * (ymax - ymin)) { pen = false; continue; }
      if (!pen) { x.moveTo(i, Y(yv)); pen = true; } else x.lineTo(i, Y(yv));
    }
    x.stroke();
  }
  function dot(x, px, py, col, r) { x.fillStyle = col; x.beginPath(); x.arc(px, py, r || 6, 0, 7); x.fill(); }
  function text(x, s, px, py, col, size) { x.fillStyle = col || css('--text'); x.font = (size || 15) + 'px sans-serif'; x.fillText(s, px, py); }
  function autoRange(f, xmin, xmax) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 400; i++) { const v = f(xmin + (xmax - xmin) * i / 400); if (isFinite(v) && Math.abs(v) < 1e4) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    if (!isFinite(lo)) { lo = -5; hi = 5; } if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    const vals = []; for (let i = 0; i <= 400; i++) { const v = f(xmin + (xmax - xmin) * i / 400); if (isFinite(v) && Math.abs(v) < 1e4) vals.push(v); }
    vals.sort((a, b) => a - b); if (vals.length > 20) { const a = vals[Math.floor(vals.length * 0.04)], b = vals[Math.floor(vals.length * 0.96)]; if (b - a > 1e-6) { lo = a; hi = b; } }
    const pad = (hi - lo) * 0.15; return [lo - pad, hi + pad];
  }

  // ---------- binomial ----------
  function termStr(coef, e) { const s = coef < 0n ? '-' : ''; const a = coef < 0n ? -coef : coef; return s + a + (e === 0 ? '' : '·x^' + e); }
  function runBinom() {
    const a = +$('b_a').value, p = +$('b_p').value, b = +$('b_b').value, q = +$('b_q').value, n = Math.round(+$('b_n').value), k = +$('b_k').value;
    const out = $('b_out');
    if (!(n >= 1 && n <= 40) || [a, p, b, q].some(v => !Number.isInteger(v)) || a === 0 || b === 0) { out.innerHTML = '<p class="err">اكتب أعداد صحيحة (a وb غير صفر) و n من 1 إلى 40.</p>'; return; }
    const r = MC.binomial(a, p, b, q, n);
    const mono = (c, e) => '(' + c + 'x^' + e + ')';
    const gen = 'T(r+1) = C(' + n + ',r) · ' + mono(a, p) + '^(' + n + '−r) · ' + mono(b, q) + '^r';
    const expo = 'exponent of x = ' + p + '(' + n + '−r) + (' + q + ')r = ' + p * n + ' + (' + (q - p) + ')r';
    let h = '<h3>الحد العام</h3>' + steps([gen, expo]);
    h += '<h3>الحد الذي أس x فيه = ' + k + '</h3>';
    const t = MC.termWithExponent(a, p, b, q, n, k);
    if (p === q) h += '<p>الحدين لهما نفس الأس، فكل الحدود أسها ' + p * n + '.</p>';
    else if (!t) h += '<p>لا يوجد حد بهذا الأس: ' + k + ' = ' + p * n + ' + (' + (q - p) + ')r تعطي r غير صحيح أو خارج 0 إلى ' + n + '.</p>';
    else h += steps([k + ' = ' + p * n + ' + (' + (q - p) + ')r  ⟹  r = ' + t.r, 'T' + (t.r + 1) + ' = C(' + n + ',' + t.r + ')·' + a + '^' + (n - t.r) + '·(' + b + ')^' + t.r + ' = ' + t.coef + ' · x^' + k]);
    h += '<h3>الحد الأوسط</h3>' + (r.middle.map(m => '<p dir="ltr">T(' + (m + 1) + ') = ' + termStr(r.terms[m].coef, r.terms[m].exp) + '</p>').join(''));
    h += '<h3>مجموع المعاملات</h3><p dir="ltr">(' + a + ' + ' + b + ')^' + n + ' = ' + r.sumCoef + '</p>';
    if (n <= 12) h += '<h3>المفكوك كاملاً</h3><p dir="ltr" class="big">' + esc(MC.fmtPoly(a, p, b, q, n)) + '</p>';
    out.innerHTML = h;
  }
  $('b_go').onclick = runBinom;
  document.querySelectorAll('[data-ex]').forEach(bt => bt.onclick = () => { const v = bt.dataset.ex.split(',').map(Number); ['a', 'p', 'b', 'q', 'n', 'k'].forEach((id, i) => $('b_' + id).value = v[i]); runBinom(); });
  function runCompound() {
    const i = +$('c_i').value / 100, n = Math.round(+$('c_n').value), t = Math.max(1, Math.round(+$('c_t').value));
    if (!(n >= 1 && n <= 40)) { $('c_out').innerHTML = '<p class="err">السنين من 1 إلى 40.</p>'; return; }
    let s = 0, rows = []; for (let r = 0; r < Math.min(t, n + 1); r++) { const term = Number(MC.choose(n, r)) * Math.pow(i, r); s += term; rows.push('الحد ' + (r + 1) + ' = C(' + n + ',' + r + ')·' + f4(i) + '^' + r + ' = ' + f4(term)); }
    const exact = Math.pow(1 + i, n);
    $('c_out').innerHTML = steps(rows) + '<p>التقريب = <b>' + f4(s) + '</b> | القيمة الحقيقية = <b>' + f4(exact) + '</b> | الخطأ = ' + f4(Math.abs(exact - s)) + ' (على 1000 جنيه: ' + f4(1000 * s) + ' بدل ' + f4(1000 * exact) + ')</p>';
  }
  ['c_i', 'c_n', 'c_t'].forEach(id => $(id).oninput = runCompound);

  // ---------- derivative ----------
  function runDeriv() {
    const out = $('d_out'), src = $('d_f').value; let ast;
    try { ast = MC.parse(src); } catch (e) { out.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; ctxOf('d_cv'); return; }
    const d = MC.derive(ast), d2 = MC.derive(d), x0 = +$('d_x').value;
    const f = x => MC.evalAst(ast, x), df = x => MC.evalAst(d, x);
    const { c, x } = ctxOf('d_cv'), W = c.width, H = c.height;
    const xmin = x0 - 5, xmax = x0 + 5; let [ymin, ymax] = autoRange(f, xmin, xmax);
    const X = v => (v - xmin) / (xmax - xmin) * W, Y = v => H - (v - ymin) / (ymax - ymin) * H;
    axes(x, W, H, X, Y, xmin, xmax, ymin, ymax);
    curve(x, f, X, Y, xmin, xmax, W, ymin, ymax, css('--c1'), 3.5);
    const y0 = f(x0), m = df(x0);
    if (isFinite(y0) && isFinite(m)) {
      curve(x, t => y0 + m * (t - x0), X, Y, xmin, xmax, W, ymin, ymax, css('--c2'), 2.2); dot(x, X(x0), Y(y0), css('--c2'), 7);
    }
    const cp = MC.critical(ast, xmin, xmax);
    cp.forEach(p => { if (p.y >= ymin && p.y <= ymax) { dot(x, X(p.x), Y(p.y), css('--c3'), 6); text(x, (p.kind === 'max' ? 'عظمى ' : p.kind === 'min' ? 'صغرى ' : 'حرجة ') + '(' + f4(p.x) + ', ' + f4(p.y) + ')', X(p.x) + 8, Y(p.y) - 8, css('--c3'), 13); } });
    x.textAlign = 'right'; text(x, 'f(x)', W - 12, 22, css('--c1'), 15); text(x, 'المماس عند x₀', W - 12, 44, css('--c2'), 15); x.textAlign = 'left';
    let h = steps(['f(x)  = ' + MC.toStr(ast), "f'(x) = " + MC.toStr(d), "f''(x) = " + MC.toStr(d2)]);
    if (isFinite(y0) && isFinite(m)) h += '<h3>المماس عند x₀ = ' + x0 + '</h3>' + steps(['f(' + x0 + ') = ' + f4(y0), "f'(" + x0 + ') = ' + f4(m) + '  (ميل المماس)', 'المعادلة: y − ' + f4(y0) + ' = ' + f4(m) + '(x − ' + x0 + ')', 'أي y = ' + f4(m) + 'x' + sg(y0 - m * x0)]);
    else h += '<p class="err">الدالة غير معرفة عند x₀ هذه.</p>';
    h += '<h3>النقط الحرجة في [' + f4(xmin) + ', ' + f4(xmax) + ']</h3>' + (cp.length ? steps(cp.map(p => "f'(x)=0 عند x = " + f4(p.x) + ' → ' + (p.kind === 'max' ? 'قيمة عظمى محلية' : p.kind === 'min' ? 'قيمة صغرى محلية' : 'نقطة حرجة') + ' = ' + f4(p.y))) : '<p>لا توجد.</p>');
    out.innerHTML = h;
  }
  redraws.deriv = runDeriv;
  $('d_go').onclick = runDeriv; $('d_x').oninput = runDeriv;
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { $('d_f').value = b.dataset.f; runDeriv(); });

  // ---------- related rates ----------
  const SC = {
    ladder: { fields: [['L', 'طول السلم (م)', 5], ['x', 'بعد القاعدة عن الحائط (م)', 3], ['dx', 'سرعة ابتعاد القاعدة (م/ث)', 0.5]], },
    cars: { fields: [['x', 'السيارة 1: المسافة شرقاً (كم)', 3], ['y', 'السيارة 2: المسافة شمالاً (كم)', 4], ['dx', 'سرعة 1 (كم/س)', 60], ['dy', 'سرعة 2 (كم/س)', 80]] },
    circle: { fields: [['r', 'نصف القطر (سم)', 5], ['dr', 'معدل نمو نق (سم/ث)', 2]] },
    sphere: { fields: [['r', 'نصف القطر (سم)', 10], ['dr', 'معدل نمو نق (سم/ث)', 0.1]] }
  };
  let scKey = 'ladder';
  function readSc() { const p = {}; SC[scKey].fields.forEach(([k]) => p[k] = +$('r_' + k).value); return p; }
  function buildSc() {
    $('r_form').innerHTML = SC[scKey].fields.map(([k, l, v]) => '<label>' + l + ' <input id="r_' + k + '" type="number" step="any" value="' + v + '"></label>').join('');
    SC[scKey].fields.forEach(([k]) => $('r_' + k).oninput = drawRates);
    drawRates();
  }
  function drawRates() {
    const p = readSc(), t01 = +$('r_t').value / 100, out = $('r_out'); const { c, x } = ctxOf('r_cv'), W = c.width, H = c.height;
    let res; const col1 = css('--c1'), col2 = css('--c2'), col3 = css('--c3');
    try {
      if (scKey === 'ladder' && !(p.L > p.x && p.x > 0)) throw new Error('لازم طول السلم أكبر من بعد القاعدة (والبعد موجب).');
      if (scKey === 'cars' && !(p.x >= 0 && p.y >= 0 && p.x + p.y > 0)) throw new Error('المسافات لازم تكون موجبة.');
      res = MC.relatedRates(scKey, p);
    } catch (e) { out.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; return; }
    const tmax = scKey === 'ladder' ? Math.max(0.01, (p.L - p.x) / Math.max(Math.abs(p.dx), 1e-9) * 0.9) : 10; const t = t01 * (scKey === 'ladder' && p.dx > 0 ? tmax : scKey === 'ladder' ? 0 : 10);
    $('r_tv').textContent = f4(t) + ' ث';
    const gx = 120, gy = H - 40;
    if (scKey === 'ladder') {
      const sc = 50, xx = p.x + p.dx * t, yy = Math.sqrt(Math.max(0, p.L * p.L - xx * xx));
      x.strokeStyle = css('--text'); x.lineWidth = 3; x.beginPath(); x.moveTo(gx - 20, 20); x.lineTo(gx - 20, gy); x.lineTo(W - 40, gy); x.stroke();
      x.strokeStyle = col1; x.lineWidth = 7; x.beginPath(); x.moveTo(gx - 20, gy - yy * sc); x.lineTo(gx - 20 + xx * sc, gy); x.stroke();
      dot(x, gx - 20 + xx * sc, gy, col2, 8); dot(x, gx - 20, gy - yy * sc, col3, 8);
      text(x, 'x = ' + f4(xx) + ' م', gx + xx * sc / 2 - 40, gy + 22, col2); text(x, 'y = ' + f4(yy) + ' م', gx - 15, gy - yy * sc / 2, col3);
      const nowR = MC.relatedRates('ladder', { L: p.L, x: xx, dx: p.dx }); text(x, 'dy/dt الآن = ' + f4(nowR.value) + ' م/ث', W - 300, 40, col1, 18);
    } else if (scKey === 'cars') {
      const sc = 28, xx = p.x + p.dx * t / 3600 * 60, yy = p.y + p.dy * t / 3600 * 60; // visual: 1s = 1 min
      const ox = 100, oy = H - 50, s = Math.hypot(xx, yy);
      x.strokeStyle = css('--text'); x.lineWidth = 2; x.beginPath(); x.moveTo(ox, 20); x.lineTo(ox, oy); x.lineTo(W - 30, oy); x.stroke();
      x.strokeStyle = col3; x.setLineDash([8, 6]); x.beginPath(); x.moveTo(ox + xx * sc, oy); x.lineTo(ox, oy - yy * sc); x.stroke(); x.setLineDash([]);
      dot(x, ox + xx * sc, oy, col1, 11); dot(x, ox, oy - yy * sc, col2, 11);
      text(x, 'سيارة 1', ox + xx * sc - 12, oy - 16, col1); text(x, 'سيارة 2', ox + 14, oy - yy * sc, col2); text(x, 's = ' + f4(s) + ' كم', ox + xx * sc / 2, oy - yy * sc / 2 - 8, col3);
      text(x, '(الزمن للعرض فقط: كل ثانية = دقيقة)', W - 330, 30, css('--muted'), 13);
    } else if (scKey === 'circle') {
      const r = p.r + p.dr * t; const sc = Math.min(1, 150 / Math.max(r, 1) * 0.9 + 0.001) * 1; const pr = Math.min(160, r * 6);
      x.fillStyle = col1 + '66'; x.strokeStyle = col1; x.lineWidth = 4; x.beginPath(); x.arc(W / 2, H / 2, Math.max(2, pr), 0, 7); x.fill(); x.stroke();
      text(x, 'r = ' + f4(r) + ' سم', W / 2 - 40, H / 2 + 5, css('--text'), 18); text(x, 'A = ' + f4(Math.PI * r * r) + ' سم²', W / 2 - 60, H / 2 + 30, css('--text'), 16);
    } else {
      const r = p.r + p.dr * t; const pr = Math.min(150, r * 8);
      const g = x.createRadialGradient(W / 2 - pr / 3, H / 2 - pr / 3, 5, W / 2, H / 2, Math.max(6, pr)); g.addColorStop(0, '#fff'); g.addColorStop(1, col2);
      x.fillStyle = g; x.beginPath(); x.arc(W / 2, H / 2 - 10, Math.max(6, pr), 0, 7); x.fill(); x.strokeStyle = css('--text'); x.beginPath(); x.moveTo(W / 2, H / 2 - 10 + pr); x.lineTo(W / 2, H - 20); x.stroke();
      text(x, 'r = ' + f4(r) + ' سم', W / 2 + pr + 14, H / 2, css('--text'), 17); text(x, 'V = ' + f4(4 / 3 * Math.PI * r ** 3) + ' سم³', W / 2 + pr + 14, H / 2 + 24, css('--text'), 15);
    }
    out.innerHTML = '<h3>الحل بالخطوات (اللحظة الابتدائية)</h3>' + steps(res.steps) + '<p class="big">النتيجة: <b dir="ltr">' + res.value + ' ' + res.unit + '</b>' + (scKey === 'ladder' ? ' (سالب = الطرف الأعلى بينزل)' : '') + '</p>';
  }
  redraws.rates = drawRates;
  $('r_t').oninput = drawRates;
  document.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { scKey = b.dataset.sc; document.querySelectorAll('[data-sc]').forEach(z => z.classList.toggle('on', z === b)); buildSc(); });

  // ---------- optimization ----------
  function drawGraph(id, f, lo, hi, cur, best, labelX, labelY, unitStr) {
    const { c, x } = ctxOf(id), W = c.width, H = c.height; let [ymin, ymax] = autoRange(f, lo, hi); if (ymin > 0) ymin = 0;
    const pad = 40; const X = v => pad + (v - lo) / (hi - lo) * (W - 2 * pad), Y = v => H - 30 - (v - ymin) / (ymax - ymin) * (H - 60);
    x.strokeStyle = css('--grid'); x.lineWidth = 1; for (let i = 0; i <= 10; i++) { const gx = pad + i * (W - 2 * pad) / 10; x.beginPath(); x.moveTo(gx, 10); x.lineTo(gx, H - 30); x.stroke(); text(x, f4(lo + (hi - lo) * i / 10), gx - 10, H - 10, css('--muted'), 12); }
    x.strokeStyle = css('--text'); x.beginPath(); x.moveTo(pad, H - 30); x.lineTo(W - pad, H - 30); x.stroke();
    x.strokeStyle = css('--c1'); x.lineWidth = 3.5; x.beginPath(); for (let i = 0; i <= 400; i++) { const v = lo + (hi - lo) * i / 400; i ? x.lineTo(X(v), Y(f(v))) : x.moveTo(X(v), Y(f(v))); } x.stroke();
    x.setLineDash([6, 5]); x.strokeStyle = css('--c3'); x.beginPath(); x.moveTo(X(best), Y(f(best))); x.lineTo(X(best), H - 30); x.stroke(); x.setLineDash([]);
    dot(x, X(best), Y(f(best)), css('--c3'), 8); dot(x, X(cur), Y(f(cur)), css('--c2'), 9);
    text(x, 'الأفضل: ' + labelX + ' = ' + f4(best) + ' → ' + labelY + ' = ' + f4(f(best)), 50, 24, css('--c3'), 15);
    text(x, 'اختيارك: ' + labelX + ' = ' + f4(cur) + ' → ' + labelY + ' = ' + f4(f(cur)), 50, 46, css('--c2'), 15);
  }
  function runBox() {
    const S = +$('o_S').value; if (!(S > 0)) return; $('o_x').max = S / 2 - 0.01; const xv = Math.min(+$('o_x').value, S / 2 - 0.01); $('o_xv').textContent = f4(xv) + ' سم';
    const b = MC.bestBox(S); drawGraph('o_cv', v => MC.boxVolume(S, v), 0, S / 2, xv, b.x, 'x', 'V');
    $('o_out').innerHTML = steps(['V(x) = x(' + S + ' − 2x)²', "V'(x) = (" + S + ' − 2x)² − 4x(' + S + ' − 2x) = (' + S + ' − 2x)(' + S + ' − 6x)', "V'(x)=0 ⟹ x = " + f4(S / 2) + ' (مرفوض، الحجم صفر) أو x = ' + f4(S / 6), "V'' عند x=" + f4(S / 6) + ' سالبة ⟹ قيمة عظمى', 'أكبر حجم = ' + f4(b.V) + ' سم³، وأبعاد العلبة ' + f4(S - 2 * b.x) + '×' + f4(S - 2 * b.x) + '×' + f4(b.x)]);
  }
  function runCan() {
    const V = +$('o_V').value; if (!(V > 0)) return; const rv = +$('o_r').value; $('o_rv').textContent = f4(rv) + ' سم';
    const b = MC.bestCan(V); const lo = Math.max(0.5, b.r / 2.5), hi = b.r * 2.2; $('o_r').min = f4(lo); $('o_r').max = f4(hi);
    const rc = Math.min(hi, Math.max(lo, rv)); drawGraph('o2_cv', v => MC.canArea(V, v), lo, hi, rc, b.r, 'r', 'A');
    $('o2_out').innerHTML = steps(['h = V/(πr²)', 'A(r) = 2πr² + 2πrh = 2πr² + 2V/r', "A'(r) = 4πr − 2V/r² = 0 ⟹ r³ = V/(2π)", 'r = ' + f4(b.r) + ' سم ، h = 2r = ' + f4(b.h) + ' سم', "A'' موجبة ⟹ قيمة صغرى: أقل مساحة = " + f4(b.A) + ' سم²', 'يعني: العلبة الاقتصادية ارتفاعها = قطرها']);
  }
  redraws.opt = () => { runBox(); runCan(); };
  ['o_S', 'o_x'].forEach(i => $(i).oninput = runBox); ['o_V', 'o_r'].forEach(i => $(i).oninput = runCan);

  // ---------- 3D viewer ----------
  const view = { yaw: -0.7, pitch: 0.45 };
  function proj(p, W, H, s) {
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    let x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy, z = p[2];
    const y2 = y * cp - z * sp, z2 = y * sp + z * cp; return [W / 2 + x * s, H / 2 + 10 - z2 * s, y2];
  }
  function line3(x, a, b, W, H, s, col, lw, dash) { const A = proj(a, W, H, s), B = proj(b, W, H, s); x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash || []); x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); x.setLineDash([]); }
  function arrow3(x, o, v, W, H, s, col, label) {
    const e = [o[0] + v[0], o[1] + v[1], o[2] + v[2]]; line3(x, o, e, W, H, s, col, 4); const E = proj(e, W, H, s); dot(x, E[0], E[1], col, 6); text(x, label, E[0] + 8, E[1] - 8, col, 16);
  }
  function poly3(x, pts, W, H, s, fill) { x.fillStyle = fill; x.beginPath(); pts.forEach((p, i) => { const P = proj(p, W, H, s); i ? x.lineTo(P[0], P[1]) : x.moveTo(P[0], P[1]); }); x.closePath(); x.fill(); }
  function axes3(x, W, H, s, L) { [[[L, 0, 0], 'x'], [[0, L, 0], 'y'], [[0, 0, L], 'z']].forEach(([e, n]) => { line3(x, [0, 0, 0], e, W, H, s, css('--muted'), 1.5); const E = proj(e, W, H, s); text(x, n, E[0] + 4, E[1] - 4, css('--muted'), 14); }); }
  function parse3(s) { const v = s.split(/[,،\s]+/).filter(Boolean).map(Number); if (v.length !== 3 || v.some(isNaN)) throw new Error('اكتب ثلاثة أعداد مفصولة بفاصلة'); return v; }
  function scaleFor(pts) { const m = Math.max(1, ...pts.flat().map(Math.abs)); return 170 / m; }
  let drag = null;
  ['v_cv', 'p_cv'].forEach(id => {
    const c = $(id);
    c.onpointerdown = e => { drag = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); };
    c.onpointermove = e => { if (!drag) return; view.yaw += (e.clientX - drag[0]) * 0.01; view.pitch = Math.max(-1.4, Math.min(1.4, view.pitch + (e.clientY - drag[1]) * 0.01)); drag = [e.clientX, e.clientY]; (id === 'v_cv' ? runVec : runPlane)(); };
    c.onpointerup = () => drag = null;
  });
  function sq(v2) { const f = MC.sqrtForm(v2); return f ? ' = ' + f : ''; }
  function runVec() {
    const out = $('v_out'); let a, b; try { a = parse3($('v_a').value); b = parse3($('v_b').value); } catch (e) { out.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; return; }
    const cr = MC.cross(a, b), d = MC.dot(a, b), na = MC.norm(a), nb = MC.norm(b), ncr = MC.norm(cr);
    const { c, x } = ctxOf('v_cv'), W = c.width, H = c.height, s = scaleFor([a, b, cr].map(v => v.map(z => z * 0.8)).concat([[3, 3, 3]]));
    axes3(x, W, H, s, 1.2 * Math.max(...[a, b, cr].flat().map(Math.abs), 3));
    poly3(x, [[0, 0, 0], a, [a[0] + b[0], a[1] + b[1], a[2] + b[2]], b], W, H, s, css('--c1') + '33');
    arrow3(x, [0, 0, 0], a, W, H, s, css('--c1'), 'أ'); arrow3(x, [0, 0, 0], b, W, H, s, css('--c2'), 'ب'); arrow3(x, [0, 0, 0], cr, W, H, s, css('--c3'), 'أ×ب');
    const sums = ['|أ|² = ' + MC.dot(a, a) + sq(MC.dot(a, a)) + '  ⟹ |أ| = ' + f4(na), '|ب|² = ' + MC.dot(b, b) + sq(MC.dot(b, b)) + '  ⟹ |ب| = ' + f4(nb)];
    const ang = (na && nb) ? MC.angleBetween(a, b) : NaN;
    let h = '<h3>الضرب القياسي</h3>' + steps(['أ·ب = (' + a[0] + ')(' + b[0] + ') + (' + a[1] + ')(' + b[1] + ') + (' + a[2] + ')(' + b[2] + ') = ' + d].concat(sums, isNaN(ang) ? [] : ['cos θ = ' + d + ' / (' + f4(na) + ' × ' + f4(nb) + ') = ' + f4(d / (na * nb)), 'θ = ' + f4(ang) + '°']));
    h += '<h3>الضرب الاتجاهي</h3>' + steps(['أ×ب = (' + a[1] + '·' + b[2] + ' − ' + a[2] + '·' + b[1] + ' , ' + a[2] + '·' + b[0] + ' − ' + a[0] + '·' + b[2] + ' , ' + a[0] + '·' + b[1] + ' − ' + a[1] + '·' + b[0] + ')', 'أ×ب = (' + cr.join(', ') + ')', '|أ×ب|² = ' + MC.dot(cr, cr) + sq(MC.dot(cr, cr)) + ' ⟹ مساحة متوازي الأضلاع = ' + f4(ncr), 'مساحة المثلث = ' + f4(ncr / 2)]);
    h += '<h3>تطبيق</h3><p>' + (Math.abs(d) < 1e-9 ? 'المتجهان متعامدان.' : ncr < 1e-9 ? 'المتجهان متوازيان.' : 'مثال: قوة أ تؤثر على ذراع ب، عزم الدوران = أ×ب مقداره ' + f4(ncr) + ' (نفس رقم مساحة متوازي الأضلاع).') + '</p>';
    if (na > 0) h += '<p>مسقط ب على أ = ' + f4(d / na) + ' (الجزء من ب في اتجاه أ).</p>';
    out.innerHTML = h;
  }
  redraws.vec = runVec; $('v_go').onclick = runVec;

  function runPlane() {
    const out = $('p_out'); let A, B, C, P, D; try { A = parse3($('p_A').value); B = parse3($('p_B').value); C = parse3($('p_C').value); P = parse3($('p_P').value); D = parse3($('p_D').value); } catch (e) { out.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; return; }
    const pl = MC.plane3(A, B, C);
    if (MC.norm(pl.n) < 1e-9) { out.innerHTML = '<p class="err">النقط A وB وC على استقامة واحدة، مفيش مستوى وحيد.</p>'; ctxOf('p_cv'); return; }
    const AB = MC.sub(B, A), AC = MC.sub(C, A), dist = MC.distPointPlane(P, pl), al = MC.norm(D) ? MC.angleLinePlane(D, pl.n) : NaN;
    const { c, x } = ctxOf('p_cv'), W = c.width, H = c.height, s = scaleFor([A, B, C, P, [3, 3, 3]]) * 0.9;
    axes3(x, W, H, s, 1.2 * Math.max(...[A, B, C, P].flat().map(Math.abs), 3));
    poly3(x, [A, B, [B[0] + C[0] - A[0], B[1] + C[1] - A[1], B[2] + C[2] - A[2]], C], W, H, s, css('--c1') + '44');
    const nn = MC.norm(pl.n), t = (MC.dot(pl.n, P) - pl.d) / (nn * nn), F = [P[0] - pl.n[0] * t, P[1] - pl.n[1] * t, P[2] - pl.n[2] * t];
    line3(x, P, F, W, H, s, css('--c3'), 3, [7, 5]);
    [[A, 'A'], [B, 'B'], [C, 'C'], [P, 'P'], [F, 'H']].forEach(([q, n]) => { const Q = proj(q, W, H, s); dot(x, Q[0], Q[1], n === 'P' ? css('--c2') : n === 'H' ? css('--c3') : css('--c1'), 6); text(x, n, Q[0] + 8, Q[1] - 8, css('--text'), 16); });
    if (MC.norm(D)) { const e = [P[0] + D[0] / MC.norm(D) * 2, P[1] + D[1] / MC.norm(D) * 2, P[2] + D[2] / MC.norm(D) * 2]; line3(x, P, e, W, H, s, css('--c2'), 3); }
    const nx = pl.n.map(v => v), cstr = (v, n) => (v < 0 ? '−' : '+') + ' ' + Math.abs(v) + n;
    let h = '<h3>معادلة المستوى</h3>' + steps(['AB = (' + AB.join(', ') + ') ،  AC = (' + AC.join(', ') + ')', 'العمودي n = AB × AC = (' + nx.join(', ') + ')', 'n·(X − A) = 0  ⟹  ' + nx[0] + 'x ' + cstr(nx[1], 'y') + ' ' + cstr(nx[2], 'z') + ' = ' + pl.d]);
    h += '<h3>بعد النقطة P عن المستوى</h3>' + steps(['|n·P − d| / |n| = |' + MC.dot(pl.n, P) + ' − ' + pl.d + '| / ' + f4(nn) + sq(MC.dot(pl.n, pl.n)), '= ' + f4(dist) + ' (ارتفاع الطائرة عن السطح)']);
    if (!isNaN(al)) h += '<h3>زاوية مسار الهبوط مع السطح</h3>' + steps(['sin φ = |d·n| / (|d||n|) = ' + f4(Math.abs(MC.dot(D, pl.n)) / (MC.norm(D) * nn)), 'φ = ' + f4(al) + '°', 'لو المسار هيوصل للسطح: المسافة على المسار = ' + (al > 1e-6 ? f4(dist / Math.sin(al * Math.PI / 180)) : 'لا نهائية (موازي)')]);
    h += '<p>النقطة H (المسقط العمودي لـ P على المستوى) = (' + F.map(f4).join(', ') + ')</p>';
    out.innerHTML = h;
  }
  redraws.plane = runPlane; $('p_go').onclick = runPlane;

  // ---------- init ----------
  let saved = null; try { saved = localStorage.getItem('akml-theme'); } catch (e) { }
  const q = new URLSearchParams(location.search).get('theme');
  setTheme(q || saved || 'notebook');
  runBinom(); runCompound(); buildSc();
  window.scrollTo(0, 0); window.addEventListener('load', () => setTimeout(() => window.scrollTo(0, 0), 0));
  const h0 = location.hash.slice(1); show(document.getElementById(h0) && document.getElementById(h0).classList.contains('tab') ? h0 : 'map');
})();
