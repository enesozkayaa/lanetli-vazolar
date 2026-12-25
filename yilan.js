// =============================================================
// Lanetli Vazolar - ÇINGIRAKLI YILAN
// Pulları ekran kartında tek tek hesaplanır (yakından bakınca bile net). Gövde üç şekilde hareket eder:
//   iz       → sürünürken gövde, kafanın geçtiği yoldan akar
//   dikilme  → ön kısmı S gibi kalkar; kalkan parça gövdeden çekilir (boyu hiç uzamaz)
//   serbest  → atılırken gövde ip gibi fizikle savrulur: ağırlığı var, masaya düşer
// =============================================================

const Yilan = (() => {
  const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), lerp = T.MathUtils.lerp, sik = T.MathUtils.clamp;
  const N = 100, OLCEK = 1.3, BOY = 3.3, ARA = BOY / (N - 1), HALKA = 22, KAFA_ARKA = 0.062 * OLCEK;   // OLCEK: yılanın kalınlığı
  const egriDeger = (n, t) => { for (let i = 1; i < n.length; i++) if (t <= n[i][0]) { const a = n[i - 1], b = n[i], k = (t - a[0]) / (b[0] - a[0]), s = k * k * (3 - 2 * k); return a[1] + (b[1] - a[1]) * s; } return n[n.length - 1][1]; };
  const KALIN = [[0, 0.034], [0.05, 0.033], [0.2, 0.050], [0.48, 0.060], [0.74, 0.052], [0.9, 0.034], [1, 0.021]];
  const yari = Array.from({ length: N }, (_, i) => egriDeger(KALIN, i / (N - 1)) * OLCEK);

  // ---------- Pullu deri ----------
  const PUL = /* glsl */`
varying vec2 vPul; uniform vec4 zYara;
float yh( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
// Üst üste binen pullar. Dönen: x yükseklik, y kenara uzaklık, zw pulun merkezi
vec4 pul( vec2 p ) { float r0 = floor( p.y ); vec4 c = vec4( 0.0 );
	for ( int k = 0; k < 3; k ++ ) { float r = r0 - 2.0 + float( k ), of = 0.5 * mod( r, 2.0 ), cx = floor( p.x - of ) + 0.5 + of, dx = p.x - cx, s = ( p.y - r ) / 2.35;
		float w = 0.60 * sqrt( max( 0.0, 1.0 - pow( max( 0.0, ( s - 0.38 ) / 0.62 ), 2.4 ) ) ), e = w - abs( dx );
		if ( e > 0.0 || k == 2 ) { e = max( e, 0.0 ); float h = 0.30 + 0.55 * s + 0.35 * smoothstep( 0.0, 0.16, e ) + 0.32 * exp( - dx * dx * 150.0 ) * smoothstep( 0.1, 0.4, s ); return vec4( h, e, cx, r + 1.3 ); } }
	return c; }
vec4 yuzey( vec2 p ) {
	#ifndef KAFA
	float aa = abs( p.x / 26.0 - 0.5 ) * 2.0;
	if ( aa > 0.74 ) { float s = fract( p.y * 0.46 ); return vec4( 0.35 + 0.7 * s * smoothstep( 1.0, 0.86, s ), min( s, 1.0 - s ) * 0.7, p.x, ( floor( p.y * 0.46 ) + 0.5 ) / 0.46 ); }
	#endif
	return pul( p ); }
`;
  function deriMalzeme(kafa) {
    const m = new (Gorsel.kalite === 'yuksek' ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ color: 0xffffff, roughness: 0.42, metalness: 0, vertexColors: kafa, side: kafa ? T.DoubleSide : T.FrontSide });
    if (m.isMeshPhysicalMaterial) { m.clearcoat = 0.35; m.clearcoatRoughness = 0.32; }
    m.onBeforeCompile = sh => {
      sh.uniforms.zYara = { value: new T.Vector4() };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPul;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPul = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (kafa ? '#define KAFA\n' : '') + PUL)
        .replace('#include <color_fragment>', `
	float zf = smoothstep( 0.45, 1.6, max( fwidth( vPul.x ), fwidth( vPul.y ) ) ); vec4 zp = yuzey( vPul ); vec2 zc = mix( zp.zw, vPul, zf ); float zn = yh( floor( zp.zw * 2.0 ) + 7.0 );
	#ifdef KAFA
	vec3 zk = vColor.rgb * ( 0.80 + 0.36 * zn );
	#else
	float zu = zc.x / 26.0 - 0.5, za = abs( zu ) * 2.0, zv = zc.y * 0.0118; float zq = abs( fract( zv / 0.150 ) - 0.5 ) * 2.0;
	float zd = zq * 1.12 + za * 2.0;
	vec3 zt = vec3( 0.300, 0.215, 0.115 ), zk = mix( zt * 1.12, zt * 0.72, za );
	zk = mix( zk, vec3( 0.66, 0.55, 0.33 ), smoothstep( 1.06, 0.98, zd ) ); zk = mix( zk, vec3( 0.022, 0.015, 0.010 ), smoothstep( 0.90, 0.84, zd ) ); zk = mix( zk, vec3( 0.150, 0.085, 0.040 ), smoothstep( 0.62, 0.54, zd ) );
	float zy = length( vec2( ( abs( fract( zv / 0.150 + 0.5 ) - 0.5 ) ) * 3.4, ( za - 0.60 ) * 7.0 ) ); zk = mix( zk, vec3( 0.045, 0.028, 0.016 ), smoothstep( 1.0, 0.8, zy ) * 0.9 );
	float zb = smoothstep( 0.70, 0.78, za ); zk = mix( zk, vec3( 0.60, 0.49, 0.30 ) * ( 0.72 + 0.4 * yh( vec2( floor( zc.x * 1.5 ), zc.y ) ) ), zb );
	float zkuy = smoothstep( 2.42, 2.52, zv ); zk = mix( zk, mix( vec3( 0.68, 0.64, 0.56 ), vec3( 0.018 ), step( 0.5, fract( zv / 0.062 ) ) ), zkuy );
	zk *= 0.76 + 0.44 * zn;
	#endif
	zk *= mix( mix( 0.30, 1.0, smoothstep( 0.0, 0.13, zp.y ) ), 0.86, zf );
	diffuseColor.rgb = zk;`)
        .replace('#include <normal_fragment_maps>', `
	{ vec2 dx = dFdx( vPul ), dy = dFdy( vPul ); float gz = 0.00155 * ( 1.0 - zf ); vec2 dH = vec2( yuzey( vPul + dx ).x - zp.x, yuzey( vPul + dy ).x - zp.x ) * gz; dH = clamp( dH, -0.0016, 0.0016 );
	  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), R1 = cross( sy, normal ), R2 = cross( normal, sx ); float dt = dot( sx, R1 ) * faceDirection; vec3 gr = sign( dt ) * ( dH.x * R1 + dH.y * R2 ); normal = normalize( abs( dt ) * normal - gr ); }
	roughnessFactor = mix( 0.30 + 0.22 * zn, 0.5, zf );`)
        .replace('#include <transmission_fragment>', '#include <transmission_fragment>\n	{ float L = dot( totalDiffuse, vec3( 0.30, 0.55, 0.15 ) ); totalDiffuse *= 1.0 / ( 1.0 + max( 0.0, L - 0.32 ) * 1.5 ); }');   // yakın ışıkta açık pullar patlamasın, deseni kaybolmasın
    };
    m.customProgramCacheKey = () => 'yilan' + (kafa ? 'K' : 'G');
    return m;
  }

  // ---------- Kafa ölçüleri (metre). t: 0 ense, 1 burun ----------
  const KB = 0.172, Z = t => -0.086 + KB * t, EKLEM_Z = -0.056;
  const gen = t => egriDeger([[0, 0.031], [0.12, 0.043], [0.30, 0.0575], [0.50, 0.050], [0.70, 0.0385], [0.86, 0.030], [0.95, 0.021], [1, 0.0035]], t);
  const ust = t => egriDeger([[0, 0.028], [0.15, 0.036], [0.34, 0.040], [0.58, 0.039], [0.78, 0.031], [0.92, 0.024], [0.98, 0.013], [1, 0.003]], t);
  const alt = t => egriDeger([[0, 0.027], [0.15, 0.026], [0.35, 0.021], [0.6, 0.016], [0.85, 0.012], [0.97, 0.007], [1, 0.002]], t);
  const tumsek = (a, b, sa, sb) => Math.exp(-(a * a) / (sa * sa) - (b * b) / (sb * sb));
  function ustNokta(t, f, p = V()) {                                   // f: 0 sağ dudak … 1 sol dudak
    const a = f * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 0.74; let x = gen(t) * Math.sign(c) * Math.pow(Math.abs(c), e), y = ust(t) * Math.pow(s, e);
    const g = Math.min(f, 1 - f);
    const k = 1 + 0.17 * tumsek(t - 0.60, g - 0.315, 0.13, 0.055) - 0.17 * tumsek(t - 0.625, g - 0.20, 0.062, 0.060) - 0.24 * tumsek(t - 0.80, g - 0.155, 0.026, 0.045) - 0.20 * tumsek(t - 0.925, g - 0.26, 0.017, 0.04) + 0.07 * tumsek(t - 0.72, g - 0.28, 0.16, 0.05) + 0.06 * tumsek(t - 0.26, g - 0.2, 0.12, 0.14);
    return p.set(x * k, y * k * (1 - 0.055 * tumsek(t - 0.55, g - 0.5, 0.2, 0.09)), Z(t));
  }
  function izgara(nt, nf, fn, renk) {
    const P = [], U = [], C = [], I = [], p = V();
    for (let i = 0; i <= nt; i++) for (let j = 0; j <= nf; j++) { const r = fn(i / nt, j / nf, p); P.push(p.x, p.y, p.z); U.push(...(r?.uv || [0, 0])); if (renk) C.push(...renk(i / nt, j / nf, p)); if (i < nt && j < nf) { const a = i * (nf + 1) + j, b = a + nf + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); if (renk) g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const kar = (a, b, t) => a.map((x, i) => x + (b[i] - x) * sik(t, 0, 1));

  // Ağız içi yüzeyleri, menteşeye göre. t: 0 boğaz … 1 burun, x: -1 … 1
  const damakN = (t, x, p) => { const tt = lerp(0.175, 0.985, t), w = gen(tt) * 0.985, k = 1 - x * x; return p.set(x * w, 0.001 + 0.013 * k * Math.sin(Math.min(1, t * 1.4) * 1.57) * (1 - t * 0.55) - 0.0035 * Math.exp(-(((Math.abs(x) - 0.42) / 0.11) ** 2)) * Math.sin(t * 3.14) + 0.0006 * Math.sin(t * 40 + 1.9 * Math.sin(x * 4.2 + 1) + Math.sin(t * 9)) * k * (0.45 + 0.55 * Math.sin(t * 15 + x * 3)), Z(tt) - EKLEM_Z); };
  const tabanN = (t, x, p) => { const tt = lerp(0.175, 0.985, t), w = gen(tt) * 0.95, k = 1 - x * x; return p.set(x * w, 0.003 - 0.010 * k * Math.sin(Math.min(1, t * 2) * 1.57) * (1 - t * 0.4) + 0.0065 * Math.exp(-((x / 0.2) ** 2)) * Math.sin(Math.min(1, t * 1.5) * 3.14) + 0.0024 * Math.exp(-(((Math.abs(x) - 0.73) / 0.09) ** 2)) * Math.sin(t * 3.14) + 0.00030 * Math.sin(t * 23 + x * 4 + 2 * Math.sin(x * 6)) * Math.sin(t * 7 + x * 5 + 1), Z(tt) - EKLEM_Z); };
  // Yutak: damakla dil tabanının arkasından geriye büzülen kıvrımlı et hunisi. Çene açıldıkça her karede yeniden gerilir
  const YT = 0.20, YK = 64, YS = 14, YUTAK = (() => {
    const cev = [], ro = new Float32Array((YS + 1) * YK), de = new Float32Array(ro.length), renk = new Float32Array((ro.length + 1) * 3), I = [];
    for (let j = 0; j < YK; j++) { const u = j / YK, [x, v] = u < 0.38 ? [1 - 2 * u / 0.38, 0] : u < 0.5 ? [-1, (u - 0.38) / 0.12] : u < 0.88 ? [2 * (u - 0.5) / 0.38 - 1, 1] : [1, 1 - (u - 0.88) / 0.12]; cev.push({ v, b: Math.sin(v * 3.14159), a: damakN(YT + 0.008, x, V()), c: tabanN(YT + 0.008, x, V()) }); }
    for (let i = 0; i <= YS; i++) for (let j = 0; j < YK; j++) {
      const s = i / YS, b = j / YK * 6.28319, k = i * YK + j, g = Math.sin(Math.min(1, s * 1.5) * 1.5708), kv = 0.56 * Math.sin(9 * b + 1.3 * Math.sin(2 * b + 1)) + 0.30 * Math.sin(16 * b + 2 * Math.sin(3 * b) + s * 2) + 0.20 * Math.sin(5 * b + 2 + s * 3);
      ro[k] = egriDeger([[0, 1], [0.3, 0.80], [0.6, 0.55], [0.8, 0.36], [1, 0.13]], s) * (1 + 0.17 * kv * g); de[k] = egriDeger([[0, 0], [0.3, 0.015], [0.6, 0.026], [0.8, 0.031], [1, 0.036]], s) + 0.0030 * kv * g * (1 - s * 0.5) + 0.0011 * Math.sin(s * 31 + 2 * Math.sin(b * 3)) * g;
      renk.set([[0.38, 0.105, 0.105], [0.010, 0.001, 0.002]].reduce((p, q) => p.map((x, n) => lerp(x, q[n], Math.pow(s, 1.25)))).map(x => x * (1 - 0.42 * kv * g)), k * 3);
      if (i < YS) { const n = (j + 1) % YK, a = i * YK; I.push(a + j, a + YK + j, a + n, a + n, a + YK + j, a + YK + n); } else I.push(k, YK * (YS + 1), i * YK + (j + 1) % YK);
    }
    return { cev, ro, de, renk, I };
  })();
  // Salya iplikleri: [yan (-1 sağ, 1 sol), çenedeki yer, genişliğe oranı, kalınlık, hangi açıklıkta kopar]
  const SALYA = [[-1, 0.50, 0.90, 0.00100, 0.98], [1, 0.45, 0.92, 0.00085, 0.80], [1, 0.66, 0.86, 0.00075, 0.62], [-1, 0.72, 0.80, 0.00095, 0.88], [0.32, 0.90, 0.90, 0.00065, 0.52], [-1, 0.42, 0.93, 0.00115, 1.30]], SB = 14, SK = 5;
  function olustur() {
    const grup = new T.Group(); grup.visible = false;
    // Gövde
    const G = new T.BufferGeometry(), kose = N * (HALKA + 1), poz = new Float32Array(kose * 3), nor = new Float32Array(kose * 3), uv = new Float32Array(kose * 2), I = [];
    for (let i = 0; i < N; i++) for (let j = 0; j <= HALKA; j++) { const k = i * (HALKA + 1) + j; uv[k * 2] = j / HALKA * 26; uv[k * 2 + 1] = i * ARA / 0.0118; if (i < N - 1 && j < HALKA) I.push(k, k + 1, k + HALKA + 1, k + 1, k + HALKA + 2, k + HALKA + 1); }
    G.setAttribute('position', new T.BufferAttribute(poz, 3)); G.setAttribute('normal', new T.BufferAttribute(nor, 3)); G.setAttribute('uv', new T.BufferAttribute(uv, 2)); G.setIndex(I);
    const govde = new T.Mesh(G, deriMalzeme(false)); govde.frustumCulled = false; govde.castShadow = govde.receiveShadow = true; grup.add(govde);

    // Kafa: üst çene + alt çene, ağız içi, yanak zarı, dişler, gözler, dil
    const kafa = new T.Group(), ustK = new T.Group(), cene = new T.Group(); grup.add(kafa); kafa.add(ustK, cene);
    ustK.position.set(0, -0.002, EKLEM_Z); cene.position.set(0, -0.002, EKLEM_Z);
    const deri = deriMalzeme(true);
    const TAN = [0.27, 0.19, 0.10], KOYU = [0.040, 0.025, 0.014], KREM = [0.58, 0.47, 0.28];
    const renkUst = (t, f) => { const g = Math.min(f, 1 - f); let c = kar(TAN, [0.19, 0.125, 0.062], g * 2); const y = 0.215 + (0.60 - t) * 0.20, d = g - y; if (t < 0.62) { c = kar(c, KREM, 1 - Math.abs(Math.abs(d) - 0.085) / 0.028); c = kar(c, KOYU, (0.070 - Math.abs(d)) / 0.012); } c = kar(c, KREM, (0.10 - g) / 0.03); if (t > 0.62) c = kar(c, KOYU, 0.5 * tumsek(t - 0.8, g - 0.16, 0.03, 0.05)); c = kar(c, KOYU, 0.75 * Math.max(0, 1 - Math.abs(g - 0.5 + (0.45 - t) * 0.25) / 0.05) * (t < 0.45 ? 1 : 0)); return c; };
    const ustG = izgara(64, 44, (t, f, p) => { ustNokta(t, f, p); p.z -= EKLEM_Z; p.y += 0.002; return { uv: [f * 21, (1 - t) * 23] }; }, renkUst);
    const altG = izgara(48, 26, (t, f, p) => { const a = f * Math.PI, c = Math.cos(a), s = Math.sin(a); p.set(gen(t) * 0.965 * Math.sign(c) * Math.pow(Math.abs(c), 0.8), -alt(t) * Math.pow(s, 0.8) + 0.002, Z(t) - EKLEM_Z); return { uv: [f * 12, (1 - t) * 23] }; }, (t, f) => kar(KREM, [0.50, 0.42, 0.27], Math.min(f, 1 - f) * 2));
    altG.index.array.forEach((_, q, a) => { if (q % 3 === 0) { const x = a[q + 1]; a[q + 1] = a[q + 2]; a[q + 2] = x; } }); altG.computeVertexNormals();
    ustK.add(new T.Mesh(ustG, deri)); cene.add(new T.Mesh(altG, deri));
    const et = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.38, vertexColors: true, side: T.DoubleSide, clearcoat: 0.9, clearcoatRoughness: 0.13 });
    // Islak ağız eti: kılcal damarlar, soluk lekeler, ince pürüz; ıslaklık parıltısı da pürüzü izler
    et.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vE; float eY;
float eh( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float eg( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( eh( i ), eh( i + vec3( 1, 0, 0 ) ), f.x ), mix( eh( i + vec3( 0, 1, 0 ) ), eh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( eh( i + vec3( 0, 0, 1 ) ), eh( i + vec3( 1, 0, 1 ) ), f.x ), mix( eh( i + vec3( 0, 1, 1 ) ), eh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
	{ vec3 q = vE + vec3( 4.137, 5.731, 3.377 ), fq = fwidth( vE ); float fw = max( fq.x, max( fq.y, fq.z ) ), ya = 1.0 - smoothstep( 0.0005, 0.0019, fw ), yb = 1.0 - smoothstep( 0.0003, 0.0009, fw );
	  float a = eg( q * 190.0 ), b = eg( q * 640.0 ), w = eg( q * 120.0 ), m = smoothstep( 0.40, 0.70, eg( q * 47.0 + 9.1 ) ), d1 = 1.0 - abs( eg( q * vec3( 118.0, 96.0, 44.0 ) + w * 1.0 ) * 2.0 - 1.0 ), d2 = 1.0 - abs( eg( q * vec3( 330.0, 260.0, 150.0 ) + w * 2.0 ) * 2.0 - 1.0 );
	  vec3 k = diffuseColor.rgb * ( 0.74 + 0.36 * a + 0.18 * ( b * yb + 0.5 * ( 1.0 - yb ) ) ); float dm = ( 0.85 * smoothstep( 0.90, 1.0, d1 ) * ( 0.2 + 0.8 * m ) + 0.40 * smoothstep( 0.88, 1.0, d2 ) * m ) * ya;
	  k = mix( k, diffuseColor.rgb * vec3( 0.52, 0.17, 0.27 ), min( 1.0, dm ) * 0.62 ); k = mix( k, diffuseColor.rgb * vec3( 1.20, 1.50, 1.45 ), smoothstep( 0.58, 0.90, w ) * 0.42 );
	  diffuseColor.rgb = k; eY = a * 0.55 * ya + b * 0.32 * yb + dm * 0.16 + w * 0.7 * ( 0.35 + 0.65 * ya ); }`)
        .replace('#include <normal_fragment_maps>', `
	{ vec2 dH = clamp( vec2( dFdx( eY ), dFdy( eY ) ) * 0.00105, -0.0006, 0.0006 ); vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), R1 = cross( sy, normal ), R2 = cross( normal, sx ); float dt = dot( sx, R1 ) * faceDirection; vec3 gr = sign( dt ) * ( dH.x * R1 + dH.y * R2 ); normal = normalize( abs( dt ) * normal - gr ); }`)
        .replace('#include <transmission_fragment>', '#include <transmission_fragment>\n	{ float L = dot( totalDiffuse, vec3( 0.30, 0.55, 0.15 ) ); totalDiffuse *= 1.0 / ( 1.0 + max( 0.0, L - 0.30 ) * 1.7 ); }')   /* güçlü ışıkta et bembeyaz patlamasın, pembe kalsın */
        .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n	clearcoatNormal = normalize( mix( clearcoatNormal, normal, 0.75 ) );\n#endif');
    };
    et.customProgramCacheKey = () => 'yilanEt';
    const etRenk = (z, x) => { const d = sik((z - 0.026) / 0.078, 0, 1), c = kar([0.38, 0.105, 0.105], [0.65, 0.250, 0.225], Math.pow(d, 0.8)); return kar(c, [0.76, 0.45, 0.38], Math.abs(x) * 0.5 * d); };
    const damak = izgara(38, 24, (t, f, p) => { damakN(lerp(YT, 1, t), f * 2 - 1, p); }, (t, f, p) => etRenk(p.z, f * 2 - 1));
    const taban = izgara(38, 24, (t, f, p) => { tabanN(lerp(YT, 1, t), f * 2 - 1, p); }, (t, f, p) => etRenk(p.z, f * 2 - 1));
    ustK.add(new T.Mesh(damak, et)); cene.add(new T.Mesh(taban, et));
    const nefesB = new T.Mesh(new T.TorusGeometry(0.0052, 0.0024, 8, 16), et); nefesB.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(nefesB.geometry.attributes.position.count * 3).map((_, q) => [0.58, 0.24, 0.22][q % 3]), 3)); nefesB.position.set(0, 0.006, 0.052); nefesB.rotation.x = -0.5; cene.add(nefesB);
    const delik = new T.Mesh(new T.SphereGeometry(0.0046, 10, 8), new T.MeshBasicMaterial({ color: 0x050001 })); delik.position.copy(nefesB.position); cene.add(delik);
    const yutakG = new T.BufferGeometry(); yutakG.setAttribute('position', new T.BufferAttribute(new Float32Array(YUTAK.renk.length), 3)); yutakG.setAttribute('color', new T.BufferAttribute(YUTAK.renk, 3)); yutakG.setIndex(YUTAK.I); yutakG.computeVertexNormals(); const yutak = new T.Mesh(yutakG, et); yutak.visible = false; kafa.add(yutak);
    // Yanak zarı: çene açılınca gerilir
    const ZS = 12, ZU = 7, zarG = new T.BufferGeometry(), zarP = new Float32Array(2 * (ZS + 1) * (ZU + 1) * 3), zarC = new Float32Array(zarP.length), zI = [];
    for (let y = 0; y < 2; y++) for (let i = 0; i <= ZS; i++) for (let j = 0; j <= ZU; j++) { const k = y * (ZS + 1) * (ZU + 1) + i * (ZU + 1) + j; const c = kar([0.10, 0.018, 0.018], [0.66, 0.27, 0.23], i / ZS); zarC.set(c, k * 3); if (i < ZS && j < ZU) zI.push(k, k + ZU + 1, k + 1, k + ZU + 1, k + ZU + 2, k + 1); }
    zarG.setAttribute('position', new T.BufferAttribute(zarP, 3)); zarG.setAttribute('color', new T.BufferAttribute(zarC, 3)); zarG.setIndex(zI); const zar = new T.Mesh(zarG, et); zar.frustumCulled = false; kafa.add(zar);
    // Zehir dişleri: katlanır, ağız açılınca dikleşir
    const disM = new T.MeshPhysicalMaterial({ color: 0xe6d8b4, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }), zehirM = new T.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.17, clearcoat: 1, clearcoatRoughness: 0.07, side: T.DoubleSide }), damlaG = new T.SphereGeometry(1, 12, 9);
    // Diş kılıfı: dişin kökünü saran, ucu yırtık, büzgülü et kıvrımı
    const kilifG = (() => {
      const S = 16, K = 24, P = [], C = [], J = [];
      for (let i = 0; i <= S; i++) for (let j = 0; j <= K; j++) {
        const v = Math.min(1, i / (S - 2)), ic = Math.max(0, i - (S - 2)) / 2, b = j / K * 6.28319 - 1.5708;
        const yy = lerp(0.0100, -0.0190, v) + (0.0024 * Math.sin(3 * b + 1) + 0.0013 * Math.sin(7 * b + 0.4)) * v * v * v + ic * 0.0040, a = Math.asin(sik(-yy / 0.056, 0, 1));
        let r = egriDeger([[0, 0.0140], [0.20, 0.0106], [0.48, 0.0094], [0.76, 0.0078], [0.93, 0.0067], [1, 0.0056]], v) * (1 - 0.34 * ic);
        r *= 1 + v * (0.070 * Math.sin(5 * b + 2.2 * Math.sin(v * 4)) + 0.040 * Math.sin(11 * b + v * 5)); r += 0.00055 * Math.sin(v * 27 + 1.8 * Math.sin(b * 2)) * Math.sin(v * 3.14);
        P.push(Math.cos(b) * r * 0.86, yy, -(1 - Math.cos(a)) * 0.050 + Math.sin(b) * r * 1.12); C.push(...kar(kar([0.62, 0.220, 0.205], [0.46, 0.090, 0.105], v * 1.1), [0.80, 0.46, 0.41], ic ? 0.1 : (v - 0.84) / 0.16 * 0.75));
        if (i < S && j < K) { const q = i * (K + 1) + j; J.push(q, q + K + 1, q + 1, q + 1, q + K + 1, q + K + 2); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(J); g.computeVertexNormals(); return g;
    })();
    const disG = (() => { const S = 18, K = 12, P = [], C = [], J = []; for (let i = 0; i <= S; i++) { const t = i / S, a = t * 0.95, r = 0.0042 * Math.pow(1 - t, 0.72) + 0.00018, cy = -Math.sin(a) * 0.056, cz = (1 - Math.cos(a)) * -0.050; for (let j = 0; j <= K; j++) { const b = j / K * 6.2832; P.push(Math.cos(b) * r, cy + Math.sin(b) * r * Math.sin(a), cz + Math.sin(b) * r * Math.cos(a)); C.push(...kar(kar([0.34, 0.20, 0.09], [0.74, 0.62, 0.40], (t - 0.22) * 3.2), [0.90, 0.86, 0.74], (t - 0.5) * 2).map(x => x * (0.94 + 0.06 * Math.sin(j * 5.3 + i * 0.3)))); if (i < S && j < K) { const q = i * (K + 1) + j; J.push(q, q + 1, q + K + 1, q + 1, q + K + 2, q + K + 1); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(J); g.computeVertexNormals(); return g; })();
    disM.side = T.DoubleSide;
    const damlaM = new T.MeshPhysicalMaterial({ color: 0xe8f0b0, roughness: 0.04, transparent: true, opacity: 0.55, clearcoat: 1 });
    const disler = [-1, 1].map(s => { const g = new T.Group(); g.position.set(s * 0.0185, 0.004, 0.112); const d = new T.Mesh(disG, zehirM), k = new T.Mesh(kilifG, et); k.scale.x = s; const da = new T.Mesh(damlaG, damlaM); da.position.set(0, -0.0462, -0.0212); da.scale.set(0.0017, 0.0030, 0.0017); g.add(d, k, da); ustK.add(g); return { g, da }; });
    const zar1 = k => { const x = Math.sin(k * 12.9898) * 43758.5453; return x - Math.floor(x); }, kd = new T.ConeGeometry(0.0012, 0.0080, 7).translate(0, 0.0036, 0);
    { const L = []; [-1, 1].forEach(s => { for (let k = 0; k < 6; k++) { const z1 = zar1(k + s * 9), z2 = zar1(k * 3 + s * 5), tt = 0.50 + k * 0.066 + z2 * 0.018; L.push([kd, Model.mat4([s * gen(tt) * 0.69, 0.0050, Z(tt) - EKLEM_Z], [-0.60 - z1 * 0.35, 0, -s * (0.10 + z2 * 0.25)], [1, 0.62 + z1 * 0.55, 1])]); } }); cene.add(new T.Mesh(Model.birlestir(L), disM)); }
    { const L = []; [-1, 1].forEach(s => { for (let k = 0; k < 7; k++) { const z1 = zar1(k * 2 + s * 7 + 40), z2 = zar1(k * 5 + s * 11 + 3), z3 = zar1(k * 9 + s * 3 + 17), tt = 0.41 + k * 0.058 + (z2 - 0.5) * 0.034; if (z3 < 0.16) continue; L.push([kd, Model.mat4([s * (0.0096 - k * 0.0005 + (z3 - 0.5) * 0.0030), 0.0135 - k * 0.0011, Z(tt) - EKLEM_Z], [Math.PI + 0.70 + z1 * 0.45, 0, (z2 - 0.5) * 0.7], [0.70 + z3 * 0.3, 0.34 + z1 * 0.62, 0.70 + z3 * 0.3])]); } }); ustK.add(new T.Mesh(Model.birlestir(L), disM)); }   // damaktaki iki sıra küçük diş
    // Salya: çene açılınca uzayıp incelen, sonunda kopan iplikler
    const salG = new T.BufferGeometry(), salP = new Float32Array(SALYA.length * (SB + 1) * SK * 3), salN = new Float32Array(salP.length), salI = [];
    SALYA.forEach((_, s) => { for (let i = 0; i <= SB; i++) for (let j = 0; j < SK; j++) { const a = (s * (SB + 1) + i) * SK, b = a + SK, c = (j + 1) % SK, k = (a + j) * 3; salN[k] = Math.cos(j / SK * 6.28319); salN[k + 2] = Math.sin(j / SK * 6.28319); if (i < SB) salI.push(a + j, b + j, a + c, a + c, b + j, b + c); } });
    salG.setAttribute('position', new T.BufferAttribute(salP, 3)); salG.setAttribute('normal', new T.BufferAttribute(salN, 3)); salG.setIndex(salI);
    const salya = new T.Mesh(salG, new T.MeshPhysicalMaterial({ color: 0x34302c, roughness: 0.14, transparent: true, blending: T.AdditiveBlending, clearcoat: 1, clearcoatRoughness: 0.10, depthWrite: false })); salya.name = 'salya'; salya.visible = false; kafa.add(salya);
    // Gözler: dikey yarık bebek, damarlı iris
    const gozM = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xffffff }); const gozU = { zOfke: { value: 0 } };
    gozM.onBeforeCompile = sh => { Object.assign(sh.uniforms, gozU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vG; uniform float zOfke; vec3 zGk; float eh( float n ) { return fract( sin( n * 12.9898 ) * 43758.5453 ); } float en( float x ) { float i = floor( x ), f = fract( x ); return mix( eh( i ), eh( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }`)
        .replace('#include <color_fragment>', `{ vec3 g = normalize( vG ); vec2 q = g.xy; float r = length( q ), a = atan( q.y, q.x ); float ln = en( a * 14.0 ) * 0.5 + en( a * 37.0 + r * 6.0 ) * 0.5; vec3 k = mix( vec3( 0.95, 0.62, 0.09 ), vec3( 0.42, 0.15, 0.02 ), smoothstep( 0.35, 0.86, r + ( ln - 0.5 ) * 0.35 ) ); k *= 0.55 + 0.75 * ln;
	float yar = abs( q.x ) / ( 0.155 * ( 1.0 - 0.45 * zOfke ) * sqrt( max( 0.0, 1.0 - q.y * q.y / 0.62 ) ) + 0.001 ); float b = smoothstep( 1.0, 0.82, yar ); k = mix( k, vec3( 0.004 ), b ); k *= smoothstep( 0.98, 0.80, r ); if ( g.z < 0.0 ) k = vec3( 0.01 ); diffuseColor.rgb = k; zGk = k; }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = zGk * ( 0.35 + 1.5 * zOfke );'); };
    [0, 1].forEach(s => { const p = ustNokta(0.625, s ? 0.80 : 0.20), g = new T.Mesh(new T.SphereGeometry(0.0112, 24, 18), gozM); g.position.set(p.x * 0.90, p.y * 0.985 + 0.002, p.z - EKLEM_Z); g.lookAt(ustK.localToWorld(V())); g.rotation.set(-0.16, s ? -1.12 : 1.12, 0, 'YXZ'); ustK.add(g); });
    // Çatallı dil
    const dilG = new T.PlaneGeometry(1, 1, 3, 14), dilM = new T.MeshStandardMaterial({ color: 0x14070a, roughness: 0.35, side: T.DoubleSide }), dil = new T.Mesh(dilG, dilM); dil.frustumCulled = false; kafa.add(dil);
    // Çıngırak: sahiplerin renkleri
    const cinG = Model.birlestir([[new T.LatheGeometry([[0.004, -0.017], [0.026, -0.015], [0.033, -0.007], [0.0285, 0.001], [0.0335, 0.007], [0.027, 0.0145], [0.008, 0.017]].map(([r, y]) => new T.Vector2(r, y)), 20), new T.Matrix4().makeRotationX(Math.PI / 2).premultiply(new T.Matrix4().makeScale(1, 0.72, 1))]]);
    const cingirak = [0, 1, 2, 3].map(k => { const m = new T.Mesh(cinG, new T.MeshStandardMaterial({ roughness: 0.38, emissiveIntensity: 0.55 })); m.scale.setScalar((1.12 - k * 0.09) * OLCEK); m.castShadow = true; m.frustumCulled = false; grup.add(m); return m; });
    kafa.traverse(o => { if (o.isMesh) { o.castShadow = o !== dil && o !== salya; o.receiveShadow = true; o.frustumCulled = false; } });

    const dug = Array.from({ length: N }, () => V());
    return {
      grup, G, poz, nor, kafa, ustK, cene, zarG, zarP, yutak, salya, salP, kopuk: SALYA.map(() => 0), disler, dil, gozU, cingirak, dug, eski: dug.map(() => V()), cinYer: Array.from({ length: 5 }, () => V()),
      B: V(), F: V(0, 0, 1), bas: V(), iz: [], mod: 'iz', asili: false, dik: { h: 0, s: 1, cek: 0, yan: 0 }, bak: null, don: new T.Quaternion(), hizliBak: 9,
      agiz: 0, agizG: 0, ofke: 0, titre: 0, zaman: 0, buyuk: 1, dilZ: 1, hiz: 0, onB: V(), ara: ARA, yaricap: yari, gorunur: false,
    };
  }

  // Yılanı vazonun dibinde kangal olmuş halde başlat
  function kangal(y, x, z) {
    const iz = []; let s = 0, t = 0; const q = V();
    while (s < BOY + 0.4) { const tur = t / 6.2832, r = 0.045 + 0.125 * (1 - Math.exp(-tur * 0.75)) - Math.max(0, tur - 2.6) * 0.012, h = Math.max(0.052, 0.27 - tur * 0.072); q.set(x + Math.cos(t) * r, h, z + Math.sin(t) * r); if (iz.length) s += q.distanceTo(iz[iz.length - 1].p); iz.push({ p: q.clone(), t: h, v: 0 }); t += 0.22; }
    basla(y, iz);
  }
  function basla(y, iz) { y.iz = iz; y.mod = 'iz'; y.asili = false; y.B.copy(iz[0].p); y.onB.copy(y.B); y.dik.h = 0; y.dik.cek = 0; y.dik.yan = 0; y.dik.s = 1; y.agiz = y.agizG = 0; y.ofke = 0; y.titre = 0; y.buyuk = 1; y.gorunur = true; y.grup.visible = true; guncelle(y, 0); y.don.copy(y.kafa.quaternion); }
  // Görüş dışındaki düz bir yoldan (tavandan, omzun üstünden…) gelecek yılan. noktalar: kafadan kuyruğa
  function yoldan(y, noktalar, asili = true) { basla(y, noktalar.map(p => ({ p: p.clone(), t: asili ? -9 : p.y, v: 0 }))); y.asili = asili; }

  // Dikilme eğrisi: kafadan masadaki dayanak noktasına
  const EG = Array.from({ length: 30 }, () => V()), kn = Array.from({ length: 5 }, () => V()), cat = new T.CatmullRomCurve3(kn), yanV = V(), gz = V();
  function dikEgri(y) {
    const { h, s, cek, yan } = y.dik, F = y.F, B = y.B; yanV.set(F.z, 0, -F.x);
    const at = (k, f, u, l) => kn[k].copy(B).addScaledVector(F, f).addScaledVector(yanV, l).setY(B.y + u);
    const m = Math.min(1, h * 3);
    at(4, 0, 0, 0); at(3, (-0.10 * s) * m, h * 0.26, yan * 0.25); at(2, (0.13 * s + 0.03 * cek) * m, h * 0.58, yan * 0.65 - 0.04 * s * m); at(1, (-0.05 - 0.20 * cek) * m, h * 0.92, yan * 0.9 + 0.03 * s * m); at(0, (0.11 - 0.17 * cek) * m, h, yan);
    for (let i = 0; i < 30; i++) cat.getPoint(i / 29, EG[i]);
    return EG;
  }

  const izle = [], TT = V(), UU = V(), SS = V(), son = V(), mm = new T.Matrix4(), hq = new T.Quaternion(), YUK = V(0, 1, 0);
  function izdenYerlestir(y, dt) {
    const iz = y.iz;
    if (iz[0].p.distanceToSquared(y.B) > 0.00006) iz.unshift({ p: y.B.clone(), t: y.asili ? -9 : Fizik.zemin(y.B.x, y.B.z) + 0.045, v: 0 });
    // Havada kalan yol noktaları ağırlıkla çöker
    if (!y.asili && dt) for (const k of iz) { if (k.p.y > k.t + 0.001) { k.v += 7 * dt; k.p.y = Math.max(k.t, k.p.y - k.v * dt); } else k.v = 0; }
    izle.length = 0;
    if (y.dik.h > 0.015) { dikEgri(y); for (let i = 0; i < 30; i++) izle.push(EG[i]); y.bas.copy(EG[0]); } else y.bas.copy(y.B);
    for (const k of iz) izle.push(k.p);
    let k = 0, bir = 0;
    const al = (hedef, cik) => { while (k < izle.length - 1) { const d = izle[k].distanceTo(izle[k + 1]); if (bir + d >= hedef) { cik.lerpVectors(izle[k], izle[k + 1], d ? (hedef - bir) / d : 0); return; } bir += d; k++; } cik.copy(izle[izle.length - 1]); };
    for (let i = 0; i < N; i++) al(KAFA_ARKA * y.buyuk + i * ARA, y.dug[i]);
    for (let i = 0; i < 5; i++) al(KAFA_ARKA * y.buyuk + (N - 1) * ARA + (0.012 + i * 0.026) * OLCEK, y.cinYer[i]);
    const izde = k - (izle.length - iz.length); if (izde > 0 && izde + 4 < iz.length) iz.length = izde + 4;
    for (let g = 0; g < 2; g++) for (let i = 1; i < N - 1; i++) { const p = y.dug[i], a = y.dug[i - 1], b = y.dug[i + 1]; p.x = p.x * 0.5 + (a.x + b.x) * 0.25; p.y = p.y * 0.5 + (a.y + b.y) * 0.25; p.z = p.z * 0.5 + (a.z + b.z) * 0.25; }
  }

  // ---------- Serbest: ip fiziği ----------
  function serbestBasla(y) { y.mod = 'serbest'; for (let i = 0; i < N; i++) y.eski[i].copy(y.dug[i]); }
  function serbestAdim(y, dt) {
    const kac = Math.max(1, Math.min(4, Math.round(dt / 0.008))), h = dt / kac, d = y.dug, e = y.eski, son_ = Math.pow(y.bak ? 0.90 : 0.992, h / 0.008); if (!dt) return;   // saldırırken kaslar gergin: gövde savrulmaz, kuyruk masada kalır
    TT.set(0, 0, 1).applyQuaternion(y.kafa.quaternion);
    for (let a = 0; a < kac; a++) {
      for (let i = 0; i < N; i++) {
        const p = d[i], o = e[i], vx = (p.x - o.x) * son_, vy = (p.y - o.y) * son_, vz = (p.z - o.z) * son_; o.copy(p); p.x += vx; p.y += vy - 9.81 * h * h; p.z += vz;
        const g = Fizik.zemin(p.x, p.z) + yari[i] * 0.82; if (p.y < g && p.y > g - 0.4) { p.y = g; o.x += (p.x - o.x) * 0.35; o.z += (p.z - o.z) * 0.35; o.y = g; }
      }
      son.copy(y.bas).addScaledVector(TT, -KAFA_ARKA * y.buyuk); d[0].copy(son);
      for (let i = 1; i < 14; i++) { gz.copy(son).addScaledVector(TT, -i * ARA * 0.96); d[i].lerp(gz, 0.55 * Math.pow(1 - i / 14, 1.3)); }   // boyun kası: kafanın arkasında gergin durur
      if (y.bak) for (let i = 2; i < 70 && i < N; i++) {                 // kafa durunca gövde hızıyla ağzın önüne taşmasın: kafanın arkasına dayanır
        gz.subVectors(d[i], y.bas); const u = gz.dot(TT), yanl = Math.sqrt(Math.max(0, gz.lengthSq() - u * u)), f = u + (KAFA_ARKA + Math.min(i, 9) * ARA * 0.5) * y.buyuk - Math.max(0, yanl - 0.075 * y.buyuk) * 2.6;
        if (f > 0) { const p = d[i], o = e[i], vx = p.x - o.x, vy = p.y - o.y, vz = p.z - o.z, n = Math.max(0, vx * TT.x + vy * TT.y + vz * TT.z); p.addScaledVector(TT, -f); o.set(p.x - vx + TT.x * n, p.y - vy + TT.y * n, p.z - vz + TT.z * n); }
      }
      for (let i = 1; i < N; i++) {                                      // her halka arkasındakini çekerken hızından verir: gövdenin ağırlığı olur, kuyruk kırbaç gibi savrulmaz
        gz.subVectors(d[i], d[i - 1]); const l = gz.length() || 1e-5, k = l > ARA ? ARA / l - 1 : l < ARA * 0.55 ? ARA * 0.55 / l - 1 : 0; if (k) { d[i].addScaledVector(gz, k); if (i > 1) e[i - 1].addScaledVector(gz, k * 0.88); }
      }
    }
    gz.subVectors(d[N - 1], d[N - 3]).normalize(); for (let i = 0; i < 5; i++) y.cinYer[i].copy(d[N - 1]).addScaledVector(gz, (0.012 + i * 0.026) * OLCEK);
  }
  // Atılış bitti: gövdenin yattığı şekil yeni iz olur
  function izeDon(y) { y.iz = [{ p: y.bas.clone(), t: Fizik.zemin(y.bas.x, y.bas.z) + 0.045, v: 0 }, ...y.dug.map((p, i) => ({ p: p.clone(), t: Math.min(p.y, Fizik.zemin(p.x, p.z) + yari[i] * 0.85), v: 0 })), { p: y.cinYer[4].clone(), t: y.cinYer[4].y, v: 0 }]; y.B.copy(y.bas); y.mod = 'iz'; y.asili = false; y.dik.h = 0; }

  function guncelle(y, dt) {
    if (!y.gorunur) return;
    y.zaman += dt;
    if (dt) { const h = y.B.distanceTo(y.onB) / dt; y.hiz += (h - y.hiz) * 0.2; } y.onB.copy(y.B);
    if (y.mod === 'iz') izdenYerlestir(y, dt); else serbestAdim(y, dt);
    const d = y.dug;
    // Kafanın yönü: bir şeye bakmıyorsa gövdenin doğrultusu
    if (y.bak) gz.copy(y.bak); else gz.copy(y.bas).multiplyScalar(2).sub(d[3]).add(son.set(Math.sin(y.zaman * 1.9) * 0.02, 0.01, 0));
    mm.lookAt(gz, y.bas, YUK); hq.setFromRotationMatrix(mm); y.don.slerp(hq, dt ? 1 - Math.exp(-dt * y.hizliBak) : 1);
    const kafa = y.kafa; kafa.position.copy(y.bas); kafa.quaternion.copy(y.don); kafa.scale.setScalar(y.buyuk * OLCEK);
    if (y.titre) { kafa.position.x += (Math.random() - 0.5) * 0.004 * y.titre; kafa.position.y += (Math.random() - 0.5) * 0.004 * y.titre; }

    // Boyun, kafanın arkasından kesintisiz çıkar (kafa dönse de arada boşluk kalmaz)
    TT.set(0, 0, -1).applyQuaternion(y.don); for (let i = 0; i < 11; i++) { son.copy(y.bas).addScaledVector(TT, (KAFA_ARKA - 0.012) * y.buyuk + i * ARA); d[i].lerp(son, Math.pow(1 - i / 11, 1.6)); }

    // Gövde yüzeyi: sırt yönü kuyruktan başa taşınır, ağırlıkla karnı yere döner
    const { poz, nor } = y; UU.set(0, 1, 0);
    for (let i = N - 1; i >= 0; i--) {
      TT.subVectors(d[Math.max(0, i - 1)], d[Math.min(N - 1, i + 1)]); if (TT.lengthSq() < 1e-10) TT.set(0, 0, 1); TT.normalize();
      const dv = 1 - Math.abs(TT.y); UU.y += dv * dv * 0.35; UU.addScaledVector(TT, -UU.dot(TT)); if (UU.lengthSq() < 1e-6) UU.set(0.1, 0, 1).addScaledVector(TT, -(0.1 * TT.x + TT.z)); UU.normalize(); SS.crossVectors(UU, TT);
      const nefes = 1 + 0.028 * Math.sin(y.zaman * 2.4 - i * 0.05) * Math.sin(i / N * 3.14) + (i > 3 && i < 14 ? 0.10 * y.ofke : 0), r = yari[i] * nefes * (i < 9 ? lerp(y.buyuk, 1, i / 9) : 1), p = d[i];
      const tx = Math.sin(y.zaman * 95) * 0.0035 * y.titre * sik((i - N + 12) / 12, 0, 1);
      for (let j = 0; j <= HALKA; j++) {
        const a = (j / HALKA - 0.5) * 6.28319, s = Math.sin(a), c = Math.cos(a), yy = c > 0 ? c * 0.93 + 0.055 * Math.pow(c, 9) : c * 0.80, k = (i * (HALKA + 1) + j) * 3, sr = s * r + tx, ur = yy * r;
        poz[k] = p.x + SS.x * sr + UU.x * ur; poz[k + 1] = p.y + SS.y * sr + UU.y * ur; poz[k + 2] = p.z + SS.z * sr + UU.z * ur;
        nor[k] = SS.x * s + UU.x * c; nor[k + 1] = SS.y * s + UU.y * c; nor[k + 2] = SS.z * s + UU.z * c;
      }
    }
    y.G.attributes.position.needsUpdate = y.G.attributes.normal.needsUpdate = true;
    y.cingirak.forEach((m, i) => { m.position.copy(y.cinYer[i]); if (y.titre) { m.position.y += Math.abs(Math.sin(y.zaman * 88 + i)) * 0.012 * y.titre; m.position.x += Math.sin(y.zaman * 97 + i * 0.7) * 0.007 * y.titre; } if (y.cinYer[i + 1].distanceToSquared(y.cinYer[i]) > 1e-8) m.lookAt(y.cinYer[i + 1]); });

    // Çene: 0 kapalı, 1 sonuna kadar açık
    y.agizG += (y.agiz - y.agizG) * (dt ? 1 - Math.exp(-dt * 34) : 1);
    const a = Math.max(0, y.agizG), ua = -a * 0.62, aa = a * 1.02; y.ustK.rotation.x = ua; y.cene.rotation.x = aa;
    y.disler.forEach(({ g, da }, i) => { g.rotation.x = lerp(1.35, -0.30, sik(a * 1.35, 0, 1)); g.visible = a > 0.05; g.rotation.z = (i ? 1 : -1) * 0.05; const f = (y.zaman * 0.6 + i * 0.4) % 1; da.scale.setScalar(0.0005 + 0.0016 * f); da.scale.y *= 1.5 + f; });
    const zp = y.zarP, cu = Math.cos(ua), su = Math.sin(ua), ca = Math.cos(aa), sa = Math.sin(aa);
    for (let s = 0; s < 2; s++) for (let i = 0; i <= ZS_; i++) {
      const t = lerp(0.18, 0.50, i / ZS_), z = Z(t) - EKLEM_Z, x = gen(t) * 0.975 * (s ? 1 : -1), Y1 = 0.002, y1 = Y1 * cu - z * su, z1 = Y1 * su + z * cu, y2 = Y1 * ca - z * sa, z2 = Y1 * sa + z * ca;
      for (let j = 0; j <= ZU_; j++) { const u = j / ZU_, b = Math.sin(u * 3.14159), k = (s * (ZS_ + 1) * (ZU_ + 1) + i * (ZU_ + 1) + j) * 3; zp[k] = x * (1 - b * 0.13 * a); zp[k + 1] = lerp(y1, y2, u) - 0.002; zp[k + 2] = lerp(z1, z2, u) * (1 - b * 0.30 * a * (i / ZS_)) + EKLEM_Z; }
    }
    y.zarG.attributes.position.needsUpdate = true; y.zarG.computeVertexNormals();
    // Yutak: huninin ağzı damakla dil tabanının arka kenarına tutunur, içi geriye doğru büzülür; yutkunur gibi hafifçe oynar
    y.yutak.visible = a > 0.05;
    if (y.yutak.visible) {
      const P = y.yutak.geometry.attributes.position.array, { cev, ro, de } = YUTAK, yut = 1 + 0.10 * Math.sin(y.zaman * 7) * a; let oy = 0, oz = 0;
      for (const c of cev) { const v = c.v, y1 = c.a.y * cu - c.a.z * su, z1 = c.a.y * su + c.a.z * cu, y2 = c.c.y * ca - c.c.z * sa, z2 = c.c.y * sa + c.c.z * ca; c.x = lerp(c.a.x, c.c.x, v) * (1 - c.b * 0.13 * a); c.y = lerp(y1, y2, v); c.z = lerp(z1, z2, v) * (1 - c.b * 0.15 * a); oy += c.y / YK; oz += c.z / YK; }
      for (let i = 0, k = 0; i <= YS; i++) { const s = i / YS, g = lerp(1, yut, s); for (let j = 0; j < YK; j++, k++) { const c = cev[j], r = ro[k] * g; P[k * 3] = c.x * r; P[k * 3 + 1] = oy + (c.y - oy) * r - 0.002 + 0.005 * s * a; P[k * 3 + 2] = oz + (c.z - oz) * r - de[k] + EKLEM_Z; } }
      const u = ro.length * 3; P[u] = 0; P[u + 1] = oy - 0.002 + 0.005 * a; P[u + 2] = oz - 0.039 + EKLEM_Z; y.yutak.geometry.attributes.position.needsUpdate = true; y.yutak.geometry.computeVertexNormals();
    }
    // Salya: iki çene arasında gerilir, sarkar; fazla açılınca ortadan kopar ve yukarıda sallanır
    y.salya.visible = a > 0.16; if (a < 0.10) y.kopuk.fill(0);
    if (y.salya.visible) {
      const yc = gz.set(0, -1, 0).applyQuaternion(hq.copy(y.don).invert()), P = y.salP; let k = 0;
      SALYA.forEach(([yan, t, or, kal, kopar], s) => {
        const kp = y.kopuk[s] = Math.max(y.kopuk[s], sik((a - kopar) / 0.10, 0, 1)), x1 = yan * gen(t) * or, z0 = Z(t) - EKLEM_Z, ya = 0.004, y1 = ya * cu - z0 * su - 0.002, z1 = ya * su + z0 * cu + EKLEM_Z, zb = z0 * 0.96, y2 = 0.006 * ca - zb * sa - 0.002, z2 = 0.006 * sa + zb * ca + EKLEM_Z, x2 = x1 * 0.90, L = Math.hypot(y2 - y1, z2 - z1);
        for (let i = 0; i <= SB; i++) {
          const u = i / SB, ust = u <= 0.5, w = ust ? u * 2 : (1 - u) * 2, sark = 4 * u * (1 - u) * L * 0.07, sal = Math.sin(y.zaman * 11 + s * 2) * 0.004 * w * w;
          const bx = lerp(x1, x2, u) + yc.x * sark, by = lerp(y1, y2, u) + yc.y * sark, bz = lerp(z1, z2, u) + yc.z * sark, boy = ust ? L * 0.34 * w : 0.004 * w, kx = (ust ? x1 : x2) + yc.x * boy + (ust ? sal : 0), ky = (ust ? y1 : y2) + yc.y * boy, kz = (ust ? z1 : z2) + yc.z * boy + (ust ? sal * 0.6 : 0);
          const px = lerp(bx, kx, kp), py = lerp(by, ky, kp), pz = lerp(bz, kz, kp), r0 = kal * (0.34 + 0.9 * Math.pow(Math.abs(2 * u - 1), 2.5) + 1.1 * Math.exp(-(((u - 0.60) / 0.05) ** 2))), r1 = i === SB / 2 ? 0 : kal * (0.55 + (ust ? 1.7 * Math.exp(-(((w - 0.84) / 0.13) ** 2)) : 0.4)), r = lerp(r0, r1, kp);
          for (let j = 0; j < SK; j++) { const b = j / SK * 6.28319; P[k++] = px + Math.cos(b) * r; P[k++] = py; P[k++] = pz + Math.sin(b) * r; }
        }
      });
      y.salya.geometry.attributes.position.needsUpdate = true;
    }
    y.gozU.zOfke.value += (y.ofke - y.gozU.zOfke.value) * Math.min(1, dt * 8 || 1);

    // Dil: ara ara titreyerek çıkar
    const cev = (y.zaman * (y.ofke ? 1.1 : 0.55)) % 1, uz = (cev < 0.36 ? Math.sin(cev / 0.36 * 3.14159) : 0) * 0.075 * y.dilZ, dp = y.dil.geometry.attributes.position; y.dil.visible = uz > 0.004 && a < 0.45;
    if (y.dil.visible) { const k0 = a > 0.25 ? 0.040 : 0.072; for (let i = 0; i < dp.count; i++) { const c = i % 4, u = Math.floor(i / 4) / 14, s = c < 2 ? -1 : 1, cat = Math.max(0, u - 0.55) / 0.45, ic = c === 1 || c === 2 ? 0 : 1; const x = s * (cat * 0.013 + (ic ? 0.0021 * (1 - cat * 0.8) : 0)), z = k0 + u * uz, yy = -0.0035 - a * 0.028 + Math.sin(y.zaman * 34 - u * 3) * 0.020 * u * uz / 0.075 - u * u * 0.012; dp.setXYZ(i, x, yy, z); } dp.needsUpdate = true; y.dil.geometry.computeVertexNormals(); }
  }
  const ZS_ = 12, ZU_ = 7;

  function renkler(y, liste) { y.cingirak.forEach((m, k) => { m.material.color.set(liste[k % liste.length]); m.material.emissive.set(liste[k % liste.length]); }); }
  function gizle(y) { y.gorunur = false; y.grup.visible = false; }

  // ---------- Vazoların arasından geçen yol ----------
  // engeller: [{x, z, r}] · çıkışa doğru yürür, vazolara yaklaşınca yana kayar
  function yolBul(bx, bz, hx, hz, engeller) {
    const yol = [V(bx, 0, bz)]; let x = bx, z = bz, dx = hx - bx, dz = hz - bz, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (let k = 0; k < 400; k++) {
      let tx = hx - x, tz = hz - z; l = Math.hypot(tx, tz); if (l < 0.05) break; tx /= l; tz /= l;
      for (const o of engeller) { const ox = x - o.x, oz = z - o.z, u = Math.hypot(ox, oz), R = o.r + 0.075; if (u > R + 0.24 || u < 1e-4) continue; const g = sik((R + 0.24 - u) / 0.24, 0, 1.6), nx = ox / u, nz = oz / u; const te = Math.sign(-nz * tx + nx * tz) || 1; tx += (nx * 1.0 + -nz * te * 0.9) * g * 1.5; tz += (nz * 1.0 + nx * te * 0.9) * g * 1.5; }
      l = Math.hypot(tx, tz) || 1; dx = lerp(dx, tx / l, 0.28); dz = lerp(dz, tz / l, 0.28); l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; x += dx * 0.04; z += dz * 0.04;
      for (const o of engeller) { const ox = x - o.x, oz = z - o.z, u = Math.hypot(ox, oz), R = o.r + 0.062; if (u < R && u > 1e-4) { x = o.x + ox / u * R; z = o.z + oz / u * R; } }
      yol.push(V(x, 0, z));
    }
    const top = [0]; for (let i = 1; i < yol.length; i++) top.push(top[i - 1] + yol[i].distanceTo(yol[i - 1]));
    const boy = top[top.length - 1], a = V(), b = V();
    // s metre ilerideki nokta; salin: S çizerek sürünme genliği
    const nokta = (s, cik) => { s = sik(s, 0, boy); let i = 1; while (i < top.length - 1 && top[i] < s) i++; return cik.lerpVectors(yol[i - 1], yol[i], (s - top[i - 1]) / (top[i] - top[i - 1] || 1)); };
    return { boy, al(s, cik, salin = 0.055, faz = 0) { nokta(s - 0.03, a); nokta(s + 0.03, b); nokta(s, cik); const vx = b.x - a.x, vz = b.z - a.z, u = Math.hypot(vx, vz) || 1, k = Math.sin(s * 13 + faz) * salin * Math.min(1, s * 4); cik.x += -vz / u * k; cik.z += vx / u * k; return cik; } };
  }

  return { olustur, kangal, yoldan, renkler, guncelle, gizle, serbestBasla, izeDon, yolBul, BOY, YARI: yari };
})();
