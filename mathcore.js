(function (root) {
  'use strict';
  function choose(n, k) { let r = 1n; for (let i = 1n; i <= BigInt(k); i++) r = r * (BigInt(n) - BigInt(k) + i) / i; return r; }

  // ---------- Binomial theorem: (a x^p + b x^q)^n ----------
  function binomial(a, p, b, q, n) {
    a = BigInt(a); b = BigInt(b);
    const terms = [];
    for (let r = 0; r <= n; r++) {
      const coef = choose(n, r) * a ** BigInt(n - r) * b ** BigInt(r);
      terms.push({ r, c: choose(n, r), coef, exp: p * (n - r) + q * r });
    }
    const merged = new Map();
    terms.forEach(t => merged.set(t.exp, (merged.get(t.exp) || 0n) + t.coef));
    const sumCoef = (a + b) ** BigInt(n);
    const middle = n % 2 === 0 ? [n / 2] : [(n - 1) / 2, (n + 1) / 2];
    return { terms, merged, sumCoef, middle };
  }
  function termWithExponent(a, p, b, q, n, k) {
    if (p === q) return null;
    const num = k - p * n, den = q - p;
    if (num % den !== 0) return null;
    const r = num / den;
    if (r < 0 || r > n) return null;
    return { r, coef: choose(n, r) * BigInt(a) ** BigInt(n - r) * BigInt(b) ** BigInt(r) };
  }
  function fmtPoly(a, p, b, q, n) {
    const t = binomial(a, p, b, q, n);
    const ex = [...t.merged.entries()].sort((x, y) => y[0] - x[0]);
    return ex.map(([e, c], i) => {
      const sign = c < 0n ? '-' : (i ? '+' : '');
      const ab = c < 0n ? -c : c;
      const cs = (ab === 1n && e !== 0) ? '' : ab.toString();
      const xs = e === 0 ? '' : e === 1 ? 'x' : 'x^' + e;
      return (i ? ' ' + sign + ' ' : sign) + cs + xs;
    }).join('');
  }

  // ---------- Expression parser / symbolic derivative ----------
  function tokenize(s) {
    const out = []; let i = 0;
    s = s.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi');
    while (i < s.length) {
      const ch = s[i];
      if (/[0-9.]/.test(ch)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; out.push({ k: 'n', v: parseFloat(s.slice(i, j)) }); i = j; }
      else if (/[a-z]/i.test(ch)) { let j = i; while (j < s.length && /[a-z]/i.test(s[j])) j++; out.push({ k: 'i', v: s.slice(i, j).toLowerCase() }); i = j; }
      else if ('+-*/^()'.includes(ch)) { out.push({ k: ch }); i++; }
      else throw new Error('رمز غير مفهوم: ' + ch);
    }
    return out;
  }
  const FUNCS = ['sin', 'cos', 'tan', 'exp', 'ln', 'sqrt', 'abs'];
  function parse(str) {
    const tk = tokenize(str); let pos = 0;
    const peek = () => tk[pos]; const next = () => tk[pos++];
    function expr() {
      let l = term();
      while (peek() && (peek().k === '+' || peek().k === '-')) { const o = next().k; const r = term(); l = { t: o === '+' ? 'add' : 'sub', a: l, b: r }; }
      return l;
    }
    function startsAtom(t) { return t && (t.k === 'n' || t.k === 'i' || t.k === '('); }
    function term() {
      let l = unary();
      for (;;) {
        const t = peek();
        if (t && (t.k === '*' || t.k === '/')) { next(); const r = unary(); l = { t: t.k === '*' ? 'mul' : 'div', a: l, b: r }; }
        else if (startsAtom(t)) { const r = unary(); l = { t: 'mul', a: l, b: r }; }
        else break;
      }
      return l;
    }
    function unary() {
      const t = peek();
      if (t && t.k === '-') { next(); return { t: 'neg', a: unary() }; }
      if (t && t.k === '+') { next(); return unary(); }
      return power();
    }
    function power() {
      const base = atom();
      if (peek() && peek().k === '^') { next(); const e = unary(); return { t: 'pow', a: base, b: e }; }
      return base;
    }
    function atom() {
      const t = next();
      if (!t) throw new Error('المعادلة ناقصة');
      if (t.k === 'n') return { t: 'num', v: t.v };
      if (t.k === '(') { const e = expr(); if (!peek() || peek().k !== ')') throw new Error('قوس ناقص'); next(); return e; }
      if (t.k === 'i') {
        if (t.v === 'x') return { t: 'x' };
        if (t.v === 'pi') return { t: 'num', v: Math.PI };
        if (t.v === 'e') return { t: 'num', v: Math.E };
        if (FUNCS.includes(t.v)) {
          if (!peek() || peek().k !== '(') throw new Error('اكتب ' + t.v + '(...)');
          next(); const e = expr(); if (!peek() || peek().k !== ')') throw new Error('قوس ناقص'); next();
          return { t: 'fn', n: t.v, a: e };
        }
        throw new Error('متغير غير معروف: ' + t.v + ' (استخدم x فقط)');
      }
      throw new Error('رمز غير متوقع');
    }
    const r = expr();
    if (pos < tk.length) throw new Error('كلام زيادة في آخر المعادلة');
    return r;
  }
  const N = v => ({ t: 'num', v });
  const isNum = (n, v) => n.t === 'num' && (v === undefined || n.v === v);
  function simp(n) {
    switch (n.t) {
      case 'num': case 'x': return n;
      case 'neg': { const a = simp(n.a); if (isNum(a)) return N(-a.v); if (a.t === 'neg') return a.a; return { t: 'neg', a }; }
      case 'fn': { const a = simp(n.a); return { t: 'fn', n: n.n, a }; }
      default: {
        const a = simp(n.a), b = simp(n.b);
        if (isNum(a) && isNum(b)) {
          const f = { add: (x, y) => x + y, sub: (x, y) => x - y, mul: (x, y) => x * y, div: (x, y) => x / y, pow: Math.pow }[n.t];
          const v = f(a.v, b.v); if (isFinite(v)) return N(v);
        }
        if (n.t === 'add') { if (isNum(a, 0)) return b; if (isNum(b, 0)) return a; }
        if (n.t === 'sub') { if (isNum(b, 0)) return a; if (isNum(a, 0)) return simp({ t: 'neg', a: b }); }
        if (n.t === 'mul') {
          if (isNum(a, 0) || isNum(b, 0)) return N(0);
          if (isNum(a, 1)) return b; if (isNum(b, 1)) return a;
          if (isNum(a, -1)) return simp({ t: 'neg', a: b }); if (isNum(b, -1)) return simp({ t: 'neg', a });
          if (isNum(b) && !isNum(a)) return { t: 'mul', a: b, b: a };
        }
        if (n.t === 'div') { if (isNum(a, 0)) return N(0); if (isNum(b, 1)) return a; }
        if (n.t === 'pow') { if (isNum(b, 0)) return N(1); if (isNum(b, 1)) return a; }
        return { t: n.t, a, b };
      }
    }
  }
  function D(n) {
    switch (n.t) {
      case 'num': return N(0);
      case 'x': return N(1);
      case 'neg': return { t: 'neg', a: D(n.a) };
      case 'add': return { t: 'add', a: D(n.a), b: D(n.b) };
      case 'sub': return { t: 'sub', a: D(n.a), b: D(n.b) };
      case 'mul': return { t: 'add', a: { t: 'mul', a: D(n.a), b: n.b }, b: { t: 'mul', a: n.a, b: D(n.b) } };
      case 'div': return { t: 'div', a: { t: 'sub', a: { t: 'mul', a: D(n.a), b: n.b }, b: { t: 'mul', a: n.a, b: D(n.b) } }, b: { t: 'pow', a: n.b, b: N(2) } };
      case 'pow':
        if (isNum(n.b)) return { t: 'mul', a: { t: 'mul', a: N(n.b.v), b: { t: 'pow', a: n.a, b: N(n.b.v - 1) } }, b: D(n.a) };
        return { t: 'mul', a: n, b: { t: 'add', a: { t: 'mul', a: D(n.b), b: { t: 'fn', n: 'ln', a: n.a } }, b: { t: 'div', a: { t: 'mul', a: n.b, b: D(n.a) }, b: n.a } } };
      case 'fn': {
        const u = n.a, du = D(u);
        let o;
        if (n.n === 'sin') o = { t: 'fn', n: 'cos', a: u };
        else if (n.n === 'cos') o = { t: 'neg', a: { t: 'fn', n: 'sin', a: u } };
        else if (n.n === 'tan') o = { t: 'pow', a: { t: 'fn', n: 'cos', a: u }, b: N(-2) };
        else if (n.n === 'exp') o = n;
        else if (n.n === 'ln') o = { t: 'div', a: N(1), b: u };
        else if (n.n === 'sqrt') o = { t: 'div', a: N(1), b: { t: 'mul', a: N(2), b: n } };
        else if (n.n === 'abs') o = { t: 'div', a: u, b: n };
        return { t: 'mul', a: o, b: du };
      }
    }
  }
  function derive(ast) { return simp(simp(D(ast))); }
  function evalAst(n, x) {
    switch (n.t) {
      case 'num': return n.v; case 'x': return x;
      case 'neg': return -evalAst(n.a, x);
      case 'add': return evalAst(n.a, x) + evalAst(n.b, x);
      case 'sub': return evalAst(n.a, x) - evalAst(n.b, x);
      case 'mul': return evalAst(n.a, x) * evalAst(n.b, x);
      case 'div': return evalAst(n.a, x) / evalAst(n.b, x);
      case 'pow': return Math.pow(evalAst(n.a, x), evalAst(n.b, x));
      case 'fn': { const v = evalAst(n.a, x); return { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs }[n.n](v); }
    }
  }
  function fmtNum(v) { if (Number.isInteger(v)) return String(v); return String(+v.toFixed(4)); }
  const PREC = { add: 1, sub: 1, mul: 2, div: 2, neg: 3, pow: 4 };
  function toStr(n, parent) {
    let s; const p = PREC[n.t] || 9;
    switch (n.t) {
      case 'num': s = n.v < 0 ? '(' + fmtNum(n.v) + ')' : fmtNum(n.v); break;
      case 'x': s = 'x'; break;
      case 'neg': s = '-' + toStr(n.a, 3); break;
      case 'add': s = toStr(n.a, 1) + ' + ' + toStr(n.b, 1); break;
      case 'sub': s = toStr(n.a, 1) + ' - ' + toStr(n.b, 2); break;
      case 'mul': s = toStr(n.a, 2) + '·' + toStr(n.b, 2); break;
      case 'div': s = toStr(n.a, 2) + '/' + toStr(n.b, 3); break;
      case 'pow': s = toStr(n.a, 5) + '^' + toStr(n.b, 5); break;
      case 'fn': s = n.n + '(' + toStr(n.a, 0) + ')'; break;
    }
    if (parent !== undefined && p < parent) s = '(' + s + ')';
    return s;
  }
  function critical(ast, lo, hi) {
    const d1 = derive(ast), d2 = derive(d1);
    const f = x => evalAst(d1, x); const out = []; const steps = 2000;
    let px = lo, pv = f(lo);
    for (let i = 1; i <= steps; i++) {
      const x = lo + (hi - lo) * i / steps, v = f(x);
      if (isFinite(pv) && isFinite(v) && ((pv < 0 && v >= 0) || (pv > 0 && v <= 0)) && Math.abs(pv - v) < 1e3) {
        let a = px, b = x;
        for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (f(a) * f(m) <= 0) b = m; else a = m; }
        const r = (a + b) / 2; const s2 = evalAst(d2, r);
        out.push({ x: r, y: evalAst(ast, r), kind: s2 > 1e-9 ? 'min' : s2 < -1e-9 ? 'max' : 'flat' });
      }
      px = x; pv = v;
    }
    return out;
  }

  // ---------- Related rates ----------
  function relatedRates(kind, p) {
    const r4 = v => +v.toFixed(4);
    const par = v => (v < 0 ? '(' + v + ')' : '' + v);
    if (kind === 'ladder') {
      const { L, x, dx } = p; const y = Math.sqrt(L * L - x * x); const dy = -x / y * dx;
      return { value: r4(dy), unit: 'م/ث', steps: [
        'x² + y² = L²  (فيثاغورس، L = ' + L + ' ثابت)',
        'نفاضل بالنسبة للزمن: 2x·dx/dt + 2y·dy/dt = 0',
        'y = √(' + L + '² − ' + x + '²) = ' + r4(y),
        'dy/dt = −(x/y)·dx/dt = −(' + x + '/' + r4(y) + ')×' + par(dx) + ' = ' + r4(dy)] };
    }
    if (kind === 'circle') { const { r, dr } = p; const v = 2 * Math.PI * r * dr; return { value: r4(v), unit: 'سم²/ث', steps: ['A = πr²', 'dA/dt = 2πr·dr/dt', 'dA/dt = 2π×' + r + '×' + par(dr) + ' = ' + r4(v)] }; }
    if (kind === 'sphere') { const { r, dr } = p; const v = 4 * Math.PI * r * r * dr; return { value: r4(v), unit: 'سم³/ث', steps: ['V = (4/3)πr³', 'dV/dt = 4πr²·dr/dt', 'dV/dt = 4π×' + r + '²×' + par(dr) + ' = ' + r4(v)] }; }
    if (kind === 'cars') {
      const { x, y, dx, dy } = p; const s = Math.hypot(x, y); const ds = (x * dx + y * dy) / s;
      return { value: r4(ds), unit: 'كم/س', steps: ['s² = x² + y²', '2s·ds/dt = 2x·dx/dt + 2y·dy/dt', 's = √(' + x + '² + ' + y + '²) = ' + r4(s), 'ds/dt = (x·dx/dt + y·dy/dt)/s = (' + x + '×' + par(dx) + ' + ' + y + '×' + par(dy) + ')/' + r4(s) + ' = ' + r4(ds)] };
    }
    throw new Error('unknown');
  }

  // ---------- Vectors in space ----------
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => Math.sqrt(dot(a, a));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const deg = r => r * 180 / Math.PI;
  function angleBetween(a, b) { const c = dot(a, b) / (norm(a) * norm(b)); return deg(Math.acos(Math.max(-1, Math.min(1, c)))); }
  function plane3(A, B, C) { const n = cross(sub(B, A), sub(C, A)); return { n, d: dot(n, A) }; }
  function distPointPlane(P, pl) { return Math.abs(dot(pl.n, P) - pl.d) / norm(pl.n); }
  function angleLinePlane(dir, n) { return deg(Math.asin(Math.min(1, Math.abs(dot(dir, n)) / (norm(dir) * norm(n))))); }
  function sqrtForm(v2) {
    if (!Number.isInteger(v2) || v2 < 0) return null; let k = 1, m = v2;
    for (let i = 2; i * i <= m; i++) while (m % (i * i) === 0) { m /= i * i; k *= i; }
    if (m === 1) return String(k); return (k === 1 ? '' : k) + '√' + m;
  }

  // ---------- Optimization ----------
  const boxVolume = (S, x) => x * (S - 2 * x) * (S - 2 * x);
  function bestBox(S) { return { x: S / 6, V: boxVolume(S, S / 6) }; }
  function canArea(V, r) { return 2 * Math.PI * r * r + 2 * V / r; }
  function bestCan(V) { const r = Math.cbrt(V / (2 * Math.PI)); return { r, h: 2 * r, A: canArea(V, r) }; }

  const api = { choose, binomial, termWithExponent, fmtPoly, parse, derive, evalAst, toStr, critical, relatedRates, dot, cross, norm, sub, angleBetween, plane3, distPointPlane, angleLinePlane, sqrtForm, boxVolume, bestBox, canArea, bestCan, deg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MC = api;
})(typeof self !== 'undefined' ? self : this);
