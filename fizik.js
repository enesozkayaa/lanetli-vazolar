// =============================================================
// Lanetli Vazolar - FİZİK
// Kırık parçalar, devrilen mumlar, yuvarlanan kafatasları: her cismin ağırlığı, dönmesi, sürtünmesi var.
// Cisim, köşe noktalarıyla masaya / yere / vazolara çarpar; çarpma hızına göre ses çıkarır.
// Vazolar devrilmez (oyun bozulmasın) ama vurulunca gerçek bir çömlek gibi dibinin kenarında sallanır.
// Bu dosya sadece görüntü içindir: oyunun kurallarına ve sonucuna etkisi yoktur.
// =============================================================

const Fizik = (() => {
  const T = THREE, G = 9.81;
  const MASA_R = 3.75, YER = -1.05;
  const cisimler = [];
  let engeller = () => [], carpinca = () => {};
  const r = new T.Vector3(), v = new T.Vector3(), w = new T.Vector3(), j = new T.Vector3(), dq = new T.Quaternion(), n = new T.Vector3();

  // Bir noktanın altındaki zeminin yüksekliği
  const zemin = (x, z) => (x * x + z * z < MASA_R * MASA_R ? 0 : YER);

  // mesh: sahnede konumlanmış nesne · noktalar: mesh'in kendi ekseninde çarpma noktaları (kütle merkezi 0,0,0)
  function ekle(mesh, noktalar, { kutle = 0.1, hiz, donme, sekme = 0.28, surtunme = 0.55, ses = 'seramik', omur = 0 } = {}) {
    let yar = 0.005, i2 = 0;
    noktalar.forEach(p => { yar = Math.max(yar, p.length()); i2 += p.lengthSq(); });
    const c = { mesh, noktalar, m: kutle, im: 1 / kutle, ii: 1 / Math.max(1e-7, kutle * (i2 / noktalar.length) * 0.62), v: hiz ? hiz.clone() : new T.Vector3(), w: donme ? donme.clone() : new T.Vector3(), yar, sekme, surtunme, ses, sakin: 0, uyku: false, yas: 0, sesAra: 0, omur };
    cisimler.push(c);
    return c;
  }
  function sil(c) { const k = cisimler.indexOf(c); if (k >= 0) cisimler.splice(k, 1); }

  function itme(c, nx, ny, nz, derin, e, mu) {
    // r: kütle merkezinden temas noktasına; temas noktasının hızı
    v.crossVectors(c.w, r).add(c.v);
    const vn = v.x * nx + v.y * ny + v.z * nz;
    if (vn < 0) {
      const rn2 = r.lengthSq() - (r.x * nx + r.y * ny + r.z * nz) ** 2;
      const jn = -(1 + (vn < -0.35 ? e : 0)) * vn / (c.im + rn2 * c.ii);
      // teğet (sürtünme)
      let tx = v.x - vn * nx, ty = v.y - vn * ny, tz = v.z - vn * nz; const tl = Math.hypot(tx, ty, tz);
      let jt = 0;
      if (tl > 1e-5) { tx /= tl; ty /= tl; tz /= tl; const rt = r.x * tx + r.y * ty + r.z * tz; jt = Math.min(mu * jn, tl / (c.im + (r.lengthSq() - rt * rt) * c.ii)); }
      j.set(nx * jn - tx * jt, ny * jn - ty * jt, nz * jn - tz * jt);
      c.v.addScaledVector(j, c.im); w.crossVectors(r, j); c.w.addScaledVector(w, c.ii);
      if (vn < -0.45 && c.sesAra <= 0) { c.sesAra = 0.05; carpinca(-vn, c, c.mesh.position); }
    }
    if (derin > 0.0008) { const d = (derin - 0.0008) * 0.35; c.mesh.position.x += nx * d; c.mesh.position.y += ny * d; c.mesh.position.z += nz * d; }
  }

  function adim(c, dt, eng) {
    const p = c.mesh.position, q = c.mesh.quaternion;
    c.v.y -= G * dt; c.sesAra -= dt;
    c.v.multiplyScalar(1 - 0.12 * dt); c.w.multiplyScalar(1 - 0.6 * dt);
    p.addScaledVector(c.v, dt);
    const wl = c.w.length(); if (wl > 45) c.w.multiplyScalar(45 / wl);
    if (wl > 1e-4) { dq.setFromAxisAngle(n.copy(c.w).divideScalar(wl), Math.min(wl, 45) * dt); q.premultiply(dq).normalize(); }
    let temas = 0;
    // zemin
    if (p.y - c.yar < zemin(p.x, p.z) + 0.002 || p.y < 0.4) {
      for (const k of c.noktalar) {
        r.copy(k).applyQuaternion(q);
        const x = p.x + r.x, y = p.y + r.y, z = p.z + r.z, h = zemin(x, z);
        if (h === YER && y > -0.25 && y < 0) {           // masanın kenarına yandan çarpma
          const l = Math.hypot(x, z); if (l < MASA_R + 0.02) itme(c, x / l, 0, z / l, MASA_R + 0.02 - l, c.sekme, c.surtunme);
        } else if (y < h && y > h - 0.3) { temas++; itme(c, 0, 1, 0, h - y, c.sekme, c.surtunme); }
      }
    }
    // ayakta duran vazolar: dönel yüzey gibi
    if (p.y > -0.05) for (const o of eng) {
      const dx = p.x - o.x, dz = p.z - o.z, l2 = dx * dx + dz * dz, R = o.r + c.yar;
      if (l2 > R * R || p.y > o.h + c.yar) continue;
      const l = Math.sqrt(l2) || 1e-3, ro = o.yaricap(p.y), d = ro + c.yar * 0.6 - l;
      if (d <= 0) continue;
      r.set(-dx / l * c.yar * 0.6, 0, -dz / l * c.yar * 0.6);
      const once = c.v.x * dx / l + c.v.z * dz / l;
      itme(c, dx / l, 0, dz / l, d, c.sekme, 0.3);
      if (once < -0.8 && o.dokun) o.dokun(-dx / l, -dz / l, -once * c.m);
    }
    const hareket = c.v.lengthSq() + c.w.lengthSq() * c.yar * c.yar;
    if (temas && hareket < 0.012) { c.v.multiplyScalar(0.86); c.w.multiplyScalar(0.80); if (++c.sakin > 50) { c.uyku = true; c.v.set(0, 0, 0); c.w.set(0, 0, 0); } } else c.sakin = 0;
    if (p.y < -6) c.uyku = true;
  }

  function guncelle(dt) {
    if (!cisimler.length) return;
    const eng = engeller(), h = 1 / 180, kac = Math.min(9, Math.max(1, Math.round(dt / h)));
    for (const c of cisimler) { if (c.uyku) continue; c.yas += dt; for (let k = 0; k < kac && !c.uyku; k++) adim(c, dt / kac, eng); }
  }

  // Çevredeki parçaları iter (yılan sürünürken, masaya vurulunca)
  function dürt(x, y, z, yaricap, guc) {
    for (const c of cisimler) {
      const p = c.mesh.position, dx = p.x - x, dy = p.y - y, dz = p.z - z, l = Math.hypot(dx, dy, dz);
      if (l > yaricap + c.yar) continue;
      c.uyku = false; c.sakin = 0; const k = guc * (1 - l / (yaricap + c.yar)) / (l || 1);
      c.v.x += dx * k; c.v.z += dz * k; c.v.y += guc * 0.25 * (1 - l / (yaricap + c.yar));
      c.w.x += (Math.random() - 0.5) * guc * 6; c.w.z += (Math.random() - 0.5) * guc * 6;
    }
  }

  // ---------- Vazonun sallanması: dibinin kenarında ileri geri devrilir gibi olup oturan ağır cisim ----------
  function sallantiYap(yaricap, yukseklik) {
    const R = Math.hypot(yaricap, yukseklik * 0.45);
    return { aci: 0, hiz: 0, dx: 1, dz: 0, p2: 0.75 * G / R, alfa: Math.atan2(yaricap, yukseklik * 0.45), rb: yaricap, aktif: false };
  }
  // (dx,dz) yönüne it. guc ~1: sağlam bir çekiç darbesi
  function sallaVur(s, dx, dz, guc) {
    const l = Math.hypot(dx, dz) || 1, enCok = Math.sqrt(2 * s.p2 * (1 - Math.cos(s.alfa * 0.62)));
    s.dx = dx / l; s.dz = dz / l; s.hiz = Math.min(enCok, Math.max(s.hiz, guc * enCok)); s.aktif = true;
  }
  const eks = new T.Vector3(), kay = new T.Vector3(), sq = new T.Quaternion();
  // grup'un konumunu/dönüşünü ayarlar; tık: her oturuşta çağrılır
  function sallaGuncelle(s, dt, grup, x, z, donY, tik) {
    if (!s.aktif) return;
    const kac = 4, h = dt / kac;
    for (let k = 0; k < kac; k++) {
      s.hiz -= s.p2 * Math.sin(s.alfa - s.aci) * h; s.aci += s.hiz * h;
      if (s.aci <= 0) {
        const hz = -s.hiz * 0.72; s.aci = 0;
        // öbür kenarına geçer; yön hafifçe döner (topaç gibi)
        const a = Math.PI + (Math.random() - 0.5) * 0.7, c = Math.cos(a), si = Math.sin(a), nx = s.dx * c - s.dz * si; s.dz = s.dx * si + s.dz * c; s.dx = nx;
        s.hiz = hz; if (tik && hz > 0.08) tik(hz);
        if (hz < 0.05) { s.hiz = 0; s.aktif = false; break; }
      }
    }
    eks.set(s.dz, 0, -s.dx); sq.setFromAxisAngle(eks, s.aci);
    kay.set(s.dx * s.rb, 0, s.dz * s.rb); r.copy(kay).applyQuaternion(sq);
    grup.position.set(x + kay.x - r.x, kay.y - r.y, z + kay.z - r.z);
    grup.quaternion.setFromAxisAngle(n.set(0, 1, 0), donY).premultiply(sq);
  }

  return {
    MASA_R, YER, zemin, ekle, sil, guncelle, durt: dürt, sallantiYap, sallaVur, sallaGuncelle, cisimler,
    engeller(f) { engeller = f; }, carpinca(f) { carpinca = f; },
    temizle() { cisimler.length = 0; },
  };
})();
