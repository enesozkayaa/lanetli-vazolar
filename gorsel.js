// =============================================================
// Lanetli Vazolar - GÖRÜNTÜ MOTORU (gerçekçi görünüm)
// Kamera gibi çalışır: önce sahne geniş ışık aralığında (HDR) çizilir, sonra parlama,
// odak bulanıklığı, film renkleri, gren ve merceğe sıçrayan damlalar eklenir.
// Kaliteyi cihazın gücüne göre kendisi ayarlar; menüden elle de seçilebilir.
// =============================================================

const Gorsel = (() => {
  const T = THREE;
  const ANAHTAR = 'lanetliVazolar.kalite';
  // oran: en fazla kaç kat piksel · golge: gölge haritası boyu · doku: yüzey dokusu boyu · parcacik: toz/duman miktarı
  const SEVIYE = {
    dusuk:  { ad: 'Düşük',  post: false, msaa: 0, golge: 1024, odakGolge: 512,  doku: 512,  oran: 1.25, odak: 0,  parcacik: 0.45, isik: 3, kirik: 18 },
    orta:   { ad: 'Orta',   post: true,  msaa: 2, golge: 1024, odakGolge: 512,  doku: 512,  oran: 1.5,  odak: 0,  parcacik: 0.75, isik: 4, kirik: 24 },
    yuksek: { ad: 'Yüksek', post: true,  msaa: 4, golge: 2048, odakGolge: 1024, doku: 1024, oran: 1.75, odak: 30, parcacik: 1,    isik: 6, kirik: 32 },
  };
  const SIRA = ['dusuk', 'orta', 'yuksek'];
  const dokun = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  let secim = 'oto', kalite = dokun ? 'orta' : 'yuksek';
  try { secim = localStorage.getItem(ANAHTAR) || 'oto'; } catch (e) { /* hatırlanamazsa otomatik */ }
  const istek = new URLSearchParams(location.search).get('grafik');
  if (SEVIYE[istek]) secim = istek;
  if (SEVIYE[secim]) kalite = secim;
  let A = SEVIYE[kalite];

  let ren, kap, P = null, genis = 1, yuksek = 1, dinamik = 1, zaman = 0;
  // Anlık ekran efektleri: korku anlarında sahne.js değiştirir, burada yavaşça söner
  const FX = { sars: 0, kirmizi: 0, nabiz: 0, poz: 1.0, odakUzak: 4, odakGuc: 0, kis: 0, soluk: 0 };
  const damlalar = Array.from({ length: 14 }, () => new T.Vector4(0, 0, 0, 0));

  // ---------- Tam ekran geçişi ----------
  const ekranKam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), ekranSahne = new T.Scene();
  const ucgen = new T.BufferGeometry();
  ucgen.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  ucgen.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const ekranYuz = new T.Mesh(ucgen); ekranYuz.frustumCulled = false; ekranSahne.add(ekranYuz);
  function gecis(frag, uniforms, ek = {}) {
    return new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...ek });
  }
  function gec(m, hedef) { ekranYuz.material = m; ren.setRenderTarget(hedef); ren.render(ekranSahne, ekranKam); }

  const M = {};
  function malzemeKur() {
    M.kuc = gecis(`varying vec2 vUv; uniform sampler2D tK; uniform vec2 zP; uniform float zIlk;
vec3 al( vec2 o ) { return min( texture2D( tK, vUv + o * zP ).rgb, vec3( 20.0 ) ); }
float w( vec3 c ) { return 1.0 / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
void main() { vec3 a = al( vec2( -1.0 ) ), b = al( vec2( 1.0, -1.0 ) ), c = al( vec2( -1.0, 1.0 ) ), d = al( vec2( 1.0 ) ), e = al( vec2( 0.0 ) ); vec3 t;
	if ( zIlk > 0.5 ) { float wa = w( a ), wb = w( b ), wc = w( c ), wd = w( d ), we = w( e ) * 2.0; t = ( a * wa + b * wb + c * wc + d * wd + e * we ) / ( wa + wb + wc + wd + we ); }
	else t = ( a + b + c + d ) * 0.19 + e * 0.24;
	gl_FragColor = vec4( max( t, vec3( 0.0 ) ), 1.0 ); }`, { tK: { value: null }, zP: { value: new T.Vector2() }, zIlk: { value: 0 } });
    M.buy = gecis(`varying vec2 vUv; uniform sampler2D tK; uniform vec2 zP;
void main() { vec3 t = texture2D( tK, vUv ).rgb * 4.0;
	t += ( texture2D( tK, vUv + vec2( zP.x, 0.0 ) ).rgb + texture2D( tK, vUv - vec2( zP.x, 0.0 ) ).rgb + texture2D( tK, vUv + vec2( 0.0, zP.y ) ).rgb + texture2D( tK, vUv - vec2( 0.0, zP.y ) ).rgb ) * 2.0;
	t += texture2D( tK, vUv + zP ).rgb + texture2D( tK, vUv - zP ).rgb + texture2D( tK, vUv + vec2( zP.x, -zP.y ) ).rgb + texture2D( tK, vUv + vec2( -zP.x, zP.y ) ).rgb;
	gl_FragColor = vec4( t / 16.0, 1.0 ); }`, { tK: { value: null }, zP: { value: new T.Vector2() } }, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    M.son = gecis(`varying vec2 vUv; uniform sampler2D tRenk, tParla, tDerin; uniform vec2 zP; uniform vec4 zDamla[ 14 ];
uniform float zPoz, zParla, zZaman, zAci, zSars, zKirmizi, zNabiz, zOdakUzak, zOdakGuc, zYakin, zUzak, zSoluk;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float uzaklik( vec2 u ) { float z = texture2D( tDerin, u ).x; return zYakin * zUzak / ( zUzak - z * ( zUzak - zYakin ) ); }
float bulanik( float d ) { return clamp( abs( d - zOdakUzak ) / d - 0.06, 0.0, 0.75 ) * zOdakGuc; }
vec3 film( vec3 v ) {
	v = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * v;
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537, b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; v = a / b;
	return clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * v, 0.0, 1.0 ); }
void main() {
	vec2 u = vUv, m = ( u - 0.5 ) * vec2( zAci, 1.0 ); float r = length( m ); float isik = 0.0;
	// merceğe sıçrayan zehir damlaları: gerçek su damlası gibi, arkasındaki görüntü içinde ters ve küçük görünür
	vec3 ton = vec3( 1.0 );
	for ( int i = 0; i < 14; i ++ ) { vec4 d = zDamla[ i ]; if ( d.w <= 0.0 ) continue; vec2 q = ( vUv - d.xy ) * vec2( zAci, 1.0 ); if ( abs( q.x ) > d.z * 1.4 || abs( q.y ) > d.z * 2.4 ) continue;
		q.y *= q.y > 0.0 ? 0.64 : 1.0; float fi = float( i ), an = atan( q.y, q.x ), l = length( q ) / d.z * ( 1.0 + 0.13 * sin( an * 2.0 + fi * 2.1 ) + 0.07 * sin( an * 3.0 + fi * 4.7 ) );
		if ( l < 1.0 ) { float kn = smoothstep( 1.0, 0.70, l ) * d.w; vec3 dn = normalize( vec3( q / d.z, sqrt( 1.0 - l * l ) * 1.1 + 0.05 ) );
			u = mix( u, clamp( d.xy - q / d.z * vec2( 0.16, 0.24 ), 0.02, 0.98 ), kn ); ton *= mix( vec3( 1.0 ), vec3( 0.98, 1.0, 0.80 ) * ( 1.18 - 0.50 * l * l * l ), kn );
			isik += ( pow( max( 0.0, dot( dn, normalize( vec3( -0.50, 0.62, 0.60 ) ) ) ), 46.0 ) * 1.9 + smoothstep( 0.50, 0.90, l ) * smoothstep( 0.25, 0.9, dot( normalize( q + 1e-6 ), vec2( 0.5, -0.86 ) ) ) * 0.42 ) * kn; } }
	vec2 kay = m * r * zSars * 0.035;
	vec3 c;
	#ifdef ORNEK
	float d0 = uzaklik( u ), c0 = bulanik( d0 );
	vec3 t = texture2D( tRenk, u ).rgb; float ag = 1.0;
	if ( zOdakGuc > 0.01 ) { float don = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.283;
		for ( int i = 0; i < ORNEK; i ++ ) { float f = ( float( i ) + 0.5 ) / float( ORNEK ), a = float( i ) * 2.39996 + don; vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( f ) * 0.012;
			vec2 s = u + o * vec2( 1.0 / zAci, 1.0 ); float ds = uzaklik( s ), cs = bulanik( ds ); float cc = ds > d0 ? min( cs, c0 * 1.6 ) : cs; float w = smoothstep( sqrt( f ) - 0.12, sqrt( f ) + 0.12, cc / 0.75 );
			t += min( texture2D( tRenk, s ).rgb, vec3( 3.0 ) ) * w; ag += w; } }
	c = t / ag;
	#else
	c = texture2D( tRenk, u ).rgb;
	#endif
	if ( zSars > 0.01 ) { c.r = mix( c.r, texture2D( tRenk, u + kay ).r, 0.85 ); c.b = mix( c.b, texture2D( tRenk, u - kay ).b, 0.85 ); }
	c = mix( c, texture2D( tParla, u ).rgb, zParla ) * ton + isik * vec3( 0.95, 1.0, 0.72 ) * 0.35;
	float kar = 1.0 - ( 0.52 + 0.22 * zNabiz ) * smoothstep( 0.32, 1.12, r );
	c *= zPoz * kar;
	c = film( c );
	c = pow( c, vec3( 1.0 / 2.2 ) );
	float l = dot( c, vec3( 0.3, 0.6, 0.1 ) );
	c = mix( vec3( l ), c, 1.04 - zSoluk * 0.75 );
	c *= mix( vec3( 0.93, 1.0, 1.05 ), vec3( 1.03, 1.0, 0.96 ), smoothstep( 0.03, 0.55, l ) );
	c = mix( c, c * vec3( 1.25, 0.16, 0.12 ) + vec3( 0.16, 0.0, 0.0 ), zKirmizi * smoothstep( 0.0, 0.9, r + 0.25 ) );
	c += ( hash( gl_FragCoord.xy + fract( zZaman ) * 517.0 ) - 0.5 ) * ( 0.045 - 0.028 * l );
	gl_FragColor = vec4( c, 1.0 );
}`, { tRenk: { value: null }, tParla: { value: null }, tDerin: { value: null }, zP: { value: new T.Vector2() }, zDamla: { value: damlalar }, zPoz: { value: 1 }, zParla: { value: 0.09 }, zZaman: { value: 0 }, zAci: { value: 1 }, zSars: { value: 0 }, zKirmizi: { value: 0 }, zNabiz: { value: 0 }, zOdakUzak: { value: 4 }, zOdakGuc: { value: 0 }, zYakin: { value: 0.03 }, zUzak: { value: 40 }, zSoluk: { value: 0 } });
  }

  function hedefKur() {
    if (P) { P.ana.depthTexture.dispose(); P.ana.dispose(); P.pz.forEach(t => t.dispose()); P = null; }
    if (!A.post) return;
    const o = ren.getPixelRatio() * dinamik, w = Math.max(2, Math.round(genis * o)), h = Math.max(2, Math.round(yuksek * o));
    const ana = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: A.msaa });
    ana.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    const pz = [];
    for (let i = 0, a = w, b = h; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); pz.push(new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, depthBuffer: false })); }
    P = { ana, pz };
  }

  // ---------- Kurulum ----------
  function kur(eleman) {
    kap = eleman;
    ren = new T.WebGLRenderer({ antialias: !A.post, powerPreference: 'high-performance' });
    ren.outputColorSpace = T.SRGBColorSpace;
    ren.shadowMap.enabled = true;
    ren.shadowMap.type = T.PCFSoftShadowMap;
    ren.info.autoReset = false;
    kap.appendChild(ren.domElement);
    malzemeKur();
    ayarUygula();
    return ren;
  }
  function ayarUygula() {
    ren.toneMapping = A.post ? T.NoToneMapping : T.ACESFilmicToneMapping;
    document.documentElement.dataset.kalite = kalite;
    boyutla();
  }
  function boyutla() {
    genis = window.innerWidth; yuksek = window.innerHeight;
    const o = Math.min(window.devicePixelRatio || 1, A.oran);
    ren.setPixelRatio(A.post ? o : o * dinamik);
    ren.setSize(genis, yuksek);
    hedefKur();
  }

  // ---------- Bir kare ----------
  function ciz(sahne, kamera, dt) {
    zaman += dt;
    ren.info.reset();
    if (!P) {
      ren.toneMappingExposure = FX.poz * 0.74;      // three.js bunu 0.6'ya böler: diğer kalitelerle aynı loşluk
      ren.setRenderTarget(null); ren.render(sahne, kamera);
    } else {
      ren.setRenderTarget(P.ana); ren.render(sahne, kamera);
      const golgeOto = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = false;
      const k = M.kuc.uniforms; let kay = P.ana;
      P.pz.forEach((t, i) => { k.tK.value = kay.texture; k.zP.value.set(1 / kay.width, 1 / kay.height); k.zIlk.value = i ? 0 : 1; gec(M.kuc, t); kay = t; });
      const ac = ren.autoClear; ren.autoClear = false;
      for (let i = P.pz.length - 1; i > 0; i--) { M.buy.uniforms.tK.value = P.pz[i].texture; M.buy.uniforms.zP.value.set(1 / P.pz[i].width, 1 / P.pz[i].height); gec(M.buy, P.pz[i - 1]); }
      ren.autoClear = ac;
      const u = M.son.uniforms;
      if ((M.son.defines.ORNEK || 0) !== A.odak) { M.son.defines = A.odak ? { ORNEK: A.odak } : {}; M.son.needsUpdate = true; }
      u.tRenk.value = P.ana.texture; u.tParla.value = P.pz[0].texture; u.tDerin.value = P.ana.depthTexture;
      u.zP.value.set(1 / P.ana.width, 1 / P.ana.height); u.zPoz.value = FX.poz; u.zParla.value = 0.032; u.zZaman.value = zaman; u.zAci.value = genis / yuksek;
      u.zSars.value = FX.sars; u.zKirmizi.value = FX.kirmizi; u.zNabiz.value = FX.nabiz; u.zOdakUzak.value = FX.odakUzak; u.zOdakGuc.value = FX.odakGuc; u.zSoluk.value = FX.soluk;
      u.zYakin.value = kamera.near; u.zUzak.value = kamera.far;
      gec(M.son, null);
      ren.shadowMap.autoUpdate = golgeOto;
    }
    FX.sars = Math.max(0, FX.sars - dt * 1.6);
    FX.kirmizi = Math.max(0, FX.kirmizi - dt * 0.8);
    damlalar.forEach(d => { if (d.w > 0) { d.w = Math.max(0, d.w - dt * 0.28); d.y -= dt * d.z * (0.25 + d.z * 6); } });
    olc();
  }

  // Yılan ısırınca merceğe zehir sıçrar
  function damlaSicrat() {
    const r = Math.random, cx = 0.36 + r() * 0.28, cy = 0.48 + r() * 0.22;                                   // tek noktadan saçılır: uzağa giden damla küçük olur
    damlalar.forEach((d, i) => { const a = r() * 6.283, u = 0.07 + Math.pow(r(), 0.7) * 0.44; d.set(cx + Math.cos(a) * u * 0.85, cy + Math.sin(a) * u, i < 2 ? 0.013 + r() * 0.006 : 0.0028 + r() * r() * 0.0085, 1); });
  }

  // ---------- Hıza göre kendini ayarlama ----------
  let sonKare = 0, ort = 16, yavas = 0, hizli = 0, sayac = 0, sabit = false;
  const dinleyenler = [];
  function olc() {
    const t = performance.now(), f = t - sonKare; sonKare = t;
    if (sabit || f > 200 || ++sayac < 90) return;
    ort += (f - ort) * 0.05;
    if (ort > 24) { yavas++; hizli = 0; } else if (ort < 17.5) { hizli++; yavas = 0; } else { yavas = Math.max(0, yavas - 1); hizli = 0; }
    if (yavas > 50) {
      yavas = 0; sayac = 0; ort = 16;
      if (dinamik > 0.65) { dinamik = +(dinamik - 0.12).toFixed(2); boyutla(); }
      else if (secim === 'oto' && kalite !== 'dusuk') { dinamik = 1; uygula(SIRA[SIRA.indexOf(kalite) - 1]); }
    } else if (hizli > 900 && dinamik < 1) { hizli = 0; sayac = 0; dinamik = Math.min(1, +(dinamik + 0.12).toFixed(2)); boyutla(); }
  }
  // Oyun sırasında kalite düşerse: çizim yolu, çözünürlük ve gölgeler değişir (dokular aynı kalır)
  function uygula(ad) {
    const eskiPost = A.post;
    kalite = ad; A = SEVIYE[ad];
    ayarUygula();
    dinleyenler.forEach(f => f(A, eskiPost !== A.post));
  }
  function sec(ad) {
    secim = ad;
    try { localStorage.setItem(ANAHTAR, ad); } catch (e) { /* hatırlanmasa da olur */ }
    location.reload();
  }

  return {
    kur, ciz, boyutla, gecis, gec, FX, damlaSicrat, sec, uygula, SEVIYE,
    degisince(f) { dinleyenler.push(f); },
    get ren() { return ren; }, get hedef() { return P ? P.ana : null; }, get A() { return A; }, get kalite() { return kalite; }, get secim() { return secim; }, get dokun() { return dokun; },
    set sabit(x) { sabit = x; }, get olcum() { return { ort: +ort.toFixed(1), dinamik, kalite, cagri: ren.info.render.calls, ucgen: ren.info.render.triangles, doku: ren.info.memory.textures, geo: ren.info.memory.geometries }; },
  };
})();
