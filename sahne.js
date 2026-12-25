// =============================================================
// Lanetli Vazolar - 3D sahne (gerçekçi görünüm)
// Mahzen, masa, 30 vazo, çekiç ve yılan burada sahnelenir. Modeller modeller.js ve yilan.js'te,
// ışık/film efektleri gorsel.js'te, çarpışmalar fizik.js'te, ortam korkuları korku.js'te.
// Bu dosya oyun kurallarını bilmez: oyun.js "şu vazoya vur", "şu vazodan yılan çıkar" der,
// burası sadece gösterir. Buradaki hiçbir rastgelelik oyunun sonucunu etkilemez.
// =============================================================

const Sahne = (() => {
  const T = THREE, SUTUN = 6, SATIR = 5, ARALIK = 0.95;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const rnd = Math.random, lerp = T.MathUtils.lerp, sik = T.MathUtils.clamp;
  const FX = Gorsel.FX;

  let ren, sahne, kamera, tabla, dinamik, cekic, fener, fenerIsik, fenerDolgu, odakIsigi, ay, gokIsik, yuzIsik, yilan = null, tohum = 1;
  const saat = new T.Clock(), isin = new T.Raycaster(), fare = new T.Vector2();
  const animasyonlar = [];                    // her karede çalışan küçük fonksiyonlar; false dönünce silinir
  const mumlar = [], mumIsiklari = [], kumeler = [];
  let vazolar = [], engelListe = null;
  const bakis = { konum: V(0, 6, 5), hedef: V(0, 0, 0.15) };
  const KAM = { odak: 0, yak: 0, itme: V(), itmeHiz: V(), don: 0, donHiz: 0, sars: 0, bak: V(), bakGuc: 0, bakHedef: 0, son: V() };
  let genelBakista = true, uzerinde = -1, zaman = 0;
  let tiklaninca = () => {}, secilebilir = () => true, uzerineGelince = () => {};
  const ORTAM = { mum: 1, fener: 1, cakma: 0 };

  // ---------- Küçük animasyon yardımcıları ----------
  const yumusak = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const dogrusal = t => t, hizlanan = t => t * t, yavaslayan = t => 1 - (1 - t) * (1 - t);

  // hizliMod: online oyuna geri dönen oyuncu kaçırdıklarını bir anda geçsin diye animasyonlar anında biter
  let hizliMod = false;
  function animasyon(sure, adim, egri = yumusak) {
    if (hizliMod) sure = 0.0001;
    return new Promise(coz => {
      let gecen = 0;
      animasyonlar.push(dt => {
        gecen += dt;
        const t = Math.min(gecen / sure, 1);
        adim(egri(t), t, dt);
        if (t >= 1) { coz(); return false; }
        return true;
      });
    });
  }
  const bekle = sn => animasyon(sn, () => {});
  const surekli = f => { f.kalici = true; animasyonlar.push(f); };   // sifirla() bunları silmez

  // Ekran perdesi: göz kırpma ve ani karanlık (çizimden bağımsız, her cihazda çalışır)
  let perdeEl = null;
  const karart = g => { perdeEl ??= document.getElementById('karanlik'); if (perdeEl) perdeEl.style.opacity = g; };
  async function gozKirp(kapali = 0.2) { await animasyon(0.07, t => karart(t), dogrusal); await bekle(kapali); animasyon(0.35, t => karart(1 - t)); }

  // ================= Kurulum =================
  function baslat(kap) {
    ren = Gorsel.kur(kap); Doku.hazirla();
    sahne = new T.Scene();
    sahne.background = new T.Color(0x040406);
    sahne.fog = new T.FogExp2(0x07070b, 0.040);
    kamera = new T.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.03, 40);
    sahne.add(kamera);

    sahne.add(Model.odaYap());
    tabla = Model.masaYap(); sahne.add(tabla);
    isiklariKur();
    tozKur(); parcacikKur();
    cekic = Model.cekicYap(); sahne.add(cekic);
    Fizik.engeller(engeller);
    Fizik.carpinca((hiz, c, p) => { if (!hizliMod) Ses.parca(Math.min(1, hiz / 4) * Math.min(1, Math.sqrt(c.m) * 2.6), panBul(p), c.ses); });
    sifirla(1);
    boyutla();
    window.addEventListener('resize', boyutla);
    fareDinle(ren.domElement);
    bakis.konum.copy(genelKonum());
    // Önce bütün malzemeler aynı anda derlenir, sonra yansıma çekilir
    { const rt = kupYap(); ren.setRenderTarget(rt); ren.clear(); ortamKur(rt); rt.dispose(); }
    isikGuncelle(0); ren.setRenderTarget(Gorsel.hedef); ren.compile(sahne, kamera); ren.setRenderTarget(null);
    ortamYansimasi();
    Gorsel.degisince((A, yolDegisti) => { golgeAyarla(A); if (yolDegisti) sahne.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); }); });
    ren.domElement.addEventListener('webglcontextrestored', () => { Doku.yenile(); ortamYansimasi(); });
    // Ağır modeller menü açıkken teker teker hazırlanır (açılış takılmasın)
    let bekleyen = 0, suren = false; const isler = [() => { yilan = Yilan.olustur(); sahne.add(yilan.grup); }, ...Korku.kur(ic())];
    surekli(() => { if (!suren && ++bekleyen % 3) return true; const f = isler[0]; if (f) { suren = f() === false; if (!suren) isler.shift(); return true; } derle(); return false; });
    ren.setAnimationLoop(dongu);
  }

  // Gizli modellerin gölgelendiricilerini önceden derler: yılan ilk çıktığında oyun takılmaz
  function derle() {
    const gizli = []; sahne.traverse(o => { if (!o.visible) { gizli.push(o); o.visible = true; } });
    const y = yilan.gorunur;
    ren.setRenderTarget(Gorsel.hedef); ren.compile(sahne, kamera); ren.setRenderTarget(null);
    gizli.forEach(o => { o.visible = false; }); yilan.gorunur = y;
  }

  function golgeAyarla(A) {
    [[fenerIsik, A.golge], [odakIsigi, A.odakGolge], [ay, 1024]].forEach(([l, n]) => { l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.needsUpdate = true; });
  }
  function isiklariKur() {
    gokIsik = new T.HemisphereLight(0x7480a8, 0x5a3a22, 1.0); sahne.add(gokIsik);
    // Masanın üstünde zincirle sallanan fener: ana ışık, gölgeler onunla oynar
    const aski = new T.Group(); aski.position.set(0.15, 6.0, -1.55); const f = Model.fenerYap(); f.position.y = -2.15; aski.add(f); sahne.add(aski);
    fenerIsik = new T.SpotLight(0xffb878, 60, 16, 1.08, 0.55, 1.75); fenerIsik.castShadow = true; fenerIsik.shadow.camera.near = 0.4; fenerIsik.shadow.camera.far = 9; fenerIsik.shadow.bias = -0.0004; fenerIsik.shadow.normalBias = 0.012; fenerIsik.shadow.radius = 3;
    fenerDolgu = new T.PointLight(0xff9f58, 9, 14, 1.7); sahne.add(fenerIsik, fenerIsik.target, fenerDolgu);
    fener = { aski, f, ax: 0.05, az: 0.03, vx: 0, vz: 0, y: f.userData, faz: 0 };
    // Pencereden giren ay ışığı: parmaklıkların gölgesi masaya düşer; şimşekte bir an her yer aydınlanır
    ay = new T.DirectionalLight(0x9db8ff, 0.8); ay.position.set(-9.6, 5.6, -0.7); ay.target.position.set(0, 0, 0.1); ay.castShadow = true; ay.shadow.autoUpdate = false;
    Object.assign(ay.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 22 }); ay.shadow.bias = -0.0008; ay.shadow.normalBias = 0.03; sahne.add(ay, ay.target);
    // Seçilen vazonun üstüne düşen ışık (elimizdeki kandil)
    odakIsigi = new T.SpotLight(0xffdcb0, 0, 9, 0.40, 0.85, 1.4); odakIsigi.castShadow = true; odakIsigi.shadow.camera.near = 0.5; odakIsigi.shadow.camera.far = 8; odakIsigi.shadow.bias = -0.0005; odakIsigi.shadow.normalBias = 0.012; sahne.add(odakIsigi, odakIsigi.target);
    // Yüzümüze gelen şeyi aydınlatan zayıf ışık
    yuzIsik = new T.PointLight(0xffe0c0, 0, 2.6, 1.6); sahne.add(yuzIsik);
    golgeAyarla(Gorsel.A);
    // Masanın üstündeki mumlar
    const YER = [[0.42, 3.3, 0.20, 0.052], [0.52, 3.42, 0.12, 0.045], [1.52, 3.22, 0.26, 0.05], [1.62, 3.36, 0.15, 0.045], [2.64, 3.38, 0.22, 0.05], [2.75, 3.46, 0.11, 0.042], [3.52, 3.32, 0.28, 0.052], [3.64, 3.46, 0.16, 0.045], [4.67, 3.24, 0.21, 0.05], [4.79, 3.34, 0.13, 0.043], [5.76, 3.40, 0.17, 0.05]];
    YER.forEach(([a, r, h, k], i) => {
      const m = Model.mumYap(k, h); m.yer = V(Math.sin(a) * r, h / 2 + 0.001, Math.cos(a) * r); m.leke = Model.lekeYap(k * 5.5, 0.6); m.leke.position.set(m.yer.x, 0.003, m.yer.z); tabla.add(m.grup, m.leke); mumlar.push(m);
      if (i % 2 === 0 && mumIsiklari.length < Gorsel.A.isik) { const l = new T.PointLight(0xff8f40, 2, 7, 1.55); l.userData.mum = m; sahne.add(l); mumIsiklari.push(l); }
    });
    mumlariDik();
  }
  function mumlariDik() { mumlar.forEach(m => { if (m.cisim) Fizik.sil(m.cisim); m.cisim = null; m.yanik = true; m.guc = 1; tabla.add(m.grup, m.leke); m.grup.position.copy(m.yer); m.grup.rotation.set(0, 0, 0); m.leke.visible = true; }); }
  // Mum gerçekten devrilir: yuvarlanır, sönerken duman çıkarır
  const gp = V();
  function mumDevir(m, dx, dz, guc = 1) {
    if (m.cisim || hizliMod) return;
    m.grup.getWorldPosition(gp); const q = m.grup.getWorldQuaternion(new T.Quaternion()); dinamik.add(m.grup); m.grup.position.copy(gp); m.grup.quaternion.copy(q); m.leke.visible = false; engelListe = null;
    m.cisim = Fizik.ekle(m.grup, m.noktalar, { kutle: 0.28, hiz: V(dx * 0.45 * guc, 0.1, dz * 0.45 * guc), donme: V(dz * 5 * guc, 0, -dx * 5 * guc), sekme: 0.15, surtunme: 0.45, ses: 'mum' });
    animasyon(0.5, t => { m.guc = 1 - t; }).then(() => { m.yanik = false; m.grup.getWorldPosition(gp); duman(gp, 5, 0.05, 0x77706a, 0.35); });
    Ses.mumSon(panBul(m.grup.position));
  }

  // Parlak yüzeylerde mahzenin kendisi yansısın diye içeriden küp fotoğraf çekilir
  function ortamKur(rt) { const p = new T.PMREMGenerator(ren), e = sahne.environment; sahne.environment = p.fromCubemap(rt.texture).texture; p.dispose(); e?.dispose(); ren.setRenderTarget(null); }
  const kupYap = () => new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType });
  function ortamYansimasi() {
    const rt = kupYap();
    if (Gorsel.A.post) { const k = new T.CubeCamera(0.1, 30, rt); k.position.set(0, 1.5, 0.4); sahne.add(k); dinamik.visible = false; isikGuncelle(0); k.update(ren, sahne); dinamik.visible = true; sahne.remove(k); }
    else {                                                                 // zayıf cihaz: gerçek mahzen yerine birkaç ışık lekesi
      const s = new T.Scene(), k = new T.CubeCamera(0.1, 30, rt); s.background = new T.Color(0x0c0a0a); const at = (x, y, z, r, c, g) => { const m = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(g), side: T.DoubleSide })); m.position.set(x, y, z); s.add(m); };
      at(0.15, 2.6, -2, 0.35, 0xffb070, 14); at(0, -2.6, 0, 1.9, 0x5a3018, 0.6); at(-7, 3, -1, 0.9, 0x8fa8ff, 0.8); for (let i = 0; i < 6; i++) at(Math.sin(i * 1.05) * 3.3, -1, Math.cos(i * 1.05) * 3.3, 0.10, 0xff9040, 18); s.add(k); k.update(ren, s);
    }
    ortamKur(rt); rt.dispose();
  }

  // ---------- Havada süzülen toz ----------
  let havaTozu;
  function tozKur() {
    const N = Math.round(420 * Gorsel.A.parcacik), p = new Float32Array(N * 3); for (let k = 0; k < N; k++) p.set([(rnd() - 0.5) * 8, rnd() * 3.4, (rnd() - 0.5) * 8], k * 3);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
    havaTozu = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { zZ: { value: 0 }, zO: { value: 1 }, tL: { value: Model.HALE } },
      vertexShader: 'uniform float zZ, zO; varying float vA; void main() { vec3 p = position; float f = p.x * 7.0 + p.z * 13.0; p.x += sin( zZ * 0.11 + f ) * 0.35; p.y = mod( p.y + zZ * 0.018 * ( 0.5 + fract( f ) ) + sin( zZ * 0.23 + f * 2.0 ) * 0.10, 3.4 ); p.z += cos( zZ * 0.13 + f ) * 0.3; vec4 m = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * m; gl_PointSize = zO * ( 3.0 + 5.0 * fract( f * 1.7 ) ) / max( 0.4, -m.z ); vA = ( 0.35 + 0.65 * pow( 0.5 + 0.5 * sin( zZ * 0.9 + f * 5.0 ), 2.0 ) ) * smoothstep( 4.2, 1.2, length( p.xz ) ); }',
      fragmentShader: 'uniform sampler2D tL; varying float vA; void main() { gl_FragColor = vec4( vec3( 1.0, 0.72, 0.42 ) * 0.42 * vA * texture2D( tL, gl_PointCoord ).a, 1.0 ); }' })); havaTozu.frustumCulled = false; sahne.add(havaTozu);
  }

  // ---------- Duman, toz bulutu, seramik tozu ----------
  const PN = 520, par = { p: null, i: 0 };
  function parcacikKur() {
    const g = new T.BufferGeometry(), a = (ad, n) => { const x = new T.BufferAttribute(new Float32Array(PN * n), n); x.setUsage(T.DynamicDrawUsage); g.setAttribute(ad, x); return x.array; };
    par.poz = a('position', 3); par.renk = a('renk', 3); par.ek = a('ek', 2); par.v = new Float32Array(PN * 3); par.d = new Float32Array(PN * 6);   // d: yaş, ömür, boy0, boy1, alfa, ağırlık
    par.p = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { zO: { value: 1 }, zI: { value: 1 }, tL: { value: Model.HALE } },
      vertexShader: 'attribute vec3 renk; attribute vec2 ek; uniform float zO; varying vec4 vR; void main() { vec4 m = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * m; gl_PointSize = ek.x * zO / max( 0.1, -m.z ); vR = vec4( renk, ek.y * smoothstep( 0.05, 0.5, -m.z ) ); }',
      fragmentShader: `uniform sampler2D tL; uniform float zI; varying vec4 vR; void main() { float a = texture2D( tL, gl_PointCoord ).a * vR.a; if ( a < 0.004 ) discard; gl_FragColor = vec4( vR.rgb * zI, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); par.p.frustumCulled = false; par.p.renderOrder = 8; sahne.add(par.p);
  }
  const _r = new T.Color();
  function parcacik(x, y, z, vx, vy, vz, omur, b0, b1, alfa, renk, agir) { const i = par.i = (par.i + 1) % PN; par.poz.set([x, y, z], i * 3); par.v.set([vx, vy, vz], i * 3); par.d.set([0, omur, b0, b1, alfa, agir], i * 6); _r.set(renk); par.renk.set([_r.r, _r.g, _r.b], i * 3); }
  function duman(p, adet, yay = 0.15, renk = 0x8a7a66, alfa = 0.3, boy = 0.35, hiz = 0.35) { adet = Math.ceil(adet * Gorsel.A.parcacik); for (let k = 0; k < adet; k++) parcacik(p.x + (rnd() - 0.5) * yay * 2, p.y + (rnd() - 0.3) * yay, p.z + (rnd() - 0.5) * yay * 2, (rnd() - 0.5) * hiz, 0.05 + rnd() * hiz * 0.7, (rnd() - 0.5) * hiz, 1.6 + rnd() * 1.8, boy * 0.35, boy * (1 + rnd()), alfa, renk, -0.02); }
  function kum(p, adet, hiz, renk) { adet = Math.ceil(adet * Gorsel.A.parcacik); for (let k = 0; k < adet; k++) { const a = rnd() * 6.283, h = hiz * (0.2 + rnd()); parcacik(p.x, p.y, p.z, Math.cos(a) * h, rnd() * hiz * 1.1, Math.sin(a) * h, 0.5 + rnd() * 0.7, 0.006 + rnd() * 0.012, 0.004, 0.95, renk, 1); } }
  function parcacikGuncelle(dt) {
    const { poz, v, d, ek } = par; let var_ = false;
    for (let i = 0; i < PN; i++) { const q = i * 6, w = i * 3; if (d[q + 1] <= 0) continue; var_ = true; d[q] += dt; const t = d[q] / d[q + 1]; if (t >= 1) { d[q + 1] = 0; ek[i * 2 + 1] = 0; continue; }
      const ag = d[q + 5]; if (ag > 0) v[w + 1] -= 9.8 * dt; else { const s = 1 - 1.7 * dt; v[w] *= s; v[w + 1] = v[w + 1] * s - ag * dt; v[w + 2] *= s; }
      poz[w] += v[w] * dt; poz[w + 1] += v[w + 1] * dt; poz[w + 2] += v[w + 2] * dt; if (ag > 0 && poz[w + 1] < Fizik.zemin(poz[w], poz[w + 2]) + 0.004) { poz[w + 1] = Fizik.zemin(poz[w], poz[w + 2]) + 0.004; v[w + 1] *= -0.25; v[w] *= 0.4; v[w + 2] *= 0.4; }
      ek[i * 2] = lerp(d[q + 2], d[q + 3], ag > 0 ? t : Math.sqrt(t)); ek[i * 2 + 1] = d[q + 4] * (ag > 0 ? 1 - t * t : Math.min(1, t * 9) * (1 - t) * (1 - t)); }
    par.p.visible = var_; if (var_) ['position', 'renk', 'ek'].forEach(a => { par.p.geometry.attributes[a].needsUpdate = true; });
  }

  // ================= Yeni oyun: 30 yeni vazo =================
  function sifirla(yeniTohum) {
    if (yeniTohum !== undefined) tohum = yeniTohum | 0;
    if (dinamik) { sahne.remove(dinamik); dinamik.traverse(o => { if (o.userData.sil) { o.geometry.dispose(); } }); vazolar.forEach(v => { v.malzeme.dispose(); if (v.catlak) v.catlak.dispose(); }); }
    dinamik = new T.Group(); sahne.add(dinamik);
    if (yilan) Yilan.gizle(yilan);
    animasyonlar.splice(0, animasyonlar.length, ...animasyonlar.filter(f => f.kalici));
    Fizik.temizle(); kumeler.length = 0; engelListe = null; mumlariDik(); tabla.rotation.y = 0; karart(0); KAM.bakHedef = 0; yuzIsik.intensity = 0; yuzIsik.userData.hedef = 0;
    cekic.visible = false; odakIsigi.intensity = 0; vazolar = [];
    for (let s = 0; s < SATIR; s++) for (let c = 0; c < SUTUN; c++) vazolar.push(vazoYap(vazolar.length, V((c - (SUTUN - 1) / 2) * ARALIK + (rnd() - 0.5) * 0.08, 0, (s - (SATIR - 1) / 2) * ARALIK * 0.95 + (rnd() - 0.5) * 0.08)));
    genelBakista = true; bakis.konum.copy(genelKonum()); bakis.hedef.set(0, 0, 0.15); ay.shadow.needsUpdate = true;
  }

  const RENK = [[0xffffff, 0xf2dcc8, 0xe6e0d8], [0xffffff, 0xf0e6da], [0xffffff, 0xd8f0ea, 0xe8ffe8], [0xffffff, 0xf0f4ff], [0xffffff, 0xe0d2c0], [0xffffff, 0xf4e0c6], [0xffffff, 0xe8dcb8], [0xffffff, 0xe8c8b0, 0xd2c8be]];
  function vazoYap(i, konum) {
    const no = Math.floor(rnd() * Model.PROFIL.length), profil = Model.PROFIL[no], desen = Math.floor(rnd() * Doku.VAZO_DESEN), olcek = 0.92 + rnd() * 0.13;
    const malzeme = Model.vazoMalzeme(desen, RENK[desen][Math.floor(rnd() * RENK[desen].length)]), geo = Model.vazoGeometri(no);
    const govde = new T.Mesh(geo.govde, malzeme); govde.castShadow = govde.receiveShadow = true; govde.userData.vazo = i;
    const grup = new T.Group(), donY = rnd() * Math.PI * 2; grup.position.copy(konum); grup.scale.setScalar(olcek); grup.rotation.y = donY; grup.add(govde); dinamik.add(grup);
    const leke = Model.lekeYap(profil.rEn * olcek * 3.1, 0.72); leke.position.x = konum.x; leke.position.z = konum.z; dinamik.add(leke);
    const isaret = new T.Mesh(halkaGeo, new T.MeshBasicMaterial({ map: halkaDoku(), color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); isaret.position.set(konum.x, 0.012, konum.z); isaret.visible = false; isaret.renderOrder = 4; dinamik.add(isaret);
    return { i, no, grup, govde, malzeme, profil, olcek, konum, donY, leke, isaret, yukseklik: profil.h * olcek, enGenis: profil.rEn * olcek, kirik: false, vurus: 0, sal: Fizik.sallantiYap(0.125 * olcek, profil.h * olcek) };
  }
  const halkaGeo = new T.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI / 2); let hDoku = null;
  function halkaDoku() { if (hDoku) return hDoku; const n = 128, v = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1), a = Math.exp(-(((r - 0.68) / 0.055) ** 2)) + 0.42 * Math.exp(-(((r - 0.68) / 0.17) ** 2)) * (r < 0.99 ? 1 : 0), k = (y * n + x) * 4; v[k] = v[k + 1] = v[k + 2] = 255; v[k + 3] = Math.min(255, a * 220); } hDoku = new T.DataTexture(v, n, n); hDoku.magFilter = hDoku.minFilter = T.LinearFilter; hDoku.needsUpdate = true; return hDoku; }

  // Ayakta duran her şey: parçalar ve yılan bunlara çarpar
  function engeller() {
    if (engelListe) return engelListe;
    engelListe = vazolar.filter(v => !v.kirik).map(v => ({ v, x: v.konum.x, z: v.konum.z, r: v.enGenis, h: v.yukseklik, yaricap: y => v.profil.yaricap(y / v.olcek) * v.olcek, dokun: (dx, dz, g) => vazoIt(v, dx, dz, Math.min(0.6, g * 0.6)) }));
    mumlar.forEach(m => { if (m.cisim) return; m.grup.getWorldPosition(gp); engelListe.push({ x: gp.x, z: gp.z, r: m.r, h: m.h, yaricap: () => m.r, dokun: (dx, dz, g) => { if (g > 0.05) mumDevir(m, dx, dz, 0.7); } }); });
    return engelListe;
  }
  function vazoIt(v, dx, dz, guc) { if (!v.kirik && !hizliMod) Fizik.sallaVur(v.sal, dx, dz, guc); }
  const panBul = p => { gp.copy(p).applyMatrix4(kamera.matrixWorldInverse); return sik(gp.x / Math.max(0.6, -gp.z) * 0.9, -0.9, 0.9); };

  // ================= Çekiç =================
  const VUR_YON = V(1, 0, 1.1).normalize();
  // Darbe noktası: vazonun omzu, sağ önde. Kırılma planı buna göre kurulur.
  function vurusNoktasi(v) {
    if (v.vn) return v.vn; const p = v.profil; let k = 0; for (let i = 0; i < p.r.length; i++) if (p.r[i] >= p.rEn - 1e-6) k = i; let j = k; while (j < p.r.length - 1 && p.r[j] > p.rEn * 0.80) j++;
    return (v.vn = { y: p.y[j] * v.olcek, r: p.r[j] * v.olcek, s: p.s[j], th: Math.atan2(VUR_YON.x, VUR_YON.z) });
  }
  function kirikHazirla(v) {
    if (v.plan || hizliMod) return;
    const n = vurusNoktasi(v); v.plan = Model.kirikPlani(v.profil, n.th - v.donY, n.s, Gorsel.A.kirik);
    v.catlak = Model.catlakDokusu(v.profil, v.plan); v.malzeme.userData.u.tCatlak.value = v.catlak;
    v.parcaGeo = Model.parcala(v.profil, v.plan.tohum, v.plan.W, v.plan.grup);
  }
  function cekiciHazirla(v) {
    const n = vurusNoktasi(v); cekic.position.copy(v.konum).addScaledVector(VUR_YON, n.r + 0.495); cekic.position.y = n.y + 0.094; cekic.userData.yer = cekic.position.clone();
    cekic.rotation.set(0, Math.atan2(-VUR_YON.z, VUR_YON.x), 0); cekicKonum(-0.42, 0.04); cekic.visible = true;
  }
  // a: çekicin açısı (0 = darbe anı, eksi = havada), k: kolun geri çekilmesi
  function cekicKonum(a, k) { const y = cekic.userData.yer; cekic.rotation.z = a; cekic.position.copy(y).addScaledVector(VUR_YON, k); cekic.position.y = y.y + k * 0.9; }

  // hizli: Lanetli Sıra kartında vazolar kendiliğinden, seri vurulur
  async function vur(i, kirilsin, hizli = false) {
    const v = vazolar[i]; v.vurus++;
    if (hizliMod) { if (kirilsin) kir(v); return; }
    const yeni = !cekic.visible || !cekic.userData.yer || cekic.userData.vazo !== i; cekic.userData.vazo = i;
    kirikHazirla(v); cekiciHazirla(v);
    if (yeni) await animasyon(hizli ? 0.12 : 0.28, t => { cekicKonum(-0.42 - 0.2 * (1 - t), 0.04 + 0.75 * (1 - t)); }, yavaslayan);
    const kal = 1.25 + rnd() * 0.25;
    await animasyon(hizli ? 0.16 : 0.34, t => cekicKonum(lerp(-0.42, -kal, t), 0.04 + 0.13 * t));                      // kaldır: ağır, geriye doğru
    await animasyon(hizli ? 0.085 : 0.105, t => cekicKonum(lerp(-kal, 0, t), 0.17 * (1 - t)), t => Math.pow(t, 1.9));  // indir: hızlanarak
    const n = vurusNoktasi(v), p = V(v.konum.x + VUR_YON.x * n.r, n.y, v.konum.z + VUR_YON.z * n.r);
    Ses.vurus(Math.min(1, v.vurus * 0.2 + 0.4));
    KAM.itmeHiz.add(V(0, -0.22, 0)); FX.sars = Math.max(FX.sars, 0.10); fenerIt(0.05); Fizik.durt(p.x, 0, p.z, 0.9, 0.12);
    if (kirilsin) {
      KAM.sars = 0.05; Ses.kirilma(); kir(v, p);                                                                       // bekleme yok: yılan hemen arkasından çıkabilir
      animasyon(0.13, t => cekicKonum(0.45 * t, 0), yavaslayan).then(() => animasyon(0.45, t => cekicKonum(0.45 - 0.9 * t, 1.1 * t))).then(() => { if (cekic.userData.vazo === i) cekic.visible = false; });
    } else {
      KAM.sars = 0.022; const u = v.malzeme.userData.u; const c0 = u.zCatlak.value, c1 = 1.12 * (1 - Math.exp(-0.42 * v.vurus)); animasyon(0.16, t => { u.zCatlak.value = lerp(c0, c1, t); }, yavaslayan);
      vazoIt(v, -VUR_YON.x, -VUR_YON.z, 0.75); kum(p, 26, 1.3, 0xb08058); duman(p, 3, 0.04, 0xa08468, 0.22, 0.16, 0.25); kiymik(v, p, 3 + Math.floor(rnd() * 3));
      await animasyon(hizli ? 0.13 : 0.26, t => cekicKonum(-0.42 * t - 0.16 * Math.sin(t * Math.PI), 0.04 * t), yavaslayan);   // çekiç seker
    }
  }

  // Küçük kopan kıymıklar
  const kiymikGeo = [0, 1, 2].map(() => { const g = new T.TetrahedronGeometry(0.014, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.4, p.getY(i) * 0.45, p.getZ(i)); g.computeVertexNormals(); return g; });
  const kiymikMalz = new T.MeshStandardMaterial({ color: 0x9c5f3c, roughness: 0.95 });
  function kiymik(v, p, adet) { for (let k = 0; k < adet; k++) { const m = new T.Mesh(kiymikGeo[k % 3], kiymikMalz), b = 0.6 + rnd() * 1.1; m.scale.setScalar(b); m.position.copy(p); m.castShadow = true; dinamik.add(m); const q = m.geometry.attributes.position, n = [0, 1, 2, 5].map(i => V(q.getX(i), q.getY(i), q.getZ(i)).multiplyScalar(b)); Fizik.ekle(m, n, { kutle: 0.004, hiz: V(VUR_YON.x * (0.4 + rnd()) + (rnd() - 0.5) * 1.4, 0.5 + rnd() * 1.4, VUR_YON.z * (0.4 + rnd()) + (rnd() - 0.5) * 1.4), donme: V(rnd() * 30, rnd() * 30, rnd() * 30), sekme: 0.4 }); } }

  // ================= Kırılma =================
  function kir(v, p) {
    if (v.kirik) return;
    v.kirik = true; engelListe = null; v.isaret.visible = false; v.sal.aktif = false; ay.shadow.needsUpdate = true;
    if (!v.parcaGeo) { const h = hizliMod; hizliMod = false; kirikHazirla(v); hizliMod = h; }
    const u = v.malzeme.userData.u; u.zCatlak.value = 0; u.zKirik.value = 1; v.grup.updateMatrixWorld(); v.grup.visible = false; v.leke.scale.multiplyScalar(1.15);
    v.malzeme.emissive.setHex(0);
    const hacim = 2.6, liste = [], g0 = v.parcaGeo[0], q = v.grup.quaternion;
    if (g0) { g0.scale(v.olcek, v.olcek, v.olcek); const m = new T.Mesh(g0, v.malzeme); m.userData.sil = true; m.position.copy(v.konum); m.quaternion.setFromAxisAngle(V(0, 1, 0), v.donY); m.castShadow = m.receiveShadow = true; dinamik.add(m); v.dip = m; }
    const ekle = (geo, kulp) => {
      if (!geo) return; geo.scale(v.olcek, v.olcek, v.olcek); const { merkez, noktalar } = Model.cisimYap(geo); const m = new T.Mesh(geo, v.malzeme); m.userData.sil = true; m.castShadow = m.receiveShadow = true;
      m.position.copy(merkez).applyQuaternion(q).add(v.grup.position); m.quaternion.copy(q); dinamik.add(m);
      if (hizliMod || !p) { const a = rnd() * 6.283, r = 0.15 + rnd() * 0.3; m.position.set(v.konum.x + Math.cos(a) * r, 0.014, v.konum.z + Math.sin(a) * r); m.quaternion.setFromUnitVectors(merkez.clone().setY(0).normalize(), V(0, -1, 0)); liste.push({ mesh: m }); return; }
      const d = m.position.clone().sub(p), l = d.length(), dis = V(m.position.x - v.konum.x, 0, m.position.z - v.konum.z).normalize(), it = Math.exp(-l / 0.16) * 2.6;
      const hiz = V(-VUR_YON.x, -0.45, -VUR_YON.z).multiplyScalar(it * (0.6 + rnd() * 0.6)).addScaledVector(dis, 0.35 + rnd() * 0.85).add(V((rnd() - 0.5) * 0.3, rnd() * 0.55, (rnd() - 0.5) * 0.3));
      let yar = 0; noktalar.forEach(x => { yar = Math.max(yar, x.length()); }); const kutle = kulp ? 0.16 : Math.max(0.01, yar * yar * 0.017 * 2.0 * 1900 * 0.9 / hacim);
      liste.push(Fizik.ekle(m, noktalar, { kutle, hiz, donme: V((rnd() - 0.5) * 9, (rnd() - 0.5) * 7, (rnd() - 0.5) * 9), sekme: 0.16 + rnd() * 0.12, surtunme: 0.62 }));
    };
    v.parcaGeo.slice(1).forEach(g => ekle(g)); Model.vazoGeometri(v.no).kulplar.forEach(k => ekle(k.clone(), true)); v.parcaGeo = null;
    kumeler.push({ v, liste, yas: hizliMod ? 99 : 0 });
    if (p && !hizliMod) { const o = V(v.konum.x, v.yukseklik * 0.45, v.konum.z); duman(o, 20, 0.16, 0x9a846a, 0.34, 0.55, 0.75); duman(V(o.x, 0.06, o.z), 12, 0.2, 0x8a7862, 0.30, 0.7, 1.1); kum(p, 60, 1.9, 0xa8744e); kum(o, 40, 1.4, 0x7a5a42); FX.sars = 0.22; fenerIt(0.16); engeller().forEach(e => { if (e.v && Math.hypot(e.x - v.konum.x, e.z - v.konum.z) < 1.2) vazoIt(e.v, e.x - v.konum.x, e.z - v.konum.z, 0.14); }); }
  }
  // Parçalar durunca tek nesnede birleşir (30 vazo kırılsa da oyun yavaşlamaz)
  function kumeGuncelle(dt) {
    for (let k = kumeler.length - 1; k >= 0; k--) { const c = kumeler[k]; c.yas += dt; if (c.yas < 5 || (c.yas < 12 && c.liste.some(x => x.v && !x.uyku))) continue; kumeler.splice(k, 1);
      const m = new T.Mesh(Model.birlestir(c.liste.map(x => { x.mesh.updateMatrix(); return [x.mesh.geometry, x.mesh.matrix]; }), ['ic']), c.v.malzeme); m.castShadow = m.receiveShadow = true; m.userData.sil = true; dinamik.add(m); c.liste.forEach(x => { if (x.v) Fizik.sil(x); dinamik.remove(x.mesh); x.mesh.geometry.dispose(); }); }
  }

  // Gizli yılan özelliği (şu an kapalı): kırıklar önce kıpırdar
  async function parcaKaldir(i) { const v = vazolar[i]; Ses.hisirti(1.2); for (let k = 0; k < 5; k++) { Fizik.durt(v.konum.x, 0, v.konum.z, 0.35, 0.4 + k * 0.15); await bekle(0.22); } }

  // ================= YILAN SAHNELERİ =================
  // Her vazonun yılanı "tohum"dan türeyen kendi senaryosunu oynar: online'da herkes aynı sahneyi görür.
  function senaryoZari(i) { let t = (Math.imul(tohum ^ 0x51ed270b, 2654435761) + i * 7919) | 0; return () => { t = (t + 0x6d2b79f5) | 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  const kamYon = () => V().subVectors(bakis.hedef, bakis.konum).normalize();
  const izleKamera = (p, g) => { KAM.bak.copy(p); KAM.bakHedef = g; };

  // Kameraya dönük dikil
  const yuzDon = y => { y.F.set(KAM.son.x - y.B.x, 0, KAM.son.z - y.B.z).normalize(); };
  async function dikil(y, h, sure, egri = yumusak) { yuzDon(y); const h0 = y.dik.h; await animasyon(sure, (t, ham) => { y.dik.h = lerp(h0, h, t); y.dik.yan = Math.sin(ham * 5) * 0.05 * (1 - ham); }, egri); }

  // Saldırı: geri kasılır, ağzını açar, atılır, yüzümüze yapışır, ısırır
  async function saldir(y, olaylar, { kasil = 0.26, sure = 0.14, tutus = 0.62 } = {}) {
    y.bak = KAM.son; y.hizliBak = 30; y.ofke = 1; y.titre = 1; yuzIsik.userData.hedef = 1.5; Ses.tiss(0.55, 0.35 + kasil);
    const h0 = y.dik.h; await animasyon(kasil, t => { y.dik.cek = t; y.agiz = 0.35 + t * 0.45; y.dik.h = h0 * (1 - 0.10 * t); });
    Yilan.serbestBasla(y);
    const bas = y.bas.clone(), yon = V(); await animasyon(sure, (t, ham) => { yon.subVectors(KAM.bakGuc > 0.02 ? KAM.bakNok : bakis.hedef, KAM.son).normalize(); const h = KAM.son.clone().addScaledVector(yon, 0.31); h.y -= 0.01; y.bas.lerpVectors(bas, h, t); y.bas.y += Math.sin(ham * Math.PI) * 0.07; y.buyuk = 1 + 0.55 * t; y.agiz = 0.8 + 0.25 * t; }, t => Math.pow(t, 1.6));
    Ses.atlama(); Ses.ciglik(); FX.sars = 1.3; FX.kirmizi = 0.45; KAM.sars = 0.11; KAM.itmeHiz.add(V((rnd() - 0.5) * 0.6, 0.5, 1.5)); KAM.donHiz += (rnd() < 0.5 ? -1 : 1) * 1.7; Gorsel.damlaSicrat(); fenerIt(0.5);
    if (navigator.vibrate) navigator.vibrate([260, 40, 180, 40, 420]);
    if (olaylar.atladi) olaylar.atladi();
    let son = -1; await animasyon(tutus, (t, ham) => { const is = Math.abs(Math.sin(ham * Math.PI * 2)), kac = Math.floor(ham * 2); y.agiz = 1.05 - is * 0.62; if (is > 0.93 && kac !== son) { son = kac; Ses.isirma(); KAM.itmeHiz.add(V((rnd() - 0.5) * 0.5, -0.3, 0.7)); KAM.sars = 0.07; FX.sars = Math.max(FX.sars, 0.7); } yon.subVectors(bakis.hedef, KAM.son).normalize(); y.bas.copy(KAM.son).addScaledVector(yon, 0.31 + is * 0.06); y.bas.x += Math.sin(ham * 46) * 0.022; y.bas.y += Math.sin(ham * 37) * 0.012 - 0.01; }, dogrusal);
    y.titre = 0;
  }
  // Isırdıktan sonra: gövde ağırlığıyla masaya düşer, hızla karanlığa kaçar
  async function dusVeKac(y) {
    gozKirp(0.14); yuzIsik.userData.hedef = 0; y.bak = null; y.hizliBak = 7; const b = y.bas.clone(), hx = sik(b.x + (rnd() - 0.5) * 0.4, -2.6, 2.6), r0 = Math.hypot(b.x, b.z), hz = r0 > 3.2 ? b.z - 0.8 : b.z - 0.45; let yy = b.y, hiz = 0.4;
    await animasyon(0.62, (t, ham, dt) => { hiz -= 9.8 * dt; yy = Math.max(Fizik.zemin(hx, hz) + 0.05, yy + hiz * dt); y.bas.set(lerp(b.x, hx, ham), yy, lerp(b.z, hz, ham)); y.buyuk = 1.55 - 0.55 * t; y.agiz = 0.9 * (1 - t); }, dogrusal);
    Ses.govdeDus(panBul(y.bas)); KAM.sars = Math.max(KAM.sars, 0.02); y.buyuk = 1; y.agiz = 0; y.ofke = 0; Yilan.izeDon(y); await surun(y, cikis(y, null, 'yakin'), 2.3);
  }

  // Masanın kenarında bir çıkış noktası
  function cikis(y, r, tur) {
    const a = tur === 'on' ? 0.25 : tur === 'sag' ? 1.45 : tur === 'sol' ? -1.45 : tur === 'yakin' ? (y.B.x < 0 ? -1.75 : 1.75) : Math.PI + (r ? (r() - 0.5) * 0.9 : 0);
    return V(Math.sin(a) * 4.25, 0, Math.cos(a) * 4.25);
  }
  // Vazoların arasından sürünerek git. kes: yolun ne kadarında dursun
  async function surun(y, hedef, hiz = 1.05, kes = 1, takip = 0.42) {
    const h0 = y.dik.h, B0 = y.B.clone(), yol = Yilan.yolBul(B0.x, B0.z, hedef.x, hedef.z, engeller().filter(e => e.v).map(e => ({ x: e.x, z: e.z, r: e.yaricap(0.05) + 0.02 }))), L = yol.boy * kes, sure = L / hiz + 0.35, p = V(), faz = rnd() * 6; let onceki = 0, dal = 0;
    const kisa = y.dik.yan; Ses.surun(0.6);
    await animasyon(sure, (t, ham, dt) => {
      const g = ham * sure, s = Math.min(L, hiz * Math.max(0, g - 0.35 + 0.35 * Math.exp(-g / 0.35))) * (1 + 0.0 * dal), in_ = Math.min(1, g / 0.45); yol.al(s, p, 0.055, faz);
      const zem = Fizik.zemin(p.x, p.z), hd = zem < -0.5 ? Math.max(zem, y.B.y - 3.2 * dt) : 0.05; y.B.set(p.x, zem < -0.5 ? hd : lerp(B0.y, hd, in_), p.z);
      y.dik.h = lerp(h0, 0.045, yumusak(in_)); y.dik.yan = kisa * (1 - in_); y.dik.cek *= 1 - in_; y.F.set(p.x - B0.x, 0, p.z - B0.z); if (y.F.lengthSq() < 1e-4) y.F.set(0, 0, -1); y.F.normalize();
      if (s - onceki > 0.05) { onceki = s; Fizik.durt(p.x, 0.02, p.z, 0.12, 0.45); for (const e of engeller()) if (e.v && Math.hypot(e.x - p.x, e.z - p.z) < e.r + 0.05 && rnd() < 0.18) vazoIt(e.v, e.x - p.x, e.z - p.z, 0.10); }
      if (takip) izleKamera(y.bas, takip); Ses.surun(0.55 * hiz, panBul(y.bas));
    }, dogrusal);
    Ses.surun(0);
  }

  // ---- Çıkış oyunları (şaşırtmaca) ----
  async function cikisYavas(y, r) {                                   // dumanın içinden ağır ağır yükselir, etrafı koklar, sonra bize döner
    y.dilZ = 1; Ses.cingirak(0.9, 0.5); y.F.set(0.3 - r() * 0.6, 0, 1).normalize(); y.bak = y.bas.clone().add(V(r() < 0.5 ? -2 : 2, 0.4, 0.6)); y.hizliBak = 4;
    await animasyon(0.95, (t, ham) => { y.dik.h = 0.50 * t; y.dik.yan = Math.sin(ham * 4.2) * 0.10; izleKamera(y.bas, 0.30); }); await bekle(0.30); y.bak = KAM.son; y.hizliBak = 5; await bekle(0.45);
  }
  async function cikisFirla(y) { y.bak = KAM.son; y.hizliBak = 40; y.agiz = 0.75; y.ofke = 0.6; Ses.tiss(0.6, 0.7); Ses.vurguSes(0.7); KAM.itmeHiz.add(V(0, 0.15, 0.8)); KAM.sars = 0.03; izleKamera(V(y.B.x, 0.5, y.B.z), 0.30); await dikil(y, 0.62, 0.15, yavaslayan); y.titre = 0.6; Ses.cingirak(0.7); await bekle(0.5); y.agiz = 0.15; y.titre = 0; }
  async function cikisSahte(y, i, r) {                                // ses yan vazodan gelir gibi olur; yılan bambaşka anda fırlar
    y.dik.h = 0; const v = vazolar[i], yan = engeller().filter(e => e.v && Math.hypot(e.x - v.konum.x, e.z - v.konum.z) < 1.35).sort((a, b) => a.v.i - b.v.i), e = yan[Math.floor(r() * yan.length)];
    Ses.sessizlik(1.2); await bekle(0.35); if (e) { izleKamera(V(e.x, 0.4, e.z), 0.5); vazoIt(e.v, r() - 0.5, r() - 0.5, 0.7); Ses.hisirti(0.5, panBul(V(e.x, 0.3, e.z))); await bekle(0.65); } await cikisFirla(y);
  }
  async function cikisSinsi(y, i, r) {                                // alçaktan süzülüp komşu vazonun arkasına dolanır, oradan bakar
    const v = vazolar[i], yan = engeller().filter(e => e.v && Math.abs(e.x - v.konum.x) > 0.5 && Math.abs(e.x - v.konum.x) < 1.3 && Math.abs(e.z - v.konum.z) < 0.5).sort((a, b) => a.v.i - b.v.i), e = yan[Math.floor(r() * yan.length)]; if (!e) return cikisYavas(y, r);
    Ses.cingirak(0.35, 0.3); const s = Math.sign(e.x - v.konum.x); await animasyon(0.35, t => { y.dik.h = 0.16 * t; }); await surun(y, V(e.x - s * 0.05, 0, e.z - e.r - 0.22), 1.35, 1, 0.28); await bekle(0.25); y.bak = KAM.son; y.hizliBak = 9; Ses.vurguSes(0.45); await dikil(y, e.h + 0.17, 0.55); y.dik.yan = 0; izleKamera(y.bas, 0.45); await bekle(0.75);
  }
  async function tislama(y) { y.bak = KAM.son; y.agiz = 0.8; y.ofke = 0.8; y.titre = 1; Ses.tiss(0.5, 1.0); Ses.cingirak(1.0); await animasyon(0.95, (t, ham) => { y.dik.yan = Math.sin(ham * 9) * 0.05; y.dik.cek = Math.sin(ham * Math.PI) * 0.5; }); y.agiz = 0.1; y.titre = 0; y.ofke = 0.2; }
  // Atılır gibi yapar, burnumuzun dibinde durur, geri çekilir
  async function sahteAtilis(y) {
    y.bak = KAM.son; y.hizliBak = 25; y.ofke = 1; Ses.tiss(0.6, 0.4); await animasyon(0.2, t => { y.dik.cek = t; y.agiz = 0.6 * t; }); const h0 = y.dik.h, f = Math.min(1.0, Math.hypot(KAM.son.x - y.B.x, KAM.son.z - y.B.z) * 0.5), B0 = y.B.clone(); yuzIsik.userData.hedef = 0.7;
    await animasyon(0.11, t => { y.dik.cek = 1 - t; y.dik.h = lerp(h0, h0 + 0.25, t); y.agiz = 0.6 + 0.35 * t; y.B.copy(B0).addScaledVector(y.F, f * t); y.B.y = lerp(B0.y, 0.05, t); }, hizlanan); Ses.isirma(); Ses.vurguSes(1); KAM.itmeHiz.add(V(0, 0.3, 1.9)); KAM.sars = 0.05; FX.sars = 0.5; await bekle(0.1); y.agiz = 0.1;
    await animasyon(0.55, t => { y.dik.h = lerp(h0 + 0.25, h0, t); y.dik.cek = 0.6 * t; }); yuzIsik.userData.hedef = 0; y.ofke = 0.3;
  }

  // ---- Geri dönüşler: "oh be" dedikten sonra ----
  async function donusAlt(y, olaylar) {                                // tam önümüzde, ekranın altından dikilir
    const k = KAM.son, f = kamYon(), d = V(f.x, 0, f.z).normalize(), q = k.clone().addScaledVector(f, 0.62), B = V(q.x, Fizik.zemin(q.x, q.z) + 0.05, q.z).addScaledVector(d, -0.10), n = [B.clone()]; for (let i = 1; i < 60; i++) n.push(B.clone().addScaledVector(d, -i * 0.055).add(V(Math.sin(i * 0.5) * 0.10, 0, 0)));
    Yilan.yoldan(y, n, false); y.F.copy(d).negate(); y.bak = KAM.son; y.hizliBak = 40; yuzIsik.userData.hedef = 1.3; y.agiz = 0.25; Ses.vurguSes(1); Ses.tiss(0.7, 0.8); y.dik.s = 0.6; await animasyon(0.26, t => { y.dik.h = (q.y - B.y) * t; }, yavaslayan); KAM.itmeHiz.add(V(0, 0.2, 1.4)); await bekle(0.28); await saldir(y, olaylar, { kasil: 0.12, sure: 0.09 });
  }
  async function donusUst(y, olaylar) {                                // tavandan, başımızın üstünden sarkar
    const f = kamYon(), q = KAM.son.clone().addScaledVector(f, 0.80), n = []; for (let i = 0; i < 66; i++) n.push(V(q.x + Math.sin(i * 0.17) * 0.05 * Math.min(1, i / 8), KAM.son.y + 0.42 + i * 0.05, q.z)); Yilan.yoldan(y, n); y.bak = V(q.x, -3, q.z + 0.2); y.hizliBak = 5; const y0 = y.B.y;
    fenerIt(0.35); Ses.zincir(); duman(V(q.x, KAM.son.y + 0.3, q.z), 6, 0.1, 0x6a6058, 0.22, 0.25, 0.1); yuzIsik.userData.hedef = 0.9; Ses.nefesKulak(0); y.dilZ = 1.2;
    await animasyon(1.75, (t, ham) => { y.B.set(q.x + Math.sin(ham * 5) * 0.05, lerp(y0, q.y + 0.03, t), q.z + Math.sin(ham * 3) * 0.03); }); await bekle(0.35); y.bak = KAM.son; y.hizliBak = 4.5; const p0 = y.B.clone(), kr = V(-f.x, 0, -f.z).normalize();
    await animasyon(0.85, t => { const a = 2.45 * t; y.B.copy(p0).addScaledVector(kr, 0.085 * (1 - Math.cos(a))); y.B.y = p0.y - 0.085 * Math.sin(a); });   // boynunu J gibi kıvırır, yüzünü bize kaldırır
    await saldir(y, olaylar, { kasil: 0.10, sure: 0.10 });
  }
  async function donusOmuz(y, olaylar, r) {                            // omzumuzun üstünden süzülür, önümüze geçip yüzünü döner
    const s = r() < 0.5 ? -1 : 1, f = kamYon(), sag = V(-f.z, 0, f.x).normalize().multiplyScalar(s), ust = V().crossVectors(sag, f).multiplyScalar(s).normalize(), k = KAM.son.clone(), at = (a, b, c) => k.clone().addScaledVector(sag, a).addScaledVector(f, b).addScaledVector(ust, c);
    const n = []; for (let i = 0; i < 66; i++) n.push(at(0.30 + Math.sin(i * 0.2) * 0.04, -0.25 - i * 0.05, -0.13 - i * 0.012)); Yilan.yoldan(y, n); const e = new T.CatmullRomCurve3([n[0], at(0.27, 0.10, -0.12), at(0.23, 0.36, -0.07), at(0.13, 0.60, -0.02), at(-0.02, 0.74, 0.01)]);
    y.bak = null; y.hizliBak = 10; yuzIsik.userData.hedef = 0.8; Ses.nefesKulak(s * 0.95); y.dilZ = 1.2; Ses.surun(0.25, s * 0.8);
    await animasyon(2.1, t => { e.getPoint(t, y.B); }, dogrusal); Ses.surun(0); y.bak = KAM.son; y.hizliBak = 4.5; Ses.cingirak(0.9, 0.7); await bekle(0.75); await saldir(y, olaylar, { kasil: 0.10, sure: 0.09 });
  }

  // davranis: 'kac' (sürünüp gider), 'atla' (yüze atlar), 'donus' (gider, herkes rahatlar, sonra döner ve atlar)
  async function yilanCikar(i, renkler, davranis, olaylar = {}) {
    if (hizliMod || !yilan) { if (olaylar.cikti) olaylar.cikti(); return; }
    const v = vazolar[i], y = yilan, r = senaryoZari(i); Korku.sus(true);
    Yilan.renkler(y, renkler); Yilan.kangal(y, v.konum.x, v.konum.z); y.bak = null; y.dilZ = 1; yuzDon(y);
    Ses.hisirti(1.0, 0); if (olaylar.cikti) olaylar.cikti();
    const z = r();
    if (davranis === 'atla') {
      if (z < 0.36) { izleKamera(V(y.B.x, 0.45, y.B.z), 0.25); y.bak = KAM.son; y.hizliBak = 40; y.agiz = 0.6; Ses.cingirak(0.3); await dikil(y, 0.42, 0.13, yavaslayan); await saldir(y, olaylar, { kasil: 0.10 }); }   // göz açıp kapayana kadar
      else if (z < 0.62) { await cikisYavas(y, r); Ses.sessizlik(0.8); await bekle(0.55 + r() * 0.5); await saldir(y, olaylar, { kasil: 0.12 }); }                                                                    // bakışır… bakışır…
      else if (z < 0.82) { await cikisSahte(y, i, r); await saldir(y, olaylar, { kasil: 0.16 }); }
      else { await cikisFirla(y); await sahteAtilis(y); await bekle(0.35 + r() * 0.5); await saldir(y, olaylar, { kasil: 0.14 }); }
      await dusVeKac(y);
    } else {
      // Giden yılanla dönecek yılan aynı başlar: hangisinin döneceği anlaşılmaz
      if (z < 0.34) await cikisYavas(y, r); else if (z < 0.58) await cikisFirla(y); else if (z < 0.78) await cikisSahte(y, i, r); else await cikisSinsi(y, i, r);
      const ek = r(); if (ek < 0.24) await sahteAtilis(y); else if (ek < 0.50) await tislama(y);
      y.agiz = 0; y.ofke = 0; y.titre = 0; y.hizliBak = 8; y.bak = null; if (olaylar.gidiyor) olaylar.gidiyor();
      const yon = ['arka', 'arka', 'sag', 'sol', 'on'][Math.floor(r() * 5)], hedef = cikis(y, r, yon), tur = r();
      if (davranis === 'donus' && tur < 0.24) {                        // yarı yolda birden döner
        await surun(y, hedef, 1.05, 0.35 + r() * 0.15); y.bak = KAM.son; y.hizliBak = 26; Ses.sessizlik(0.6); await bekle(0.22); Ses.vurguSes(0.9); await dikil(y, 0.55, 0.13, yavaslayan); await saldir(y, olaylar, { kasil: 0.10, sure: 0.17 }); await dusVeKac(y);
      } else {
        await surun(y, hedef, 1.55); Yilan.gizle(y); KAM.bakHedef = 0;
        if (davranis === 'donus') {
          Ses.sessizlik(2.2); await bekle(0.9 + r() * 0.9); Ses.masaAlti(); fenerIt(0.12); await bekle(0.55 + r() * 0.5);
          if (tur < 0.52) await donusAlt(y, olaylar); else if (tur < 0.78) await donusUst(y, olaylar); else await donusOmuz(y, olaylar, r);
          await gozKirp(0.45); Yilan.gizle(y); yuzIsik.userData.hedef = 0;
        } else if (r() < 0.38) { Ses.sessizlik(1.6); await bekle(0.7); Ses.masaAlti(); fenerIt(0.12); engeller().forEach(e => { if (e.v && rnd() < 0.5) vazoIt(e.v, rnd() - 0.5, rnd() - 0.5, 0.18); }); await bekle(0.7); }   // döndü sandık…
      }
    }
    Yilan.gizle(y); y.buyuk = 1; KAM.bakHedef = 0; yuzIsik.userData.hedef = 0; Ses.surun(0); Korku.sus(false);
  }

  // Boş vazo: çoğu zaman sadece toz… bazen değil
  async function bosCikar(i, sahte) {
    if (hizliMod) return;
    if (sahte) Ses.tiss(0.1, 0.7);                                       // bir şey tısladı mı yoksa rüzgâr mıydı?
    await Korku.bosVazo(vazolar[i], senaryoZari(i + 100));
  }

  // ================= Kamera =================
  function genelKonum() { const k = Math.max(1, 0.98 / kamera.aspect); return V(0, 5.05 * k, 4.65 * k); }     // dik telefonda geri çekil ki 30 vazo sığsın
  function kameraGit(konum, hedef, sure = 1.1) { const k0 = bakis.konum.clone(), h0 = bakis.hedef.clone(); return animasyon(sure, t => { bakis.konum.lerpVectors(k0, konum, t); bakis.hedef.lerpVectors(h0, hedef, t); }); }
  // Çekiç sağdan iner, biz soldan bakarız: başımızı, öndeki sıranın iki vazosu arasından görecek kadar yana kaydırırız
  function bosAralik(v, u) {
    let en = 0, enU = -9;
    for (let k = 0; k <= 13; k++) {
      const dx = -k * 0.08, c = u / Math.hypot(dx, u); let a = 9;
      vazolar.forEach(o => { if (o === v || o.kirik) return; const x = o.konum.x - v.konum.x, z = o.konum.z - v.konum.z; if (z > 0.2 && z < Math.min(1.25, u)) a = Math.min(a, Math.abs(x - dx * z / u) * c - o.profil.rEn * o.olcek); });
      const p = Math.min(a, 0.15) - k * 0.006; if (p > enU) { enU = p; en = dx; }
    }
    return en;
  }
  function odakla(i, sure = 1.0) {
    const v = vazolar[i]; genelBakista = false; cekic.visible = false; KAM.bakHedef = 0;
    const dik = kamera.aspect < 0.8, uz = dik ? 2.05 : 1.50, dx = bosAralik(v, uz), u = Math.sqrt(Math.max(1, uz * uz - dx * dx * 0.75));
    odakIsigi.position.set(v.konum.x - (dx < -0.2 ? 1.30 : 0.85), 2.6, v.konum.z + (dx < -0.2 ? 0.55 : 1.25)); odakIsigi.target.position.set(v.konum.x, 0.25, v.konum.z); const i0 = odakIsigi.intensity; animasyon(0.8, t => { odakIsigi.intensity = lerp(i0, 17, t); });
    const p = kameraGit(V(v.konum.x + (dx || 0.12), v.yukseklik + (dik ? 1.45 : 1.10), v.konum.z + u), V(v.konum.x, v.yukseklik * (dik ? 0.42 : 0.62), v.konum.z), sure);
    p.then(() => setTimeout(() => { if (!v.kirik) kirikHazirla(v); }, 60));
    return p;
  }
  function genelBakis() { genelBakista = true; cekic.visible = false; KAM.bakHedef = 0; const i0 = odakIsigi.intensity; animasyon(0.8, t => { odakIsigi.intensity = lerp(i0, 0, t); }); return kameraGit(genelKonum(), V(0, 0, 0.15), 1.1); }
  const ku = V(); KAM.bakNok = V();
  function kameraGuncelle(dt) {
    // İtme yayı: darbede kafamız geri savrulur, sonra toparlanır
    const k = KAM; ku.copy(k.itme).multiplyScalar(-85).addScaledVector(k.itmeHiz, -11); k.itmeHiz.addScaledVector(ku, dt); k.itme.addScaledVector(k.itmeHiz, dt); k.itme.clampLength(0, 0.22); k.donHiz += (-k.don * 80 - k.donHiz * 9) * dt; k.don += k.donHiz * dt; k.don = sik(k.don, -0.16, 0.16);
    k.bakGuc += (k.bakHedef - k.bakGuc) * Math.min(1, dt * 5); k.bakNok.lerp(k.bak, Math.min(1, dt * 7)); if (k.bakGuc < 0.01) k.bakNok.copy(bakis.hedef);
    kamera.position.copy(bakis.konum); k.son.copy(bakis.konum); ku.copy(bakis.hedef).lerp(k.bakNok, k.bakGuc);
    k.yak += ((k.bakHedef > 0 && !genelBakista ? 0.30 : 0) - k.yak) * Math.min(1, dt * 1.8); if (k.yak > 0.002) { kamera.position.lerp(k.bakNok, k.yak * Math.min(1, k.bakGuc * 3)); k.son.copy(kamera.position); }   // korkunca başımız öne eğilir
    const n = genelBakista ? 1 : 0.55, z = zaman; kamera.position.x += (Math.sin(z * 0.53) + 0.5 * Math.sin(z * 1.27 + 1)) * 0.012 * n; kamera.position.y += (Math.sin(z * 1.35) * 0.010 + Math.sin(z * 0.41) * 0.008) * n;   // nefes
    kamera.lookAt(ku); kamera.rotateZ(k.don + Math.sin(z * 0.37) * 0.0025);
    kamera.position.addScaledVector(ku.set(1, 0, 0).applyQuaternion(kamera.quaternion), k.itme.x); kamera.position.addScaledVector(ku.set(0, 1, 0).applyQuaternion(kamera.quaternion), k.itme.y); kamera.position.addScaledVector(ku.set(0, 0, 1).applyQuaternion(kamera.quaternion), k.itme.z);
    if (k.sars > 0) { kamera.position.x += (rnd() - 0.5) * k.sars; kamera.position.y += (rnd() - 0.5) * k.sars; kamera.rotateZ((rnd() - 0.5) * k.sars * 0.3); k.sars = Math.max(0, k.sars - dt * (0.05 + k.sars * 3.2)); }
    kamera.updateMatrixWorld();
    const od = k.odak ? k.odak : yilan?.gorunur && k.bakGuc > 0.05 ? kamera.position.distanceTo(yilan.bas) : yilan?.gorunur && yuzIsik.intensity > 0.2 ? kamera.position.distanceTo(yilan.bas) : kamera.position.distanceTo(bakis.hedef); FX.odakUzak += (Math.max(0.3, od) - FX.odakUzak) * Math.min(1, dt * 14); FX.odakGuc += ((genelBakista ? 0.12 : 0.85) - FX.odakGuc) * Math.min(1, dt * 2.5);
  }

  // ================= Döndürme kartı =================
  // Masa ağır bir döner tabla gibi 90 derece döner; üstündeki her şey onunla gelir. yon: 1 = sağa (saat yönü), -1 = sola.
  async function dondur(yon) {
    const aci = -yon * Math.PI / 2, t0 = tabla.rotation.y, eksen = V(0, 1, 0), q = new T.Quaternion(); KAM.sars = 0.03;
    if (!hizliMod) vazolar.forEach(v => vazoIt(v, -v.konum.z * yon, v.konum.x * yon, 0.10 + rnd() * 0.08));
    await animasyon(3.2, (t, ham) => { dinamik.rotation.y = aci * t; tabla.rotation.y = t0 + aci * t; if (!hizliMod && ham < 0.95) KAM.sars = Math.max(KAM.sars, 0.006); });
    dinamik.rotation.y = 0; q.setFromAxisAngle(eksen, aci); dinamik.children.forEach(n => { n.position.applyAxisAngle(eksen, aci); n.quaternion.premultiply(q); });
    vazolar.forEach(v => { v.konum.applyAxisAngle(eksen, aci); v.donY += aci; v.vn = null; const a = v.sal.dx, c = Math.cos(aci), s = Math.sin(aci); v.sal.dx = a * c + v.sal.dz * s; v.sal.dz = -a * s + v.sal.dz * c;
      if (v.plan && !v.kirik && !v.vurus) { v.plan = null; v.parcaGeo = null; } if (!v.kirik) vazoIt(v, v.konum.z * yon, -v.konum.x * yon, 0.20 + rnd() * 0.12); });
    engelListe = null; ay.shadow.needsUpdate = true; if (!hizliMod) { Ses.masaAlti(); KAM.sars = 0.03; fenerIt(0.2); }
  }

  function boyutla() { kamera.aspect = window.innerWidth / window.innerHeight; kamera.updateProjectionMatrix(); Gorsel.boyutla(); const o = window.innerHeight * ren.getPixelRatio() / (2 * Math.tan(kamera.fov * Math.PI / 360)); par.p.material.uniforms.zO.value = o; havaTozu.material.uniforms.zO.value = ren.getPixelRatio(); if (genelBakista) bakis.konum.copy(genelKonum()); }

  // ================= Fare / dokunma =================
  function vazoBul(e) {
    const kutu = ren.domElement.getBoundingClientRect(); fare.set(((e.clientX - kutu.left) / kutu.width) * 2 - 1, -((e.clientY - kutu.top) / kutu.height) * 2 + 1); isin.setFromCamera(fare, kamera);
    // Hızlı seçim: her vazoyu silindir gibi düşün, ışına en önde değeni al
    const o = isin.ray.origin, d = isin.ray.direction; let en = -1, enT = 1e9;
    vazolar.forEach((v, i) => { if (v.kirik) return; for (let k = 0; k < 7; k++) { const y = (k + 0.5) / 7 * v.yukseklik, r = Math.max(0.10, v.profil.yaricap(y / v.olcek) * v.olcek) + 0.02, cx = v.konum.x - o.x, cy = y - o.y, cz = v.konum.z - o.z, t = cx * d.x + cy * d.y + cz * d.z, u2 = cx * cx + cy * cy + cz * cz - t * t; if (u2 < r * r && t - Math.sqrt(r * r - u2) < enT && t > 0) { enT = t - Math.sqrt(r * r - u2); en = i; } } });
    return en;
  }
  function fareDinle(el) {
    let basX = 0, basY = 0;
    el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const i = vazoBul(e), yeni = i >= 0 && secilebilir(i) ? i : -1; if (yeni !== uzerinde) { uzerinde = yeni; uzerineGelince(uzerinde); } el.style.cursor = uzerinde >= 0 ? 'pointer' : 'default'; });
    el.addEventListener('pointerdown', e => { basX = e.clientX; basY = e.clientY; });
    el.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - basX, e.clientY - basY) > 10) return; const i = vazoBul(e); if (i >= 0 && secilebilir(i)) tiklaninca(i, e.pointerType); });
  }

  // ================= Her kare =================
  function fenerIt(g) { fener.vx += (rnd() - 0.5) * 2 * g; fener.vz += (rnd() < 0.5 ? -1 : 1) * g; }
  function isikGuncelle(dt) {
    // Fener: gerçek sarkaç (zincir boyu 2.5 m)
    const f = fener, w = 9.81 / 2.5; f.vx += (-w * Math.sin(f.ax) - f.vx * 0.16) * dt; f.vz += (-w * Math.sin(f.az) - f.vz * 0.16) * dt; f.ax += f.vx * dt; f.az += f.vz * dt; f.vx += Math.sin(zaman * 0.31) * 0.004 * dt * 10; f.aski.rotation.set(f.ax, 0, f.az); f.aski.updateMatrixWorld();
    const z = zaman, tit = (0.90 + 0.06 * Math.sin(z * 11) + 0.05 * Math.sin(z * 27 + 2) + (rnd() - 0.5) * 0.05) * ORTAM.fener; f.y.alev.getWorldPosition(gp); fenerIsik.position.copy(gp); fenerIsik.position.y -= 0.12; fenerDolgu.position.copy(gp);
    ku.set(0, -1, 0.17).applyQuaternion(f.aski.quaternion); fenerIsik.target.position.copy(gp).addScaledVector(ku, 3); fenerIsik.intensity = 150 * tit; fenerDolgu.intensity = 15 * tit; f.y.alev.material.uniforms.zGuc.value = Math.max(0, tit); f.y.hale.material.opacity = 0.30 * tit; f.y.cam.material.emissiveIntensity = 0.5 * tit;
    mumlar.forEach(m => { const t = (0.80 + 0.12 * Math.sin(z * 9 + m.faz) + 0.08 * Math.sin(z * 23 + m.faz * 2) + (rnd() - 0.5) * 0.08) * ORTAM.mum * (m.yanik ? m.guc : 0); m.isikGuc = t; m.alev.visible = m.hale.visible = t > 0.02; m.alev.material.uniforms.zGuc.value = t; m.alev.material.uniforms.zEgim.value = (1 - ORTAM.mum) * 0.9 + Math.sin(z * 2.1 + m.faz) * 0.06; m.hale.material.opacity = 0.30 * t; });
    mumIsiklari.forEach(l => { const m = l.userData.mum; m.alev.getWorldPosition(l.position); l.position.y += 0.05; l.position.x *= 0.985; l.position.z *= 0.985; l.intensity = 2.3 * m.isikGuc; });
    ay.intensity = 1.5 + ORTAM.cakma * 26; gokIsik.intensity = (0.35 + 0.65 * ORTAM.fener) + ORTAM.cakma * 7; yuzIsik.intensity += ((yuzIsik.userData.hedef || 0) - yuzIsik.intensity) * Math.min(1, dt * 14); { const k = yuzIsik.userData.kay; yuzIsik.position.copy(KAM.son); yuzIsik.position.y += k ? k.y : 0.22; yuzIsik.position.x += k ? k.x : -0.2; if (k) yuzIsik.position.z += k.z; } par.p.material.uniforms.zI.value = 0.55 * ORTAM.fener + 0.1 + ORTAM.cakma;
  }
  function kare(dt) {
    zaman += dt; Model.alevZaman.value = zaman; havaTozu.material.uniforms.zZ.value = zaman;
    for (let k = animasyonlar.length - 1; k >= 0; k--) { const f = animasyonlar[k]; if (f && f(dt) === false) { const j = animasyonlar.indexOf(f); if (j >= 0) animasyonlar.splice(j, 1); } }
    Korku.guncelle(dt, zaman); isikGuncelle(dt);
    vazolar.forEach((v, i) => { if (v.kirik) return; const u = i === uzerinde && secilebilir(i); if (u !== !!v.parlak) { v.parlak = u; v.malzeme.emissive.setHex(u ? 0x2a1406 : 0); } if (v.isaret.visible) v.isaret.material.opacity = 0.72 + 0.28 * Math.sin(zaman * 4);
      Fizik.sallaGuncelle(v.sal, dt, v.grup, v.konum.x, v.konum.z, v.donY, h => Ses.tik(h, panBul(v.konum))); });
    Fizik.guncelle(dt); kumeGuncelle(dt); parcacikGuncelle(dt); kameraGuncelle(dt); if (yilan) Yilan.guncelle(yilan, dt);
  }
  function dongu() { const dt = Math.min(saat.getDelta(), 0.05); try { kare(dt); } catch (e) { console.error(e); }   // bir görsel hata oyunu dondurmasın
    Gorsel.ciz(sahne, kamera, dt); }

  // korku.js'in kullandığı iç araçlar
  const ic = () => ({ sahne, kamera, KAM, FX, ORTAM, bakis, mumlar, yuzIsik, animasyon, bekle, surekli, duman, kum, fenerIt, vazoIt, engeller, mumDevir, panBul, gozKirp, karart, kamYon, dogrusal, hizlanan, yavaslayan, yumusak, get dinamik() { return dinamik; }, get vazolar() { return vazolar; }, get hizli() { return hizliMod; }, get genel() { return genelBakista; }, get yilan() { return yilan; }, ayGolge() { ay.shadow.needsUpdate = true; } });

  return {
    SUTUN, baslat, sifirla, odakla, genelBakis, vur, yilanCikar, bosCikar, parcaKaldir, dondur,
    isaretle(i, renk) { const v = vazolar[i]; v.isaret.visible = !!renk; if (renk) v.isaret.material.color.set(renk).multiplyScalar(2.2); },
    isaretleriTemizle() { vazolar.forEach(v => { v.isaret.visible = false; }); },
    hizli(acik) { hizliMod = acik; },
    vazoKonumu(i) { return { x: vazolar[i].grup.position.x, z: vazolar[i].grup.position.z }; },   // dönüşten sonra dizilişi kontrol etmek için
    tiklayinca(fn) { tiklaninca = fn; }, uzerineGelinince(fn) { uzerineGelince = fn; }, secilebilirlik(fn) { secilebilir = fn; },
    get ic() { return ic(); },
  };
})();
