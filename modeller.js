// =============================================================
// Lanetli Vazolar - 3D MODELLER
// Vazolar (ve kırıkları), masa, mahzen, mumlar, fener, çekiç tutan el, kafatasları, hortlak, yarasa, örümcek…
// Hiç hazır model yok: hepsi burada matematikle üretilir.
// =============================================================

const Model = (() => {
  const T = THREE;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const rnd = Math.random, lerp = (a, b, t) => a + (b - a) * t, sik = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

  // ================= Heykel aracı: "uzaklık fonksiyonu"ndan pürüzsüz yüzey çıkarır (surface nets) =================
  const kapsul = (x, y, z, a, b, r1, r2 = r1) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = sik((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h);
  };
  const elips = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(...r); };
  const birles = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const oy = (a, b, k) => -birles(-a, b, k);      // a'dan b'yi yumuşakça oyar

  // Adım adım çalışabilir (yield): ağır yontma işi karelere bölünür, menü donmaz
  const bitir = g => { let r; do r = g.next(); while (!r.done); return r.value; };
  const heykel = (...a) => bitir(heykelG(...a));
  function* heykelG(f, lo, hi, h, uvF) {
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const d = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
    // Önce kaba ızgara: yüzeye uzak kutuların içi hesaplanmaz (sonuç aynı, iş üçte bir)
    const K = 3, R = 4.2 * h + 0.003, cx = Math.ceil((nx - 1) / K) + 2, cy = Math.ceil((ny - 1) / K) + 2, cz = Math.ceil((nz - 1) / K) + 2, q = new Float32Array(cx * cy * cz), uzak = new Int8Array(q.length);
    for (let k = 0; k < cz; k++) { for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) q[i + cx * (j + cy * k)] = f(lo[0] + i * K * h, lo[1] + j * K * h, lo[2] + k * K * h); if (k % 3 === 2) yield; }
    for (let k = 0; k < cz - 1; k++) for (let j = 0; j < cy - 1; j++) for (let i = 0; i < cx - 1; i++) { let a = 0, u = i + cx * (j + cy * k); for (let n = 0; n < 8; n++) { const v = q[u + (n & 1) + cx * ((n >> 1 & 1) + cy * (n >> 2))]; a += v > R ? 1 : v < -R ? -1 : 0; } uzak[u] = a === 8 ? 1 : a === -8 ? -1 : 0; }
    for (let k = 0; k < nz; k++) {
      const c = (k / K | 0) * cy * cx, z = lo[2] + k * h;
      for (let j = 0; j < ny; j++) { const b = c + (j / K | 0) * cx, y = lo[1] + j * h; for (let i = 0; i < nx; i++) { const s = uzak[b + (i / K | 0)]; d[I(i, j, k)] = s ? s * R : f(lo[0] + i * h, y, z); } }
      yield;
    }
    const no = new Int32Array(nx * ny * nz).fill(-1), P = [];
    for (let k = 0; k < nz - 1; k++) { if (k % 8 === 7) yield; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mx = 0, my = 0, mz = 0, n = 0;
      const e = (i0, j0, k0, i1, j1, k1) => { const a = d[I(i + i0, j + j0, k + k0)], b = d[I(i + i1, j + j1, k + k1)]; if ((a < 0) !== (b < 0)) { const t = a / (a - b); mx += i0 + (i1 - i0) * t; my += j0 + (j1 - j0) * t; mz += k0 + (k1 - k0) * t; n++; } };
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { e(0, a, b, 1, a, b); e(a, 0, b, a, 1, b); e(a, b, 0, a, b, 1); }
      if (n) { no[I(i, j, k)] = P.length / 3; P.push(lo[0] + (i + mx / n) * h, lo[1] + (j + my / n) * h, lo[2] + (k + mz / n) * h); }
    } }
    const S = [];
    const dort = (a, b, c, e, ters) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (ters) S.push(a, b, c, a, c, e); else S.push(a, c, b, a, e, c); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = d[I(i, j, k)] < 0;
      if (s !== d[I(i + 1, j, k)] < 0) dort(no[I(i, j - 1, k - 1)], no[I(i, j, k - 1)], no[I(i, j, k)], no[I(i, j - 1, k)], s);
      if (s !== d[I(i, j + 1, k)] < 0) dort(no[I(i - 1, j, k - 1)], no[I(i - 1, j, k)], no[I(i, j, k)], no[I(i, j, k - 1)], s);
      if (s !== d[I(i, j, k + 1)] < 0) dort(no[I(i - 1, j - 1, k)], no[I(i, j - 1, k)], no[I(i, j, k)], no[I(i - 1, j, k)], s);
    }
    const g = new T.BufferGeometry(), N = new Float32Array(P.length), U = new Float32Array(P.length / 3 * 2), e = h * 0.7;
    for (let q = 0; q < P.length; q += 3) {
      if (q % 600 === 597) yield;
      const x = P[q], y = P[q + 1], z = P[q + 2];
      const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
      N[q] = a / l; N[q + 1] = b / l; N[q + 2] = c / l;
      const uv = uvF ? uvF(x, y, z) : [x * 0.8 + z * 0.8, y + z * 0.3]; U[q / 3 * 2] = uv[0]; U[q / 3 * 2 + 1] = uv[1];
    }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(S);
    return g;
  }

  // Geometrileri tek parçada birleştir (position, normal, uv + istenen ekler)
  function birlestir(liste, ekler = []) {
    const g = new T.BufferGeometry(), ad = ['position', 'normal', 'uv', ...ekler];
    const duz = liste.map(([geo, m]) => { let x = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) x.applyMatrix4(m); return x; });
    ad.forEach(a => {
      const oge = a === 'uv' ? 2 : a === 'ic' || a === 'ao' ? 1 : 3, top = duz.reduce((s, x) => s + x.attributes.position.count, 0), d = new Float32Array(top * oge); let yer = 0;
      duz.forEach(x => { if (x.attributes[a]) d.set(x.attributes[a].array, yer); yer += x.attributes.position.count * oge; });
      g.setAttribute(a, new T.BufferAttribute(d, oge));
    });
    duz.forEach(x => x.dispose());
    return g;
  }
  const mat4 = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(...(Array.isArray(s) ? s : [s, s, s])));
  const uvOlcek = (g, a, b = a) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); return g; };
  // Düzlem/şekil geometrisinin uv'sini metre cinsinden köşe konumundan al
  const uvMetre = (g, a = 'x', b = 'y') => { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = p['get' + a.toUpperCase()](i); u[i * 2 + 1] = p['get' + b.toUpperCase()](i); } g.setAttribute('uv', new T.BufferAttribute(u, 2)); return g; };

  // Yumuşak nokta dokusu (gölge lekesi, ışık halesi, duman)
  function lekeDokusu(n, f) {
    const v = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = f((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1), k = (y * n + x) * 4; v[k] = v[k + 1] = v[k + 2] = 255; v[k + 3] = sik(a) * 255; }
    const t = new T.DataTexture(v, n, n); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
  }
  const HALE = lekeDokusu(64, (x, y) => Math.pow(sik(1 - Math.hypot(x, y)), 2.4));
  const GOLGE = lekeDokusu(64, (x, y) => Math.pow(sik(1 - Math.hypot(x, y)), 1.25) * 0.95);

  // ================= VAZOLAR =================
  // [yarıçap, yükseklik] noktaları: dip ortasından dudağa. Aradan yumuşak eğri geçirilir.
  const PROFIL = [
    { ad: 'amfora', kulp: 2, n: [[0, 0.012], [0.09, 0.008], [0.125, 0], [0.13, 0.03], [0.115, 0.055], [0.18, 0.13], [0.255, 0.27], [0.272, 0.37], [0.235, 0.48], [0.14, 0.565], [0.088, 0.62], [0.082, 0.70], [0.105, 0.745], [0.135, 0.762], [0.137, 0.782]] },
    { ad: 'kup', kulp: 0, n: [[0, 0.01], [0.10, 0.006], [0.145, 0], [0.155, 0.02], [0.225, 0.10], [0.285, 0.22], [0.292, 0.33], [0.25, 0.44], [0.175, 0.505], [0.158, 0.535], [0.182, 0.565], [0.198, 0.585], [0.196, 0.605]] },
    { ad: 'testi', kulp: 1, n: [[0, 0.012], [0.08, 0.008], [0.118, 0], [0.124, 0.035], [0.16, 0.10], [0.222, 0.25], [0.236, 0.38], [0.20, 0.52], [0.125, 0.63], [0.074, 0.70], [0.068, 0.78], [0.09, 0.825], [0.118, 0.842], [0.119, 0.86]] },
    { ad: 'urna', kulp: 2, n: [[0, 0.02], [0.07, 0.016], [0.13, 0], [0.135, 0.025], [0.08, 0.06], [0.075, 0.085], [0.165, 0.16], [0.262, 0.29], [0.278, 0.40], [0.245, 0.49], [0.185, 0.54], [0.165, 0.57], [0.185, 0.61], [0.21, 0.63], [0.208, 0.648]] },
    { ad: 'yuvarlak', kulp: 0, n: [[0, 0.012], [0.09, 0.008], [0.13, 0], [0.138, 0.02], [0.215, 0.085], [0.276, 0.20], [0.285, 0.29], [0.255, 0.40], [0.175, 0.485], [0.098, 0.535], [0.08, 0.585], [0.088, 0.64], [0.12, 0.675], [0.122, 0.692]] },
  ];
  const SAT = 46, SUT = 60, ET = 0.017;
  PROFIL.forEach(p => {
    const e = new T.CatmullRomCurve3(p.n.map(([r, y]) => V(r, y, 0)), false, 'centripetal');
    p.r = []; p.y = []; p.nr = []; p.ny = []; p.ir = []; p.iy = []; p.s = [];
    const L = e.getLength(); let onceki = null, s = 0;
    for (let i = 0; i <= SAT; i++) {
      const q = e.getPointAt(i / SAT), t = e.getTangentAt(i / SAT); if (onceki) s += q.distanceTo(onceki); onceki = q;
      p.r.push(Math.max(0, q.x)); p.y.push(q.y); p.nr.push(t.y); p.ny.push(-t.x); p.s.push(s / L);
      p.ir.push(Math.max(0, q.x - t.y * ET)); p.iy.push(Math.max(q.y + t.x * ET, 0.02));
    }
    p.ny[0] = -1; p.nr[0] = 0; p.L = L; p.h = p.y[SAT]; p.rEn = Math.max(...p.r); p.taban = 0.125;
    // y yüksekliğindeki yarıçap (fizik ve yılanın yolu için)
    p.yaricap = y => { let b = 0; for (let i = 0; i <= SAT; i++) if (Math.abs(p.y[i] - y) < 0.03) b = Math.max(b, p.r[i]); return b; };
  });

  // Vazoyu (θ, yükseklik) haritasında hücrelere bölüp gerçek kalınlığı olan parçalar üretir.
  // tohumlar: hücre merkezleri [θ, s]; grup: hücre → parça no. Tek hücre verilirse sağlam vazo çıkar.
  // Pişmiş toprak düz ve köşeli kırılır: çizgiler sadece hafifçe kavislenir
  function warp(W, th, s) { return [th + 0.040 * Math.sin(s * 8 + W[0]) + 0.013 * Math.sin(s * 33 + th * 2 + W[1]), s + 0.012 * Math.sin(th * 3 + W[2]) + 0.0055 * Math.sin(th * 11 + s * 9 + W[3])]; }
  function hucreUzak(p, tohum, th, s) { let a = Math.abs(th - tohum[0]) % (Math.PI * 2); if (a > Math.PI) a = Math.PI * 2 - a; const x = a * p.rEn * 0.85, y = (s - tohum[1]) * p.L; return x * x + y * y; }
  function parcala(p, tohumlar = [[0, 0.5]], W = [0, 0, 0, 0], grup = null) {
    const K = tohumlar.length, G = grup ? Math.max(...grup) + 1 : 1, cik = Array.from({ length: G }, () => ({ p: [], n: [], u: [], i: [] }));
    const kos = [];
    for (let i = 0; i <= SAT; i++) for (let j = 0; j <= SUT; j++) {
      const th = j / SUT * Math.PI * 2, c = Math.sin(th), si = Math.cos(th), k = { d: p.r[i], o: [p.r[i] * c, p.y[i], p.r[i] * si], i: [p.ir[i] * c, p.iy[i], p.ir[i] * si], n: [p.nr[i] * c, p.ny[i], p.nr[i] * si], u: [j / SUT, p.s[i]], ust: i === SAT };
      if (K > 1) { const w = warp(W, th, p.s[i]); k.m = tohumlar.map(t => hucreUzak(p, t, w[0], w[1])); let e = 0; for (let q = 1; q < K; q++) if (k.m[q] < k.m[e]) e = q; k.e = e; } else k.e = 0;
      kos.push(k);
    }
    const kar = (t, w, a) => { const s = [0, 0, 0]; for (let q = 0; q < 3; q++) for (let x = 0; x < t[q][a].length; x++) s[x] += t[q][a][x] * w[q]; return s; };
    const yaz = (c, P, N, U, ic) => { c.p.push(P[0], P[1], P[2]); c.n.push(N[0], N[1], N[2]); c.u.push(U[0], U[1]); c.i.push(ic); };
    const duvar = (c, t, wa, wb, ic) => {      // dış yüzden iç yüze kırık kesiti
      const a = kar(t, wa, 'o'), b = kar(t, wb, 'o'), a2 = kar(t, wa, 'i'), b2 = kar(t, wb, 'i'), ua = kar(t, wa, 'u'), ub = kar(t, wb, 'u');
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [a2[0] - a[0], a2[1] - a[1], a2[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => -x / l);
      const i2 = ic === 2 ? 3 : ic; yaz(c, a, n, ua, ic); yaz(c, a2, n, ua, i2); yaz(c, b, n, ub, ic); yaz(c, b, n, ub, ic); yaz(c, a2, n, ua, i2); yaz(c, b2, n, ub, i2);
    };
    const ucgen = t => {
      const aday = [...new Set([t[0].e, t[1].e, t[2].e])];
      for (const h of aday) {
        let pol = [{ w: [1, 0, 0], f: new Set() }, { w: [0, 1, 0], f: new Set() }, { w: [0, 0, 1], f: new Set() }];
        for (const o of aday) {
          if (o === h || !pol.length) continue;
          const g = pol.map(x => { let s = 0; for (let q = 0; q < 3; q++) s += x.w[q] * (t[q].m[h] - t[q].m[o]); return s; }), yeni = [];
          for (let a = 0; a < pol.length; a++) {
            const b = (a + 1) % pol.length;
            if (g[a] <= 0) yeni.push(pol[a]);
            if ((g[a] <= 0) !== (g[b] <= 0)) { const r = g[a] / (g[a] - g[b]); const f = new Set([...pol[a].f].filter(x => pol[b].f.has(x))); f.add(o); yeni.push({ w: pol[a].w.map((x, q) => x + (pol[b].w[q] - x) * r), f }); }
          }
          pol = yeni;
        }
        if (pol.length < 3) continue;
        const c = cik[grup ? grup[h] : 0];
        const ko = pol.map(x => ({ o: kar(t, x.w, 'o'), i: kar(t, x.w, 'i'), n: kar(t, x.w, 'n'), u: kar(t, x.w, 'u') }));
        for (let a = 1; a < ko.length - 1; a++) {
          [ko[0], ko[a], ko[a + 1]].forEach(k => yaz(c, k.o, k.n, k.u, 0));
          [ko[0], ko[a + 1], ko[a]].forEach(k => yaz(c, k.i, k.n.map(x => -x), k.u, 1));
        }
        for (let a = 0; a < pol.length; a++) {
          const b = pol[(a + 1) % pol.length]; let ort = -1; pol[a].f.forEach(x => { if (b.f.has(x)) ort = x; });
          if (ort >= 0 && (!grup || grup[ort] !== grup[h])) duvar(c, t, pol[a].w, b.w, 2);
          const ustte = w => t.every((k, q) => w[q] < 1e-6 || k.ust); if (ustte(pol[a].w) && ustte(b.w)) duvar(c, t, pol[a].w, b.w, 0);
        }
      }
    };
    const N = SUT + 1;
    for (let i = 0; i < SAT; i++) for (let j = 0; j < SUT; j++) { const a = kos[i * N + j], b = kos[i * N + j + 1], c = kos[(i + 1) * N + j], d = kos[(i + 1) * N + j + 1]; if (i) ucgen([a, b, d]); ucgen([a, d, c]); }
    return cik.map(c => {
      if (!c.p.length) return null;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(c.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(c.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(c.u, 2)); g.setAttribute('ic', new T.Float32BufferAttribute(c.i, 1));
      return g;
    });
  }

  function kulpGeo(p, aci) {
    const H = p.h, ust = p.ad === 'urna' ? 0.50 : H - 0.08, alt = p.ad === 'urna' ? 0.34 : p.ad === 'testi' ? 0.44 : 0.49;
    const r1 = p.yaricap(ust), r2 = p.yaricap(alt), cik = p.ad === 'urna' ? 0.075 : p.ad === 'testi' ? 0.13 : 0.10, or = Math.max(r1, r2 * 0.75);
    const e = new T.CatmullRomCurve3([V(r1 - 0.006, ust), V(or + cik * 0.62, ust + 0.028), V(or + cik, lerp(ust, alt, 0.38)), V(r2 + cik * 0.42, lerp(ust, alt, 0.78)), V(r2 - 0.006, alt)]);
    const g = new T.TubeGeometry(e, 26, 0.0165, 9); const q = g.attributes.position, k = V();
    for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) * 1.55);                    // yassı şerit kulp
    g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.02 + u.getX(i) * 0.12, 0.86 + u.getY(i) * 0.05);
    g.setAttribute('ic', new T.BufferAttribute(new Float32Array(q.count), 1)); g.rotateY(aci); return g;
  }
  const vazoGeo = new Map();
  function vazoGeometri(no) {
    if (!vazoGeo.has(no)) {
      const p = PROFIL[no], govde = parcala(p)[0], kulplar = [];
      if (p.kulp) kulplar.push(kulpGeo(p, 0.0)); if (p.kulp > 1) kulplar.push(kulpGeo(p, Math.PI));
      vazoGeo.set(no, { govde: kulplar.length ? birlestir([[govde], ...kulplar.map(k => [k])], ['ic']) : govde, kulplar });
    }
    return vazoGeo.get(no);
  }

  const bosCatlak = new T.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1); bosCatlak.needsUpdate = true;
  function vazoMalzeme(desen, renk) {
    const u = { tCatlak: { value: bosCatlak }, zCatlak: { value: 0 }, zKirik: { value: 0 } };
    const m = Doku.mat('vazo' + desen, {
      renk, u, toz: 0.85, anahtar: 'vazo',
      kose: 'attribute float ic; varying float vIc;', koseAna: 'vIc = ic;',
      genel: 'varying float vIc; uniform sampler2D tCatlak; uniform float zCatlak, zKirik;',
      cekirdek: `
	if ( vIc > 0.5 ) { float zi = zg( vec3( vMapUv * vec2( 260.0, 170.0 ), 1.0 ) ), zb = zg( vec3( vMapUv * vec2( 13.0, 8.0 ), 4.0 ) ); roughnessFactor = 0.95;
	  if ( vIc < 1.5 ) {   // iç yüz: çömlekçinin parmak izleri (halkalar), kireç ve tortu lekesi
	    float zf = vMapUv.y * 430.0 + 5.0 * zg( vec3( vMapUv * vec2( 7.0, 15.0 ), 5.0 ) ), zk = smoothstep( 2.4, 0.7, fwidth( zf ) );
	    normal = normalize( normal + tbn[ 1 ] * cos( zf ) * 0.22 * zk * ( 0.4 + zb ) );
	    vec3 kil = mix( vec3( 0.232, 0.120, 0.068 ), vec3( 0.142, 0.086, 0.058 ), smoothstep( 0.35, 0.75, zb ) ) * ( 0.72 + 0.45 * zi ) * ( 1.0 - 0.07 * zk * ( 0.5 + 0.5 * sin( zf ) ) );
	    kil = mix( kil, vec3( 0.28, 0.24, 0.19 ), 0.38 * smoothstep( 0.60, 0.80, zg( vec3( vMapUv * vec2( 34.0, 21.0 ), 9.0 ) ) * 0.7 + zi * 0.3 ) ); kil *= mix( 0.62, 1.0, smoothstep( 0.05, 0.42, vMapUv.y ) );
	    diffuseColor.rgb = kil * mix( mix( 0.02, 0.85, smoothstep( 0.62, 1.0, vMapUv.y ) ), 1.0, zKirik ); zOyuk *= mix( smoothstep( 0.5, 1.0, vMapUv.y ), 1.0, zKirik ); }
	  else {   // kırık kesiti: fırında dışı kızarır, ortası gri kalır
	    float zo = abs( vIc - 2.5 ) * 2.0 + ( zg( vec3( vMapUv * vec2( 120.0, 80.0 ), 2.0 ) ) - 0.5 ) * 0.5; diffuseColor.rgb = mix( vec3( 0.185, 0.150, 0.125 ), vec3( 0.47, 0.265, 0.165 ), smoothstep( 0.18, 0.62, zo ) ) * ( 0.62 + 0.62 * zi );
	    normal = normalize( normal + ( tbn[ 0 ] * ( zi - 0.5 ) + tbn[ 1 ] * ( zg( vec3( vMapUv * vec2( 210.0, 230.0 ), 6.0 ) ) - 0.5 ) ) * 0.8 ); } }
	else if ( zKirik > 0.5 ) {   // dış yüz: kırık kenarı boyunca sır ve boya atmış, çıplak kil görünür
	  float zc = texture2D( tCatlak, vMapUv ).r, zd = zg( vec3( vMapUv * vec2( 70.0, 48.0 ), 3.0 ) ) * 0.65 + zg( vec3( vMapUv * vec2( 210.0, 140.0 ), 8.0 ) ) * 0.35, zs = smoothstep( 0.16, 0.05, zc - 0.34 * ( zd - 0.46 ) );
	  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.44, 0.255, 0.160 ) * ( 0.7 + 0.5 * zd ), zs * 0.92 ); roughnessFactor = mix( roughnessFactor, 0.95, zs ); }
	else if ( zCatlak > 0.0 ) { vec4 zc = texture2D( tCatlak, vMapUv ); float acik = smoothstep( zCatlak, zCatlak - 0.12, zc.g );
	  float cz = smoothstep( 0.17 * acik + 0.05, 0.03 * acik, zc.r ) * step( 0.01, acik ), kn = smoothstep( 0.42, 0.12, zc.r + 0.22 * zg( vec3( vMapUv * vec2( 90.0, 60.0 ), 3.0 ) ) - 0.05 ) * acik; kn = max( kn, smoothstep( 0.085, 0.045, zc.g + 0.03 * zg( vec3( vMapUv * vec2( 140.0, 90.0 ), 7.0 ) ) ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.50, 0.27, 0.15 ), kn * 0.85 ); diffuseColor.rgb *= 1.0 - 0.96 * cz; roughnessFactor = mix( roughnessFactor, 0.95, max( cz, kn * 0.6 ) ); }`,
    });
    return m;
  }

  // İlk darbede hazırlanır: vurulan noktanın çevresinde küçük, uzakta büyük parçalar
  function kirikPlani(p, th0, s0, adet) {
    const tohum = [], W = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
    // Darbe noktasının çevresinde iç içe iki halka: sınırları ışın ışın ve halka halka çatlak olur
    const yakin = Math.max(5, Math.floor(adet * 0.42)), ic = Math.min(4, Math.floor(yakin * 0.45)), don = rnd() * 6.283;
    for (let k = 0; k < yakin; k++) { const h = k < ic ? 0 : 1, n = h ? yakin - ic : ic, a = don + h * 0.6 + ((h ? k - ic : k) + (rnd() - 0.5) * 0.55) / n * 6.283, r = (h ? 0.155 : 0.055) * (0.8 + rnd() * 0.45); tohum.push([(th0 + Math.cos(a) * r / (p.rEn * 0.85) + Math.PI * 4) % (Math.PI * 2), sik(s0 + Math.sin(a) * r / p.L, 0.2, 0.99)]); }
    for (let k = yakin; k < adet; k++) {
      let en = null, enU = -1;
      for (let d = 0; d < 14; d++) {
        const c = [rnd() * Math.PI * 2, 0.08 + rnd() * 0.92];
        c[0] = (c[0] + Math.PI * 4) % (Math.PI * 2);
        let u = 9; tohum.forEach(t => { u = Math.min(u, hucreUzak(p, t, c[0], c[1])); }); if (u > enU) { enU = u; en = c; }
      }
      tohum.push(en);
    }
    // Dibe yakın hücreler tek parça kalır: yılanın kangal olduğu kırık dip
    const grup = []; let g = 1; tohum.forEach((t, i) => { grup[i] = t[1] < 0.30 ? 0 : g++; });
    if (!grup.includes(0)) { tohum.push([0, 0.1], [2.1, 0.1], [4.2, 0.1]); grup.push(0, 0, 0); }
    return { tohum, W, grup, th0, s0 };
  }
  // Çatlak haritası: kırmızı = en yakın kırık çizgisine uzaklık, yeşil = darbeden uzaklık. Parçalar tam bu çizgilerden ayrılır.
  function catlakDokusu(p, plan) {
    const en = 256, boy = 176, v = new Uint8Array(en * boy * 4);
    for (let y = 0; y < boy; y++) for (let x = 0; x < en; x++) {
      const th = (x + 0.5) / en * Math.PI * 2, s = (y + 0.5) / boy, w = warp(plan.W, th, s); let a = 9, b = 9;
      for (const t of plan.tohum) { const d = hucreUzak(p, t, w[0], w[1]); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      const k = (y * en + x) * 4; v[k] = sik((Math.sqrt(b) - Math.sqrt(a)) / 0.05) * 255; v[k + 1] = sik(Math.sqrt(hucreUzak(p, [plan.th0, plan.s0], th, s)) / 0.75) * 255; v[k + 3] = 255;
    }
    const t = new T.DataTexture(v, en, boy); t.wrapS = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t;
  }
  // Geometriyi ağırlık merkezine taşır, çarpma noktalarını seçer
  const YONLER = []; for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7, r = Math.sqrt(1 - y * y), a = i * 2.39996; YONLER.push(V(Math.cos(a) * r, y, Math.sin(a) * r)); }
  function cisimYap(geo) {
    geo.computeBoundingBox(); const m = V(), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { m.x += p.getX(i); m.y += p.getY(i); m.z += p.getZ(i); } m.divideScalar(p.count);
    geo.translate(-m.x, -m.y, -m.z);
    // Kavisli parçanın sırtı da masaya değer: dış yüzün baktığı yönde ek çarpma noktaları
    const nr = geo.attributes.normal, ic = geo.attributes.ic, n = V(); if (nr && ic) for (let i = 0; i < p.count; i++) if (ic.getX(i) < 0.5) n.add(V(nr.getX(i), nr.getY(i), nr.getZ(i)));
    const yonler = [...YONLER]; if (n.lengthSq() > 1) { n.normalize(); const a = V(-n.z, 0, n.x).normalize(), b = V().crossVectors(n, a); yonler.push(n); for (let k = 0; k < 10; k++) { const e = k < 5 ? 0.24 : 0.5, w = k * 1.2566; yonler.push(n.clone().addScaledVector(a, Math.cos(w) * e).addScaledVector(b, Math.sin(w) * e).normalize()); } }
    const sec = new Map(); yonler.forEach(y => { let en = -9, e = 0; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * y.x + p.getY(i) * y.y + p.getZ(i) * y.z; if (d > en) { en = d; e = i; } } const q = V(p.getX(e), p.getY(e), p.getZ(e)); sec.set(q.toArray().map(x => x.toFixed(3)).join(), q); });
    return { merkez: m, noktalar: [...sec.values()] };
  }

  // ================= ALEV =================
  const alevZaman = { value: 0 };
  const alevGeo = new T.PlaneGeometry(1, 1).translate(0, 0.42, 0);
  function alevYap(boy = 0.13) {
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { zZ: alevZaman, zFaz: { value: rnd() * 50 }, zGuc: { value: 1 }, zEgim: { value: 0 } },
      vertexShader: `varying vec2 vU; uniform float zEgim, zGuc; void main() { vU = uv; vec4 m = modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); vec3 d = cameraPosition - m.xyz; d.y = 0.0; d = normalize( d ); vec3 s = vec3( d.z, 0.0, -d.x ); float b = length( modelMatrix[ 1 ].xyz );
        vec3 p = m.xyz + s * position.x * b * 0.62 + vec3( 0.0, position.y * b * ( 0.35 + 0.65 * zGuc ), 0.0 ) + s * zEgim * uv.y * uv.y * b; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: `varying vec2 vU; uniform float zZ, zFaz, zGuc;
        float h( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); } float n( vec2 x ) { vec2 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
        void main() { float y = vU.y, t = zZ + zFaz; float x = ( vU.x - 0.5 ) * 2.0; x += ( n( vec2( y * 2.5 - t * 3.6, zFaz ) ) - 0.5 ) * 1.1 * y * y;
          float g = 0.40 * pow( max( 0.0, 1.0 - y ), 0.75 ) * smoothstep( 0.0, 0.20, y ) + 0.02; float k = 1.0 - smoothstep( g * 0.35, g, abs( x ) ); k *= smoothstep( 1.0, 0.72, y );
          float ic = 1.0 - smoothstep( 0.0, g * 0.75, abs( x ) ); vec3 c = mix( vec3( 1.0, 0.27, 0.035 ), vec3( 1.0, 0.72, 0.30 ), ic ) * ( 1.4 + 3.2 * ic );
          c = mix( vec3( 0.06, 0.16, 0.8 ), c, smoothstep( 0.05, 0.24, y ) ); c *= mix( 1.0, 0.25, smoothstep( 0.16, 0.26, y ) * ( 1.0 - smoothstep( 0.26, 0.40, y ) ) * smoothstep( 0.3, 0.0, abs( x ) ) );
          gl_FragColor = vec4( c * k * zGuc, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const a = new T.Mesh(alevGeo, m); a.scale.setScalar(boy); a.frustumCulled = false; a.renderOrder = 5;
    return a;
  }
  function haleYap(boy, renk = 0xff8c3a, guc = 0.35) { const s = new T.Sprite(new T.SpriteMaterial({ map: HALE, color: renk, transparent: true, opacity: guc, blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(boy); s.renderOrder = 6; return s; }

  // ================= MUM =================
  let mumMalz = null;
  function mumYap(r, h) {
    mumMalz ??= new T.MeshPhysicalMaterial({ color: 0xcdb88e, roughness: 0.42, vertexColors: true, clearcoat: 0.25, clearcoatRoughness: 0.4 });
    const S = 26, K = 18, P = [], C = [], I = [], faz = rnd() * 9, dam = Array.from({ length: 5 }, () => [rnd() * 6.28, 0.25 + rnd() * 0.65, 0.10 + rnd() * 0.09]);
    for (let i = 0; i <= S; i++) for (let j = 0; j <= K; j++) {
      const a = j / K * Math.PI * 2, t = i / S; let y, rr;
      const kenar = h * (1 + 0.05 * Math.sin(a * 2 + faz) + 0.03 * Math.sin(a * 5 + faz));
      if (t < 0.72) { const q = t / 0.72; y = q * kenar; rr = r * (1.03 - 0.05 * q); dam.forEach(([da, du, dg]) => { let f = Math.abs(a - da); if (f > Math.PI) f = 6.283 - f; const al = 1 - du; if (q > al) rr += r * 0.17 * Math.exp(-(f * f) / (dg * dg * 2)) * Math.min(1, (q - al) * 9 + 0.2) * (q < al + 0.08 ? 1.35 : 1); }); if (q < 0.05) rr += r * 0.5 * (1 - q / 0.05); }
      else { const q = (t - 0.72) / 0.28; rr = r * 0.97 * (1 - q); y = kenar - r * 0.55 * Math.sqrt(q) * (1 - 0.2 * q) * 0.9; }
      P.push(Math.cos(a) * rr, y, Math.sin(a) * rr); const g = Math.exp(-(h - Math.min(y, h)) / 0.055); C.push(1 + g * 1.6, 1 + g * 0.55, 1 + g * 0.05);
      if (i < S && j < K) { const q = i * (K + 1) + j; I.push(q, q + K + 1, q + 1, q + 1, q + K + 1, q + K + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    g.translate(0, -h / 2, 0);                                                                   // merkez = ağırlık merkezi (devrilebilsin)
    const grup = new T.Group(), m = new T.Mesh(g, mumMalz); m.castShadow = true; m.receiveShadow = true;
    const fitil = new T.Mesh(new T.CylinderGeometry(0.0022, 0.003, 0.026, 5), new T.MeshStandardMaterial({ color: 0x120c08, roughness: 1 })); fitil.position.y = h / 2 - r * 0.5 + 0.018; fitil.rotation.z = 0.2;
    const alev = alevYap(0.085 + r * 0.55); alev.position.y = h / 2 - r * 0.5 + 0.024; const hale = haleYap(0.42); hale.position.y = alev.position.y + 0.04;
    grup.add(m, fitil, alev, hale);
    const n = []; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; n.push(V(Math.cos(a) * r * 1.02, -h / 2, Math.sin(a) * r * 1.02), V(Math.cos(a) * r, h / 2, Math.sin(a) * r)); }
    return { grup, alev, hale, h, r, noktalar: n, guc: 1, yanik: true, faz: rnd() * 100 };
  }

  // ================= MASA =================
  function masaYap() {
    const R = Fizik.MASA_R, grup = new T.Group();
    const ust = uvMetre(new T.CircleGeometry(R, 96)); const m = Doku.mat('masa', { toz: 0.30, renk: 0xe8dccd });
    const t = new T.Mesh(ust, m); t.rotation.x = -Math.PI / 2; t.receiveShadow = true; grup.add(t);
    const prof = [[R, 0], [R + 0.022, -0.012], [R + 0.03, -0.03], [R + 0.03, -0.2], [R + 0.01, -0.225], [R - 0.35, -0.23]].map(([a, b]) => new T.Vector2(a, b)).reverse();
    const kenar = new T.Mesh(uvOlcek(new T.LatheGeometry(prof, 96), 24, 0.6), Doku.mat('metal', { renk: 0x4c4640, metal: 0.85, puruz: 1.2, pas: 0.72 })); kenar.castShadow = kenar.receiveShadow = true; grup.add(kenar);
    const civi = new T.InstancedMesh(new T.SphereGeometry(0.026, 8, 5, 0, 6.3, 0, 1.6), kenar.material, 44), M = new T.Matrix4(), q = new T.Quaternion();
    for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, n = V(Math.sin(a), 0, Math.cos(a)); q.setFromUnitVectors(V(0, 1, 0), n); M.compose(n.clone().multiplyScalar(R + 0.03).setY(-0.115), q, V(1, 0.55, 1)); civi.setMatrixAt(i, M); } grup.add(civi);
    const ayak = new T.Mesh(uvOlcek(new T.LatheGeometry([[1.5, -1.06], [1.45, -0.95], [0.9, -0.82], [0.72, -0.6], [0.95, -0.4], [2.2, -0.23]].map(([a, b]) => new T.Vector2(a, b)), 40), 6, 1), Doku.mat('masa', { renk: 0x8a7a6a })); grup.add(ayak);
    // Masaya kızgın demirle dağlanmış lanet halkası: kuyruğunu yutan yılan ve işaretler
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.translate(512, 512); const o = 512 / R;
    g.strokeStyle = 'rgba(8,3,1,.82)'; g.fillStyle = 'rgba(8,3,1,.8)'; g.lineCap = 'round';
    [[3.62, 3], [3.36, 2], [2.98, 1.5]].forEach(([r, l]) => { g.lineWidth = l; for (let k = 0; k < 120; k++) { if (rnd() < 0.06) continue; g.beginPath(); g.arc(0, 0, r * o + (rnd() - 0.5) * 0.8, k / 120 * 6.283, (k + 1.05) / 120 * 6.283); g.stroke(); } });
    for (let k = 0; k < 56; k++) {                                                              // işaretler
      g.save(); g.rotate(k / 56 * Math.PI * 2); g.translate(0, -3.49 * o); g.lineWidth = 2.6; g.beginPath(); let x = 0, y = 0; g.moveTo((rnd() - 0.5) * 10, -11);
      for (let s = 0; s < 4; s++) { x = (Math.floor(rnd() * 3) - 1) * 7; y = -11 + s * 7.3; if (rnd() < 0.3) g.quadraticCurveTo(-x, y - 4, x, y); else g.lineTo(x, y); } if (rnd() < 0.4) { g.moveTo(6, 0); g.arc(0, 0, 6, 0, 6.28); } g.stroke(); g.restore();
    }
    for (let k = 0; k < 230; k++) { const a = k / 230 * 5.95 + 0.2, r = 3.17 * o + Math.sin(k * 0.42) * 3, l = 9 * Math.min(1, k / 60) * (k > 218 ? 1.35 : 1); g.lineWidth = 2; g.save(); g.rotate(a); g.beginPath(); g.ellipse(0, -r, 2.4, l, 0, 0, 6.28); k % 2 ? g.stroke() : g.fill(); g.restore(); }
    g.save(); g.rotate(6.2); g.beginPath(); g.ellipse(0, -3.17 * o, 22, 13, 0, 0, 6.28); g.fill(); g.restore();
    const dt = new T.CanvasTexture(c); dt.anisotropy = 8; dt.colorSpace = T.SRGBColorSpace;
    const dag = new T.Mesh(new T.CircleGeometry(R, 64), new T.MeshStandardMaterial({ map: dt, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); dag.rotation.x = -Math.PI / 2; dag.position.y = 0.0012; dag.receiveShadow = true; dag.renderOrder = 1; grup.add(dag);
    return grup;
  }
  let lekeMalz = null; const lekeGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function lekeYap(boy, guc = 0.75) { lekeMalz ??= {}; const m = (lekeMalz[guc] ??= new T.MeshBasicMaterial({ map: GOLGE, color: 0x000000, transparent: true, opacity: guc, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); const l = new T.Mesh(lekeGeo, m); l.scale.set(boy, 1, boy); l.position.y = 0.003; l.renderOrder = 2; return l; }

  // ================= KAFATASI / HORTLAK =================
  function kafaSDF(acik) {
    return (x0, y, z) => {
      const x = Math.abs(x0);
      let d = elips(x, y, z, [0, 0.155, -0.012], [0.072, 0.075, 0.09]);
      d = birles(d, elips(x, y, z, [0, 0.128, 0.04], [0.058, 0.052, 0.045]), 0.03);
      d = birles(d, elips(x, y, z, [0.046, 0.098, 0.048], [0.021, 0.013, 0.026]), 0.022);          // elmacık
      d = birles(d, elips(x, y, z, [0.02, 0.139, 0.077], [0.028, 0.0085, 0.013]), 0.016);          // kaş kemiği
      d = birles(d, elips(x, y, z, [0, 0.076, 0.058], [0.030, 0.024, 0.030]), 0.022);              // üst çene
      d = oy(d, elips(x, y, z, [0.0275, 0.117, 0.088], [0.0185, 0.0165, 0.030]), 0.011);           // göz çukuru
      d = oy(d, elips(x, y, z, [0.0058, 0.092, 0.094], [0.0068, 0.0135, 0.022]), 0.005);           // burun
      d = oy(d, elips(x, y, z, [0.075, 0.125, 0.030], [0.013, 0.03, 0.03]), 0.02);                 // şakak
      // alt çene: acik kadar aşağı ve geriye döner
      const c = Math.cos(acik), s = Math.sin(acik), jy = y - 0.105, jz = z + 0.005, Y = jy * c + jz * s + 0.105, Z = -jy * s + jz * c - 0.005;
      let j = kapsul(x, Y, Z, [0.050, 0.105, -0.004], [0.046, 0.046, 0.016], 0.010, 0.0115); j = birles(j, kapsul(x, Y, Z, [0.046, 0.046, 0.016], [0.016, 0.030, 0.076], 0.0115, 0.0135), 0.012); j = birles(j, kapsul(x, Y, Z, [0.016, 0.030, 0.076], [0, 0.030, 0.080], 0.0135), 0.01);
      d = birles(d, j, 0.006);
      return d;
    };
  }
  function disler(acik) {
    const L = [], ust = new T.SphereGeometry(1, 6, 5);
    for (let k = 0; k < 12; k++) { const a = (k - 5.5) * 0.2, x = Math.sin(a) * 0.034, z = 0.048 + Math.cos(a) * 0.036, b = 0.0038 + (Math.abs(k - 5.5) < 2 ? 0.0008 : 0); L.push([ust, mat4([x, 0.057, z], [0, a, (rnd() - 0.5) * 0.12], [b, 0.0064 + rnd() * 0.0026, 0.003])]); }
    const J = new T.Matrix4().makeTranslation(0, 0.105, -0.005).multiply(new T.Matrix4().makeRotationX(acik)).multiply(new T.Matrix4().makeTranslation(0, -0.105, 0.005));
    for (let k = 0; k < 10; k++) { const a = (k - 4.5) * 0.21, x = Math.sin(a) * 0.031, z = 0.043 + Math.cos(a) * 0.037; L.push([ust, J.clone().multiply(mat4([x, 0.043, z], [0, a, (rnd() - 0.5) * 0.15], [0.0036, 0.0085 + rnd() * 0.002, 0.0028]))]); }
    return birlestir(L);
  }
  let kafaDepo = null;
  function kafatasi() {
    if (!kafaDepo) { const m = Doku.mat('kemik', { toz: 0.6, renk: 0xb9ab90 }); kafaDepo = [heykel(kafaSDF(0.05), [-0.09, 0.005, -0.12], [0.09, 0.245, 0.11], 0.0052, (x, y, z) => [Math.atan2(x, z) * 0.09, y]), disler(0.05), m, new T.MeshStandardMaterial({ color: 0xa8946c, roughness: 0.5 })]; }
    const g = new T.Group(), a = new T.Mesh(kafaDepo[0], kafaDepo[2]), b = new T.Mesh(kafaDepo[1], kafaDepo[3]); a.castShadow = a.receiveShadow = b.castShadow = true; a.position.y = b.position.y = -0.11; g.add(a, b); return g;
  }
  function kemik() {
    const g = birlestir([[new T.CylinderGeometry(0.0125, 0.0125, 0.34, 9), mat4([0, 0, 0], [0, 0, Math.PI / 2])], ...[[-0.17, 0.014], [-0.17, -0.014], [0.17, 0.014], [0.17, -0.014]].map(([x, z]) => [new T.SphereGeometry(0.021, 9, 7), mat4([x, 0, z], [0, 0, 0], [1.1, 0.9, 1])])]);
    kafatasi(); const m = new T.Mesh(g, kafaDepo[2]); m.castShadow = true; return m;
  }
  // ================= HORTLAK =================
  // Kurumuş ölü: kemiğe yapışmış deri, çökmüş burun, çekilmiş dudaklar, yerinden çıkmış çene
  const gu = (x, y, z) => {                                               // küçük 3B gürültü (0-1)
    const h = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = q => q * q * (3 - 2 * q), u = e(x - i), v = e(y - j), w = e(z - k);
    return lerp(lerp(lerp(h(i, j, k), h(i + 1, j, k), u), lerp(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), lerp(lerp(h(i, j, k + 1), h(i + 1, j, k + 1), u), lerp(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
  };
  const CENE = { a: 0.62, y: -0.022, z: 0.020, yan: 0.007 };               // çene eklemden çıkıp öne ve aşağı kaymış, hafif yamuk
  const ceneM = () => new T.Matrix4().makeTranslation(CENE.yan, 0.105 + CENE.y, -0.005 + CENE.z).multiply(new T.Matrix4().makeRotationX(CENE.a)).multiply(new T.Matrix4().makeTranslation(0, -0.105, 0.005));
  function mumyaSDF() {
    const c = Math.cos(CENE.a), s = Math.sin(CENE.a);
    const yay = (x, y, z, R, cy, cz, en, r) => { const q = Math.min(Math.atan2(x, z - cz), en); return Math.hypot(x - Math.sin(q) * R, y - cy, z - cz - Math.cos(q) * R) - r; };
    return (x0, y, z) => {
      const xs = x0 + 0.0020 * Math.sin(y * 31 + 1), x = Math.abs(xs);
      let d = elips(x, y, z, [0, 0.160, -0.014], [0.070, 0.074, 0.088]);
      d = birles(d, elips(x, y, z, [0, 0.134, 0.036], [0.055, 0.050, 0.046]), 0.03);
      d = birles(d, elips(x, y, z, [0.0425, 0.1005, 0.044], [0.0180, 0.0115, 0.030]), 0.026);                   // elmacık kemiği
      d = birles(d, elips(x, y, z, [0.022, 0.1395, 0.0755], [0.027, 0.0075, 0.013]), 0.014);                    // kaş kemiği
      d = birles(d, elips(x, y, z, [0, 0.078, 0.056], [0.029, 0.021, 0.029]), 0.020);                           // üst çene
      d = oy(d, elips(x, y, z, [0.0285, 0.1165, 0.092], [0.0192, 0.0162, 0.036]), 0.009);                       // göz çukuru
      d = oy(d, elips(x, y, z, [0.075, 0.130, 0.028], [0.016, 0.034, 0.036]), 0.022);                           // şakak
      d = birles(d, kapsul(x, y, z, [0, 0.132, 0.0800], [0, 0.1125, 0.0915], 0.0052, 0.0046), 0.010);           // burun sırtı: ucu dökülmüş
      d = oy(d, elips(x, y, z, [0.0056, 0.0965, 0.0960], [0.0066, 0.0128 + (gu(x0 * 330, y * 200, 2) - 0.5) * 0.004, 0.024]), 0.0035);   // burun boşluğu
      d = birles(d, kapsul(x, y, z, [0, 0.108, 0.0760], [0.0008, 0.0865, 0.0800], 0.0012, 0.0017), 0.003);     // iki deliğin arasındaki ince kemik
      d = birles(d, yay(x, y, z, 0.0365, 0.0675, 0.046, 1.30, 0.0040), 0.007);                                  // dişlerin üstüne çekilmiş dudak
      const hz = 0.083 - 0.42 * Math.max(0, x - 0.014); d = birles(d, Math.hypot(Math.hypot(x - 0.0285, (y - 0.1165) / 0.86) - 0.0190, z - hz) - 0.0021, 0.006);
      { const g1 = Math.hypot(x - 0.0282, y - 0.1160, z - 0.0585), ar = elips(x, y, z, [0.0282, 0.1146 + (xs > 0 ? 0.0010 : 0), 0.0785], [0.0122, xs > 0 ? 0.0066 : 0.0050, 0.030]); d = birles(d, Math.max(Math.abs(g1 - 0.0150) - 0.0021, -ar, 0.0605 - z), 0.0045); }   // kurumuş, yarı kapalı göz kapakları
      // Alt çene
      const jy = y - 0.105 - CENE.y, jz = z + 0.005 - CENE.z, Y = jy * c + jz * s + 0.105, Z = -jy * s + jz * c - 0.005, q = Math.abs(xs - CENE.yan * sik((0.105 - Y) / 0.07));
      let j = kapsul(q, Y, Z, [0.049, 0.105, -0.004], [0.045, 0.046, 0.016], 0.010, 0.0115); j = birles(j, kapsul(q, Y, Z, [0.045, 0.046, 0.016], [0.015, 0.029, 0.076], 0.0110, 0.0125), 0.012); j = birles(j, kapsul(q, Y, Z, [0.015, 0.029, 0.076], [0, 0.028, 0.081], 0.0125, 0.0130), 0.01);
      j = birles(j, yay(q, Y, Z, 0.0345, 0.0385, 0.043, 1.30, 0.0036), 0.006); d = birles(d, j, 0.006);
      // Yanak zarı: iki dudağın arasında gerilmiş ince deri, sol yanakta yırtık
      const v = (0.070 - y) / 0.074, b = Math.sin(sik(v) * Math.PI), zf = 0.056 - 0.033 * v - 0.012 * b, g = sik((zf - z) / 0.034), X = 0.034 + 0.0125 * Math.sqrt(g) - 0.0065 * b * (1 - g * 0.6) + 0.0011 * Math.sin(z * 520 + v * 5) * b;
      let t = Math.max(Math.abs(x - X) - 0.0034, z - zf, Math.max(-0.40 - v, v - 1.18) * 0.074, -0.012 - z);
      const lif = (gu(y * 240, z * 60, 3) - 0.5) * 0.008; if (xs > 0) t = Math.max(t, -elips(x, y, z, [0.038, 0.036, 0.022], [0.022, 0.017, 0.0095]) - lif); else t = Math.max(t, -elips(x, y, z, [0.038, 0.020, 0.012], [0.022, 0.009, 0.006]) - lif);
      d = birles(d, t, 0.008);
      // Boyun: soluk borusu ve gergin kirişler
      d = birles(d, kapsul(x, y, z, [0.010, 0.085, -0.038], [0.016, -0.10, -0.034], 0.034, 0.027), 0.028); d = birles(d, kapsul(x, y, z, [0.036, 0.060, -0.020], [0.011, -0.10, 0.000], 0.0052, 0.0060), 0.009); d = birles(d, kapsul(x, y, z, [0, 0.0, -0.004], [0, -0.10, -0.004], 0.0085), 0.010);
      return d + (gu(x0 * 62 + 9, y * 62, z * 62) - 0.5) * 0.0030 + (gu(x0 * 150, y * 150 + 5, z * 150) - 0.5) * 0.0013;
    };
  }
  // Her köşenin ne kadar kuytuda kaldığı (göz çukuru, burun, ağız içi kararır)
  function* kuytuG(g, f) {
    const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { if (i % 300 === 299) yield; const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i); let o = 0; for (const [m, w] of [[0.006, 0.28], [0.016, 0.38], [0.034, 0.34]]) o += w * sik(f(x + nx * m, y + ny * m, z + nz * m) / m); a[i] = o; }
    g.setAttribute('ao', new T.BufferAttribute(a, 1)); return g;
  }
  // Kurumuş deri: lifler, kırışıklar, çatlaklar, lekeler ve kemiğin göründüğü yırtıklar (hepsi ekran kartında hesaplanır)
  function tenYap(yuz) {
    const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.7, clearcoat: 0.25, clearcoatRoughness: 0.45 }); m.defines = { ...m.defines, ...(yuz ? { YUZ: 1 } : {}), KAT: Gorsel.dokun ? 2 : 3 };
    const U = m.userData.u = { zIsik: { value: 0 } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao; varying vec3 vE; varying float vAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position; vAo = ao;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vE; varying float vAo; uniform float zIsik; float tY, tP;
float th( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float tg( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( th( i ), th( i + vec3( 1, 0, 0 ) ), f.x ), mix( th( i + vec3( 0, 1, 0 ) ), th( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( th( i + vec3( 0, 0, 1 ) ), th( i + vec3( 1, 0, 1 ) ), f.x ), mix( th( i + vec3( 0, 1, 1 ) ), th( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float tf( vec3 p ) { float s = 0.0, a = 0.55, w = 0.0; for ( int i = 0; i < KAT; i ++ ) { s += a * tg( p ); w += a; p = p * 2.13 + 3.7; a *= 0.52; } return s / w; }
float sr( float n ) { return 1.0 - abs( n * 2.0 - 1.0 ); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
	{ vec3 p = vE + vec3( 3.137, 2.731, 4.377 ); float w = tg( p * 58.0 ), n1 = tf( p * 34.0 ), n2 = tf( p * 92.0 ), ince = tg( p * 520.0 );
	#ifdef YUZ
	  vec2 g = vec2( abs( vE.x ) - 0.0285, vE.y - 0.1165 ); float gr = length( g ), ga = atan( g.y, g.x ), kg = smoothstep( 0.050, 0.026, gr ) * step( 0.03, vE.z );
	  float aln = sr( tg( vec3( p.x * 20.0, p.y * 250.0 + w * 4.0, p.z * 20.0 ) ) ), gz = sr( tg( vec3( ga * 6.5 + 20.0, gr * 60.0, w * 1.5 + 3.0 ) ) ), yn = sr( tg( vec3( p.x * 230.0 + w * 3.0, p.y * 30.0, p.z * 180.0 ) ) );
	  float lf = mix( yn, aln, smoothstep( 0.132, 0.152, vE.y ) ); lf = mix( lf, gz, kg ); float agz = smoothstep( 0.042, 0.012, length( ( vE - vec3( 0.0, 0.030, 0.060 ) ) * vec3( 1.0, 0.75, 1.0 ) ) - 0.012 );
	#else
	  float lf = sr( tg( vec3( p.x * 210.0 + w * 3.0, p.y * 210.0, p.z * 34.0 ) ) ), kg = 0.0, agz = 0.0;
	#endif
	  float ct = smoothstep( 0.935, 0.995, sr( tg( p * 74.0 + w * 1.3 ) ) ) * smoothstep( 0.42, 0.62, n1 ), ya = tf( p * 41.0 + 11.0 ) + ince * 0.050 - 0.025, yr = smoothstep( 0.690, 0.730, ya ), cz = smoothstep( 0.80, 0.98, sr( tg( p * vec3( 330.0, 210.0, 330.0 ) + w * 2.0 ) ) ) * 0.6 + smoothstep( 0.86, 1.0, sr( tg( p * 150.0 + n1 * 3.0 ) ) );
	  vec3 k = mix( vec3( 0.285, 0.240, 0.170 ), vec3( 0.135, 0.082, 0.050 ), smoothstep( 0.36, 0.64, n1 ) );
	  k = mix( k, vec3( 0.400, 0.365, 0.285 ), smoothstep( 0.50, 0.72, n2 ) * 0.55 );
	  k = mix( k, vec3( 0.060, 0.026, 0.020 ), smoothstep( 0.50, 0.70, tf( p * vec3( 66.0, 19.0, 66.0 ) + 5.0 ) ) * 0.62 );
	  k *= ( 0.46 + 0.74 * lf * lf + 0.22 * ince ) * ( 1.0 - 0.36 * min( cz, 1.0 ) ); k = mix( k, vec3( 0.050, 0.022, 0.018 ), max( kg * 0.55, agz * 0.62 ) );
	  k = mix( k, vec3( 0.070, 0.030, 0.020 ), smoothstep( 0.630, 0.700, ya ) * 0.75 ); k = mix( k, mix( vec3( 0.30, 0.235, 0.150 ), vec3( 0.42, 0.355, 0.250 ), n2 ) * ( 0.42 + 0.75 * tg( p * vec3( 260.0, 90.0, 260.0 ) ) ) * ( 1.0 - 0.5 * smoothstep( 0.55, 0.8, ince ) ), yr );
	  k *= 1.0 - 0.85 * ct; k *= mix( 0.025, 1.0, vAo * vAo * ( 1.4 - 0.4 * vAo ) );
	  diffuseColor.rgb = k; tY = lf * lf * 0.9 * ( 1.0 - yr ) - min( cz, 1.0 ) * 0.42 * ( 1.0 - yr ) + ince * 0.26 + tg( p * 1150.0 ) * 0.09 - ct * 1.1 - yr * 0.75; tP = mix( 0.74, 0.40, smoothstep( 0.52, 0.74, n2 ) ) + 0.2 * yr; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( tP, 0.25, 1.0 );')
        .replace('#include <normal_fragment_maps>', `
	{ vec2 dH = clamp( vec2( dFdx( tY ), dFdy( tY ) ) * 0.00125, -0.0009, 0.0009 ); vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), R1 = cross( sy, normal ), R2 = cross( normal, sx ); float dt = dot( sx, R1 ) * faceDirection; vec3 gr = sign( dt ) * ( dH.x * R1 + dH.y * R2 ); normal = normalize( abs( dt ) * normal - gr ); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n	clearcoatNormal = normal;\n#endif')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vAo * zIsik * ( 0.12 + 1.1 * max( 0.0, dot( normal, normalize( vec3( -0.42, 0.50, 0.76 ) ) ) ) );')
        .replace('#include <aomap_fragment>', '\treflectedLight.indirectDiffuse *= vAo; reflectedLight.indirectSpecular *= vAo * vAo; reflectedLight.directSpecular *= smoothstep( 0.1, 0.7, vAo );');
    };
    m.customProgramCacheKey = () => 'ten' + (yuz ? 'Y' : 'E'); return m;
  }
  // İnce iplik (saç, deri lifi): yol boyunca kalınlığı değişen boru
  function iplik(yol, kalin, K = 4, ao = 0.8) {
    const P = [], N = [], I = [], n = yol.length, t = V(), a = V(), b = V();
    for (let i = 0; i < n; i++) { t.subVectors(yol[Math.min(n - 1, i + 1)], yol[Math.max(0, i - 1)]).normalize(); a.set(0, 0, 1).cross(t); if (a.lengthSq() < 0.01) a.set(1, 0, 0); a.normalize(); b.crossVectors(t, a); const r = kalin(i / (n - 1)); for (let j = 0; j < K; j++) { const w = j / K * 6.28319, c = Math.cos(w), s = Math.sin(w), nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; P.push(yol[i].x + nx * r, yol[i].y + ny * r, yol[i].z + nz * r); N.push(nx, ny, nz); if (i < n - 1) { const q = i * K + j, e = i * K + (j + 1) % K; I.push(q, e, q + K, e, e + K, q + K); } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute('ao', new T.BufferAttribute(new Float32Array(P.length / 3).fill(ao), 1)); g.setIndex(I); return g;
  }
  // Çürük dişler: diş etleri çekildiği için uzun, kimi eksik, kimi kırık
  function curukDis() {
    const L = [], renk = [], J = ceneM(), don = [0.31, 0.77, 0.12, 0.58, 0.93, 0.44, 0.05, 0.69, 0.27, 0.86, 0.51, 0.18], z = k => don[(k * 5 + 3) % 12];
    const dis = (M, b, h, k, kirik) => {
      const pr = [[0.60, 0], [0.70, 0.22], [0.92, 0.55], [1, 0.82], [0.88, 0.96], [0.0, 1]].map(([r, y]) => new T.Vector2(r, kirik ? y * (y > 0.5 ? 0.86 : 1) : y)), g = new T.LatheGeometry(pr, 10), p = g.attributes.position;
      if (kirik) for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setY(i, p.getY(i) - 0.32 * sik(0.5 + p.getX(i) * 0.7) - 0.10 * Math.sin(p.getZ(i) * 7 + k));
      g.scale(b, h, b * 0.62); g.computeVertexNormals(); const n = p.count, c = [0.40 + z(k) * 0.16, 0.31 + z(k) * 0.12, 0.165 + z(k + 4) * 0.09]; for (let i = 0; i < n; i++) { const y = p.getY(i) / h, s = 0.80 + 0.22 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 5 + k * 2.1), ko = sik((0.62 - y) * 1.9 + (z(k + 2) - 0.4) * 0.5); renk.push([lerp(c[0], 0.085, ko) * s, lerp(c[1], 0.042, ko) * s, lerp(c[2], 0.022, ko) * s]); }
      g.setAttribute('color', new T.Float32BufferAttribute(renk.splice(0).flat(), 3)); L.push([g, M]);
    };
    for (let k = 0; k < 12; k++) { if (k === 3 || k === 10) continue; const a = (k - 5.5) * 0.205, o = Math.abs(k - 5.5), b = o < 1 ? 0.0044 : o < 2 ? 0.0036 : o < 3 ? 0.0037 : 0.0040, h = (o > 2 && o < 3 ? 0.0165 : 0.0128) + z(k) * 0.0035; dis(mat4([Math.sin(a) * 0.0345, 0.0665, 0.0465 + Math.cos(a) * 0.0355], [Math.PI + 0.10 + (z(k + 1) - 0.5) * 0.24, -a, (z(k + 3) - 0.5) * 0.34], [1, 1, 1]), b, h, k, k === 7); }
    for (let k = 0; k < 11; k++) { if (k === 4 || k === 8 || k === 1) continue; const a = (k - 5) * 0.215, o = Math.abs(k - 5), b = o < 2 ? 0.0031 : 0.0037; dis(J.clone().multiply(mat4([Math.sin(a) * 0.0325, 0.0385, 0.0435 + Math.cos(a) * 0.0350], [0.06 + (z(k + 5) - 0.5) * 0.30, a, (z(k + 7) - 0.5) * 0.42], [1, 1, 1])), b, 0.0118 + z(k + 6) * 0.0042, k + 20, k === 6); }
    return birlestir(L, ['color']);
  }
  // Bulanık, cam gibi ölü göz
  function oluGoz() {
    const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffffff, emissiveIntensity: 1.1 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vG; vec3 gR; float gh( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); } float gn( vec2 x ) { vec2 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gh( i ), gh( i + vec2( 1, 0 ) ), f.x ), mix( gh( i + vec2( 0, 1 ) ), gh( i + 1.0 ), f.x ), f.y ); }`)
        .replace('#include <color_fragment>', `{ vec3 g = normalize( vG ); float r = length( g.xy ), a = atan( g.y, g.x ), n = gn( g.xy * 9.0 ), dm = 1.0 - abs( gn( vec2( a * 5.0 + n * 1.6, r * 4.5 ) ) * 2.0 - 1.0 ), ln = gn( vec2( a * 16.0, r * 3.0 ) );
	vec3 ak = mix( vec3( 0.330, 0.270, 0.180 ), vec3( 0.215, 0.110, 0.070 ), n * 0.75 ); ak = mix( ak, vec3( 0.26, 0.035, 0.025 ), smoothstep( 0.86, 0.99, dm ) * smoothstep( 0.45, 0.80, r ) * 0.85 );
	vec3 ir = mix( vec3( 0.40, 0.43, 0.40 ), vec3( 0.150, 0.185, 0.180 ), smoothstep( 0.16, 0.42, r + ln * 0.10 ) ); ir = mix( ir, vec3( 0.10, 0.11, 0.11 ), smoothstep( 0.085, 0.055, r + ( n - 0.5 ) * 0.02 ) * 0.88 );
	vec3 k = mix( ir, ak, smoothstep( 0.43, 0.49, r ) ); k = mix( k, vec3( 0.46, 0.46, 0.40 ), 0.20 * gn( g.xy * 3.0 + 4.0 ) ); k *= smoothstep( 1.0, 0.40, r ) * mix( 0.30, 1.0, smoothstep( 0.62, 0.05, g.y ) ); diffuseColor.rgb = k; gR = k; }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= gR * 0.085;');
    };
    m.customProgramCacheKey = () => 'oluGoz'; return m;
  }
  // Kukuletalı hortlak: şimşekte bir an görünür, bazen yüzümüze atlar
  function* hortlakG() {
    const g = new T.Group(), ten = tenYap(true), f = mumyaSDF(), kafa = new T.Group();
    const yuzG = yield* kuytuG(yield* heykelG(f, [-0.095, -0.095, -0.13], [0.095, 0.25, 0.125], Gorsel.dokun ? 0.0050 : 0.0038), f); { const p = yuzG.attributes.position, a = yuzG.attributes.ao.array; for (let i = 0; i < p.count; i++) a[i] *= sik((p.getY(i) + 0.086) / 0.066); }   // boyun aşağı doğru karanlığa karışır
    const yuz = new T.Mesh(yuzG, ten);
    const dis = new T.Mesh(curukDis(), new T.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0x6a5230, emissiveIntensity: 0 })); kafa.add(yuz, dis);
    const bogaz = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshBasicMaterial({ color: 0x030101 })); bogaz.position.set(0.002, 0.024, 0.003); bogaz.scale.set(0.027, 0.050, 0.027); kafa.add(bogaz);
    const J = ceneM(), dil = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshPhysicalMaterial({ color: 0x1d0c0a, roughness: 0.42, clearcoat: 0.5 })); dil.applyMatrix4(J.clone().multiply(mat4([0.004, 0.044, 0.046], [0.10, 0.12, 0.10], [0.0150, 0.0062, 0.027]))); kafa.add(dil);
    // Dudakların arasında kopmamış deri lifleri
    const L = [], ust = a => V(Math.sin(a) * 0.0355, 0.0655, 0.046 + Math.cos(a) * 0.0350), alt = a => V(Math.sin(a) * 0.0335, 0.0400, 0.043 + Math.cos(a) * 0.0335).applyMatrix4(J);
    [[-1.22, -1.20, 0.0024], [-1.08, -1.12, 0.0015], [-0.88, -1.00, 0.0009], [1.24, 1.18, 0.0022], [1.10, 1.04, 0.0011], [0.52, 0.66, 0.0007], [-0.42, -0.30, 0.0006]].forEach(([a, b, r], k) => { const p = ust(a), q = alt(b), y = []; for (let i = 0; i <= 10; i++) { const t = i / 10, s = Math.sin(t * Math.PI); y.push(V().lerpVectors(p, q, t).add(V(Math.sin(k * 7 + t * 5) * 0.0012 * s, 0, -0.006 * s))); } L.push([iplik(y, t => r * (0.42 + 1.5 * Math.pow(Math.abs(2 * t - 1), 2.2)), 6, 0.75)]); });
    kafa.add(new T.Mesh(birlestir(L, ['ao']), ten));
    // Seyrek, uzun saç: tepeden yüze ve omuzlara dökülür
    yield;
    const sac = [], tutam = Array.from({ length: 24 }, (_, k) => { const on = k < 5, yan = k % 2 ? 1 : -1; return { on, a: yan * (on ? 0.12 + rnd() * 0.60 : 0.74 + rnd() * 1.6), h: 0.45 + rnd() * 0.45, son: on ? 0.02 + rnd() * 0.09 : -0.12 + rnd() * 0.12, dal: rnd() * 6, ac: 0.4 + rnd() }; });
    for (let k = 0; k < 132; k++) {
      const m = tutam[k % 24], on = m.on, a = m.a + (rnd() - 0.5) * 0.10 * m.ac, h = Math.min(0.97, m.h + (rnd() - 0.5) * 0.07), s = Math.sqrt(1 - h * h), x = Math.sin(a) * 0.071 * s, z = -0.014 + Math.cos(a) * 0.090 * s, y0 = 0.160 + 0.075 * h, son = m.son + (rnd() - 0.5) * 0.05, yl = [], dal = m.dal + rnd() * 0.7, dx = Math.sin(a) * (0.014 + rnd() * 0.010 + m.ac * 0.006), dz = Math.cos(a) * (0.020 + rnd() * 0.008);
      for (let i = 0; i <= 11; i++) { const t = i / 11, q = Math.min(1, t * 3.2); yl.push(V(x + dx * (on ? 1.5 : 1.9) * Math.sin(q * 1.57) + Math.sin(t * 7 + dal) * 0.0075 * t, lerp(y0, son, Math.pow(t, 1.25)) + 0.006 * Math.sin(q * 3.14), z + dz * Math.sin(q * 1.57) * (on ? 1.3 : 0.8) + Math.cos(t * 6 + dal) * 0.007 * t)); }
      const r = 0.00045 + rnd() * 0.00095; sac.push([iplik(yl, t => r * (1 - t * 0.72), 3)]);
    }
    const sacM = new T.Mesh(birlestir(sac), new T.MeshStandardMaterial({ color: 0x2b2621, roughness: 0.46 })); kafa.add(sacM);
    const gozM = oluGoz(), beb = new T.MeshBasicMaterial({ color: 0x020101 });
    [-1, 1].forEach(s => { const o = new T.Mesh(new T.SphereGeometry(0.0205, 16, 12), beb); o.scale.set(0.95, 0.80, 0.50); o.position.set(s * 0.0282, 0.1165, 0.0480); const a = new T.Mesh(new T.SphereGeometry(0.0138, 26, 20), gozM); a.position.set(s * 0.0282, 0.1160, 0.0585); a.rotation.set(s > 0 ? -0.10 : 0.03, s > 0 ? 0.10 : -0.03, 0); kafa.add(o, a); });   // biri bize, öteki biraz boşluğa bakar
    kafa.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = o !== bogaz; });
    kafa.position.y = 1.62; kafa.scale.setScalar(1.35);
    yield;
    // Cüppe: omuzlardan dökülen kıvrımlı, eski kumaş; öne sarkan kukuleta. Yüz açıklığının kenarı kalın ve kıvrık
    const kumas = Doku.mat('kumas', { renk: 0x1d1814, normal: 1.5, ek: { side: T.DoubleSide }, anahtar: 'kefen', cekirdek: `
	{ float zk = zg( vec3( vMapUv * vec2( 0.9, 0.7 ), 2.0 ) ), zl = zg( vec3( vMapUv * vec2( 5.0, 1.3 ), 6.0 ) ); diffuseColor.rgb *= mix( 0.45, 1.25, zk ) * mix( 0.7, 1.15, zl ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.066, 0.054 ), 0.45 * smoothstep( 0.55, 0.85, zk * zl * 1.9 ) ); roughnessFactor = 0.95; }` }), P = [], I = [], U = [], S = 72, K = 104;
    const pr = [[0.66, 0], [0.58, 0.3], [0.46, 0.8], [0.37, 1.16], [0.34, 1.36], [0.265, 1.475], [0.185, 1.56], [0.178, 1.68], [0.180, 1.80], [0.166, 1.92], [0.128, 2.02], [0.070, 2.095], [0.0, 2.125]].map(([r, y]) => V(r, y)), e = new T.CatmullRomCurve3(pr, false, 'centripetal');
    for (let i = 0; i <= S; i++) {
      const q = e.getPoint(i / S), y = q.y, ac = y > 1.52 && y < 2.055 ? Math.pow(Math.sin((y - 1.52) / 0.535 * Math.PI), 0.5) : 0, aci = ac * 1.10, geri = sik((y - 1.84) / 0.16), bas = sik((y - 1.46) / 0.12), omuz = Math.exp(-(((y - 1.36) / 0.16) ** 2)), kiv = 1 - sik((y - 0.9) / 0.62), tepe = sik((y - 1.92) / 0.2);
      for (let j = 0; j <= K; j++) {
        const w = j / K, a = aci + w * (6.283185 - 2 * aci), sn = Math.sin(a), cs = Math.cos(a), uz = Math.min(w, 1 - w) * K, ken = ac * Math.exp(-((uz / 2.6) ** 2));
        const kat = Math.pow(Math.abs(Math.sin(a * 5.5 + 1.1 * Math.sin(y * 2.1) + 0.5 * Math.sin(a * 2 + 1))), 0.7) - 0.6, kat2 = Math.sin(a * 23 + 3 * Math.sin(y * 1.7 + a)), bur = Math.sin(y * 34 + Math.sin(a * 3) * 2.2) * bas * (1 - ken);
        const r = q.x * (1 + kiv * (0.17 * kat + 0.030 * kat2) + omuz * 0.05 * kat + bas * 0.030 * Math.sin(a * 7 + y * 9)) + bur * 0.0032 + (gu(sn * 3 + 5, y * 9, cs * 3) - 0.5) * 0.020;
        P.push(sn * r * (1 + 0.20 * omuz - 0.04 * bas) + Math.sign(sn) * ken * 0.016 + tepe * 0.018, y + ken * 0.006 * Math.sin(y * 40) - bas * tepe * 0.02, cs * r * (0.86 - 0.10 * omuz + 0.36 * bas) - 0.015 + ken * (0.034 - 0.050 * geri) - tepe * 0.075); U.push(w * 2.4, y);
        if (i < S && j < K) { const n = i * (K + 1) + j; I.push(n, n + 1, n + K + 1, n + 1, n + K + 2, n + K + 1); }
      }
    }
    const cg = new T.BufferGeometry(); cg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); cg.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); cg.setIndex(I); cg.computeVertexNormals();
    const cuppe = new T.Mesh(cg, kumas); cuppe.castShadow = true;
    const ic = new T.Mesh(new T.SphereGeometry(1, 20, 12), new T.MeshBasicMaterial({ color: 0x050403 })); ic.scale.set(0.215, 0.10, 0.165); ic.position.set(0, 1.455, -0.02); cuppe.add(ic);   // yakanın içi karanlık
    g.add(cuppe, kafa); g.userData = { kafa, cuppe, gozM, beb, isik(v) { ten.userData.u.zIsik.value = v; dis.material.emissiveIntensity = v * 0.45; gozM.emissiveIntensity = 1.1 + v * 3; } };
    return g;
  }

  // ================= EL (eldivenli yumruk: çekici tutar · solgun el: masanın kenarına yapışır) =================
  function yumrukGeo() {
    const P = [];                                                          // sap x ekseninde; parmaklar üstünden dolanır
    for (let i = 0; i < 4; i++) {
      const x = -0.040 + i * 0.0235, k = [0.0128, 0.0138, 0.0132, 0.0115][i], R = 0.030, aci = [0.55, 1.75, 3.0, 4.05];
      const n = aci.map((a, q) => [x + (q - 1) * 0.0015, Math.sin(a) * R * (q === 0 ? 1.15 : 1), Math.cos(a) * R * (q === 0 ? 1.25 : 1)]);
      for (let q = 0; q < 3; q++) P.push([n[q], n[q + 1], k * (1.06 - q * 0.05), k * (1.02 - q * 0.08), 0.004]);
    }
    const f = (x, y, z) => {
      let d = 9; for (const [a, b, r1, r2] of P) { const e = kapsul(x, y, z, a, b, r1, r2); d = birles(d, e, 0.0045); }
      d = birles(d, kapsul(x, y, z, [-0.034, 0.008, 0.043], [0.036, 0.004, 0.047], 0.0195, 0.020), 0.016);           // avuç
      d = birles(d, kapsul(x, y, z, [0.010, -0.004, 0.050], [0.062, 0.010, 0.066], 0.024, 0.026), 0.022);            // bilek
      d = birles(d, kapsul(x, y, z, [0.020, -0.022, 0.044], [-0.024, -0.036, 0.020], 0.0165, 0.0145), 0.012); d = birles(d, kapsul(x, y, z, [-0.024, -0.036, 0.020], [-0.050, -0.033, -0.008], 0.0145, 0.0125), 0.006);   // başparmak
      d = birles(d, kapsul(x, y, z, [0.062, 0.010, 0.066], [0.15, 0.034, 0.10], 0.027, 0.036), 0.015);               // koncu
      d += 0.0008 * Math.sin(x * 330) * sik((x - 0.055) * 30) - 0.0022 * Math.exp(-(((x - 0.098) / 0.004) ** 2));    // büzgü ve kayış izi
      return d;
    };
    return heykel(f, [-0.075, -0.066, -0.055], [0.165, 0.085, 0.150], Gorsel.dokun ? 0.0045 : 0.0034, (x, y, z) => [x, Math.atan2(y, z) * 0.04]);
  }
  function* solgunElG() {
    const uc = [[-0.040, 0.075], [-0.014, 0.094], [0.013, 0.090], [0.038, 0.070]], P = [], tir = [];
    uc.forEach(([x, l], i) => { const a = x * 5.2, s = Math.sin(a), c = Math.cos(a), n = [[x * 0.85, 0.030, 0.0], [x * 0.95 + s * l * 0.42, 0.056 + 0.004 * (i % 2), l * 0.42 * c], [x + s * l * 0.86, 0.036, l * 0.88 * c], [x + s * l * 1.0, 0.006, l * 1.06 * c]]; for (let q = 0; q < 3; q++) P.push([n[q], n[q + 1], 0.0098 - q * 0.0012, 0.0088 - q * 0.0016]); P.push([[x * 0.55, 0.018, -0.075], n[0], 0.0085, 0.0098]); tir.push([n[3], a]); });
    P.push([[-0.030, 0.012, -0.055], [-0.062, 0.022, -0.012], 0.013, 0.010], [[-0.062, 0.022, -0.012], [-0.066, 0.006, 0.022], 0.0098, 0.007]); tir.push([[-0.066, 0.006, 0.022], -0.1]);
    const f = (x, y, z) => { let d = elips(x, y, z, [0, 0.016, -0.045], [0.040, 0.012, 0.045]); for (const [a, b, r1, r2] of P) d = birles(d, kapsul(x, y, z, a, b, r1, r2), 0.009); d = birles(d, kapsul(x, y, z, [0, 0.014, -0.085], [0.006, -0.10, -0.135], 0.021, 0.023), 0.02); return d + 0.0004 * Math.sin(z * 500 + x * 90); };
    const g = new T.Group(), m = new T.Mesh(yield* kuytuG(yield* heykelG(f, [-0.095, -0.13, -0.17], [0.095, 0.085, 0.125], Gorsel.dokun ? 0.0044 : 0.0034), f), tenYap(false)); m.castShadow = true; g.add(m);
    const tm = new T.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.4 }); tir.forEach(([p, a]) => { const t = new T.Mesh(new T.ConeGeometry(0.0052, 0.026, 7), tm); t.scale.z = 0.5; t.rotation.set(1.95, 0, 0); t.rotation.order = 'YXZ'; t.rotation.y = a; t.position.set(p[0] + Math.sin(a) * 0.008, p[1] + 0.002, p[2] + 0.010); g.add(t); });
    return g;
  }

  // ================= ÇEKİÇ =================
  function cekicYap() {
    const grup = new T.Group(), dis = new T.Group(); grup.add(dis);       // grubun merkezi = sapın tutulduğu yer; sap -x yönüne uzanır
    const celik = Doku.mat('metal', { renk: 0x8b9098, metal: 0.95, pas: 0.42, tekrar: 2 }), parlak = Doku.mat('metal', { renk: 0xc4c8cc, metal: 1, puruz: 0.7, pas: 0.14, tekrar: 2 });
    const sap = new T.Mesh(new T.LatheGeometry([[0, -0.09], [0.0175, -0.088], [0.0215, -0.075], [0.0195, -0.03], [0.0185, 0.06], [0.0155, 0.18], [0.0145, 0.32], [0.0165, 0.44], [0.0165, 0.545], [0, 0.546]].map(([r, y]) => new T.Vector2(r, y)), 18), Doku.mat('ahsap', { renk: 0xc9b094, puruz: 0.9 }));
    sap.rotation.z = Math.PI / 2; sap.scale.z = 1.18; dis.add(sap);
    const kafa = new T.Group(); kafa.position.x = -0.515; dis.add(kafa);
    const l = (n, m, k = 26) => new T.Mesh(uvOlcek(new T.LatheGeometry(n.map(([r, y]) => new T.Vector2(r, y)), k), 0.2, 0.15), m);
    kafa.add(l([[0.019, 0.02], [0.0265, 0.012], [0.028, -0.012], [0.0195, -0.03], [0.0175, -0.052], [0.021, -0.068], [0.0285, -0.074]].reverse(), celik), l([[0, -0.1015], [0.0245, -0.101], [0.0295, -0.0965], [0.0300, -0.078], [0.0285, -0.074]], parlak));
    const goz = new T.Mesh(uvOlcek(new T.BoxGeometry(0.052, 0.052, 0.043, 3, 3, 3), 0.2), celik), gp = goz.geometry.attributes.position; for (let i = 0; i < gp.count; i++) { const v = V().fromBufferAttribute(gp, i), k = v.clone().divide(V(0.026, 0.026, 0.0215)); const s = 1 - 0.07 * Math.max(0, k.length() - 1.25); gp.setXYZ(i, v.x * s, v.y * s, v.z * s); } goz.geometry.computeVertexNormals(); goz.position.y = 0.006; kafa.add(goz);
    [-1, 1].forEach(yan => {                                              // ikiye ayrılan pençe
      const S = 16, P = [], I = [], U = [];
      for (let i = 0; i <= S; i++) { const t = i / S, a = 0.15 + t * 1.45, R = 0.098, cx = Math.sin(a) * R * 0.98 - 0.015, cy = 0.022 + (1 - Math.cos(a)) * -R * 0.0 + Math.sin(a * 0.5) * 0.062 * (1 - t * 0.35), en = lerp(0.0135, 0.0095, t), ka = lerp(0.0145, 0.0022, t), dz = yan * (0.0095 + 0.013 * t); const tx = Math.cos(a), ty = 0.35 * Math.cos(a * 0.5) - t * 0.35, L = Math.hypot(tx, ty); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, w]) => { P.push(cx - ty / L * ka * u, cy + tx / L * ka * u, dz + en * w * 0.72); U.push(t * 0.12, (u + w) * 0.02); }); if (i < S) for (let q = 0; q < 4; q++) { const a0 = i * 4 + q, b0 = i * 4 + (q + 1) % 4; I.push(a0, b0, a0 + 4, b0, b0 + 4, a0 + 4); } }
      I.push(S * 4, S * 4 + 1, S * 4 + 2, S * 4, S * 4 + 2, S * 4 + 3); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const d = g.toNonIndexed(); d.computeVertexNormals(); const m = new T.Mesh(d, celik); m.material.side = T.DoubleSide; kafa.add(m);
    });
    // Eldivenli el ve kol
    const el = new T.Mesh(yumrukGeo(), Doku.mat('deri', { renk: 0x6b4526 })); dis.add(el);
    const kol = new T.CatmullRomCurve3([V(0.128, 0.028, 0.092), V(0.30, 0.055, 0.155), V(0.62, 0.05, 0.27)]), S = 26, K = 20, P = [], U = [], I = [], f = kol.computeFrenetFrames(S);
    for (let i = 0; i <= S; i++) { const t = i / S, p = kol.getPoint(t); for (let j = 0; j <= K; j++) { const a = j / K * 6.2832, r = (lerp(0.045, 0.072, t) + 0.0045 * Math.sin(t * 34 + Math.sin(a * 2) * 2.2) * (1 - t * 0.5) + 0.003 * Math.sin(a * 3 + t * 9)) * (i === 0 ? 0.90 : 1); const q = p.clone().addScaledVector(f.normals[i], Math.cos(a) * r).addScaledVector(f.binormals[i], Math.sin(a) * r); P.push(q.x, q.y, q.z); U.push(t * 0.55, j / K * 0.36); if (i < S && j < K) { const n = i * (K + 1) + j; I.push(n, n + K + 1, n + 1, n + 1, n + K + 1, n + K + 2); } } }
    const kg = new T.BufferGeometry(); kg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); kg.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); kg.setIndex(I); kg.computeVertexNormals(); dis.add(new T.Mesh(kg, Doku.mat('kumas', { renk: 0x4a4038, ek: { side: T.DoubleSide } })));
    grup.traverse(o => { o.castShadow = true; }); grup.visible = false;
    return grup;
  }

  // ================= FENER =================
  function fenerYap() {
    const g = new T.Group(), demir = Doku.mat('metal', { renk: 0x5a544c, metal: 0.8, pas: 0.6, tekrar: 2 });   // merkez = asıldığı halka; fener aşağı sarkar
    const l = n => uvOlcek(new T.LatheGeometry(n.map(([r, y]) => new T.Vector2(r, y)), 20), 0.8, 0.3), L = [];
    L.push([l([[0, -0.52], [0.13, -0.52], [0.145, -0.505], [0.145, -0.475], [0.12, -0.465], [0, -0.465]])], [l([[0.150, -0.185], [0.158, -0.172], [0.10, -0.115], [0.045, -0.085], [0.038, -0.052], [0.058, -0.045], [0.02, -0.022], [0, -0.02]])]);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; L.push([new T.CylinderGeometry(0.0055, 0.0055, 0.30, 6), mat4([Math.cos(a) * 0.125, -0.325, Math.sin(a) * 0.125])]); }
    L.push([new T.TorusGeometry(0.127, 0.0055, 6, 24), mat4([0, -0.33, 0], [Math.PI / 2, 0, 0])], [new T.TorusGeometry(0.03, 0.006, 6, 14), mat4([0, 0.005, 0])]);
    g.add(new T.Mesh(birlestir(L), demir));
    const zin = new T.InstancedMesh(new T.TorusGeometry(0.020, 0.005, 5, 10), demir, 70), M = new T.Matrix4(); for (let k = 0; k < 70; k++) { M.makeRotationY(k % 2 ? Math.PI / 2 : 0).setPosition(0, 0.045 + k * 0.031, 0); M.multiply(new T.Matrix4().makeScale(0.8, 1.15, 1)); zin.setMatrixAt(k, M); } g.add(zin);
    const cam = new T.Mesh(new T.CylinderGeometry(0.112, 0.112, 0.27, 20, 1, true), new T.MeshStandardMaterial({ color: 0xffb066, emissive: 0xff8a30, emissiveIntensity: 0.5, transparent: true, opacity: 0.22, roughness: 0.1, side: T.DoubleSide, depthWrite: false })); cam.position.y = -0.325; g.add(cam);
    const alev = alevYap(0.19); alev.position.y = -0.44; const hale = haleYap(1.3, 0xff9a48, 0.30); hale.position.y = -0.33; g.add(alev, hale);
    g.userData = { alev, hale, cam };
    return g;
  }

  // ================= MAHZEN =================
  function odaYap() {
    const g = new T.Group(), Y = Fizik.YER, duvar = Doku.mat('duvar', { toz: 0.4 }), H = 5.2, Z = -6.4, X = 7.4;
    const zemin = new T.Mesh(uvMetre(new T.PlaneGeometry(20, 20)), Doku.mat('zemin')); zemin.rotation.x = -Math.PI / 2; zemin.position.y = Y; zemin.receiveShadow = true; g.add(zemin);
    const kemer = (sh, x, w, y0, h) => { const p = new T.Path(); p.moveTo(x - w, y0); p.lineTo(x - w, h); p.absarc(x, h, w, Math.PI, 0, true); p.lineTo(x + w, y0); p.lineTo(x - w, y0); sh.holes.push(p); };
    // Arka duvar: üç kemerli niş, içlerinde kafatasları
    const s = new T.Shape(); s.moveTo(-X, Y); s.lineTo(X, Y); s.lineTo(X, H); s.lineTo(-X, H); s.lineTo(-X, Y); const NIS = [-4.2, 0, 4.2]; NIS.forEach(x => kemer(s, x, 1.05, Y + 0.55, 0.85));
    const arka = new T.Mesh(uvMetre(new T.ShapeGeometry(s, 16)), duvar); arka.position.z = Z; arka.receiveShadow = true; g.add(arka);
    const kutu = (w, h, d, x, y, z, m = duvar) => { const b = new T.BoxGeometry(w, h, d), u = b.attributes.uv, n = b.attributes.normal, p = b.attributes.position; for (let i = 0; i < u.count; i++) { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); u.setXY(i, nx > 0.5 ? p.getZ(i) : p.getX(i), ny > 0.5 ? p.getZ(i) : p.getY(i)); } const k = new T.Mesh(b, m); k.position.set(x, y, z); k.receiveShadow = true; g.add(k); return k; };
    const L = [];
    NIS.forEach((x, i) => {
      kutu(2.5, 3.2, 0.1, x, Y + 1.9, Z - 0.95); kutu(0.1, 2.6, 0.95, x - 1.1, Y + 1.6, Z - 0.47); kutu(0.1, 2.6, 0.95, x + 1.1, Y + 1.6, Z - 0.47); kutu(2.2, 0.1, 0.95, x, Y + 0.5, Z - 0.47); kutu(2.2, 0.06, 0.7, x, Y + 1.38, Z - 0.55, duvar);
      for (let k = 0; k < 11; k++) { const a = Math.PI * (k + 0.5) / 11; L.push([new T.BoxGeometry(0.30, 0.34, 0.24), mat4([x + Math.cos(a) * 1.18, 0.85 + Math.sin(a) * 1.18, Z + 0.03], [0, 0, a - Math.PI / 2], 1)]); }
      for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { if (rnd() < 0.18) continue; const c = kafatasi(); c.scale.setScalar(1.25 + rnd() * 0.2); c.position.set(x - 0.82 + k * 0.33 + (rnd() - 0.5) * 0.08, Y + 0.55 + r * 0.86 + 0.135, Z - 0.42 - rnd() * 0.15); c.rotation.set(0, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.25); g.add(c); }
    });
    const tas = new T.Mesh(birlestir(L), duvar); tas.receiveShadow = tas.castShadow = true; g.add(tas);
    // Sağ duvar düz, sol duvarda parmaklıklı pencere (ay ışığı ve şimşek buradan girer)
    const sag = new T.Mesh(uvMetre(new T.PlaneGeometry(18, H - Y)), duvar); sag.rotation.y = -Math.PI / 2; sag.position.set(X, (H + Y) / 2, 1); sag.receiveShadow = true; g.add(sag);
    const s2 = new T.Shape(); s2.moveTo(-9, Y); s2.lineTo(9, Y); s2.lineTo(9, H + 2); s2.lineTo(-9, H + 2); s2.lineTo(-9, Y); kemer(s2, 0, 1.55, 2.0, 3.6);
    const sol = new T.Mesh(uvMetre(new T.ShapeGeometry(s2, 16)), duvar); sol.rotation.y = Math.PI / 2; sol.position.set(-X, 0, -0.6); sol.receiveShadow = sol.castShadow = true; sol.material = duvar; g.add(sol);
    const demir = Doku.mat('metal', { renk: 0x3a3632, metal: 0.7, pas: 0.8 }), B = []; for (let k = -3; k <= 3; k++) B.push([new T.CylinderGeometry(0.045, 0.045, 3.4, 8), mat4([-X, 3.6, -0.6 + k * 0.42])]); [2.7, 3.7].forEach(y => B.push([new T.BoxGeometry(0.05, 0.09, 3.1), mat4([-X, y, -0.6])])); const par = new T.Mesh(birlestir(B), demir); par.castShadow = true; g.add(par);
    // Sütunlar
    [[-2.1, Z + 0.12], [2.1, Z + 0.12], [-6.5, Z + 0.1], [6.5, Z + 0.1]].forEach(([x, z]) => { const p = new T.Mesh(uvOlcek(new T.LatheGeometry([[0.42, Y], [0.42, Y + 0.18], [0.34, Y + 0.28], [0.27, Y + 0.36], [0.25, 1.9], [0.30, 1.98], [0.40, 2.15], [0.42, 2.3], [0.42, 5]].map(([r, y]) => new T.Vector2(r, y)), 20), 1.8, 4), duvar); p.position.set(x, 0, z); p.receiveShadow = p.castShadow = true; g.add(p); });
    // Yerde kemikler, kafatasları ve kırık küpler
    [[-4.6, -3.2], [4.9, -2.6], [-5.6, 1.4], [4.4, -4.9], [-1.4, -5.3], [1.8, -5.5]].forEach(([x, z]) => { const c = kafatasi(); c.scale.setScalar(1.3); c.position.set(x, Y + 0.135, z); c.rotation.set(-0.15, rnd() * 6, (rnd() - 0.5) * 0.7); g.add(c); for (let k = 0; k < 3; k++) { const b = kemik(); b.position.set(x + (rnd() - 0.5) * 1.1, Y + 0.02, z + (rnd() - 0.5) * 1.1); b.rotation.y = rnd() * 6; g.add(b); } });
    // Örümcek ağları
    const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'); q.strokeStyle = 'rgba(220,220,228,.42)'; const kol = 11, sap = Array.from({ length: kol }, (_, k) => k / (kol - 1) * Math.PI / 2 + (rnd() - 0.5) * 0.05);
    sap.forEach(a => { q.lineWidth = 1.1; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * 510, Math.sin(a) * 510); q.stroke(); });
    for (let r = 24; r < 480; r += 9 + rnd() * 16) { q.lineWidth = 0.5 + rnd() * 0.6; for (let k = 0; k < kol - 1; k++) { if (rnd() < 0.13) continue; const a = sap[k], b = sap[k + 1], m = (a + b) / 2, sr = r * 0.90; q.beginPath(); q.moveTo(Math.cos(a) * r, Math.sin(a) * r); q.quadraticCurveTo(Math.cos(m) * sr, Math.sin(m) * sr, Math.cos(b) * r, Math.sin(b) * r); q.stroke(); } }
    const agM = new T.MeshStandardMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 1, opacity: 0.8 });
    [[-X + 0.05, 2.9, Z + 0.05, 0, 3], [X - 0.05, 2.9, Z + 0.05, -Math.PI / 2, 3], [-3.05, 1.7, Z + 0.1, 0, 1.4], [3.05, 1.7, Z + 0.1, -Math.PI / 2, 1.4]].forEach(([x, y, z, r, b]) => { const a = new T.Mesh(new T.PlaneGeometry(b, b).translate(b / 2, -b / 2, 0), agM); a.position.set(x, y, z); a.rotation.z = r; g.add(a); });
    return g;
  }

  // ================= YARASA, ÖRÜMCEK, HAMAM BÖCEĞİ =================
  function yarasaYap() {
    const g = new T.Group(), kurk = new T.MeshStandardMaterial({ color: 0x1b1310, roughness: 0.95 }), zar = new T.MeshStandardMaterial({ color: 0x2c1815, roughness: 0.6, side: T.DoubleSide });
    const f = (x0, y, z) => { const x = Math.abs(x0); let d = elips(x, y, z, [0, 0, 0], [0.026, 0.024, 0.045]); d = birles(d, elips(x, y, z, [0, 0.010, 0.050], [0.019, 0.018, 0.021]), 0.012); d = birles(d, kapsul(x, y, z, [0.011, 0.022, 0.048], [0.021, 0.054, 0.045], 0.009, 0.002), 0.006); d = birles(d, elips(x, y, z, [0, 0.003, 0.071], [0.008, 0.007, 0.007]), 0.006); return oy(d, elips(x, y, z, [0, -0.007, 0.071], [0.008, 0.006, 0.011]), 0.003); };
    g.add(new T.Mesh(heykel(f, [-0.035, -0.035, -0.055], [0.035, 0.065, 0.09], 0.0032), kurk)); const goz = new T.MeshStandardMaterial({ color: 0x100000, emissive: 0xff2208, emissiveIntensity: 1.6, roughness: 0.1 }), dm = new T.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.3 });
    [-1, 1].forEach(s => { const a = new T.Mesh(new T.SphereGeometry(0.0035, 8, 6), goz); a.position.set(s * 0.0095, 0.016, 0.066); const d = new T.Mesh(new T.ConeGeometry(0.0012, 0.007, 5), dm); d.position.set(s * 0.004, -0.003, 0.0755); d.rotation.x = Math.PI; g.add(a, d); });
    const kanat = [-1, 1].map(s => { const w = new T.Group(), N = 9, P = [], I = []; for (let i = 0; i <= N; i++) { const t = i / N, on = 0.03 + 0.045 * Math.sin(t * Math.PI) - t * 0.03, ar = -0.075 - 0.02 * Math.sin(t * Math.PI) + 0.035 * Math.abs(Math.sin(t * Math.PI * 3)) + t * 0.07; P.push(s * t * 0.25, 0.012 * Math.sin(t * 3.1), on, s * t * 0.25, 0, lerp(on, ar, 0.5), s * t * 0.25, -0.004, ar); if (i < N) for (let q = 0; q < 2; q++) { const a = i * 3 + q; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } } const k = new T.BufferGeometry(); k.setAttribute('position', new T.Float32BufferAttribute(P, 3)); k.setIndex(I); k.computeVertexNormals(); const m = new T.Mesh(k, zar); w.add(m); for (let q = 1; q < 4; q++) { const kem = new T.Mesh(new T.CylinderGeometry(0.0012, 0.0025, 0.17, 5), kurk); kem.position.set(s * (0.05 + q * 0.05), 0.006, -0.005); kem.rotation.set(1.45, 0, s * -0.25 * (q - 1)); w.add(kem); } g.add(w); return w; });
    g.userData.kanat = kanat; g.traverse(o => { o.castShadow = true; }); return g;
  }
  // Yüzeye ince doğal pürüz ve renk oynaması katar: çok yakından bakınca plastik gibi durmasın
  function purtuk(m, fx, fy, guc, boya) {
    const U = { zF: { value: new T.Vector4(fx, fy, guc, boya) } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vE; uniform vec4 zF; float pY;
float ph( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float pg( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( ph( i ), ph( i + vec3( 1, 0, 0 ) ), f.x ), mix( ph( i + vec3( 0, 1, 0 ) ), ph( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( ph( i + vec3( 0, 0, 1 ) ), ph( i + vec3( 1, 0, 1 ) ), f.x ), mix( ph( i + vec3( 0, 1, 1 ) ), ph( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
	{ vec3 q = ( vE + vec3( 1.137, 1.731, 1.377 ) ) * vec3( zF.x, zF.y, zF.x ); float a = pg( q ), b = pg( q * 2.7 + 3.1 ), c = pg( q * vec3( 0.21, 0.35, 0.21 ) + 7.7 ); pY = a * 0.6 + b * 0.4; diffuseColor.rgb *= 1.0 + zF.w * ( ( a * 0.5 + b * 0.35 + c * 0.75 ) * 1.25 - 1.0 ); }`)
        .replace('#include <normal_fragment_maps>', `
	{ vec2 dH = clamp( vec2( dFdx( pY ), dFdy( pY ) ) * zF.z, -zF.z * 0.6, zF.z * 0.6 ); vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), R1 = cross( sy, normal ), R2 = cross( normal, sx ); float dt = dot( sx, R1 ) * faceDirection; vec3 gr = sign( dt ) * ( dH.x * R1 + dH.y * R2 ); normal = normalize( abs( dt ) * normal - gr ); }`);
    };
    m.customProgramCacheKey = () => 'purtuk'; return m;
  }
  // Tüylü örümcek: benekli karın, sekiz göz, zehir kancaları, halkalı bacaklar (tüyler tek tek üçgen)
  function orumcekYap() {
    const g = new T.Group(), m = purtuk(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), 1500, 1500, 0.00030, 0.9), tuyM = purtuk(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: T.DoubleSide }), 2100, 620, 0.00030, 1.1);
    // f(yerel birim nokta) → renk; geometriye köşe rengi yazar
    const boya = (geo, f) => { const p = geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); geo.setAttribute('color', new T.BufferAttribute(c, 3)); return geo; };
    const kr = (a, b, t) => a.map((x, i) => lerp(x, b[i], sik(t))), KOYU = [0.030, 0.018, 0.011], KAHVE = [0.110, 0.062, 0.032], ACIK = [0.300, 0.205, 0.115];
    const karinR = (x, y, z) => { const n = gu(x * 7 + 3, y * 7, z * 7), o = Math.abs(x), v = Math.abs(((z * 2.6 + o * 1.5 + 9) % 1) - 0.5) * 2; let c = kr(KOYU, KAHVE, n * 1.3 - 0.2); if (y > -0.1) { c = kr(c, ACIK, (0.42 - o - Math.abs(z) * 0.12) * 5 * (v > 0.55 ? 1 : 0.12) * (0.5 + n)); c = kr(c, ACIK, (0.09 - Math.abs(o - 0.62)) * 9 * (gu(z * 9, 1, x * 3) > 0.5 ? 0.8 : 0)); } return c; };
    const gogusR = (x, y, z) => { const n = gu(x * 9, y * 9 + 4, z * 9), a = Math.atan2(x, z + 0.25), s = Math.abs(Math.sin(a * 5)); let c = kr(KOYU, KAHVE, 0.35 + n * 0.7); c = kr(c, ACIK, (0.17 - Math.abs(x)) * 8 * (0.6 + n * 0.5)); return kr(c, KOYU, (0.22 - s) * 3 * (Math.abs(x) > 0.2 ? 1 : 0)); };
    const L = [], H = [], hp = V(), hn = V(), hq = V();
    const tuy = (P, N, boy, en, renk, liste) => { hq.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(N).normalize().multiplyScalar(en); const u = P.clone().addScaledVector(N, boy); liste.p.push(P.x - hq.x, P.y - hq.y, P.z - hq.z, P.x + hq.x, P.y + hq.y, P.z + hq.z, u.x, u.y, u.z); for (let k = 0; k < 3; k++) { liste.n.push(N.x, N.y, N.z); liste.c.push(...renk.map(x => x * (k < 2 ? 0.7 : 1.5))); } };
    const tuyGeo = l => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(l.p, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(l.n, 3)); q.setAttribute('color', new T.Float32BufferAttribute(l.c, 3)); return q; };
    const T0 = { p: [], n: [], c: [] };
    const yumru = (renkF, M, sik1, boy, geri) => { const s = boya(new T.SphereGeometry(1, 34, 24), renkF); L.push([s, M]); const nm = new T.Matrix3().getNormalMatrix(M); for (let k = 0; k < sik1; k++) { const y = 1 - 2 * (k + 0.5) / sik1, r = Math.sqrt(1 - y * y), a = k * 2.39996; hp.set(Math.cos(a) * r, y, Math.sin(a) * r); const c = renkF(hp.x, hp.y, hp.z); hn.copy(hp).applyMatrix3(nm).normalize(); hn.x += (rnd() - 0.5) * 0.7; hn.y += (rnd() - 0.3) * 0.5; hn.z += (rnd() - 0.5) * 0.5 - geri; hn.normalize(); tuy(hp.clone().applyMatrix4(M), hn, boy * (0.55 + rnd() * 0.8), 0.00028, c, T0); } };
    yumru(karinR, mat4([0, 0.035, -0.044], [0.25, 0, 0], [0.0275, 0.0245, 0.0365]), 1100, 0.0085, 0.9);
    yumru(gogusR, mat4([0, 0.029, 0.004], [-0.06, 0, 0], [0.0180, 0.0115, 0.0215]), 420, 0.0050, 0.7);
    [-1, 1].forEach(s => { yumru(() => [0.075, 0.034, 0.020], mat4([s * 0.0058, 0.0215, 0.0265], [0.30, 0, s * 0.10], [0.0052, 0.0105, 0.0058]), 70, 0.0040, -0.2); const kanca = iplik([V(s * 0.0060, 0.0125, 0.0290), V(s * 0.0056, 0.0085, 0.0305), V(s * 0.0042, 0.0050, 0.0292)], t => 0.0013 * (1 - t * 0.85), 6); L.push([boya(kanca, () => [0.022, 0.009, 0.006])]); L.push([boya(new T.SphereGeometry(1, 8, 6), () => KAHVE), mat4([s * 0.0045, 0.031, -0.0815], [0, 0, 0], [0.0022, 0.0022, 0.0050])]); });
    const birles2 = l => birlestir(l, ['color']);
    const govde = new T.Mesh(birles2(L), m); govde.castShadow = true; g.add(govde);
    const goz = new T.MeshPhysicalMaterial({ color: 0x080606, roughness: 0.04, metalness: 0.2, clearcoat: 1, emissive: 0x2a1c0c, emissiveIntensity: 0.25 }), GZ = []; [[0.0040, 0.0395, 0.0205, 0.0031], [0.0098, 0.0385, 0.0165, 0.0022], [0.0022, 0.0345, 0.0245, 0.0016], [0.0066, 0.0345, 0.0232, 0.0016]].forEach(([x, y, z, r]) => [-1, 1].forEach(s => GZ.push([new T.SphereGeometry(r, 12, 9), new T.Matrix4().makeTranslation(s * x, y, z)]))); g.add(new T.Mesh(birlestir(GZ), goz));
    // Bacak parçası: ortası şişkin, eklemi ince, açık koyu halkalı, dikenli
    const parca = (boy, r1, r2, halka, tuyS) => {
      const pr = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pr.push(new T.Vector2(lerp(r1, r2, t) * (0.72 + 0.42 * Math.pow(Math.sin(Math.min(1, t * 1.06 + 0.04) * Math.PI), 0.6)), t * boy)); } const renk = y => { const t = y / boy, h = Math.sin(t * Math.PI * halka + 0.6); return kr(kr(KOYU, KAHVE, 0.45), ACIK, h * 1.6 - 0.35); };
      const tr = { p: [], n: [], c: [] }; for (let k = 0; k < tuyS; k++) { const t = rnd(), a = rnd() * 6.283, r = lerp(r1, r2, t), diken = k % 11 === 0; hn.set(Math.cos(a), diken ? 0.5 : 1.1, Math.sin(a)).normalize(); tuy(V(Math.cos(a) * r, t * boy, Math.sin(a) * r), hn, (diken ? 0.0085 : 0.0050) * (0.6 + rnd() * 0.7), diken ? 0.00034 : 0.00022, renk(t * boy), tr); }
      return birles2([[boya(new T.LatheGeometry(pr, 9), (x, y) => renk(y))], [tuyGeo(tr)]]);
    };
    const U = [parca(0.058, 0.0046, 0.0038, 2, 190), parca(0.072, 0.0036, 0.0025, 3, 210), parca(0.038, 0.0021, 0.0010, 2, 80)], bacak = [];
    const bacakYap = (kok, s, acilar, olc) => { const a = new T.Group(); a.rotation.z = -s * acilar[0]; const u = new T.Mesh(U[0], tuyM), b = new T.Group(); b.position.y = 0.0570; b.rotation.z = -s * acilar[1]; const v = new T.Mesh(U[1], tuyM), c = new T.Group(); c.position.y = 0.0710; c.rotation.z = -s * acilar[2]; const w = new T.Mesh(U[2], tuyM); c.add(w); b.add(v, c); a.add(u, b); kok.add(a); kok.scale.setScalar(olc); u.castShadow = v.castShadow = true; return a; };
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, q = i >> 1, kok = new T.Group(); kok.position.set(s * 0.0125, 0.026, 0.0145 - q * 0.0092); kok.rotation.y = s * [0.95, 0.3, -0.35, -0.95][q]; const a = bacakYap(kok, s, [0.75, 1.35, 0.35], [1, 0.94, 0.90, 1.06][q]); g.add(kok); bacak.push({ kok, a, y0: kok.rotation.y, z0: a.rotation.z, s, q }); }
    const palp = [-1, 1].map(s => { const kok = new T.Group(); kok.position.set(s * 0.0080, 0.0250, 0.0230); kok.rotation.y = s * 1.28; bacakYap(kok, s, [1.05, 1.0, 0.7], 0.36); g.add(kok); return kok; });
    g.add(new T.Mesh(tuyGeo(T0), tuyM));
    g.userData.yuru = z => { bacak.forEach((b, i) => { const f = z * 22 + (i + b.q) % 2 * Math.PI + b.q * 0.5; b.kok.rotation.y = b.y0 + Math.sin(f) * 0.24; b.a.rotation.z = b.z0 + b.s * Math.max(0, Math.cos(f)) * 0.28; }); palp.forEach((k, i) => { k.rotation.x = Math.sin(z * 31 + i * 2) * 0.16; }); };
    g.userData.yuru(0); return g;
  }
  let bocekGeo = null;
  function bocekSurusu(n) {
    if (!bocekGeo) { const L = [[new T.SphereGeometry(1, 10, 7), mat4([0, 0.006, -0.004], [0, 0, 0], [0.0085, 0.0045, 0.017])], [new T.SphereGeometry(1, 8, 6), mat4([0, 0.006, 0.012], [0, 0, 0], [0.0068, 0.004, 0.006])]]; for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; L.push([new T.CylinderGeometry(0.0006, 0.0009, 0.018, 4), mat4([s * 0.012, 0.004, 0.006 - (i >> 1) * 0.008], [0, s * (0.4 - (i >> 1) * 0.4), s * 1.25])]); } [-1, 1].forEach(s => L.push([new T.CylinderGeometry(0.0003, 0.0006, 0.022, 4), mat4([s * 0.005, 0.009, 0.026], [1.25, 0, -s * 0.35])])); bocekGeo = birlestir(L); }
    const m = new T.InstancedMesh(bocekGeo, new T.MeshStandardMaterial({ color: 0x3c1c0c, roughness: 0.22, metalness: 0.1 }), n); m.castShadow = true; m.frustumCulled = false; return m;
  }

  return {
    V, lerp, sik, heykel, kapsul, elips, birles, oy, birlestir, mat4, uvOlcek, uvMetre, HALE, GOLGE, PROFIL,
    parcala, vazoGeometri, vazoMalzeme, kirikPlani, catlakDokusu, cisimYap, alevYap, haleYap, alevZaman, mumYap, masaYap, lekeYap,
    kafatasi, kemik, hortlakG, solgunElG, cekicYap, fenerYap, odaYap, yarasaYap, orumcekYap, bocekSurusu,
  };
})();
