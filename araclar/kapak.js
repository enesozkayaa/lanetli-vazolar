// Oyun Dükkanı kapağı ve simge için resim sahnesi. Oyunun parçası DEĞİL: oyun sayfası açıkken konsoldan / test tarayıcısından yüklenir.
// Kapak.kur('kapak') 1280x800, Kapak.kur('simge') kare resim için sahneyi dizer.
window.Kapak = (() => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  // ================= Yazıdan üç boyutlu harf =================
  // Harf büyük bir tuvale çizilir, kenar çizgisi (yarı saydamlık eşiği) izlenir, sonra kalınlık verilir.
  const izDepo = new Map();
  function harfIz(h, font, B = 420) {
    const k = h + font + B; if (izDepo.has(k)) return izDepo.get(k);
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), f = `${font.split('|')[0]} ${B}px ${font.split('|')[1]}`; g.font = f; const nokta_ = h === 'İ'; if (nokta_) h = 'I'; const m = g.measureText(h), W = Math.ceil(m.width + B * 0.8), H = Math.ceil(B * 1.9), ox = Math.round(B * 0.4), oy = Math.round(B * 1.25);
    c.width = W; c.height = H; g.font = f; g.fillStyle = '#fff'; g.fillText(h, ox, oy);
    if (nokta_) { const n = g.measureText('.'), b = 1.95, gen_ = (n.actualBoundingBoxRight + n.actualBoundingBoxLeft) * b, orta = ox + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2; g.save(); g.translate(orta - gen_ / 2 + n.actualBoundingBoxLeft * b, oy - m.actualBoundingBoxAscent - B * 0.004 - Math.max(0, n.actualBoundingBoxDescent) * b); g.scale(b, b); g.fillText('.', 0, 0); g.restore(); }   // yazı tipinde İ yok: noktası, aynı yazı tipinin noktasından yapılır
    const d = g.getImageData(0, 0, W, H).data, a = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[(y * W + x) * 4 + 3] / 255);
    // yürüyen kareler: her kare kenarda geçiş noktası
    const kom = new Map(), nk = new Map(), id = (x, y, dik) => (y * (W + 2) + x) * 2 + dik, nokta = (x, y, dik) => { const q = id(x, y, dik); if (!nk.has(q)) { const p = a(x, y), r = dik ? a(x, y + 1) : a(x + 1, y), t = (0.5 - p) / (r - p); nk.set(q, dik ? [x, y + t] : [x + t, y]); } return q; }, bag = (p, q) => { kom.set(p, q); };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const s = (a(x, y) > 0.5 ? 1 : 0) | (a(x + 1, y) > 0.5 ? 2 : 0) | (a(x + 1, y + 1) > 0.5 ? 4 : 0) | (a(x, y + 1) > 0.5 ? 8 : 0); if (!s || s === 15) continue;
      const U = () => nokta(x, y, 0), A = () => nokta(x, y + 1, 0), L = () => nokta(x, y, 1), R = () => nokta(x + 1, y, 1);
      // dolu taraf hep sağda kalsın
      ({ 1: () => bag(L(), U()), 2: () => bag(U(), R()), 3: () => bag(L(), R()), 4: () => bag(R(), A()), 5: () => { bag(L(), U()); bag(R(), A()); }, 6: () => bag(U(), A()), 7: () => bag(L(), A()), 8: () => bag(A(), L()), 9: () => bag(A(), U()), 10: () => { bag(U(), R()); bag(A(), L()); }, 11: () => bag(A(), R()), 12: () => bag(R(), L()), 13: () => bag(R(), U()), 14: () => bag(U(), L()) })[s]();
    }
    const L = []; while (kom.size) { const b = kom.keys().next().value; let q = b; const l = []; while (kom.has(q)) { l.push(nk.get(q)); const n = kom.get(q); kom.delete(q); q = n; } if (l.length > 12) L.push(l); }
    // sadeleştir (Douglas-Peucker)
    const sade = (P, e) => { const n = P.length, tut = new Uint8Array(n); let u = 0, enU = -1; for (let i = 1; i < n; i++) { const q = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (q > enU) { enU = q; u = i; } } tut[0] = tut[u] = 1; const is = [[0, u], [u, n]]; while (is.length) { const [i, j] = is.pop(), A = P[i], C = P[j % n], dx = C[0] - A[0], dy = C[1] - A[1], l = Math.hypot(dx, dy) || 1e-9; let m = 0, k = -1; for (let t = i + 1; t < j; t++) { const q = Math.abs((P[t][0] - A[0]) * dy - (P[t][1] - A[1]) * dx) / l; if (q > m) { m = q; k = t; } } if (m > e) { tut[k] = 1; is.push([i, k], [k, j]); } } return P.filter((_, i) => tut[i]); };
    const yol = L.map(l => sade(l, 0.30).map(([x, y]) => [(x - ox) / B, (oy - y) / B])), alan = P => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, icinde = (p, P) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };
    const dis = yol.filter(p => yol.filter(q => q !== p && icinde(p[0], q)).length % 2 === 0), ic = yol.filter(p => !dis.includes(p)), sekil = dis.map(p => { const s = new T.Shape((alan(p) < 0 ? p.slice().reverse() : p).map(q => new T.Vector2(...q))); ic.filter(q => icinde(q[0], p)).forEach(q => s.holes.push(new T.Path((alan(q) > 0 ? q.slice().reverse() : q).map(r => new T.Vector2(...r))))); return s; });
    const o = { sekil, en: m.width / B, a, W, H, ox, oy, B, ham: L, ince: L.map(l => sade(l, 0.42)) }; izDepo.set(k, o); return o;
  }
  // Keskiyle oyulmuş altın harf: yüzeyi iki yandan ortadaki sırta yükselir. Her noktanın yüksekliği ve eğimi kenara uzaklığından hesaplanır.
  const oymaDepo = new Map();
  function harfOyma(h, font, { egim = 0.62, kalin = 0.30, yuv = 0.010, B: BB = 420 } = {}) {
    const an = [h, font, egim, kalin, yuv, BB].join(); if (oymaDepo.has(an)) return oymaDepo.get(an);
    const { a, W, H, ox, oy, B, ham, ince } = harfIz(h, font, BB), P = [], N = [], U = [], I = [];
    // kenar parçaları ve köşelerde yumuşatılmış yönleri (içeri bakan)
    const K = []; ince.forEach(l => { const n = l.length, y = l.map((p, i) => { const q = l[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1e-9; return [-dy / L, dx / L, L]; }), or = (i, j) => { const p = y[i], q = y[j]; if (p[0] * q[0] + p[1] * q[1] < 0.90) return null; const x = p[0] * q[2] + q[0] * p[2], z = p[1] * q[2] + q[1] * p[2], L = Math.hypot(x, z) || 1; return [x / L, z / L]; }; l.forEach((p, i) => { const q = l[(i + 1) % n], o = (i + n - 1) % n, s = (i + 1) % n; K.push([p[0], p[1], q[0] - p[0], q[1] - p[1], y[i][2], or(o, i) || y[i], or(i, s) || y[i]]); }); });
    const yakin = (x, y) => { let en = 1e9, k = null, t = 0; for (const s of K) { const px = x - s[0], py = y - s[1], u = Math.max(0, Math.min(1, (px * s[2] + py * s[3]) / (s[4] * s[4]))), ex = px - s[2] * u, ey = py - s[3] * u, q = ex * ex + ey * ey; if (q < en - 1e-6) { en = q; k = s; t = u; } } en = Math.sqrt(en); let nx, ny; if (t > 0.0005 && t < 0.9995 || en < 0.7) { nx = k[5][0] * (1 - t) + k[6][0] * t; ny = k[5][1] * (1 - t) + k[6][1] * t; } else { nx = (x - k[0] - k[2] * t) / en; ny = (y - k[1] - k[3] * t) / en; } const L = Math.hypot(nx, ny) || 1; return [en, nx / L, ny / L]; };
    const id = new Map(), kos = (x, y) => { const q = Math.round(x * 64) + ',' + Math.round(y * 64); let i = id.get(q); if (i !== undefined) return i; i = P.length / 3; id.set(q, i); let [e, nx, ny] = yakin(x, y); e /= B; const yy = Math.min(1, e / yuv), so = Math.exp(-Math.max(0, e - yuv) / 0.034), g = e < yuv ? egim + 2.2 * (1 - yy) : egim * so, z = e < yuv ? yuv * (egim * yy + 2.2 * (yy - yy * yy / 2)) : yuv * (egim + 1.1) + egim * 0.034 * (1 - so), L = Math.hypot(g, 1); P.push((x - ox) / B, (oy - y) / B, z + kalin); N.push(-nx * g / L, ny * g / L, 1 / L); U.push((x - ox) / B, (oy - y) / B); return i; };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const k = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], v = k.map(p => a(...p)); if (v.every(q => q <= 0.5)) continue; const L = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] > 0.5) L.push(kos(...k[i])); if ((v[i] > 0.5) !== (v[j] > 0.5)) { const t = (0.5 - v[i]) / (v[j] - v[i]); L.push(kos(k[i][0] + (k[j][0] - k[i][0]) * t, k[i][1] + (k[j][1] - k[i][1]) * t)); } } for (let i = 1; i < L.length - 1; i++) I.push(L[0], L[i + 1], L[i]); }
    // yan duvarlar
    ham.forEach(l => { const n = l.length, t = P.length / 3; for (let i = 0; i <= n; i++) { const p = l[i % n], [, nx, ny] = yakin(p[0], p[1]); for (const z of [kalin, 0]) { P.push((p[0] - ox) / B, (oy - p[1]) / B, z); N.push(-nx, ny, 0); U.push(i / B, z); } } for (let i = 0; i < n; i++) { const q = t + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); oymaDepo.set(an, g); return g;
  }
  // Dönüş: { g, W }: taban y=0, ortası x=0. boy: büyük harfin yüksekliği
  function yazi(metin, { font, boy, kalin, ara = 0, mat, egim = 0.62 }) {
    const c = document.createElement('canvas').getContext('2d'), B = 420; c.font = `${font.split('|')[0]} ${B}px ${font.split('|')[1]}`; const k = boy / (c.measureText('E').actualBoundingBoxAscent / B), L = [...metin], olc = metin.replace(/İ/g, 'I'), W = c.measureText(olc).width / B * k + (L.length - 1) * ara, g = new T.Group();
    L.forEach((h, i) => { if (h === ' ') return; const ge = harfOyma(h, font, { egim, kalin: kalin / k }).clone(); ge.scale(k, k, k); const m = new T.Mesh(ge, mat); m.position.set(c.measureText(olc.slice(0, i)).width / B * k + i * ara - W / 2, 0, -kalin / 2); m.rotation.z = Math.sin(i * 7.3) * 0.02; m.castShadow = m.receiveShadow = true; g.add(m); });
    return { g, W };
  }

  // Kan kırmızısı sır: yer yer dökülmüş, altından pişmiş toprak görünür; ince çatlaklı
  function sirMalzeme() {
    const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.10, envMapIntensity: 1.5 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vE; float zK, zY, zR;
float kh( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float kg( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( kh( i ), kh( i + vec3( 1, 0, 0 ) ), f.x ), mix( kh( i + vec3( 0, 1, 0 ) ), kh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( kh( i + vec3( 0, 0, 1 ) ), kh( i + vec3( 1, 0, 1 ) ), f.x ), mix( kh( i + vec3( 0, 1, 1 ) ), kh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float kf( vec3 p ) { return kg( p ) * 0.52 + kg( p * 2.1 + 3.7 ) * 0.28 + kg( p * 4.4 + 9.1 ) * 0.20; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
	{ vec3 p = vE + vec3( 3.137, 2.731, 4.377 ); float a = kf( p * 13.0 ), b = kf( p * 60.0 ), c = kg( p * 420.0 ); float e = a * 0.82 + b * 0.18; zK = smoothstep( 0.652, 0.664, e ); float kn = smoothstep( 0.630, 0.652, e ) * ( 1.0 - zK );
	  float ct = smoothstep( 0.955, 1.0, 1.0 - abs( kg( p * 34.0 + b * 1.4 ) * 2.0 - 1.0 ) ) * ( 1.0 - zK ) * smoothstep( 0.45, 0.6, kg( p * 9.0 ) );
	  vec3 s = mix( vec3( 0.290, 0.003, 0.005 ), vec3( 0.620, 0.016, 0.013 ), b ) * ( 0.78 + 0.44 * a ); s = mix( s, vec3( 0.050, 0.001, 0.002 ), ct * 0.85 ); s = mix( s, vec3( 0.300, 0.050, 0.030 ), kn * 0.6 );
	  vec3 t = mix( vec3( 0.330, 0.120, 0.058 ), vec3( 0.560, 0.265, 0.145 ), kf( p * 110.0 ) ) * ( 0.75 + 0.4 * c );
	  diffuseColor.rgb = mix( s, t, zK ); zR = mix( 0.26 + 0.12 * b, 0.88, zK ); zY = ( 1.0 - zK ) * 1.0 + a * 0.6 + b * 0.10 - ct * 0.35 + c * mix( 0.015, 0.11, zK ); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = zR;')
        .replace('#include <normal_fragment_maps>', `
	{ vec2 dH = clamp( vec2( dFdx( zY ), dFdy( zY ) ) * 0.0026, -0.0011, 0.0011 ); vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), R1 = cross( sy, normal ), R2 = cross( normal, sx ); float dt = dot( sx, R1 ) * faceDirection; vec3 gr = sign( dt ) * ( dH.x * R1 + dH.y * R2 ); normal = normalize( abs( dt ) * normal - gr ); }`)
        .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n	clearcoatNormal = normalize( mix( clearcoatNormal, normal, 0.6 ) );\n#endif')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n	material.clearcoat *= 1.0 - zK;');
    };
    m.customProgramCacheKey = () => 'sirKirmizi'; return m;
  }

  async function kur(tur, A = {}) {
    const S = Sahne.ic, simge = tur === 'simge'; Korku.izin(() => 'yok'); await document.fonts.load('400 100px Creepster');
    ['menu', 'oyuncular', 'alt', 'sesBtn', 'menuBtn', 'deste', 'vinyet'].forEach(i => { const e = document.getElementById(i); if (e) e.style.display = 'none'; });
    { const r0 = Math.random; let s = A.tohum ?? 5; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; window.TOHUM = A.tohum ?? 5; Sahne.sifirla(A.tohum ?? 5); window.TOHUM = null; Math.random = r0; }   // TOHUM: çekim aracı rastgeleliği sayfa açılmadan sabitler, aynı sayı hep aynı vazoları verir
    await Sahne.odakla(14, 0.05); await S.bekle(0.5); await Sahne.vur(14, true); await S.bekle(1.6);
    const C = S.vazolar[14].konum.clone(), yer = (simge ? [[7, -0.62, -0.62], [9, 0.62, -0.68], [21, 0.05, -1.35]] : [[8, -0.72, -0.12], [9, 0.74, -0.18], [20, -1.42, -0.62], [21, 1.45, -0.70], [2, -0.62, -1.15], [3, 0.72, -1.25], [5, 2.15, -1.5], [0, -2.15, -1.45]]);
    S.vazolar.forEach((v, i) => { if (i === 14) return; const y = yer.find(q => q[0] === i); v.grup.visible = !!y; if (y) { v.konum.set(C.x + y[1], 0, C.z + y[2]); v.grup.position.copy(v.konum); } });
    const mum = simge ? [[-0.42, 0.10], [0.46, -0.05]] : [[-0.36, 0.30], [0.42, 0.34], [-1.12, 0.12], [1.14, 0.16], [0.30, -0.55], [-1.02, -0.85], [1.12, -1.0]];
    S.mumlar.forEach((m, i) => { const q = mum[i]; if (!q) return; m.grup.position.x = C.x + q[0]; m.grup.position.z = C.z + q[1]; m.leke.position.x = m.grup.position.x; m.leke.position.z = m.grup.position.z; });
    // Yılan: kırık vazonun içinden dikilmiş, atılmak üzere
    const y = S.yilan; Yilan.renkler(y, ['#c8a878']); Yilan.kangal(y, C.x, C.z); y.B.y = 0.24; y.dik.h = A.h ?? (simge ? 0.33 : 0.36); y.dik.s = 1; y.dik.cek = 0.25; y.F.set(0.12, 0, 1).normalize(); y.agizG = y.agiz = A.agiz ?? 0.30; y.ofke = 1; y.buyuk = A.buyuk ?? 1.25; y.bak = V(C.x + (A.bx ?? 1.0), A.by ?? 0.12, C.z + 2);
    const bu = A.yilan ?? 1.75; y.grup.scale.setScalar(bu); y.grup.position.set(C.x * (1 - bu), 0, C.z * (1 - bu)); y.grup.traverse(o => { o.frustumCulled = false; });
    Object.defineProperty(S.FX, 'odakGuc', { get: () => A.bulanik ?? 0.32, set() { } }); S.KAM.odak = A.odak ?? (simge ? 1.75 : 1.85);
    const on = new T.SpotLight(0xffc890, A.on ?? 6.5, 6, 0.75, 0.8, 1.6); on.position.set(C.x - 0.9, 1.7, C.z + 2.3); on.target.position.set(C.x, 0.25, C.z + 0.5); S.sahne.add(on, on.target);
    // Arkadaki karanlıkta hortlak
    const h = Korku.ic.hortlak; h.visible = true; h.scale.setScalar(A.hort ?? 1.15); h.position.set(C.x + (A.hx ?? (simge ? 0.60 : 0.88)), A.hy ?? -0.92, C.z + (A.hz ?? -1.75)); h.lookAt(C.x, h.position.y, C.z + 3); h.rotateX(A.egil ?? 0.30); h.userData.kafa.rotation.set(A.hbas ?? -0.12, 0, 0.12); h.userData.kafa.position.y += A.hk ?? 0.10; h.userData.kafa.position.z += 0.05; h.userData.gozM.emissiveIntensity = A.goz ?? 5; h.userData.isik?.(A.hi ?? 1.1);
    if (!simge) {
      const mat = sirMalzeme();
      const z = yazi('LANETLİ VAZOLAR', { font: '400|Creepster', boy: A.boy ?? 0.26, kalin: A.kalin ?? 0.034, ara: 0.008, mat, egim: 0.9 }); z.g.position.set(C.x, 0.004, C.z + (A.yz ?? 0.78)); z.g.rotation.x = -0.06; S.sahne.add(z.g); window.YAZI = z;
    }
    S.bakis.konum.set(C.x + (A.kx ?? 0), A.ky ?? (simge ? 0.62 : 0.56), C.z + (A.kz ?? (simge ? 1.8 : 2.4))); S.bakis.hedef.set(C.x, A.hedY ?? (simge ? 0.53 : 0.56), C.z);
    S.yuzIsik.userData.hedef = A.yuz ?? 0.5; S.ayGolge?.(); S.ORTAM.cakma = A.cakma ?? 0.10; S.FX.poz = A.poz ?? 1.15; await S.bekle(1.2);
    return 'tamam';
  }
  return { kur, yazi };
})();
