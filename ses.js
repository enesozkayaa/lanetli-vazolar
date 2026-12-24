// =============================================================
// Lanetli Vazolar - gerçekçi sesler
// Hiç ses dosyası yok. Her ses, gerçekte nasıl oluşuyorsa öyle hesaplanır:
//   seramik/kemik/metal/ahşap → cismin kendi titreşim frekansları tek tek sönümlenir (modal sentez)
//   gıcırtı, tırnak, taş       → takılıp kurtulan yüzey (tutuk-kay darbeleri)
//   nefes, fısıltı, çığlık     → gırtlak/hava sesi + ağız boşluğunun rezonansları
// Sesler TARIF'te üretilir, bir kez hesaplanıp saklanır; cal() onları sağdan/soldan ve taş mahzenin
// yankısıyla birlikte çalar. Yeni ses: TARIF'e ekle, aşağıda bir fonksiyon yaz, en alttaki listeye koy.
// =============================================================

const Ses = (() => {
  const ANAHTAR = 'lanetliVazolar.ses', HZ = 44100, R = Math.random, PI2 = Math.PI * 2;
  let ctx = null, ana = null, yanki = null, ortamKazanc = null;
  let acik = true, ortamBasladi = false, susuk = false;
  let kalpBpm = 0, kalpZamanlayici = null;
  try { acik = localStorage.getItem(ANAHTAR) !== 'kapali'; } catch (e) { /* hatırlanamazsa açık başlar */ }

  // ================= Ses hesaplama araçları (saf matematik) =================
  const bos = sn => new Float32Array(Math.floor(sn * HZ));
  const arasi = (a, b) => a + R() * (b - a);
  // Sönümlenen titreşimler. modlar: [frekans, güç, sönüm süresi]
  function modal(d, t0, modlar, g = 1) {
    const b = Math.floor(t0 * HZ);
    for (const [f, k, s] of modlar) {
      if (f > 19000) continue;
      const w = PI2 * f / HZ, c = 2 * Math.cos(w), r = Math.exp(-1 / (s * HZ)), n = Math.min(d.length - b, Math.floor(s * HZ * 7));
      let y1 = 0, y2 = -Math.sin(w) * k * g / r;
      for (let i = 0; i < n; i++) { const y = c * r * y1 - r * r * y2; y2 = y1; y1 = y; d[b + i] += y; }
    }
  }
  function suzgec(tip, f, q) {
    const w = PI2 * Math.min(f, HZ * 0.45) / HZ, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a; let b0, b1, b2;
    if (tip === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (tip === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else { b0 = a; b1 = 0; b2 = -a; }
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return x => { const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  }
  // Süzülmüş gürültü: zarf(t) ses şiddeti
  function hava(d, t0, sure, zarf, zincir, g = 1) { const b = Math.floor(t0 * HZ), n = Math.min(d.length - b, Math.floor(sure * HZ)); for (let i = 0; i < n; i++) { let x = R() * 2 - 1; for (const s of zincir) x = s(x); d[b + i] += x * zarf(i / HZ) * g; } }
  const sonen = (s, atak = 0.0008) => t => (t < atak ? t / atak : Math.exp(-(t - atak) / s));
  // Yavaş dalgalanan rastgele eğri (0..1): doğal sesler hiç düz değildir
  function gezgin(hz) { let a = R(), b = R(), t = 0; return () => { t += hz / HZ; if (t >= 1) { t -= 1; a = b; b = R(); } const u = t * t * (3 - 2 * t); return a + (b - a) * u; }; }
  // Tutuk-kay: yüzey takılır, kurtulur; her kurtuluş gövdeyi çınlatır
  function tutukKay(d, t0, sure, hiz, govde, guc) {
    const f = govde.map(([fr, q, k]) => [suzgec('bp', fr, q), k]), b = Math.floor(t0 * HZ), n = Math.min(d.length - b, Math.floor(sure * HZ)); let sonraki = 0, e = 0;
    for (let i = 0; i < n; i++) { const t = i / HZ; if (--sonraki <= 0) { sonraki = HZ / hiz(t) * arasi(0.86, 1.16); e = arasi(0.7, 1.2); } const x = e * (0.8 + 0.4 * R()); e *= 0.80; let y = 0; for (const [s, k] of f) y += s(x) * k; d[b + i] += y * guc(t); }
  }
  function duzle(d, tepe = 0.9) { let m = 1e-6; for (const x of d) m = Math.max(m, Math.abs(x)); const k = tepe / m, n = d.length, s = Math.min(500, n >> 2); for (let i = 0; i < n; i++) d[i] *= k * (i > n - s ? (n - i) / s : 1); return d; }
  function yumusat(d, k) { duzle(d, 1); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k); return d; }
  function dongule(d, sn) { const s = Math.floor(sn * HZ), n = d.length - s, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = i < s ? d[i] * Math.sqrt(i / s) + d[n + i] * Math.sqrt(1 - i / s) : d[i]; return o; }

  // Pişmiş toprak: içi boş, kuru, kısa çınlar
  const seramik = (f, s, g = 1) => [1, 1.52, 2.17, 2.74, 3.41, 4.33, 5.6, 7.1].map((o, i) => [f * o * arasi(0.95, 1.05), g * arasi(0.5, 1) / (1 + i * 0.35), s * arasi(0.7, 1.2) / (1 + i * 0.30)]);
  const ahsap = (f, s) => [1, 1.71, 2.55, 3.9, 5.7].map((o, i) => [f * o * arasi(0.96, 1.04), 1 / (1 + i * 0.8), s / (1 + i * 0.6)]);

  // ================= Tarifler: [kaç farklı örnek, üreten fonksiyon] =================
  const TARIF = {
    kiymik: [6, () => { const d = bos(0.16); modal(d, 0.001, seramik(arasi(1900, 3300), 0.016)); hava(d, 0, 0.01, sonen(0.0012), [suzgec('hp', 3500, 0.7)], 0.9); return duzle(d); }],
    parca: [6, () => { const d = bos(0.32); modal(d, 0.001, seramik(arasi(820, 1500), 0.030)); hava(d, 0, 0.03, sonen(0.003), [suzgec('bp', 2600, 0.6)], 1.3); modal(d, 0, ahsap(170, 0.03), 0.6); return duzle(d); }],
    vurus: [4, () => {
      const d = bos(0.55); modal(d, 0, [[arasi(165, 190), 1.5, 0.055], [68, 1.3, 0.06]]); modal(d, 0, seramik(arasi(430, 520), 0.060), 0.95); hava(d, 0, 0.05, sonen(0.006), [suzgec('bp', 1500, 0.5)], 1.7);
      for (let k = 0, t = 0.012; k < 9; k++) { t += arasi(0.006, 0.035); hava(d, t, 0.006, sonen(0.0009), [suzgec('hp', 3000, 0.7)], arasi(0.2, 0.8)); }
      modal(d, 0, ahsap(105, 0.05), 0.8); return duzle(yumusat(d, 1.6));
    }],
    kirilma: [3, () => {
      const d = bos(1.5); modal(d, 0, [[74, 2.2, 0.09], [150, 1.4, 0.05]]); hava(d, 0, 0.35, t => Math.exp(-t / 0.045) + 0.16 * Math.exp(-t / 0.12), [suzgec('bp', 1700, 0.35)], 3.2);
      for (let k = 0; k < 70; k++) { const t = Math.min(1.2, 0.004 - Math.log(1 - R() * 0.995) * 0.15), b = R(); modal(d, t, seramik(b < 0.3 ? arasi(520, 1000) : arasi(1200, 3600), b < 0.3 ? 0.035 : 0.018), arasi(0.12, 0.55) * Math.exp(-t * 1.6)); hava(d, t, 0.006, sonen(0.001), [suzgec('hp', 2600, 0.7)], 0.4 * Math.exp(-t * 2)); }
      return duzle(yumusat(d, 2.4));
    }],
    tik: [4, () => { const d = bos(0.22); modal(d, 0, seramik(arasi(360, 460), 0.026), 0.8); modal(d, 0, ahsap(arasi(125, 150), 0.032)); hava(d, 0, 0.012, sonen(0.002), [suzgec('lp', 1800, 0.7)], 1); return duzle(d); }],
    mum: [2, () => { const d = bos(0.25); modal(d, 0, ahsap(150, 0.035)); hava(d, 0, 0.05, sonen(0.010), [suzgec('lp', 700, 0.7)], 2.5); return duzle(d); }],
    kemik: [3, () => { const d = bos(0.25); modal(d, 0, [[arasi(480, 620), 1, 0.022], [arasi(1100, 1400), 0.8, 0.014], [2600, 0.4, 0.008]]); modal(d, 0, ahsap(140, 0.03), 0.6); return duzle(d); }],
    // Yılan: ciğerdeki hava dar gırtlaktan hırıldayarak çıkar
    tislama: [3, () => {
      const d = bos(2.4), g = gezgin(17), g2 = gezgin(46), a = suzgec('bp', 4600, 0.55), b = suzgec('bp', 7800, 0.9), c = suzgec('bp', 950, 1.1), h = suzgec('hp', 500, 0.7);
      for (let i = 0; i < d.length; i++) { const t = i / HZ, x = R() * 2 - 1, z = t < 0.05 ? t / 0.05 : t < 1.5 ? 1 - 0.12 * t : 0.82 * Math.exp(-(t - 1.5) / 0.22); d[i] = h(a(x) * 1.2 + b(x) * 0.7 + c(x) * 0.55) * z * (0.55 + 0.35 * g() + 0.25 * g2()); }
      return duzle(d);
    }],
    // Çıngırak: saniyede ~55 kez çarpan boynuzsu halkalar
    cingirak: [2, () => { const d = bos(1.3), hz = 55; for (let t = 0; t < 1.27; t += 1 / (hz * arasi(0.95, 1.05))) for (let k = 0; k < 3; k++) hava(d, t + R() * 0.009, 0.007, sonen(arasi(0.0010, 0.0020), 0.0003), [suzgec('bp', arasi(5200, 9800), 1.6)], arasi(0.4, 1.1)); return dongule(duzle(d), 0.1); }],
    surunme: [1, () => { const d = bos(3.3), g = gezgin(5), g2 = gezgin(28), a = suzgec('bp', 1500, 0.6), b = suzgec('bp', 4200, 0.8), c = suzgec('lp', 260, 0.8); for (let i = 0; i < d.length; i++) { const x = R() * 2 - 1, u = g(); d[i] = (a(x) + b(x) * 0.6) * (0.10 + 0.9 * u * u) * (0.4 + 0.8 * g2()) + c(x) * 0.7 * u; } return dongule(duzle(d), 0.3); }],
    // Kabın içinde sürtünen pullar: boğuk, kesik kesik
    kabuk: [4, () => {
      const d = bos(1.1), k = [suzgec('bp', arasi(480, 640), 2.2), suzgec('bp', 1500, 1.1), suzgec('lp', 2600, 0.7)]; let t = 0.02;
      while (t < 0.85) { const s = arasi(0.06, 0.22), y = arasi(0.3, 1), g = gezgin(60); hava(d, t, s, u => Math.sin(Math.PI * u / s) * y * (0.4 + g()), [x => k[0](x) * 1.6 + k[1](x) * 0.8, k[2]]); if (R() < 0.35) modal(d, t + s * 0.6, seramik(420, 0.02), 0.10); t += s + arasi(0.0, 0.13); }
      return duzle(d);
    }],
    // Çene: kuru kemik şakırtısı
    isirma: [2, () => { const d = bos(0.3); modal(d, 0, [[arasi(700, 850), 1, 0.012], [1900, 0.9, 0.007], [115, 1.5, 0.035]]); hava(d, 0, 0.12, sonen(0.014), [suzgec('bp', 1300, 0.6)], 2.4); hava(d, 0.02, 0.10, sonen(0.025), [suzgec('lp', 500, 0.8)], 2); return duzle(d); }],
    // Yılanın yüze atlarkenki kükreyen tıslaması: hava + gırtlak hırıltısı
    kukreme: [2, () => {
      const d = bos(1.5), f = [suzgec('bp', 700, 1.6), suzgec('bp', 1500, 1.8), suzgec('bp', 3300, 1.2)], h = suzgec('hp', 2200, 0.6), g = gezgin(70); let p = 0;
      for (let i = 0; i < d.length; i++) { const t = i / HZ, z = Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.55) / 0.22), u = g(); p += 118 * Math.exp(-t * 0.5) * (1 + 0.16 * (u - 0.5)) / HZ; if (p > 1) p -= 1; const s = (Math.pow(1 - p, 5) * 2 - 0.35) * (0.6 + 0.8 * R()) + (R() - 0.5) * 0.9; d[i] = ((f[0](s) + f[1](s) * 0.9 + f[2](s) * 0.8) * 1.4 + h(R() * 2 - 1) * 0.55) * z * (0.6 + 0.6 * u); }
      return duzle(yumusat(d, 2.2));
    }],
    // Ani korku vuruşu: yaylıların hep birden, akortsuz, yukarı kayması + göğse vuran davul
    irkilme: [2, () => {
      const d = bos(2.2), n = 16, fa = Array.from({ length: n }, () => R()), fr = Array.from({ length: n }, (_, k) => 330 * Math.pow(2, k * 0.215 + arasi(-0.05, 0.05))), gz = fr.map(() => gezgin(9)), lp = suzgec('lp', 5200, 0.7);
      for (let i = 0; i < d.length; i++) { const t = i / HZ, z = Math.min(1, t / 0.006) * (0.75 * Math.exp(-t / 0.42) + 0.25 * Math.exp(-t / 0.10)) * (0.78 + 0.22 * Math.sin(PI2 * 13 * t)); let y = 0; for (let k = 0; k < n; k++) { fa[k] += fr[k] * (1 + 0.10 * Math.min(1, t * 3) + 0.018 * (gz[k]() - 0.5)) / HZ; if (fa[k] > 1) fa[k] -= 1; y += (fa[k] * 2 - 1) / (1 + k * 0.10); } d[i] = lp(y * (0.85 + 0.3 * R())) * z * 0.16; }
      modal(d, 0, [[43, 1.5, 0.30], [61, 1.1, 0.16], [97, 0.7, 0.09]]); hava(d, 0, 0.2, sonen(0.03), [suzgec('lp', 900, 0.7)], 1.2); return duzle(yumusat(d, 1.8));
    }],
    // Çığlık: yüksek gırtlak sesi, çatlayan (pürüzlü) titreşim, ağız rezonansları
    ciglik: [2, () => {
      const d = bos(1.7), f = [[1150, 5, 1], [1850, 6, 0.9], [3100, 6, 0.8], [4300, 6, 0.45]].map(([a, q, k]) => [suzgec('bp', a, q), k]), g = gezgin(11), g2 = gezgin(55), h = suzgec('bp', 5200, 0.7), h1 = suzgec('hp', 300, 0.7); let p = 0, q = 0;
      for (let i = 0; i < d.length; i++) { const t = i / HZ, u = g(), f0 = (560 + 520 * Math.min(1, t / 0.10) - 210 * Math.max(0, t - 0.75)) * (1 + 0.05 * (u - 0.5) + 0.05 * (g2() - 0.5)); p += f0 / HZ; if (p > 1) p -= 1; q += 74 / HZ; const s = (Math.pow(1 - p, 2.2) * 2 - 0.62) * (0.60 + 0.40 * Math.sin(PI2 * q) * (0.5 + u)) + (R() - 0.5) * 0.35, z = Math.min(1, t / 0.02) * (t < 1.0 ? 1 : Math.exp(-(t - 1.0) / 0.13)); let y = 0; for (const [m, k] of f) y += m(s) * k; d[i] = h1(y + h(R() * 2 - 1) * 0.22) * z; }
      return duzle(yumusat(d, 2.4));
    }],
    // Kulağın dibinde nefes: içeri çekiş, duraksama, titrek veriş
    nefes: [2, () => {
      const d = bos(2.6), a = [suzgec('bp', 1700, 1.4), suzgec('bp', 3600, 1.2)], b = [suzgec('bp', 620, 1.5), suzgec('bp', 1250, 1.8), suzgec('bp', 2700, 1.4)], g = gezgin(24), g2 = gezgin(9);
      hava(d, 0, 0.95, t => Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.95)), 1.3) * (0.7 + 0.5 * g2()), [x => a[0](x) + a[1](x) * 0.5], 1.1);
      hava(d, 1.12, 1.4, t => Math.min(1, t / 0.09) * Math.exp(-Math.max(0, t - 0.25) / 0.42) * (0.55 + 0.7 * g()), [x => b[0](x) * 1.6 + b[1](x) + b[2](x) * 0.35], 1.5); return duzle(d);
    }],
    verme: [2, () => { const d = bos(1.6), b = [suzgec('bp', 560, 1.3), suzgec('bp', 1150, 1.6), suzgec('bp', 2500, 1.4)], g = gezgin(20); hava(d, 0, 1.5, t => Math.min(1, t / 0.12) * Math.exp(-Math.max(0, t - 0.3) / 0.38) * (0.6 + 0.6 * g()), [x => b[0](x) * 1.6 + b[1](x) + b[2](x) * 0.4], 1.5); return duzle(d); }],
    // Fısıltı: sözcüğe benzer ama anlaşılmaz heceler
    fisilti: [3, () => {
      const d = bos(2.4), U = [[330, 900, 2300], [500, 1500, 2500], [700, 1200, 2600], [320, 2200, 3000], [420, 800, 2400]]; let t = 0.04;
      while (t < 1.9) {
        const s = arasi(0.09, 0.19), f = U[Math.floor(R() * U.length)].map((x, i) => suzgec('bp', x * 1.12, [5, 7, 8][i]));
        if (R() < 0.6) { const c = arasi(0.03, 0.08); hava(d, t, c, v => Math.sin(Math.PI * v / c), [suzgec('bp', arasi(3800, 6500), 1.1)], arasi(0.25, 0.6)); t += c * 0.8; }
        hava(d, t, s, v => Math.pow(Math.max(0, Math.sin(Math.PI * v / s)), 0.7), [x => f[0](x) * 0.7 + f[1](x) * 1.5 + f[2](x) * 1.2], 2.6); t += s * arasi(0.85, 1.1) + (R() < 0.2 ? arasi(0.1, 0.28) : 0);
      }
      return duzle(d);
    }],
    adim: [4, () => { const d = bos(0.4), g = gezgin(90); modal(d, 0, [[62, 1.6, 0.04], [118, 1, 0.028]]); hava(d, 0, 0.05, sonen(0.008), [suzgec('lp', 900, 0.7)], 2.4); hava(d, 0.05, 0.22, t => { const u = g(); return Math.sin(Math.PI * t / 0.22) * u * u; }, [suzgec('bp', 2700, 0.6)], 0.8); return duzle(d); }],
    kapi: [2, () => { const d = bos(2.6), g = gezgin(3), f0 = arasi(34, 46); tutukKay(d, 0.05, 2.3, t => f0 * (1 + 1.5 * Math.pow(Math.sin(t * 1.3), 2) + 0.7 * g()), [[430, 9, 1], [790, 12, 0.9], [1340, 14, 0.7], [2250, 12, 0.35]], t => Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, t / 2.3))), 0.6) * 0.9); return duzle(d); }],
    zincir: [2, () => { const d = bos(1.7); for (let k = 0; k < 16; k++) { const t = Math.pow(R(), 1.6) * 1.2, f = arasi(1500, 2900); modal(d, t, [[f, 1, 0.09], [f * 1.68, 0.8, 0.06], [f * 2.41, 0.6, 0.045], [f * 3.3, 0.4, 0.03]], arasi(0.15, 0.7) * Math.exp(-t)); hava(d, t, 0.004, sonen(0.0008), [suzgec('hp', 3000, 0.7)], 0.4); } return duzle(d); }],
    masaalti: [2, () => {
      const d = bos(1.3); [0, arasi(0.26, 0.34), arasi(0.52, 0.60)].forEach((t, i) => { const g = [0.6, 0.8, 1][i]; modal(d, t, ahsap(arasi(66, 78), 0.085), g * 1.7); hava(d, t, 0.06, sonen(0.010), [suzgec('lp', 750, 0.7)], g * 1.6); for (let k = 0; k < 4; k++) modal(d, t + arasi(0.02, 0.12), seramik(arasi(420, 700), 0.02), 0.07 * g); });
      return duzle(yumusat(d, 1.6));
    }],
    elvur: [1, () => { const d = bos(0.45); hava(d, 0, 0.08, sonen(0.010), [suzgec('bp', 1000, 0.5)], 3); modal(d, 0, ahsap(96, 0.06), 1.4); for (let k = 0; k < 4; k++) hava(d, 0.012 + k * 0.009, 0.01, sonen(0.0016), [suzgec('bp', 2400, 1)], 0.8); return duzle(d); }],
    tirnak: [1, () => { const d = bos(1.5); for (let k = 0; k < 4; k++) { const g = gezgin(8), g2 = gezgin(8), f = arasi(70, 125); tutukKay(d, arasi(0, 0.05), 1.35, t => f * (0.7 + 0.9 * g() * 0.999), [[arasi(1700, 2300), 5, 1], [arasi(3000, 4200), 6, 0.8], [620, 4, 0.5]], t => Math.min(1, t / 0.08) * (0.3 + g2()) * Math.max(0, 1 - t / 1.35)); } return duzle(d); }],
    kanat: [1, () => { const d = bos(1.4); for (let t = 0; t < 1.25; t += arasi(0.060, 0.078)) { hava(d, t, 0.06, u => Math.pow(Math.sin(Math.PI * u / 0.06), 2), [suzgec('bp', arasi(320, 520), 0.8)], arasi(1.2, 2)); hava(d, t + 0.02, 0.02, sonen(0.004), [suzgec('bp', 1900, 0.8)], 0.6); } return duzle(d); }],
    yarasa: [2, () => { const d = bos(0.6); for (let k = 0; k < 6; k++) { const s = arasi(0.025, 0.05), f = arasi(6200, 8200), b = Math.floor(k * arasi(0.06, 0.09) * HZ), n = Math.floor(s * HZ); let p = 0; for (let i = 0; i < n && b + i < d.length; i++) { const u = i / n; p += f * (1.25 - 0.55 * u) / HZ; d[b + i] += Math.sin(PI2 * p) * Math.sin(Math.PI * u) * (0.6 + 0.5 * R()); } } return duzle(d); }],
    bocek: [1, () => { const d = bos(2.3); for (let k = 0; k < 520; k++) { const t = R() * 2.2; hava(d, t, 0.004, sonen(arasi(0.0004, 0.0011), 0.0002), [suzgec('bp', arasi(2600, 7500), 1.8)], arasi(0.15, 1) * Math.exp(-t * 0.5)); } return duzle(d); }],
    cizirti: [1, () => { const d = bos(1.2); for (let k = 0; k < 9; k++) { const t = R(), s = arasi(0.03, 0.12); hava(d, t, s, u => Math.sin(Math.PI * u / s), [suzgec('lp', 650, 0.7)], arasi(0.8, 2)); for (let j = 0; j < 6; j++) hava(d, t + R() * s, 0.004, sonen(0.0008), [suzgec('hp', 2500, 0.7)], arasi(0.2, 0.8)); } return duzle(d); }],
    sonus: [1, () => { const d = bos(0.6); hava(d, 0, 0.5, t => Math.exp(-t / 0.09), [suzgec('bp', 5200, 0.6)], 1); return duzle(d); }],
    gok: [3, () => {
      const d = bos(6), a = suzgec('lp', 170, 0.6), b = suzgec('lp', 1600, 0.6), c = suzgec('lp', 420, 0.6), g = gezgin(5), g2 = gezgin(15), dar = [0, arasi(0.25, 0.6), arasi(0.9, 1.6)];
      for (let i = 0; i < d.length; i++) { const t = i / HZ, x = R() * 2 - 1, u = g2(); let v = 0; for (const o of dar) if (t > o) v += Math.exp(-(t - o) / 0.55); const cat = Math.min(1, t / 0.004) * Math.exp(-t / 0.16); d[i] = a(x) * 3.4 * (0.25 + g()) * (v + 0.35) * Math.exp(-t / 2.2) * Math.min(1, t / 0.03) + c(x) * 1.3 * v * u * Math.exp(-t) + b(x) * cat * (0.4 + u) * 1.1; }
      return duzle(yumusat(d, 1.5));
    }],
    ruzgar: [1, () => {
      const d = bos(8.8), g = gezgin(0.45), g2 = gezgin(0.8), g3 = gezgin(2.4), h = suzgec('lp', 420, 0.6); let l1 = 0, b1 = 0, l2 = 0, b2 = 0;
      for (let i = 0; i < d.length; i++) { const x = R() * 2 - 1, u = g(), f1 = 2 * Math.sin(Math.PI * (240 + 300 * u + 40 * g3()) / HZ), f2 = 2 * Math.sin(Math.PI * (520 + 620 * u) / HZ); l1 += f1 * b1; b1 += f1 * (x * 0.10 - l1 - 0.10 * b1); l2 += f2 * b2; b2 += f2 * (x * 0.06 - l2 - 0.07 * b2); d[i] = (b1 + b2 * 0.42 * u) * (0.25 + 0.9 * g2()) + h(x) * 0.02 * (0.4 + u); }
      return dongule(duzle(d), 0.8);
    }],
    damla: [3, () => { const d = bos(0.4), f = arasi(900, 1500), n = Math.floor(0.09 * HZ); let p = 0; hava(d, 0, 0.004, sonen(0.001), [suzgec('bp', 4000, 0.8)], 0.5); for (let i = 0; i < n; i++) { const t = i / HZ; p += f * (1 + 6 * t) / HZ; d[i + 90] += Math.sin(PI2 * p) * Math.exp(-t / 0.018); } return duzle(d); }],
    kalp: [1, () => {
      const d = bos(0.6), at = (t0, g, f) => { const b = Math.floor(t0 * HZ), n = Math.floor(0.2 * HZ); let p = 0; for (let i = 0; i < n; i++) { const t = i / HZ; p += f * (1 + 0.6 * Math.exp(-t / 0.02)) / HZ; d[b + i] += Math.sin(PI2 * p) * Math.min(1, t / 0.008) * Math.exp(-t / 0.050) * g; } hava(d, t0, 0.08, sonen(0.016, 0.004), [suzgec('lp', 210, 0.8)], g * 2.2); };
      at(0, 1, 52); at(0.24, 0.72, 62); return duzle(yumusat(d, 1.8));
    }],
    tasdonus: [1, () => {
      const d = bos(3.7), g = gezgin(4), g2 = gezgin(22), a = suzgec('lp', 150, 0.8), b = suzgec('bp', 560, 0.7);
      for (let i = 0; i < d.length; i++) { const t = i / HZ, x = R() * 2 - 1, u = g(); d[i] = (a(x) * 4 * (0.5 + 0.6 * u) + b(x) * 0.9 * g2() * (0.3 + u)) * Math.min(1, t / 0.45) * Math.min(1, Math.max(0, 3.45 - t) / 0.4); }
      tutukKay(d, 0.2, 3.1, t => 26 + 9 * Math.sin(t * 0.95), [[92, 5, 2.2], [210, 6, 1.4], [640, 9, 0.7]], t => 0.9 * Math.sin(Math.PI * t / 3.1)); return duzle(yumusat(d, 1.5));
    }],
    dusus: [1, () => { const d = bos(0.7); modal(d, 0, ahsap(84, 0.07), 1.5); hava(d, 0, 0.14, sonen(0.028), [suzgec('lp', 520, 0.7)], 3); hava(d, 0.09, 0.4, t => Math.exp(-t / 0.10), [suzgec('bp', 1900, 0.7)], 0.7); return duzle(d); }],
    can: [1, () => { const d = bos(6); modal(d, 0, [[73, 1, 2.0], [146, 0.9, 1.6], [174.5, 0.8, 1.3], [221, 0.55, 1.0], [294, 0.6, 0.9], [441, 0.35, 0.6], [622, 0.25, 0.4], [913, 0.18, 0.25]]); hava(d, 0, 0.03, sonen(0.005), [suzgec('bp', 1200, 0.7)], 1); return duzle(d); }],
    kagit: [2, () => { const d = bos(0.4), g = gezgin(70); hava(d, 0, 0.34, t => Math.sin(Math.PI * Math.min(1, t / 0.34)) * (0.3 + g()), [suzgec('bp', 3400, 0.5)], 1); hava(d, 0.27, 0.03, sonen(0.004), [suzgec('bp', 1500, 0.7)], 1.4); return duzle(d); }],
  };

  // ================= Hafıza: her tarif bir kez hesaplanır =================
  const hazir = {}, hesapla = ad => (hazir[ad] ??= Array.from({ length: TARIF[ad][0] }, TARIF[ad][1]).map(d => ({ d, b: null })));
  // Oyun açılırken boş anlarda sırayla hesaplanır; ilk çalışta takılma olmaz
  const sirada = Object.keys(TARIF), bosta = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 60);
  (function hazirla() { const ad = sirada.shift(); if (ad) bosta(() => { hesapla(ad); hazirla(); }); })();

  // Tarayıcılar sesi ancak bir tıklamadan sonra çalar; motor ilk seste açılır.
  function motor() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ana = ctx.createGain(); ana.gain.value = acik && !susuk ? 0.9 : 0;
      const sik = ctx.createDynamicsCompressor(); sik.threshold.value = -14; sik.ratio.value = 5; sik.attack.value = 0.002; sik.release.value = 0.22;   // ani patlamalar kulak tırmalamasın
      ana.connect(sik); sik.connect(ctx.destination);
      // Taş mahzenin yankısı: önce duvardan seken ilk sesler, sonra kararan bir kuyruk
      const n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate, a = 0.75 * Math.exp(-t * 2.2) + 0.05; y += a * ((R() * 2 - 1) - y); d[i] = y * Math.exp(-t / 0.55) * Math.min(1, t / 0.012); } for (let j = 0; j < 9; j++) d[Math.floor(arasi(0.007, 0.06) * ctx.sampleRate)] += (R() < 0.5 ? -1 : 1) * arasi(0.25, 0.6); }
      const c = ctx.createConvolver(); c.buffer = ir; yanki = ctx.createGain(); yanki.gain.value = 0.9; yanki.connect(c); c.connect(ana);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tamponAl(ad) { const l = hesapla(ad), o = l[Math.floor(R() * l.length)]; if (!o.b) { o.b = ctx.createBuffer(1, o.d.length, HZ); o.b.getChannelData(0).set(o.d); } return o.b; }
  // pan: -1 sol kulak … 1 sağ kulak. yan: yankı miktarı (uzaktaki ses daha yankılı)
  function cal(ad, { seviye = 0.5, pan = 0, hiz = 1, gecikme = 0, yan = 0.25, sure = 0, dongu = false, kisik = 0, hedef = null } = {}) {
    if ((!acik || susuk) && !dongu) return null;
    const c = motor(), t = c.currentTime + gecikme, k = c.createBufferSource(), g = c.createGain(); k.buffer = tamponAl(ad); k.loop = dongu; k.playbackRate.value = hiz; let s = k;
    if (kisik) { const f = filtre('lowpass', kisik, 0.6); s.connect(f); s = f; }
    s.connect(g); g.gain.value = seviye; let p = g; if (c.createStereoPanner) { p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); }
    p.connect(hedef || ana); if (yan) { const y = c.createGain(); y.gain.value = yan; p.connect(y); y.connect(yanki); }
    k.start(t); if (sure) { g.gain.setValueAtTime(seviye, t + Math.max(0.01, sure - 0.18)); g.gain.linearRampToValueAtTime(0.0001, t + sure); k.stop(t + sure + 0.02); }
    return { k, g, p };
  }

  // ---------- Notalı sesler ----------
  function filtre(tip, frekans, q = 1) { const f = ctx.createBiquadFilter(); f.type = tip; f.frequency.value = frekans; f.Q.value = q; return f; }
  function ton(frekans, { gecikme = 0, sure = 0.3, tip = 'sine', seviye = 0.2, atak = 0.005 } = {}) {
    const c = motor(), t = c.currentTime + gecikme, o = c.createOscillator(), g = c.createGain(); o.type = tip; o.frequency.setValueAtTime(frekans, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(seviye, t + atak); g.gain.exponentialRampToValueAtTime(0.0001, t + sure); o.connect(g); g.connect(ana); const y = c.createGain(); y.gain.value = 0.4; g.connect(y); y.connect(yanki); o.start(t); o.stop(t + sure + 0.05);
  }
  function yavasDalga(parametre, hiz, derinlik) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hiz; g.gain.value = derinlik; o.connect(g); g.connect(parametre); o.start(); }

  // ================= Arka plan: rüzgâr + yerin altından gelen uğultu + ara sıra tuhaf sesler =================
  function ortamBaslat() {
    if (ortamBasladi) return; const c = motor(); ortamBasladi = true;
    ortamKazanc = c.createGain(); ortamKazanc.gain.value = 0.0001; ortamKazanc.connect(ana); ortamKazanc.gain.exponentialRampToValueAtTime(1, c.currentTime + 4);
    cal('ruzgar', { seviye: 0.20, dongu: true, yan: 0, hedef: ortamKazanc, pan: -0.35 }); cal('ruzgar', { seviye: 0.13, dongu: true, yan: 0, hiz: 0.71, hedef: ortamKazanc, pan: 0.45 });
    const alcak = filtre('lowpass', 150, 2), u = c.createGain(); u.gain.value = 0.085; alcak.connect(u); u.connect(ortamKazanc); [41.2, 41.9, 55.6, 58.3].forEach(f => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(alcak); o.start(); }); yavasDalga(alcak.frequency, 0.05, 70); yavasDalga(u.gain, 0.031, 0.04);
    const tiz = c.createGain(); tiz.gain.value = 0.0025; tiz.connect(ortamKazanc); [932, 987.8, 1318].forEach((f, k) => { const o = c.createOscillator(); o.frequency.value = f; yavasDalga(o.frequency, 3.3 + k, 5); o.connect(tiz); o.start(); }); yavasDalga(tiz.gain, 0.027, 0.0028);
    rastgeleOlay();
  }
  const damla = p => cal('damla', { seviye: 0.10, pan: p, yan: 1.1, hiz: arasi(0.85, 1.15) });
  function rastgeleOlay() {
    setTimeout(() => {
      const p = arasi(-0.9, 0.9);
      [() => { damla(p); if (R() < 0.6) setTimeout(() => damla(p), arasi(700, 1500)); }, () => damla(p), () => fisilti(p), () => kapi(p), () => cal('adim', { seviye: 0.10, pan: p, yan: 0.9 }), () => zincir(p, 0.10), () => cal('gok', { seviye: 0.10, hiz: 0.7, yan: 0.3, kisik: 300 }), () => cal('kabuk', { seviye: 0.08, pan: p, yan: 0.7 })][Math.floor(R() * 8)]();
      rastgeleOlay();
    }, 3500 + R() * 6500);
  }

  // Ortamı bir anlığına susturur: en korkunç an, sessizliktir
  function sessizlik(sure = 1.2) { if (!ortamKazanc) return; const t = ctx.currentTime, g = ortamKazanc.gain; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(g.value, 0.0001), t); g.linearRampToValueAtTime(0.02, t + 0.25); g.setValueAtTime(0.02, t + sure); g.linearRampToValueAtTime(1, t + sure + 1.5); }

  // ---------- Kalp atışı: bpm arttıkça hızlanır, 0 verilirse durur ----------
  function kalp(bpm) { kalpBpm = bpm; if (!bpm) { clearTimeout(kalpZamanlayici); kalpZamanlayici = null; } else if (!kalpZamanlayici) kalpDongu(); }
  function kalpDongu() { if (!kalpBpm) return; cal('kalp', { seviye: Math.min(0.95, 0.40 + kalpBpm / 280), hiz: Math.min(1.7, Math.max(1, kalpBpm / 95)), yan: 0.04 }); kalpZamanlayici = setTimeout(kalpDongu, 60000 / kalpBpm); }

  // ================= Oyun sesleri =================
  const vurus = (g = 0.8) => { cal('vurus', { seviye: 0.55 + 0.35 * g, hiz: arasi(0.93, 1.08), yan: 0.30 }); };
  const kirilma = () => { cal('kirilma', { seviye: 1, hiz: arasi(0.93, 1.05), yan: 0.42 }); cal('vurus', { seviye: 0.5, hiz: 0.75, yan: 0.2 }); };
  // Yere/masaya çarpan her parça, çarpma hızına göre ses çıkarır (fizik.js bildirir)
  let sonParca = 0, parcaSay = 0, sonTik = 0;
  function parca(guc, pan = 0, tur = 'seramik') {
    if (!ctx || guc < 0.03) return; const t = ctx.currentTime; if (t - sonParca > 0.05) { sonParca = t; parcaSay = 0; } if (++parcaSay > 4) return;
    if (tur === 'mum') cal('mum', { seviye: Math.min(0.5, guc * 1.5), pan, hiz: arasi(0.9, 1.2) });
    else if (tur === 'kemik') cal('kemik', { seviye: Math.min(0.7, guc * 1.6), pan, hiz: arasi(0.85, 1.1), yan: 0.4 });
    else cal(guc > 0.22 ? 'parca' : 'kiymik', { seviye: Math.min(0.5, 0.05 + guc * 0.9), pan, hiz: arasi(0.8, 1.35), yan: 0.32 });
  }
  function tik(guc, pan = 0) { if (!ctx || ctx.currentTime - sonTik < 0.035) return; sonTik = ctx.currentTime; cal('tik', { seviye: Math.min(0.5, 0.05 + guc * 0.55), pan, hiz: arasi(0.9, 1.15), yan: 0.3 }); }
  const hisirti = (sure = 1.2, pan = 0) => { cal('kabuk', { seviye: 0.42, pan, sure: Math.min(sure, 1.1), hiz: arasi(0.85, 1.05), yan: 0.25 }); };
  const tiss = (seviye = 0.35, sure = 1.4) => { cal('tislama', { seviye: Math.min(1, seviye * 1.25), sure: Math.min(2.2, sure + 0.1), hiz: arasi(0.92, 1.06), yan: 0.22 }); };
  const cingirak = (sure = 1, seviye = 1) => { cal('cingirak', { seviye: 0.42 * seviye, sure, dongu: true, hiz: arasi(0.94, 1.04), yan: 0.2 }); };
  // Sürünme: yılan hareket ettikçe sürekli çalar. surun(0) durdurur.
  let sur = null;
  function surun(v, pan = 0) {
    if (!ctx || (!v && !sur)) return; const t = ctx.currentTime; if (!sur) sur = cal('surunme', { seviye: 0, dongu: true, yan: 0.2 });
    if (sur.p.pan) sur.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.08); sur.g.gain.setTargetAtTime(Math.min(0.75, v * 0.55), t, 0.10); if (!v) { const s = sur; sur = null; s.k.stop(t + 0.7); }
  }
  const atlama = () => { cal('irkilme', { seviye: 1, yan: 0.35 }); cal('kukreme', { seviye: 1, yan: 0.25 }); };
  const ciglik = () => { cal('tislama', { seviye: 0.8, sure: 0.9, hiz: 1.2, gecikme: 0.02, yan: 0.2 }); cal('kukreme', { seviye: 0.6, hiz: 1.45, gecikme: 0.03, yan: 0.4 }); };
  const isirma = () => cal('isirma', { seviye: 0.95, hiz: arasi(0.9, 1.1), yan: 0.12 });
  const govdeDus = pan => cal('dusus', { seviye: 0.8, pan, yan: 0.3 });

  // ---------- Korku sesleri ----------
  const vurguSes = (g = 1) => cal('irkilme', { seviye: 0.85 * g, hiz: arasi(0.86, 1.12), yan: 0.35 });
  const hortlakCiglik = () => { cal('ciglik', { seviye: 0.95, hiz: arasi(0.92, 1.04), yan: 0.5 }); cal('irkilme', { seviye: 0.9, hiz: 0.9 }); };
  const nefesKulak = pan => cal('nefes', { seviye: 0.60, pan, hiz: arasi(0.85, 1), yan: 0.02 });
  const fisilti = (pan = 0) => { cal('fisilti', { seviye: 0.20, pan, hiz: arasi(0.85, 1.05), yan: 0.45 }); if (R() < 0.6) cal('fisilti', { seviye: 0.12, pan: -pan, hiz: 0.8, gecikme: 0.35, yan: 0.7 }); };
  const adimlar = (pan = 0) => { for (let k = 0; k < 5; k++) cal('adim', { seviye: 0.10 + k * 0.055, pan: pan * (1 - k * 0.12), gecikme: k * 0.62 + R() * 0.05, hiz: arasi(0.88, 1.05), yan: 0.7 - k * 0.08 }); };
  const kapi = (pan = 0) => cal('kapi', { seviye: 0.16, pan, hiz: arasi(0.75, 1.1), yan: 0.8 });
  const zincir = (pan = 0, s = 0.22) => cal('zincir', { seviye: s, pan, hiz: arasi(0.8, 1.05), yan: 0.5 });
  const masaAlti = () => cal('masaalti', { seviye: 0.85, hiz: arasi(0.9, 1.1), yan: 0.3 });
  const elVur = pan => cal('elvur', { seviye: 0.9, pan, yan: 0.3 });
  const tirnak = pan => cal('tirnak', { seviye: 0.5, pan, yan: 0.25 });
  const kanat = () => cal('kanat', { seviye: 0.7, yan: 0.25 });
  const yarasa = () => cal('yarasa', { seviye: 0.30, yan: 0.35 });
  const bocek = (sure = 2, pan = 0) => cal('bocek', { seviye: 0.5, pan, sure, yan: 0.12 });
  const fenerCizirti = () => cal('cizirti', { seviye: 0.5, yan: 0.3 });
  const mumSon = pan => cal('sonus', { seviye: 0.22, pan });
  const gokGurultusu = (gecikme = 0.25) => cal('gok', { seviye: 0.8, gecikme, hiz: arasi(0.85, 1.1), pan: arasi(-0.5, 0.2), yan: 0.4 });
  const ruzgarHamlesi = () => { if (!acik || susuk) return; const k = cal('ruzgar', { seviye: 0.0001, dongu: true, hiz: 1.35, yan: 0.2 }), t = ctx.currentTime; k.g.gain.setTargetAtTime(0.6, t, 0.4); k.g.gain.setTargetAtTime(0.0001, t + 1.3, 0.45); k.k.stop(t + 4); };
  const donus = () => cal('tasdonus', { seviye: 0.95, yan: 0.3 });

  // ---------- Ekran sesleri ----------
  const rahatlama = () => cal('verme', { seviye: 0.34, yan: 0.1 });                                 // "oh be": titrek bir nefes veriş
  const eleme = () => { cal('can', { seviye: 0.9, yan: 0.6 }); cal('can', { seviye: 0.7, gecikme: 1.7, hiz: 0.94, yan: 0.6 }); };
  const secim = () => cal('tik', { seviye: 0.22, hiz: 1.3, yan: 0.15 });
  const yerlestir = () => { cal('tik', { seviye: 0.35, yan: 0.2 }); cal('kabuk', { seviye: 0.28, sure: 0.5, gecikme: 0.05 }); };
  const kazanma = () => { cal('can', { seviye: 0.5, hiz: 1.335, yan: 0.6 }); [110, 164.8, 220, 261.6].forEach((f, k) => ton(f, { gecikme: k * 0.25, sure: 3, seviye: 0.10, tip: 'triangle', atak: 0.05 })); };
  const kartCek = () => cal('kagit', { seviye: 0.5, yan: 0.1 });
  const iyiKart = () => [392, 523.3, 659.3].forEach((f, k) => ton(f, { gecikme: k * 0.08, sure: 1.1, seviye: 0.06, tip: 'triangle' }));
  const kotuKart = () => { cal('can', { seviye: 0.75, hiz: 0.8, yan: 0.5 }); cal('gok', { seviye: 0.3, hiz: 0.8, kisik: 400 }); };

  // Lanetli Sıra kartında çalan gerilim müziği: yavaşça tizleşen, titreyen yaylı sesi
  let gerilimDugum = null;
  function gerilim(ac) {
    const c = motor();
    const t = c.currentTime;
    if (ac && !gerilimDugum) {
      const g = c.createGain();
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.16, t + 1.5);
      g.connect(ana);
      const f = filtre('lowpass', 900, 2);
      f.connect(g);
      const titresim = c.createGain();
      titresim.gain.value = 0.6;
      titresim.connect(f);
      const osclar = [110, 116.5, 220.5, 466].map(fr => {
        const o = c.createOscillator();
        o.type = fr > 400 ? 'sine' : 'sawtooth';
        o.frequency.setValueAtTime(fr, t);
        o.frequency.linearRampToValueAtTime(fr * 1.6, t + 25);
        o.connect(titresim);
        o.start(t);
        return o;
      });
      const lfo = c.createOscillator();
      lfo.frequency.value = 7;
      const lg = c.createGain();
      lg.gain.value = 0.4;
      lfo.connect(lg);
      lg.connect(titresim.gain);
      lfo.start(t);
      osclar.push(lfo);
      gerilimDugum = { g, osclar };
    } else if (!ac && gerilimDugum) {
      const { g, osclar } = gerilimDugum;
      gerilimDugum = null;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 1.2);
      osclar.forEach(o => o.stop(t + 1.3));
    }
  }

  // ---------- 🎙️ Oyuncunun kendi yılan sesi ----------
  // Mikrofondan kısa bir kayıt alınır: 16 kHz, tek kanal, 16 bit. Böyle ham sayılar olarak
  // tutulunca Android ve iPhone arasında "bu ses biçimini açamıyorum" sorunu çıkmaz.
  const KAYIT_ORANI = 16000;
  async function kaydet(saniye = 2) {
    const c = motor();
    const akis = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    });
    const kaynak = c.createMediaStreamSource(akis);
    const isleyici = c.createScriptProcessor(4096, 1, 1);
    const parcalar = [];
    isleyici.onaudioprocess = e => parcalar.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    const sessiz = c.createGain();  // kayıt sırasında hoparlörden geri çalmasın
    sessiz.gain.value = 0;
    kaynak.connect(isleyici);
    isleyici.connect(sessiz);
    sessiz.connect(c.destination);
    await new Promise(coz => setTimeout(coz, saniye * 1000));
    isleyici.disconnect();
    kaynak.disconnect();
    sessiz.disconnect();
    akis.getTracks().forEach(t => t.stop());

    // Parçaları birleştir, 16 kHz'e indir ve sesi olabildiğince yükselt
    const toplam = parcalar.reduce((a, p) => a + p.length, 0);
    const ham = new Float32Array(toplam);
    let yer = 0;
    parcalar.forEach(p => {
      ham.set(p, yer);
      yer += p.length;
    });
    let tepe = 0.0001;
    for (const x of ham) tepe = Math.max(tepe, Math.abs(x));
    const kazanc = Math.min(10, 0.95 / tepe);
    const oran = c.sampleRate / KAYIT_ORANI;
    const veri = new Int16Array(Math.floor(toplam / oran));
    for (let i = 0; i < veri.length; i++) {
      const a = Math.floor(i * oran), b = Math.max(a + 1, Math.floor((i + 1) * oran));
      let s = 0;
      for (let j = a; j < b; j++) s += ham[j];
      veri[i] = Math.max(-1, Math.min(1, (s / (b - a)) * kazanc)) * 32767;
    }
    return { oran: KAYIT_ORANI, veri };
  }

  // Kayıt 5 farklı şekilde çalınabilir
  const EFEKTLER = [
    { ad: 'normal', hiz: 1 },
    { ad: 'hızlı', hiz: 1.8 },
    { ad: 'yavaş', hiz: 0.55 },
    { ad: 'ince', hiz: 1.35, filtre: ['highpass', 700] },
    { ad: 'kalın', hiz: 0.72, filtre: ['lowpass', 900], bozuk: true },
  ];

  function kayitCal(kayit, efektNo = 0, { gecikme = 0, seviye = 1 } = {}) {
    if (!kayit?.veri?.length) return;
    const c = motor();
    const tampon = c.createBuffer(1, kayit.veri.length, kayit.oran);
    const kanal = tampon.getChannelData(0);
    for (let i = 0; i < kayit.veri.length; i++) kanal[i] = kayit.veri[i] / 32768;
    const kaynak = c.createBufferSource();
    kaynak.buffer = tampon;
    const efekt = EFEKTLER[efektNo % EFEKTLER.length];
    kaynak.playbackRate.value = efekt.hiz;
    let son = kaynak;
    if (efekt.filtre) {
      const f = filtre(efekt.filtre[0], efekt.filtre[1], 0.8);
      son.connect(f);
      son = f;
    }
    if (efekt.bozuk) {  // hafif cızırtı: canavar gibi
      const bozucu = c.createWaveShaper();
      const egri = new Float32Array(256);
      for (let i = 0; i < 256; i++) egri[i] = Math.tanh((i / 128 - 1) * 3);
      bozucu.curve = egri;
      son.connect(bozucu);
      son = bozucu;
    }
    const g = c.createGain();
    g.gain.value = seviye;
    son.connect(g);
    g.connect(ana);
    kaynak.start(c.currentTime + gecikme);
  }

  function seviyeyiAyarla() { if (ana) ana.gain.setTargetAtTime(acik && !susuk ? 0.9 : 0, ctx.currentTime, 0.05); }
  function acKapa() { acik = !acik; try { localStorage.setItem(ANAHTAR, acik ? 'acik' : 'kapali'); } catch (e) { /* hatırlanmasa da olur */ } seviyeyiAyarla(); return acik; }
  // Geçici susturma (online oyuna geri dönerken kaçırılan hamleler sessizce oynatılır)
  function sustur(evet) { susuk = evet; if (!evet) kalp(0); seviyeyiAyarla(); }

  return {
    donus, gokGurultusu, ruzgarHamlesi, ciglik, isirma, ortamBaslat, sessizlik, kalp, vurus, kirilma, hisirti, tiss, cingirak,
    atlama, rahatlama, eleme, secim, yerlestir, kazanma, acKapa, gerilim, kartCek, iyiKart, kotuKart, sustur, kaydet, kayitCal,
    parca, tik, surun, govdeDus, vurguSes, hortlakCiglik, nefesKulak, fisilti, adimlar, kapi, zincir, masaAlti, elVur, tirnak, kanat, yarasa, bocek, fenerCizirti, mumSon,
    EFEKT_ADLARI: EFEKTLER.map(e => e.ad),
    get acik() { return acik; },
    TARIF, hesapla,   // sesleri ayrıca denetleyebilmek için
  };
})();
