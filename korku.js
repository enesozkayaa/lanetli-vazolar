// =============================================================
// Lanetli Vazolar - KORKULAR
// Zamanı belli olmayan olaylar: şimşekte beliren hortlak, masaya yapışan el, sarkan örümcek,
// sönen fener, devrilen mum, karanlıktaki gözler, yüze uçan yarasa, kırılan boş vazodan taşan böcekler…
// Hepsi sadece görüntü ve sestir: oyunun sonucuna etkisi yoktur ve hangi vazoda yılan olduğunu ELE VERMEZ
// (kıpırdayan vazo tamamen rastgele seçilir, oyun bilgisine bakılmaz). Online'da herkes farklı anlarda korkar.
// =============================================================

const Korku = (() => {
  const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = Math.random, lerp = T.MathUtils.lerp;
  let S = null, izin = () => 'hafif', susuk = 0, sonraki = 9, sonAd = '', buyukAra = 32, mesgul = false;
  let hortlak, el, yarasa, orumcek, ip, bocekler, yavru, kafa;
  const gz = V();

  // Modeller menüdeyken sırayla hazırlanır
  function kur(ic) {
    S = ic; const ekle = o => { o.visible = false; S.sahne.add(o); return o; };
    return [
      () => { hortlak = ekle(Model.hortlak()); }, () => { el = ekle(Model.solgunEl()); }, () => { yarasa = [0, 1, 2, 3].map(() => null); yarasa[0] = ekle(Model.yarasaYap()); for (let i = 1; i < 4; i++) { const k = yarasa[0].clone(true); k.userData.kanat = [k.children[k.children.length - 2], k.children[k.children.length - 1]]; yarasa[i] = ekle(k); } },
      () => { orumcek = ekle(Model.orumcekYap()); ip = ekle(new T.Mesh(new T.CylinderGeometry(0.0006, 0.0006, 1, 4).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: 0x8a8a90, transparent: true, opacity: 0.6 }))); },
      () => { bocekler = ekle(Model.bocekSurusu(26)); }, () => { kafa = ekle(Model.kafatasi()); },
    ];
  }

  const goster = (o, k) => { o.visible = k; };
  const cak = async (guc = 1) => { await S.animasyon(0.06, t => { S.ORTAM.cakma = guc * t; }, S.dogrusal); await S.animasyon(0.07, t => { S.ORTAM.cakma = guc * (1 - 0.85 * t); }, S.dogrusal); await S.animasyon(0.05, t => { S.ORTAM.cakma = guc * (0.15 + 0.7 * t); }, S.dogrusal); await S.animasyon(0.42, t => { S.ORTAM.cakma = guc * 0.85 * (1 - t); }, S.yavaslayan); S.ORTAM.cakma = 0; };

  // ================= Küçük olaylar =================
  async function simsek() { Ses.gokGurultusu(); await cak(1); }
  async function ruzgar() { Ses.ruzgarHamlesi(); S.fenerIt(0.35); await S.animasyon(2.4, (t, h) => { S.ORTAM.mum = 1 - Math.sin(h * Math.PI) * 0.78 + (rnd() - 0.5) * 0.14 * Math.sin(h * Math.PI); }, S.dogrusal); S.ORTAM.mum = 1; }
  async function gozler() {                                              // karanlıkta bir çift göz: kırpar, kaybolur
    const a = Math.PI + (rnd() - 0.5) * 1.5, r = 5.4, g = new T.Group(), m = new T.MeshBasicMaterial({ color: 0xff3010, transparent: true, opacity: 0, fog: false }); g.position.set(Math.sin(a) * r, 0.1 + rnd() * 0.7, Math.cos(a) * r); g.lookAt(0, 0.8, 3); [-1, 1].forEach(s => { const e = new T.Mesh(new T.SphereGeometry(0.030, 10, 8), m); e.scale.set(1.25, 0.6, 0.5); e.rotation.z = s * 0.25; e.position.x = s * 0.085; g.add(e); }); S.sahne.add(g);
    await S.animasyon(4.2, (t, h) => { m.opacity = (h < 0.25 ? h / 0.25 : h > 0.86 ? (1 - h) / 0.14 : 1); m.color.setRGB(2.4, 0.42, 0.12); g.scale.y = Math.abs(h - 0.5) < 0.022 || Math.abs(h - 0.56) < 0.018 ? 0.06 : 1; g.position.x += Math.sin(h * 9) * 0.0012; }, S.dogrusal); S.sahne.remove(g); g.children.forEach(c => c.geometry.dispose()); m.dispose();
  }
  async function vazoKipir() { const l = S.engeller().filter(e => e.v); if (!l.length) return; const e = l[Math.floor(rnd() * l.length)]; S.vazoIt(e.v, rnd() - 0.5, rnd() - 0.5, 0.55 + rnd() * 0.3); await S.bekle(1.2); }
  async function mumDevril() { const l = S.mumlar.filter(m => !m.cisim); if (l.length < 7) return ruzgar(); const m = l[Math.floor(rnd() * l.length)]; m.grup.getWorldPosition(gz); const a = Math.atan2(-gz.x, -gz.z) + (rnd() - 0.5) * 2.4; S.mumDevir(m, Math.sin(a), Math.cos(a), 1); await S.bekle(1); }
  async function sesler() { const p = rnd() < 0.5 ? -0.9 : 0.9; [() => Ses.nefesKulak(p), () => Ses.adimlar(p), () => Ses.fisilti(p), () => Ses.kapi(p), () => Ses.zincir(p), () => Ses.masaAlti()][Math.floor(rnd() * 6)](); await S.bekle(2.5); }
  async function orumcekKos() {                                          // masanın üstünden bir örümcek koşar
    const a = rnd() * 6.283, b = a + Math.PI + (rnd() - 0.5) * 1.2, R = 3.7, yol = Yilan.yolBul(Math.sin(a) * R, Math.cos(a) * R, Math.sin(b) * 4.0, Math.cos(b) * 4.0, S.engeller().map(e => ({ x: e.x, z: e.z, r: e.yaricap(0.03) + 0.03 }))), p = V(), q = V(); orumcek.rotation.set(0, 0, 0); orumcek.scale.setScalar(1.15); goster(orumcek, true); let s = 0, dur = 0;
    const L = Math.min(yol.boy, 7.2); await new Promise(coz => S.surekli(dt => { if (dur > 0) dur -= dt; else { s += dt * 1.9; if (rnd() < dt * 0.9) dur = 0.15 + rnd() * 0.5; } yol.al(s, p, 0.02); yol.al(s + 0.06, q, 0.02); orumcek.position.set(p.x, Fizik.zemin(p.x, p.z) < -0.5 ? -0.3 : 0.002, p.z); orumcek.lookAt(q.x, orumcek.position.y, q.z); orumcek.userData.yuru(s * 1.6); if (s >= L || S.hizli) { goster(orumcek, false); coz(); return false; } return true; }));
  }

  // Hortlak yerden bakar: gövdesi dik, başı bize çevrili
  const bizeBak = h => { const k = S.KAM.son; h.lookAt(k.x, h.position.y, k.z); h.userData.kafa.rotation.set(-Math.atan2(k.y - h.position.y - 1.9, Math.hypot(k.x - h.position.x, k.z - h.position.z)) * 0.85, 0, (rnd() - 0.5) * 0.35); };
  // ================= Büyük olaylar (jump scare) =================
  // Şimşek çakar: arkada biri var. Bir daha çakar: daha yakın. Bir daha: yok.
  async function simsekHortlak() {
    const h = hortlak, x = (rnd() - 0.5) * 4.2; if (S.genel) h.position.set(x, Fizik.YER, -4.9); else h.position.set(S.bakis.hedef.x + (x < 0 ? -0.9 : 0.9), Fizik.YER - 0.1, S.bakis.hedef.z - 2.7); bizeBak(h); h.scale.setScalar(1.12); goster(h, true); Ses.gokGurultusu(); await cak(0.9); goster(h, false); await S.bekle(0.8 + rnd() * 0.7);
    const g = S.genel; if (g) h.position.set(x * 0.35, Fizik.YER + 0.1, -2.75); else h.position.set(S.bakis.hedef.x + (x < 0 ? 0.42 : -0.42), Fizik.YER - 0.12, S.bakis.hedef.z - 1.25);   // masanın içinden geçerek yaklaşır bizeBak(h); goster(h, true); Ses.gokGurultusu(0.1); Ses.vurguSes(0.8); S.KAM.sars = 0.025; await cak(1.1); goster(h, false);
  }
  // Fener cızırdar ve söner; ışık gelince masanın başında biri duruyor… sonra yine karanlık
  async function fenerSon() {
    Ses.fenerCizirti(); for (let k = 0; k < 5; k++) { S.ORTAM.fener = rnd() * 0.5; S.ORTAM.mum = 0.4 + rnd() * 0.4; await S.bekle(0.05 + rnd() * 0.10); S.ORTAM.fener = 0.6 + rnd() * 0.5; await S.bekle(0.05 + rnd() * 0.16); }
    S.ORTAM.fener = 0; S.ORTAM.mum = 0.10; Ses.sessizlik(2.4); const h = hortlak; await S.bekle(1.1); if (S.genel) h.position.set((rnd() - 0.5) * 1.6, Fizik.YER + 0.15, -1.2); else h.position.set(S.bakis.hedef.x + (rnd() < 0.5 ? -0.3 : 0.3), Fizik.YER - 0.1, S.bakis.hedef.z - 0.85); h.scale.setScalar(1.12); bizeBak(h); goster(h, true); Ses.nefesKulak(0.8); await S.bekle(0.5);
    S.ORTAM.fener = 1.35; Ses.vurguSes(1); S.KAM.itmeHiz.z += 0.9; S.KAM.sars = 0.03; await S.bekle(0.30); S.ORTAM.fener = 0; await S.bekle(0.22); goster(h, false); await S.animasyon(1.1, t => { S.ORTAM.fener = t * (0.7 + rnd() * 0.3); S.ORTAM.mum = 0.1 + 0.9 * t; }); S.ORTAM.fener = S.ORTAM.mum = 1;
  }
  // Masanın kenarından solgun bir el uzanır, tahtayı kavrar, tırnaklarıyla çeke çeke geri gider
  async function elUzan() {
    if (!S.genel) return fenerSon();   // vazoya eğilmişken masanın kenarı görünmez
    const a = (rnd() < 0.5 ? -1 : 1) * (1.10 + rnd() * 0.5), R = 3.74, b = V(Math.sin(a) * R, 0, Math.cos(a) * R), ic = V(-Math.sin(a), 0, -Math.cos(a)); el.scale.setScalar(3); goster(el, true); el.rotation.set(0, Math.atan2(ic.x, ic.z), 0, 'YXZ');
    const yer = (y, i, e) => { el.position.copy(b).addScaledVector(ic, i); el.position.y = y; el.rotation.x = e; }; yer(-0.25, 0, -0.9); await S.animasyon(0.9, t => yer(lerp(-0.30, 0.10, t), -0.02, -0.9 + 0.3 * t)); await S.bekle(0.35); await S.animasyon(0.10, t => yer(lerp(0.10, 0.004, t), lerp(-0.02, 0.16, t), -0.6 + 0.6 * t), S.hizlanan); Ses.elVur(S.panBul(b)); S.KAM.sars = 0.02; Fizik.durt(b.x, 0, b.z, 0.8, 0.5); S.engeller().forEach(e => { const d = Math.hypot(e.x - b.x, e.z - b.z); if (d < 1.5) { if (e.v) S.vazoIt(e.v, e.x - b.x, e.z - b.z, 0.3); else e.dokun(e.x - b.x, e.z - b.z, d < 0.35 ? 0.2 : 0); } });
    await S.bekle(0.9); Ses.tirnak(S.panBul(b)); await S.animasyon(1.3, (t, h) => yer(0.004, 0.16 - 0.20 * t + Math.sin(h * 60) * 0.002, 0), S.dogrusal); await S.animasyon(0.25, t => yer(lerp(0.004, -0.35, t), -0.04, -0.7 * t), S.hizlanan); goster(el, false);
  }
  // Yüzümüzün önüne örümcek düşer
  async function orumcekSark() {
    const f = S.kamYon(), q = S.KAM.son.clone().addScaledVector(f, 0.42), y1 = q.y + 0.015, y0 = S.KAM.son.y + 0.5; goster(orumcek, true); goster(ip, true); orumcek.scale.setScalar(1.35); S.yuzIsik.userData.hedef = Math.max(S.yuzIsik.userData.hedef || 0, 0.55);
    S.KAM.odak = 0.42; const yer = (y, z, s) => { orumcek.position.set(q.x + Math.sin(s * 1.9) * 0.012, y, q.z); orumcek.rotation.set(Math.PI / 2 + 0.25 + Math.sin(s * 2.3) * 0.10, Math.sin(s * 1.1) * 0.5, 0, 'YXZ'); orumcek.userData.yuru(z); ip.position.copy(orumcek.position); ip.scale.y = 2.2; };
    await S.animasyon(0.20, t => yer(lerp(y0, y1 - 0.05, t), t * 0.1, 0), S.hizlanan); Ses.vurguSes(0.85); Ses.bocek(0.8); S.KAM.itmeHiz.add(V(0, 0, 1.1)); S.KAM.sars = 0.02; await S.animasyon(2.0, (t, h) => yer(y1 - 0.05 * Math.cos(h * 26) * Math.exp(-h * 5), h * 0.7, h * 6), S.dogrusal); await S.animasyon(0.8, (t, h) => yer(lerp(y1, y0, t), h * 1.4, 12 + h * 3), S.hizlanan); goster(orumcek, false); goster(ip, false); S.KAM.odak = 0; S.yuzIsik.userData.hedef = 0;
  }
  // Yarasalar yüzümüze doğru uçar
  // bas verilmezse karşıdaki karanlıktan gelirler
  async function yarasaUc(bas, adet = 3) {
    Ses.kanat(1.3); const f = S.kamYon(), kam = S.KAM.son.clone(), sag = V(-f.z, 0, f.x).normalize(), ust = V().crossVectors(sag, f), U = S.genel ? 6.2 : 2.9;
    await Promise.all(yarasa.slice(0, adet).map(async (y, i) => { await S.bekle(i * 0.11 + 0.001); const b = (bas ? bas.clone() : kam.clone().addScaledVector(f, U).addScaledVector(sag, (rnd() - 0.5) * 1.1 * U).addScaledVector(ust, U * (0.24 + rnd() * 0.12))).add(V((rnd() - 0.5) * 0.15, rnd() * 0.1, (rnd() - 0.5) * 0.15)), h = kam.clone().addScaledVector(f, i ? -0.1 : 0.16).addScaledVector(sag, i ? (i % 2 ? 1 : -1) * (0.22 + rnd() * 0.15) : 0.01).addScaledVector(ust, i ? 0.05 + rnd() * 0.1 : -0.01), o = b.clone().lerp(h, 0.5).addScaledVector(sag, (rnd() - 0.5) * 0.8).addScaledVector(ust, (rnd() - 0.4) * 0.3), e = new T.QuadraticBezierCurve3(b, o, h), n = V(); y.scale.setScalar(1.15); goster(y, true); S.yuzIsik.userData.hedef = 1;
      await S.animasyon(0.62 + rnd() * 0.12, (t, ham) => { e.getPoint(t, y.position); e.getPoint(Math.min(1, t + 0.05), n); y.lookAt(ham < 0.9 ? n : kam); y.rotateZ(Math.sin(ham * 9 + i) * 0.35); const k = Math.sin(ham * 62 + i) * 0.95; y.userData.kanat[0].rotation.z = -k; y.userData.kanat[1].rotation.z = k; }, t => t * t * 0.5 + t * 0.5); if (!i) { Ses.yarasa(); Ses.vurguSes(0.8); S.KAM.itmeHiz.add(V(0.2, 0.3, 1.3)); S.KAM.sars = 0.05; S.FX.sars = 0.6; await S.bekle(0.07); } goster(y, false); }));
    S.yuzIsik.userData.hedef = 0;
  }
  const yarasaBaskin = () => yarasaUc(null, 4);
  // En büyüğü: hortlağın çığlık atan yüzü bir anda önümüzde
  async function hortlakYuz() {
    Ses.sessizlik(2.2); S.ORTAM.mum = 0.5; await S.bekle(1.2); S.ORTAM.mum = 1; const h = hortlak, k = h.userData.kafa, f = S.kamYon(); h.scale.setScalar(1); S.yuzIsik.userData.hedef = 1.7; h.userData.gozM.emissiveIntensity = 2.2; h.rotation.set(0, 0, 0); h.userData.cuppe.visible = false; S.ORTAM.fener = 0.06; S.ORTAM.mum = 0.1; goster(h, true);
    const c = V(), m = new T.Matrix4().lookAt(V(), f, V(0, 1, 0)), ust = V(), q0 = k.position.y + 0.122;   // yüzü tam bize dönük
    h.quaternion.setFromRotationMatrix(m); ust.set(0, 1, 0).applyQuaternion(h.quaternion); const yer = (u, sa) => { S.KAM.odak = u; c.copy(S.KAM.son).addScaledVector(f, u).addScaledVector(ust, -q0); h.position.copy(c); k.rotation.set(Math.sin(sa * 41) * 0.05, Math.sin(sa * 53) * 0.07, Math.sin(sa * 37) * 0.09); };
    Ses.hortlakCiglik(); yer(1.6, 0); await S.animasyon(0.13, t => yer(lerp(1.7, 0.36, t), t), S.hizlanan); S.KAM.sars = 0.09; S.KAM.itmeHiz.add(V(0, 0.4, 1.7)); S.KAM.donHiz += 1.3; S.FX.sars = 1.2; if (navigator.vibrate) navigator.vibrate([180, 40, 260]); await S.animasyon(0.62, (t, s) => yer(0.36 - 0.09 * s + Math.sin(s * 70) * 0.006, 1 + s * 4), S.dogrusal); S.karart(1); S.KAM.odak = 0; goster(h, false); h.userData.cuppe.visible = true; S.ORTAM.fener = S.ORTAM.mum = 1; h.userData.gozM.emissiveIntensity = 1.1; S.yuzIsik.userData.hedef = 0; await S.bekle(0.35); await S.animasyon(0.5, t => S.karart(1 - t));
  }

  // ================= Boş vazodan çıkanlar =================
  async function bocekTas(v) {
    const n = 26, d = Array.from({ length: n }, (_, i) => ({ x: v.konum.x + (rnd() - 0.5) * 0.12, z: v.konum.z + (rnd() - 0.5) * 0.12, a: rnd() * 6.283, h: 0.55 + rnd() * 0.75, g: rnd() * 0.4, y: 0 })), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), b = V(1, 1, 1), p = V(); goster(bocekler, true); Ses.bocek(2.4); let z = 0;
    S.surekli(dt => { z += dt; const eng = S.engeller(); d.forEach((k, i) => { if (z > k.g) { k.a += (rnd() - 0.5) * dt * 9; k.x += Math.sin(k.a) * k.h * dt; k.z += Math.cos(k.a) * k.h * dt; for (const o of eng) { const dx = k.x - o.x, dz = k.z - o.z, l = Math.hypot(dx, dz), R = o.yaricap(0.02) + 0.02; if (l < R) { k.x = o.x + dx / l * R; k.z = o.z + dz / l * R; k.a += dt * 14; } } } const zem = Fizik.zemin(k.x, k.z); k.y = zem < -0.5 ? Math.max(zem, k.y - 3 * dt) : 0; e.set(0, k.a, Math.sin(z * 60 + i) * 0.05); q.setFromEuler(e); b.setScalar(z > k.g ? 1.25 : 0.001); M.compose(p.set(k.x, k.y + 0.001, k.z), q, b); bocekler.setMatrixAt(i, M); }); bocekler.instanceMatrix.needsUpdate = true; if (z > 7 || S.hizli) { goster(bocekler, false); return false; } return true; });
    await S.bekle(1.9);
  }
  async function kafaYuvar(v) {
    kafa.scale.setScalar(1.05); kafa.position.set(v.konum.x, 0.20, v.konum.z); kafa.rotation.set(rnd(), rnd() * 6, rnd()); S.sahne.remove(kafa); S.dinamik.add(kafa); goster(kafa, true); const n = []; for (let i = 0; i < 16; i++) { const y = 1 - (i + 0.5) / 8, r = Math.sqrt(1 - y * y), a = i * 2.4; n.push(V(Math.cos(a) * r * 0.078, y * 0.10, Math.sin(a) * r * 0.095)); }
    const f = V(S.KAM.son.x - v.konum.x, 0, S.KAM.son.z - v.konum.z).normalize(); Fizik.ekle(kafa, n, { kutle: 0.45, hiz: V(f.x * 0.9 + (rnd() - 0.5) * 0.3, 0.9, f.z * 0.9), donme: V(f.z * 9, 0, -f.x * 9), sekme: 0.25, surtunme: 0.5, ses: 'kemik' }); Ses.vurguSes(0.5); await S.bekle(2);
  }
  // Bitince "Boş…" yazısı gelir. Vazonun boş olduğu zaten anlaşıldıktan sonra oynar.
  async function bosVazo(v, r) {
    susuk++; const z = r(), m = V(v.konum.x, 0.25, v.konum.z);
    try {
      if (z < 0.44 || !yarasa || !bocekler) await S.bekle(1.2);
      else if (z < 0.60) { await S.bekle(0.35 + r() * 0.4); await yarasaUc(m, 3); await S.bekle(0.4); }
      else if (z < 0.76) { await S.bekle(0.3); await bocekTas(v); }
      else if (z < 0.88) await kafaYuvar(v);
      else { await S.bekle(0.5); await orumcekSark(); }
    } finally { susuk--; }
  }

  // ================= Zamanlama =================
  const KUCUK = { simsek, ruzgar, gozler, vazoKipir, mumDevril, sesler, orumcekKos }, BUYUK = { simsekHortlak, fenerSon, elUzan, orumcekSark, yarasaBaskin, hortlakYuz };
  const AGIR = { simsek: 1.1, ruzgar: 1, gozler: 1, vazoKipir: 1.2, mumDevril: 0.5, sesler: 1.4, orumcekKos: 1, simsekHortlak: 1.3, fenerSon: 1.2, elUzan: 1.2, orumcekSark: 1, yarasaBaskin: 0.8, hortlakYuz: 0.8 };
  const secim = (o) => { const l = Object.keys(o).filter(a => a !== sonAd); let t = l.reduce((s, a) => s + AGIR[a], 0) * rnd(); for (const a of l) { t -= AGIR[a]; if (t <= 0) return a; } return l[0]; };
  async function oyna(ad) { mesgul = true; sonAd = ad; try { await (KUCUK[ad] || BUYUK[ad])(); } finally { mesgul = false; } }
  function guncelle(dt) {
    if (!S || !kafa || S.hizli) return;
    const d = izin(); sonraki -= dt; if (d === 'tam') buyukAra -= dt;
    if (mesgul || susuk || sonraki > 0 || d === 'yok') return;
    if (d === 'tam' && buyukAra <= 0) { buyukAra = 26 + rnd() * 38; sonraki = 8 + rnd() * 10; oyna(secim(BUYUK)); } else { sonraki = 6 + rnd() * 12; oyna(secim(KUCUK)); }
  }

  return { get ic() { return { hortlak, el, yarasa, orumcek }; }, kur, guncelle, bosVazo, oyna, izin(f) { izin = f; }, sus(e) { susuk = Math.max(0, susuk + (e ? 1 : -1)); }, yenile() { mesgul = false; susuk = 0; sonraki = 8; buyukAra = 30; if (S) { S.ORTAM.mum = S.ORTAM.fener = 1; S.ORTAM.cakma = 0; if (kafa) { S.sahne.add(kafa); [hortlak, el, orumcek, ip, bocekler, kafa, ...yarasa].forEach(o => { o.visible = false; }); } } }, get hazir() { return !!kafa; } };
})();
