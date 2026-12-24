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

  function heykel(f, lo, hi, h, uvF) {
    const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
    const d = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d[I(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    const no = new Int32Array(nx * ny * nz).fill(-1), P = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mx = 0, my = 0, mz = 0, n = 0;
      const e = (i0, j0, k0, i1, j1, k1) => { const a = d[I(i + i0, j + j0, k + k0)], b = d[I(i + i1, j + j1, k + k1)]; if ((a < 0) !== (b < 0)) { const t = a / (a - b); mx += i0 + (i1 - i0) * t; my += j0 + (j1 - j0) * t; mz += k0 + (k1 - k0) * t; n++; } };
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { e(0, a, b, 1, a, b); e(a, 0, b, a, 1, b); e(a, b, 0, a, b, 1); }
      if (n) { no[I(i, j, k)] = P.length / 3; P.push(lo[0] + (i + mx / n) * h, lo[1] + (j + my / n) * h, lo[2] + (k + mz / n) * h); }
    }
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
      const oge = a === 'uv' ? 2 : a === 'ic' ? 1 : 3, top = duz.reduce((s, x) => s + x.attributes.position.count, 0), d = new Float32Array(top * oge); let yer = 0;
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
  function warp(W, th, s) { return [th + 0.13 * Math.sin(s * 17 + W[0]) + 0.07 * Math.sin(s * 41 + th * 3 + W[1]), s + 0.035 * Math.sin(th * 4 + W[2]) + 0.018 * Math.sin(th * 11 + s * 9 + W[3])]; }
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
      yaz(c, a, n, ua, ic); yaz(c, a2, n, ua, ic); yaz(c, b, n, ub, ic); yaz(c, b, n, ub, ic); yaz(c, a2, n, ua, ic); yaz(c, b2, n, ub, ic);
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
	if ( vIc > 0.5 ) { vec3 kil = vec3( 0.36, 0.17, 0.085 ) * ( 0.65 + 0.5 * zg( vec3( vMapUv * vec2( 260.0, 170.0 ), 1.0 ) ) ); roughnessFactor = 0.95;
	  if ( vIc < 1.5 ) { kil *= 0.62; diffuseColor.rgb = kil * mix( mix( 0.02, 0.75, smoothstep( 0.62, 1.0, vMapUv.y ) ), 1.0, zKirik ); zOyuk *= mix( smoothstep( 0.5, 1.0, vMapUv.y ), 1.0, zKirik ); }
	  else diffuseColor.rgb = kil * 1.35; }
	else if ( zCatlak > 0.0 ) { vec4 zc = texture2D( tCatlak, vMapUv ); float acik = smoothstep( zCatlak, zCatlak - 0.12, zc.g );
	  float cz = smoothstep( 0.17 * acik + 0.05, 0.03 * acik, zc.r ) * step( 0.01, acik ), kn = smoothstep( 0.42, 0.12, zc.r + 0.22 * zg( vec3( vMapUv * vec2( 90.0, 60.0 ), 3.0 ) ) - 0.05 ) * acik; kn = max( kn, smoothstep( 0.085, 0.045, zc.g + 0.03 * zg( vec3( vMapUv * vec2( 140.0, 90.0 ), 7.0 ) ) ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.50, 0.27, 0.15 ), kn * 0.85 ); diffuseColor.rgb *= 1.0 - 0.96 * cz; roughnessFactor = mix( roughnessFactor, 0.95, max( cz, kn * 0.6 ) ); }`,
    });
    return m;
  }

  // İlk darbede hazırlanır: vurulan noktanın çevresinde küçük, uzakta büyük parçalar
  function kirikPlani(p, th0, s0, adet) {
    const tohum = [], W = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
    const yakin = Math.floor(adet * 0.35);
    for (let k = 0; k < adet; k++) {
      let en = null, enU = -1;
      for (let d = 0; d < 14; d++) {
        const c = k < yakin ? [th0 + (rnd() + rnd() - 1) * 0.85, sik(s0 + (rnd() + rnd() - 1) * 0.24, 0.2, 0.99)] : [rnd() * Math.PI * 2, 0.08 + rnd() * 0.92];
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
  function kafaSDF(acik, kuru) {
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
      if (kuru) {                                                                                    // gerilmiş, kurumuş deri: yanaklar, dudaklar, boyun
        const ag = 0.105 - acik * 0.09;
        let yan = kapsul(x, y, z, [0.046, 0.092, 0.040], [0.043, ag - 0.05, 0.030 - acik * 0.03], 0.0075); d = birles(d, yan, 0.02);
        d = birles(d, elips(x, y, z, [0, 0.102, 0.082], [0.0085, 0.019, 0.017]), 0.014); d = oy(d, elips(x, y, z, [0.0045, 0.088, 0.099], [0.0028, 0.0045, 0.007]), 0.003);
        d = birles(d, kapsul(x, y, z, [0.012, 0.09, -0.03], [0.018, -0.05, -0.03], 0.034, 0.03), 0.03); d = birles(d, kapsul(x, y, z, [0.03, 0.05, -0.01], [0.022, -0.05, 0.0], 0.006), 0.012);
        d += Math.sin(y * 420 + Math.sin(x * 90) * 2) * 0.0006 + Math.sin(x * 260 + y * 150) * 0.0005;
      }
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
    if (!kafaDepo) { const m = Doku.mat('kemik', { toz: 0.6, renk: 0xb9ab90 }); kafaDepo = [heykel(kafaSDF(0.05, false), [-0.09, 0.005, -0.12], [0.09, 0.245, 0.11], 0.0052, (x, y, z) => [Math.atan2(x, z) * 0.09, y]), disler(0.05), m, new T.MeshStandardMaterial({ color: 0xa8946c, roughness: 0.5 })]; }
    const g = new T.Group(), a = new T.Mesh(kafaDepo[0], kafaDepo[2]), b = new T.Mesh(kafaDepo[1], kafaDepo[3]); a.castShadow = a.receiveShadow = b.castShadow = true; a.position.y = b.position.y = -0.11; g.add(a, b); return g;
  }
  function kemik() {
    const g = birlestir([[new T.CylinderGeometry(0.0125, 0.0125, 0.34, 9), mat4([0, 0, 0], [0, 0, Math.PI / 2])], ...[[-0.17, 0.014], [-0.17, -0.014], [0.17, 0.014], [0.17, -0.014]].map(([x, z]) => [new T.SphereGeometry(0.021, 9, 7), mat4([x, 0, z], [0, 0, 0], [1.1, 0.9, 1])])]);
    kafatasi(); const m = new T.Mesh(g, kafaDepo[2]); m.castShadow = true; return m;
  }
  // Kukuletalı hortlak: şimşekte bir an görünür, bazen yüzümüze atlar
  function hortlak() {
    const g = new T.Group(), ten = Doku.mat('kemik', { renk: 0x8f8a80, puruz: 0.62, normal: 1.4 });
    const kafa = new T.Group(), yuz = new T.Mesh(heykel(kafaSDF(0.88, true), [-0.095, -0.09, -0.13], [0.095, 0.25, 0.125], Gorsel.dokun ? 0.0056 : 0.0044, (x, y, z) => [Math.atan2(x, z) * 0.09, y]), ten);
    const dis = new T.Mesh(disler(0.88), new T.MeshStandardMaterial({ color: 0x4a3c26, roughness: 0.35 })); kafa.add(yuz, dis);
    const bogaz = new T.Mesh(new T.SphereGeometry(0.034, 12, 9), new T.MeshBasicMaterial({ color: 0x030101 })); bogaz.position.set(0, 0.042, 0.016); bogaz.scale.set(0.92, 1.35, 0.9); kafa.add(bogaz);
    const gozM = new T.MeshStandardMaterial({ color: 0x201510, emissive: 0xffd9a0, emissiveIntensity: 1.1, roughness: 0.1 }), beb = new T.MeshBasicMaterial({ color: 0x020101 });
    [-1, 1].forEach(s => { const o = new T.Mesh(new T.SphereGeometry(0.0205, 16, 12), beb); o.scale.set(1.05, 0.85, 0.62); o.rotation.z = s * 0.18; o.position.set(s * 0.0275, 0.116, 0.0580); const a = new T.Mesh(new T.SphereGeometry(0.0024, 10, 8), gozM); a.position.set(s * 0.0262, 0.115, 0.0712); kafa.add(o, a); });   // dipsiz göz çukurunda tek bir parıltı
    kafa.position.y = 1.62; kafa.scale.setScalar(1.35);
    // Cüppe: kıvrımlı kumaş ve kukuleta
    const kumas = Doku.mat('kumas', { renk: 0x191512, ek: { side: T.DoubleSide } }), P = [], I = [], U = [], S = 40, K = 48;
    const pr = [[0.62, 0], [0.55, 0.3], [0.44, 0.8], [0.36, 1.2], [0.33, 1.45], [0.24, 1.56], [0.175, 1.66], [0.17, 1.78], [0.155, 1.90], [0.11, 2.0], [0.02, 2.06]].map(([r, y]) => V(r, y)), e = new T.CatmullRomCurve3(pr);
    for (let i = 0; i <= S; i++) { const q = e.getPoint(i / S); for (let j = 0; j <= K; j++) { const a = lerp(0.0, Math.PI * 2, j / K), t = i / S, k = Math.max(0, 1 - t * 1.5), on = Math.max(0, Math.cos(a)), r = q.x * (1 + k * 0.13 * Math.sin(a * 9 + 2 * Math.sin(t * 5)) + k * 0.07 * Math.sin(a * 17 + 1)); const ac = t > 0.70 && t < 0.955 ? Math.sin((t - 0.70) / 0.255 * Math.PI) : 0; const x = Math.sin(a) * r, z = Math.cos(a) * r * (0.85 + 0.35 * (t > 0.68 ? 1 : 0)) - 0.02; P.push(x + Math.sign(x) * ac * on * 0.12 * Math.min(1, Math.abs(Math.sin(a)) * 3), q.y, z - (on > 0.90 ? ac * 0.0 : 0)); U.push(j / K * 2.4, q.y); const kes = ac > 0.12 && on > 0.80; if (i < S && j < K && !kes) { const n = i * (K + 1) + j; I.push(n, n + 1, n + K + 1, n + 1, n + K + 2, n + K + 1); } } }
    const cg = new T.BufferGeometry(); cg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); cg.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); cg.setIndex(I); cg.computeVertexNormals();
    const cuppe = new T.Mesh(cg, kumas); cuppe.castShadow = true;
    g.add(cuppe, kafa); g.userData = { kafa, cuppe, gozM, beb };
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
  function solgunEl() {
    const uc = [[-0.040, 0.075], [-0.014, 0.094], [0.013, 0.090], [0.038, 0.070]], P = [], tir = [];
    uc.forEach(([x, l], i) => { const a = x * 5.2, s = Math.sin(a), c = Math.cos(a), n = [[x * 0.85, 0.030, 0.0], [x * 0.95 + s * l * 0.42, 0.056 + 0.004 * (i % 2), l * 0.42 * c], [x + s * l * 0.86, 0.036, l * 0.88 * c], [x + s * l * 1.0, 0.006, l * 1.06 * c]]; for (let q = 0; q < 3; q++) P.push([n[q], n[q + 1], 0.0098 - q * 0.0012, 0.0088 - q * 0.0016]); P.push([[x * 0.55, 0.018, -0.075], n[0], 0.0085, 0.0098]); tir.push([n[3], a]); });
    P.push([[-0.030, 0.012, -0.055], [-0.062, 0.022, -0.012], 0.013, 0.010], [[-0.062, 0.022, -0.012], [-0.066, 0.006, 0.022], 0.0098, 0.007]); tir.push([[-0.066, 0.006, 0.022], -0.1]);
    const f = (x, y, z) => { let d = elips(x, y, z, [0, 0.016, -0.045], [0.040, 0.012, 0.045]); for (const [a, b, r1, r2] of P) d = birles(d, kapsul(x, y, z, a, b, r1, r2), 0.009); d = birles(d, kapsul(x, y, z, [0, 0.014, -0.085], [0.006, -0.10, -0.135], 0.021, 0.023), 0.02); return d + 0.0004 * Math.sin(z * 500 + x * 90); };
    const g = new T.Group(), m = new T.Mesh(heykel(f, [-0.095, -0.13, -0.17], [0.095, 0.085, 0.125], Gorsel.dokun ? 0.0048 : 0.0038, (x, y, z) => [x, z]), Doku.mat('kemik', { renk: 0x9c9a92, puruz: 0.75, normal: 0.8 })); m.castShadow = true; g.add(m);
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
  function orumcekYap() {
    const g = new T.Group(), m = new T.MeshStandardMaterial({ color: 0x17100c, roughness: 0.55 }), k = new T.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.8 });
    const govde = new T.Mesh(birlestir([[new T.SphereGeometry(1, 18, 14), mat4([0, 0.034, -0.042], [0.25, 0, 0], [0.028, 0.026, 0.036])], [new T.SphereGeometry(1, 14, 10), mat4([0, 0.029, 0.006], [0, 0, 0], [0.018, 0.012, 0.021])], [new T.SphereGeometry(1, 8, 6), mat4([0.006, 0.024, 0.028], [0.3, 0, 0], [0.004, 0.010, 0.005])], [new T.SphereGeometry(1, 8, 6), mat4([-0.006, 0.024, 0.028], [0.3, 0, 0], [0.004, 0.010, 0.005])]]), m); govde.castShadow = true; g.add(govde);
    const goz = new T.MeshStandardMaterial({ color: 0x050505, roughness: 0.03, metalness: 0.3 }); [[0.004, 0.036, 0.024, 0.0028], [-0.004, 0.036, 0.024, 0.0028], [0.009, 0.035, 0.021, 0.0018], [-0.009, 0.035, 0.021, 0.0018]].forEach(([x, y, z, r]) => { const e = new T.Mesh(new T.SphereGeometry(r, 8, 6), goz); e.position.set(x, y, z); g.add(e); });
    const bg = new T.CylinderGeometry(0.0016, 0.0030, 1, 6).translate(0, 0.5, 0), bacak = [];
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, q = i >> 1, kok = new T.Group(); kok.position.set(s * 0.013, 0.028, 0.014 - q * 0.009); kok.rotation.y = s * [0.95, 0.3, -0.35, -0.95][q]; const a = new T.Group(); a.rotation.z = -s * 0.75; const u = new T.Mesh(bg, k); u.scale.y = 0.058; const b = new T.Group(); b.position.y = 0.058; b.rotation.z = -s * 1.35; const v = new T.Mesh(bg, k); v.scale.set(0.75, 0.072, 0.75); const c = new T.Group(); c.position.y = 0.072; c.rotation.z = -s * 0.35; const w = new T.Mesh(bg, m); w.scale.set(0.5, 0.036, 0.5); c.add(w); b.add(v, c); a.add(u, b); kok.add(a); g.add(kok); u.castShadow = v.castShadow = true; bacak.push({ kok, a, y0: kok.rotation.y, z0: a.rotation.z, s, q }); }
    g.userData.yuru = z => bacak.forEach((b, i) => { const f = z * 22 + (i + b.q) % 2 * Math.PI + b.q * 0.5; b.kok.rotation.y = b.y0 + Math.sin(f) * 0.24; b.a.rotation.z = b.z0 + b.s * Math.max(0, Math.cos(f)) * 0.28; });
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
    kafatasi, kemik, hortlak, solgunEl, cekicYap, fenerYap, odaYap, yarasaYap, orumcekYap, bocekSurusu,
  };
})();
