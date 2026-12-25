// =============================================================
// Lanetli Vazolar - MALZEMELER (taş, ahşap, seramik, çelik, kemik, kumaş)
// Hiç resim dosyası yok: her yüzey açılışta ekran kartında hesaplanır. Her malzeme iki dokudan oluşur:
//   map       = renk (rgb) + pürüzlülük (alfa)
//   normalMap = yüzey eğimi (rg) + oyuk karartması (b) + ek maske (a)
// =============================================================

const Doku = (() => {
  const T = THREE;

  const KUTUPHANE = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tY; uniform vec2 zPx, zGuc; uniform float zAO, zTur;
#define PI 3.14159265
float h12( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec2 h22( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
float gur( vec2 p, vec2 n ) { vec2 i = floor( p ), f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
	return mix( mix( h12( mod( i, n ) ), h12( mod( i + vec2( 1, 0 ), n ) ), u.x ), mix( h12( mod( i + vec2( 0, 1 ), n ) ), h12( mod( i + 1.0, n ) ), u.x ), u.y ); }
float gk( vec2 uv, vec2 f, float t ) { return gur( uv * f + floor( t * 7.0 ), f ); }
float fbm( vec2 uv, vec2 f, int o, float t ) { float s = 0.0, a = 0.5, w = 0.0; for ( int i = 0; i < 8; i ++ ) { if ( i >= o ) break; s += a * gk( uv, f, t + float( i ) * 3.7 ); w += a; f *= 2.0; a *= 0.5; } return s / w; }
float sirt( vec2 uv, vec2 f, int o, float t ) { float s = 0.0, a = 0.5, w = 0.0; for ( int i = 0; i < 8; i ++ ) { if ( i >= o ) break; float n = 1.0 - abs( gk( uv, f, t + float( i ) * 5.1 ) * 2.0 - 1.0 ); s += a * n * n; w += a; f *= 2.0; a *= 0.5; } return s / w; }
vec4 vor( vec2 uv, vec2 f, float t ) { vec2 p = uv * f, i = floor( p ), r = fract( p ); float d1 = 9.0, d2 = 9.0, id = 0.0;
	for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 g = vec2( x, y ), c = mod( i + g, f ) + t * 13.7, o = h22( c ), v = g + o - r; float d = length( v ); if ( d < d1 ) { d2 = d1; d1 = d; id = h12( c + 7.7 ); } else if ( d < d2 ) d2 = d; }
	return vec4( d1, d2, id, 0.0 ); }
vec3 R( float r, float g, float b ) { return pow( vec3( r, g, b ) / 255.0, vec3( 2.2 ) ); }
float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
float ss( float a, float b, float x ) { return smoothstep( a, b, x ); }
`;

  // Vazo süslemeleri. u.x = çevre (0-1), u.y = yükseklik (0 dip, 1 ağız). Dönen: x = boya maskesi, y = ikinci boya, z = kabartma
  const SERAMIK_Y = /* glsl */`
float bant( float y, float a, float b ) { return ss( a - 0.003, a + 0.003, y ) * ss( b + 0.003, b - 0.003, y ); }
float meander( vec2 q ) { vec2 f = fract( q ) * 8.0; vec2 i = floor( f ); float k = 0.0;
	if ( i.y == 0.0 || ( i.y == 7.0 && i.x < 7.0 ) ) k = 1.0; if ( i.x == 0.0 && i.y > 0.0 ) k = 1.0; if ( i.x == 6.0 && i.y > 1.0 ) k = 1.0; if ( i.y == 2.0 && i.x > 1.0 && i.x < 7.0 ) k = 1.0; if ( i.x == 2.0 && i.y > 1.0 && i.y < 6.0 ) k = 1.0; if ( i.y == 5.0 && i.x > 1.0 && i.x < 5.0 ) k = 1.0; if ( i.x == 4.0 && i.y > 3.0 && i.y < 6.0 ) k = 1.0; return k; }
vec3 desen( vec2 u ) {
	vec2 w = u + ( vec2( gk( u, vec2( 24.0, 16.0 ), 3.0 ), gk( u, vec2( 24.0, 16.0 ), 4.0 ) ) - 0.5 ) * 0.006; float y = w.y, a = 0.0, b = 0.0, k = 0.0;
if ( DESEN == 0 ) {
	a = bant( y, 0.80, 0.83 ) + bant( y, 0.40, 0.42 ) + bant( y, 0.36, 0.37 ) + bant( y, 0.70, 0.715 );
	float z = abs( fract( w.x * 14.0 ) - 0.5 ) * 0.16; a += bant( y - z, 0.50, 0.525 ) + bant( y - z, 0.55, 0.562 );
	vec2 n = vec2( fract( w.x * 28.0 ) - 0.5, ( y - 0.46 ) * 40.0 ); a += ss( 0.32, 0.24, length( n * vec2( 1.0, 0.5 ) ) );
} else if ( DESEN == 1 ) {
	a = 1.0 - bant( y, 0.52, 0.72 ) - bant( y, 0.30, 0.315 ) - bant( y, 0.335, 0.345 ) - bant( y, 0.0, 0.07 );
	float m = bant( y, 0.555, 0.685 ) * meander( vec2( w.x * 12.0, ( y - 0.555 ) / 0.13 ) ); a = max( a, m ); a = max( a, bant( y, 0.532, 0.540 ) + bant( y, 0.700, 0.708 ) );
	float dil = bant( y, 0.07, 0.24 ) * ss( 0.30, 0.24, abs( fract( w.x * 22.0 ) - 0.5 ) + ss( 0.18, 0.24, y ) * 0.3 ); a -= dil * 0.0; b = bant( y, 0.80, 0.90 ) * ss( 0.36, 0.28, length( vec2( fract( w.x * 20.0 ) - 0.5, ( y - 0.85 ) * 9.0 ) ) );
} else if ( DESEN == 2 ) {
	float ak = fbm( vec2( u.x, 0.3 ), vec2( 14.0, 1.0 ), 4, 5.0 ); float sin1 = 0.16 + ak * 0.34; a = ss( sin1 - 0.01, sin1 + 0.012, y + ( gk( u, vec2( 40.0, 6.0 ), 6.0 ) - 0.5 ) * 0.03 );
	k = a * ss( sin1 + 0.05, sin1 + 0.005, y ) * 1.4; b = bant( y, 0.62, 0.635 ) + bant( y, 0.74, 0.755 );
} else if ( DESEN == 3 ) {
	a = 1.0 - ss( 0.10, 0.09, y ); vec2 q = vec2( fract( w.x * 8.0 ) - 0.5, ( y - 0.50 ) * 4.6 ); float r = length( q ), t = atan( q.y, q.x );
	b = bant( r, 0.10, 0.10 + 0.25 * abs( cos( t * 3.0 ) ) ) * step( 0.14, abs( sin( t * 3.0 + 1.57 ) ) ) + ss( 0.075, 0.06, r );
	vec2 q2 = vec2( fract( w.x * 8.0 + 0.5 ) - 0.5, ( y - 0.50 ) * 4.6 ); b += ss( 0.03, 0.015, abs( q2.x - sin( q2.y * 5.0 ) * 0.10 ) ) * step( abs( q2.y ), 0.62 ) + ss( 0.06, 0.05, length( vec2( abs( q2.x ) - 0.13, abs( q2.y ) - 0.28 ) * vec2( 1.0, 0.6 ) ) );
	b += bant( y, 0.33, 0.345 ) + bant( y, 0.665, 0.68 ) + bant( y, 0.80, 0.83 ) + bant( y, 0.13, 0.15 ) + bant( y, 0.70, 0.78 ) * step( 0.5, fract( w.x * 40.0 + y * 10.0 ) );
} else if ( DESEN == 4 ) {
	vec2 q = vec2( fract( w.x * 6.0 ) - 0.5, ( y - 0.54 ) * 5.0 ); float r = length( q ), t = atan( q.y, q.x ); float sp = abs( fract( r * 7.0 - t / 6.2831853 ) - 0.5 );
	k = - ss( 0.40, 0.48, sp ) * step( r, 0.42 ) - bant( y, 0.42, 0.428 ) * 1.0 - bant( y, 0.655, 0.663 ) - bant( y, 0.39, 0.395 ) - bant( y, 0.18, 0.36 ) * ss( 0.40, 0.47, abs( fract( w.x * 30.0 ) - 0.5 ) );
} else if ( DESEN == 5 ) {
	float f = w.x * 5.0 * 6.2831853, yl = 0.53 + sin( f ) * 0.055; float ka = 0.030 * ( 0.75 + 0.25 * sin( w.x * 6.2831853 + 1.0 ) ); a = ss( ka, ka - 0.006, abs( y - yl ) ); b = a * ss( 0.30, 0.22, length( vec2( fract( w.x * 60.0 ) - 0.5, ( y - yl ) * 22.0 ) ) );
	a += bant( y, 0.40, 0.43 ) + bant( y, 0.64, 0.67 ) + bant( y, 0.84, 1.0 ) + bant( y, 0.0, 0.10 ) + bant( y, 0.69, 0.75 ) * step( abs( fract( w.x * 36.0 ) - 0.5 ), ( y - 0.69 ) * 8.0 );
} else if ( DESEN == 6 ) {
	float ak = fbm( vec2( u.x, 0.7 ), vec2( 10.0, 1.0 ), 4, 15.0 ); a = ss( 0.42 - ak * 0.5, 0.45 - ak * 0.5, y ); k = - ss( 0.36, 0.46, abs( fract( y * 26.0 ) - 0.5 ) ) * 0.4 * bant( y, 0.30, 0.78 ); b = ss( 0.72, 0.80, y + ( ak - 0.5 ) * 0.2 );
} else {
	float s1 = abs( fract( y * 3.0 ) - 0.5 ); k = bant( fract( y * 3.0 ), 0.42, 0.58 ) * ( 0.5 + 0.7 * sqrt( abs( sin( ( w.x * 46.0 + y * 30.0 ) * PI ) ) ) ) * step( 0.28, y ) * step( y, 0.86 ); a = 0.0;
}
	return vec3( sat( a ), sat( b ), k ); }
vec4 y( vec2 u ) {
	vec3 d = desen( u ); float asin = fbm( u, vec2( 10.0, 7.0 ), 6, 20.0 ); float sil = ss( 0.60, 0.70, asin + ( gk( u, vec2( 90.0, 60.0 ), 21.0 ) - 0.5 ) * 0.18 );
	vec4 v = vor( u, vec2( 60.0, 40.0 ), 22.0 ); float cukur = ss( 0.34, 0.08, v.x ) * step( 0.86, v.z );
	float h = sin( u.y * 190.0 + gk( u, vec2( 3.0, 9.0 ), 5.0 ) * 6.0 ) * 0.00035 + fbm( u, vec2( 8.0, 6.0 ), 5, 6.0 ) * 0.004 + fbm( u, vec2( 140.0, 90.0 ), 3, 7.0 ) * 0.0008;
	h += d.z * 0.0028 + max( d.x, d.y ) * ( 1.0 - sil ) * 0.0005 - cukur * 0.0022;
	return vec4( h, d.x * ( 1.0 - sil ), d.y * ( 1.0 - sil ), max( sil * 0.7, cukur ) ); }`;
  const SERAMIK_B = /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) {
	float n = fbm( u, vec2( 6.0, 4.0 ), 6, 9.0 ), i = gk( u, vec2( 320.0, 220.0 ), 10.0 ), le = ss( 0.50, 0.74, fbm( u, vec2( 4.0, 3.0 ), 6, 12.0 ) );
	vec3 kil = mix( R( 146.0, 82.0, 50.0 ), R( 196.0, 126.0, 82.0 ), n ); vec3 b1 = R( 34.0, 24.0, 20.0 ), b2 = R( 226.0, 208.0, 172.0 ); float p1 = 0.62, p2 = 0.7, pk = 0.88;
if ( DESEN == 1 ) {
	kil = mix( R( 176.0, 98.0, 52.0 ), R( 206.0, 132.0, 78.0 ), n ); b1 = R( 20.0, 18.0, 20.0 ); b2 = R( 176.0, 104.0, 60.0 ); p1 = 0.24; p2 = 0.75;
} else if ( DESEN == 2 ) {
	b1 = mix( R( 18.0, 96.0, 104.0 ), R( 62.0, 156.0, 150.0 ), n ); b2 = R( 16.0, 40.0, 54.0 ); p1 = 0.14; p2 = 0.16;
} else if ( DESEN == 3 ) {
	b1 = mix( R( 206.0, 204.0, 192.0 ), R( 230.0, 228.0, 216.0 ), n ); b2 = mix( R( 22.0, 42.0, 112.0 ), R( 44.0, 78.0, 152.0 ), n ); p1 = 0.17; p2 = 0.17;
} else if ( DESEN == 4 ) {
	kil = mix( R( 74.0, 70.0, 68.0 ), R( 122.0, 114.0, 106.0 ), n ); pk = 0.72;
} else if ( DESEN == 5 ) {
	kil = mix( R( 188.0, 142.0, 88.0 ), R( 216.0, 178.0, 122.0 ), n ); b1 = R( 98.0, 26.0, 18.0 ); b2 = R( 224.0, 196.0, 140.0 ); p1 = 0.5;
} else if ( DESEN == 6 ) {
	b1 = mix( R( 42.0, 62.0, 26.0 ), R( 104.0, 116.0, 44.0 ), n ); b2 = R( 88.0, 48.0, 16.0 ); p1 = 0.13; p2 = 0.15;
}
	c = mix( kil, b1, h.y ); c = mix( c, b2, h.z ); p = mix( mix( pk, p1, h.y ), p2, h.z );
if ( DESEN == 2 || DESEN == 3 || DESEN == 6 ) {
	{ vec4 v = vor( u + ( n - 0.5 ) * 0.01, vec2( 34.0, 24.0 ), 30.0 ), v2 = vor( u, vec2( 84.0, 58.0 ), 31.0 ); float kc = max( ss( 0.045, 0.0, v.y - v.x ), ss( 0.05, 0.0, v2.y - v2.x ) * 0.45 ) * max( h.y, h.z ); c = mix( c, R( 52.0, 36.0, 24.0 ), kc * 0.7 ); p += kc * 0.4; }
}
	c *= 0.84 + 0.30 * i; c *= 1.0 - 0.38 * h.w * step( 0.71, h.w ); c = mix( c, R( 62.0, 48.0, 36.0 ), le * 0.45 ); p = mix( p, 0.92, le * 0.6 );
	float dip = ss( 0.20, 0.0, u.y + ( n - 0.5 ) * 0.15 ); c = mix( c, R( 58.0, 46.0, 36.0 ), dip * 0.65 ); p = mix( p, 0.95, dip );
	e = max( h.y, h.z ); }`;

  // y(): yükseklik (metre) + 3 yardımcı maske.   b(): renk, pürüz, ek
  const TARIF = {
    // ----- Mahzen duvarı: kaba kesme taş, nemli harç, yosun -----
    duvar: { olcek: [3.2, 3.2], boy: 1, ao: 6, y: /* glsl */`
vec4 y( vec2 u ) {
	vec2 p = u * vec2( 5.0, 9.0 ); p.y += ( gk( u, vec2( 5.0, 9.0 ), 1.0 ) - 0.5 ) * 0.14; float s = floor( p.y ), sm = mod( s, 9.0 ), kx = p.x + h12( vec2( sm, 5.0 ) ) * 0.8 + mod( sm, 2.0 ) * 0.5, i = mod( floor( kx ), 5.0 ); vec2 f = vec2( fract( kx ), fract( p.y ) );
	float id = h12( vec2( i, sm ) + 3.0 ); float d = min( min( f.x, 1.0 - f.x ) * 0.64, min( f.y, 1.0 - f.y ) * 0.355 ); float n = fbm( u, vec2( 20.0 ), 6, 2.0 ); d += ( n - 0.5 ) * 0.05;
	float t = ss( 0.008, 0.028, d ), yv = ss( 0.0, 0.10, d );
	float yuz = sirt( u + id, vec2( 11.0, 9.0 ), 5, 4.0 + floor( id * 5.0 ) );
	return vec4( t * 0.022 + yv * 0.022 + ( id - 0.5 ) * 0.022 * t + yuz * 0.020 * t + n * 0.010 + fbm( u, vec2( 90.0 ), 3, 3.0 ) * 0.004, t, id, yuz ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) {
	float n = fbm( u, vec2( 5.0 ), 6, 11.0 ), k = fbm( u, vec2( 4.0 ), 6, 13.0 ), i = gk( u, vec2( 280.0 ), 14.0 );
	c = mix( R( 74.0, 68.0, 62.0 ), R( 134.0, 124.0, 110.0 ), sat( n * 0.6 + ( h.z - 0.5 ) * 0.6 + h.w * 0.35 ) ); c = mix( R( 58.0, 52.0, 46.0 ), c, h.y );
	float yos = ss( 0.52, 0.72, k ) * ( 1.0 - 0.6 * h.w ); c = mix( c, R( 44.0, 52.0, 30.0 ), yos * 0.55 ); float nem = ss( 0.50, 0.64, fbm( u, vec2( 9.0, 2.0 ), 5, 15.0 ) ); c *= 1.0 - nem * 0.38; c *= 0.82 + 0.34 * i;
	p = mix( 0.92, 0.42, nem * 0.8 ); e = yos; }` },

    // ----- Zemin: aşınmış, ıslak kaldırım taşı -----
    zemin: { olcek: [3.6, 3.6], boy: 1, ao: 6, y: /* glsl */`
vec4 y( vec2 u ) {
	vec2 w = u + ( vec2( gk( u, vec2( 7.0 ), 1.0 ), gk( u, vec2( 7.0 ), 2.0 ) ) - 0.5 ) * 0.03; vec4 v = vor( w, vec2( 6.0 ), 3.0 ); float k = v.y - v.x; float n = fbm( u, vec2( 18.0 ), 6, 5.0 );
	k += ( n - 0.5 ) * 0.10; float t = ss( 0.03, 0.12, k ), ku = ss( 0.0, 0.45, k );
	return vec4( t * 0.016 + ku * 0.012 + ( v.z - 0.5 ) * 0.018 * t + n * 0.010 + fbm( u, vec2( 80.0 ), 3, 6.0 ) * 0.003, t, v.z, n ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) {
	float n = fbm( u, vec2( 5.0 ), 6, 11.0 ), i = gk( u, vec2( 300.0 ), 14.0 ), sis = ss( 0.46, 0.60, fbm( u, vec2( 3.0 ), 5, 15.0 ) );
	c = mix( R( 62.0, 58.0, 54.0 ), R( 116.0, 108.0, 98.0 ), sat( n * 0.7 + ( h.z - 0.5 ) * 0.5 + 0.1 ) ); c = mix( R( 34.0, 30.0, 26.0 ), c, h.y ); c *= 0.8 + 0.36 * i; c *= 1.0 - 0.45 * sis; p = mix( 0.88, 0.22, sis * ( 0.6 + 0.4 * ( 1.0 - h.y ) ) ); e = sis; }` },

    // ----- Masa: yüzlerce yıllık meşe kalaslar -----
    masa: { olcek: [3.2, 3.2], boy: 2, ao: 5, y: /* glsl */`
vec4 y( vec2 u ) {
	float k = u.x * 9.0, id = floor( k ), f = fract( k ); float ek = h12( vec2( id, 3.0 ) ), uy = u.y + ek; float yk = fract( uy ), bo = min( yk, 1.0 - yk ) * 3.2;
	float d = min( min( f, 1.0 - f ) * 0.355, bo ); float eg = gk( u, vec2( 9.0, 6.0 ), 1.0 ); float t = ss( 0.003, 0.010 + 0.008 * eg, d );
	vec2 q = vec2( u.x + ek * 3.0, u.y ); vec4 bk = vor( q, vec2( 9.0, 5.0 ), 2.0 ); float bud = exp( - bk.x * bk.x * 42.0 ) * step( 0.80, bk.z );
	float s = ( fbm( q, vec2( 9.0, 2.0 ), 4, 4.0 ) - 0.5 ) * 0.045 + bud * 0.012; float hal = 0.5 + 0.5 * sin( ( u.x + s ) * 6.2831853 * 72.0 ); hal = pow( hal, 1.5 );
	float lif = fbm( vec2( u.x + s * 0.3, u.y ), vec2( 230.0, 7.0 ), 4, 5.0 ); float cat = ss( 0.035, 0.0, abs( gk( vec2( u.x + s * 0.5, u.y ), vec2( 54.0, 5.0 ), 6.0 ) - 0.5 ) ) * ss( 0.52, 0.72, gk( u, vec2( 14.0, 6.0 ), 7.0 ) );
	float cz = 0.0; for ( int j = 0; j < 4; j ++ ) { float a = float( j ) * 0.7 + 0.3; vec2 r = vec2( floor( cos( a ) * 4.0 + 0.5 ), floor( sin( a ) * 4.0 + 0.5 ) ); float cc = gk( vec2( dot( u, r ), dot( u, r.yx * vec2( -1.0, 1.0 ) ) ), vec2( 90.0, 4.0 ), 30.0 + float( j ) ); cz += ss( 0.93, 0.99, cc ); }
	float gocuk = ss( 0.30, 0.05, vor( u, vec2( 22.0 ), 40.0 ).x ) * step( 0.90, vor( u, vec2( 22.0 ), 40.0 ).z );
	return vec4( t * 0.012 + ( ek - 0.5 ) * 0.005 * t + hal * 0.0011 + lif * 0.0032 - cat * 0.008 - cz * 0.0016 - gocuk * 0.004, t, max( cat, bud * 0.75 ), hal * 0.4 + lif * 0.6 ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) {
	float id = floor( u.x * 9.0 ), n = fbm( u, vec2( 5.0 ), 6, 11.0 ), i = gk( u, vec2( 340.0, 20.0 ), 12.0 ), r = h12( vec2( id, 9.0 ) );
	c = mix( R( 62.0, 38.0, 22.0 ), R( 136.0, 92.0, 56.0 ), sat( h.w * 0.95 - 0.12 + ( r - 0.5 ) * 0.4 ) ); c *= 0.70 + 0.55 * n; c *= 0.84 + 0.32 * i; c *= 1.0 - 0.72 * h.z; c = mix( R( 9.0, 6.0, 4.0 ), c, h.y );
	float kir = ss( 0.50, 0.70, fbm( u, vec2( 6.0 ), 6, 16.0 ) ), kan = ss( 0.665, 0.70, fbm( u, vec2( 4.0 ), 5, 19.0 ) + ( n - 0.5 ) * 0.1 ); c *= 1.0 - 0.45 * kir; c = mix( c, R( 34.0, 9.0, 7.0 ), kan * 0.75 );
	p = mix( 0.52 + 0.26 * h.w, 0.80, kir ); p = mix( p, 0.34, kan ); p = mix( 0.95, p, h.y ); e = kan; }` },

    // ----- Ahşap sap (damar v yönünde) -----
    ahsap: { olcek: [0.5, 1], boy: 0.5, ao: 4, y: /* glsl */`
vec4 y( vec2 u ) { float s = ( fbm( u, vec2( 3.0, 1.0 ), 4, 2.0 ) - 0.5 ) * 0.2, hal = pow( 0.5 + 0.5 * sin( ( u.x + s ) * 2.0 * PI * 11.0 ), 1.6 ), lif = fbm( u, vec2( 90.0, 5.0 ), 4, 3.0 ); float cat = ss( 0.03, 0.0, abs( gk( u, vec2( 13.0, 2.0 ), 5.0 ) - 0.5 ) ) * ss( 0.5, 0.7, gk( u, vec2( 6.0, 3.0 ), 6.0 ) );
	return vec4( hal * 0.0008 + lif * 0.0014 - cat * 0.003, hal, cat, lif ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) { float n = fbm( u, vec2( 4.0, 2.0 ), 5, 9.0 ); c = mix( R( 96.0, 60.0, 34.0 ), R( 176.0, 126.0, 80.0 ), sat( h.y * 0.4 + h.w * 0.8 - 0.1 ) ) * ( 0.7 + 0.5 * n ); c *= 1.0 - 0.7 * h.z; p = 0.42 + 0.3 * h.w; e = h.z; }` },

    // ----- Demir / çelik; ek = pas maskesi -----
    metal: { olcek: [0.6, 0.6], boy: 0.5, ao: 1, y: /* glsl */`
vec4 y( vec2 u ) { float cz = 0.0; for ( int i = 0; i < 4; i ++ ) { float t = float( i ); vec2 q = i < 2 ? u : u.yx; cz += pow( gk( q, vec2( 5.0 + t, 130.0 + 40.0 * t ), 40.0 + t ), 14.0 ); }
	vec4 d = vor( u, vec2( 13.0 ), 1.0 ); float ez = ss( 0.42, 0.0, d.x ) * step( 0.7, d.z ), ps = fbm( u, vec2( 6.0 ), 7, 2.0 ), pas = sat( ps * 1.6 - 0.46 + ( fbm( u, vec2( 40.0 ), 4, 3.0 ) - 0.5 ) * 0.8 );
	return vec4( - cz * 0.0003 - ez * 0.0010 + pas * fbm( u, vec2( 60.0 ), 3, 4.0 ) * 0.0010, sat( cz ), pas, ps ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) { float n = fbm( u, vec2( 5.0 ), 6, 7.0 ); c = vec3( 0.72 + 0.3 * n ) * ( 1.0 - 0.2 * h.y ); p = 0.34 + 0.34 * n - 0.10 * h.y; e = h.z; }` },

    // ----- Kemik: gözenekli, lekeli -----
    kemik: { olcek: [0.4, 0.4], boy: 0.5, ao: 5, y: /* glsl */`
vec4 y( vec2 u ) { vec4 v = vor( u, vec2( 118.0 ), 1.0 ); float g = ss( 0.42, 0.08, v.x ) * step( 0.45, v.z ) * ss( 0.50, 0.68, fbm( u, vec2( 7.0 ), 4, 2.0 ) ); float ct = ss( 0.018, 0.0, abs( fbm( u, vec2( 4.0 ), 6, 3.0 ) - 0.5 ) ) * ss( 0.45, 0.6, gk( u, vec2( 5.0 ), 4.0 ) );
	return vec4( fbm( u, vec2( 12.0 ), 6, 5.0 ) * 0.0030 - g * 0.00065 - ct * 0.0022, g * 0.7, ct, 0.0 ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) { float n = fbm( u, vec2( 5.0 ), 6, 7.0 ), k = ss( 0.45, 0.75, fbm( u, vec2( 4.0 ), 6, 8.0 ) ); c = mix( R( 196.0, 176.0, 138.0 ), R( 228.0, 214.0, 182.0 ), n ); c = mix( c, R( 104.0, 78.0, 48.0 ), k * 0.7 ); c *= 1.0 - 0.6 * h.y - 0.6 * h.z; p = 0.62 + 0.25 * k; e = 0.0; }` },

    // ----- Eldiven derisi -----
    deri: { olcek: [0.3, 0.3], boy: 0.5, ao: 3, y: /* glsl */`
vec4 y( vec2 u ) { vec4 v = vor( u, vec2( 54.0 ), 1.0 ), v2 = vor( u, vec2( 19.0 ), 4.0 ); float a = ss( 0.0, 0.34, v.y - v.x ), k = ss( 0.0, 0.12, v2.y - v2.x ), by = sirt( u, vec2( 4.0, 3.0 ), 4, 5.0 ); return vec4( a * 0.0005 + k * 0.0006 - ss( 0.7, 1.0, by ) * 0.0022 + fbm( u, vec2( 6.0 ), 4, 6.0 ) * 0.002, a * k, by, v.z ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) { float n = fbm( u, vec2( 5.0 ), 6, 7.0 ), a = ss( 0.55, 0.8, fbm( u, vec2( 7.0 ), 5, 8.0 ) ); c = vec3( 0.55 + 0.5 * n ) * ( 0.7 + 0.3 * h.y ) * ( 1.0 + a * 0.7 ); c *= 1.0 - 0.35 * ss( 0.7, 1.0, h.z ); p = 0.46 + 0.28 * n; e = a; }` },

    // ----- Kaba kumaş -----
    kumas: { olcek: [0.3, 0.3], boy: 0.5, ao: 3, y: /* glsl */`
vec4 y( vec2 u ) { vec2 p = u * 60.0, i = floor( p ), f = fract( p ) - 0.5; float a = sqrt( max( 0.0, 1.0 - 3.6 * f.x * f.x ) ) * ( 0.55 + 0.45 * cos( PI * ( p.y + i.x ) ) ), b = sqrt( max( 0.0, 1.0 - 3.6 * f.y * f.y ) ) * ( 0.55 + 0.45 * cos( PI * ( p.x + i.y + 1.0 ) ) ); return vec4( max( a, b ) * 0.0012 + fbm( u, vec2( 5.0 ), 5, 3.0 ) * 0.005, max( a, b ), 0.0, 0.0 ); }`, b: /* glsl */`
void b( vec2 u, vec4 h, out vec3 c, out float p, out float e ) { float n = fbm( u, vec2( 5.0 ), 6, 5.0 ); c = vec3( 0.5 + 0.6 * n ) * ( 0.65 + 0.35 * h.y ); p = 0.95; e = 0.0; }` },
  };
  const VAZO_DESEN = 8;
  for (let d = 0; d < VAZO_DESEN; d++) TARIF['vazo' + d] = { olcek: [1.55, 1.0], uv: true, boy: 0.5, en: 2, ao: 4, desen: d, y: 'uniform int DESEN;\n' + SERAMIK_Y, b: 'uniform int DESEN;\n' + SERAMIK_B };

  // ---------- Pişirme: tarifi ekran kartında dokuya çevirir ----------
  const depo = new Map();
  let taban = 0;
  const gm = (frag, u) => Gorsel.gecis(frag, u, { blending: T.NoBlending });
  function pisir(ad) {
    if (depo.has(ad)) return depo.get(ad);
    const t = TARIF[ad];
    taban = taban || Gorsel.A.doku;
    const boy = Math.max(256, taban * t.boy), en = boy * (t.en || 1);
    const mipli = { depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: Math.min(Gorsel.dokun ? 4 : 8, Gorsel.ren.capabilities.getMaxAnisotropy()) };
    const s = { rRenk: new T.WebGLRenderTarget(en, boy, { ...mipli, colorSpace: T.SRGBColorSpace }), rNor: new T.WebGLRenderTarget(en, boy, mipli), t, ad };
    s.map = s.rRenk.texture; s.normalMap = s.rNor.texture;
    boya(s);
    depo.set(ad, s);
    return s;
  }
  // Bir tarifin iki gölgelendiricisi: yükseklik haritası; renk+pürüz ya da eğim+oyuk (zTur seçer)
  function gecisler(t) {
    const U = { tY: { value: null }, zPx: { value: new T.Vector2() }, zGuc: { value: new T.Vector2() }, zAO: { value: t.ao }, zTur: { value: 0 }, DESEN: { value: t.desen || 0 } };
    return [gm(KUTUPHANE + t.y + '\nvoid main() { gl_FragColor = y( vUv ); }', U), gm(KUTUPHANE + t.b + `
float Y( vec2 o ) { return texture2D( tY, vUv + o * zPx ).r; }
void main() {
	vec3 c; float p, e; b( vUv, texture2D( tY, vUv ), c, p, e );
	if ( zTur > 0.5 ) { gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), clamp( p, 0.05, 1.0 ) ); return; }
	float dx = ( Y( vec2( 1, 0 ) ) - Y( vec2( -1, 0 ) ) ) * 0.5, dy = ( Y( vec2( 0, 1 ) ) - Y( vec2( 0, -1 ) ) ) * 0.5;
	vec3 nn = normalize( vec3( - dx * zGuc.x, - dy * zGuc.y, 1.0 ) ); float o = Y( vec2( 0.0 ) ), k = 0.0;
	for ( int i = 0; i < 12; i ++ ) { float a = float( i ) * 2.39996, r = 1.5 + float( i ) * 1.15; k += max( 0.0, Y( vec2( cos( a ), sin( a ) ) * r ) - o ) / ( r * 0.6 + 1.0 ); }
	float ao = clamp( 1.0 - k / 12.0 * zGuc.x * zAO * 0.75, 0.12, 1.0 );
	gl_FragColor = vec4( nn.xy * 0.5 + 0.5, ao, clamp( e, 0.0, 1.0 ) ); }`, U)];
  }
  const gecisDepo = new Map();
  function gecisAl(ad) { const t = TARIF[ad], k = t.desen === undefined ? ad : 'vazo'; if (!gecisDepo.has(k)) gecisDepo.set(k, gecisler(t)); return gecisDepo.get(k); }
  // Bütün tariflerin gölgelendiricilerini ekran kartına AYNI ANDA derletir (sırayla derlemekten kat kat hızlı)
  function hazirla() {
    const s = new T.Scene(), g = new T.PlaneGeometry(1, 1); Object.keys(TARIF).forEach(ad => gecisAl(ad).forEach(m => s.add(new T.Mesh(g, m)))); Gorsel.ren.compile(s, new T.OrthographicCamera());
  }
  function boya(s) {
    const t = s.t, en = s.rRenk.width, boy = s.rRenk.height, [m1, m2] = gecisAl(s.ad), U = m1.uniforms;
    const yuk = new T.WebGLRenderTarget(en, boy, { depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, type: T.HalfFloatType });
    const U2 = m2.uniforms; [U, U2].forEach(u => { u.DESEN.value = t.desen || 0; u.zPx.value.set(1 / en, 1 / boy); u.zGuc.value.set(en / t.olcek[0], boy / t.olcek[1]); });
    U.tY.value = null; Gorsel.gec(m1, yuk);
    U2.tY.value = yuk.texture; U2.zTur.value = 0; Gorsel.gec(m2, s.rNor); U2.zTur.value = 1; Gorsel.gec(m2, s.rRenk);
    Gorsel.ren.setRenderTarget(null); U2.tY.value = null; yuk.dispose();
  }

  // ---------- Malzeme: paketlenmiş dokuları okuyan standart malzeme ----------
  // o: { renk, metal, puruz, normal, tekrar, pas, toz (üstüne konan toz), ek: {three ayarları}, u: uniformlar, cekirdek: ek renk kodu, anahtar }
  function mat(ad, o = {}) {
    const d = pisir(ad);
    const m = new T.MeshStandardMaterial({ map: d.map, normalMap: d.normalMap, color: o.renk ?? 0xffffff, metalness: o.metal ?? 0, roughness: o.puruz ?? 1, envMapIntensity: 1, ...(o.ek || {}) });
    m.normalScale.setScalar(o.normal ?? 1);
    const olc = d.t.uv ? [1, 1] : d.t.olcek;
    const U = { zUv: { value: new T.Vector2(1 / olc[0] * (o.tekrar ?? 1), 1 / olc[1] * (o.tekrar ?? 1)) }, zPas: { value: o.pas ?? 0 }, zToz: { value: o.toz ?? 0 }, ...(o.u || {}) };
    m.userData.u = U;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 zUv;\n' + (o.kose || ''))
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvMapUv *= zUv; vNormalMapUv *= zUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.koseAna || ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float zPas, zToz; float zPuruz = 1.0, zOyuk = 1.0, zEk = 0.0;
float zh( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float zg( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( zh( i ), zh( i + vec3( 1, 0, 0 ) ), f.x ), mix( zh( i + vec3( 0, 1, 0 ) ), zh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( zh( i + vec3( 0, 0, 1 ) ), zh( i + vec3( 1, 0, 1 ) ), f.x ), mix( zh( i + vec3( 0, 1, 1 ) ), zh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
${o.genel || ''}`)
        .replace('#include <map_fragment>', '\tvec4 zRenkT = texture2D( map, vMapUv ); diffuseColor.rgb *= zRenkT.rgb; zPuruz = zRenkT.a;')
        .replace('#include <normal_fragment_maps>', `
	{ vec4 zNT = texture2D( normalMap, vNormalMapUv ); vec3 mapN; mapN.xy = zNT.xy * 2.0 - 1.0; mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) ); mapN.xy *= normalScale; zOyuk = zNT.b; zEk = zNT.a; normal = normalize( tbn * mapN ); }
	roughnessFactor *= zPuruz;
	if ( zPas > 0.0 ) { float zp = smoothstep( 1.0 - zPas, 1.25 - zPas, zEk + 0.12 ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.13, 0.05, 0.02 ), vec3( 0.32, 0.13, 0.05 ), zPuruz ), zp ); roughnessFactor = mix( roughnessFactor, 0.93, zp ); metalnessFactor *= 1.0 - zp * 0.92; }
	${o.cekirdek || ''}
	if ( zToz > 0.0 ) { vec3 zdn = inverseTransformDirection( normal, viewMatrix ), zdp = cameraPosition + inverseTransformDirection( normalize( - vViewPosition ), viewMatrix ) * length( vViewPosition );
	  float zt = zToz * smoothstep( 0.15, 0.95, zdn.y ) * smoothstep( 0.25, 0.7, zg( zdp * 9.0 ) * 0.6 + zg( zdp * 31.0 ) * 0.4 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.26, 0.22, 0.175 ), zt ); roughnessFactor = mix( roughnessFactor, 0.97, zt ); metalnessFactor *= 1.0 - zt; }`)
        .replace('#include <aomap_fragment>', '\treflectedLight.indirectDiffuse *= zOyuk; reflectedLight.indirectSpecular *= zOyuk; reflectedLight.directDiffuse *= mix( 1.0, zOyuk, 0.5 ); reflectedLight.directSpecular *= mix( 1.0, zOyuk, 0.5 );');
    };
    m.customProgramCacheKey = () => 'vz' + (o.anahtar || '');
    return m;
  }

  function yenile() { depo.forEach(boya); }
  return { mat, pisir, hazirla, yenile, KUTUPHANE, VAZO_DESEN };
})();
