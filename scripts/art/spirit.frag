#version 300 es
// Raymarched busts for the seed Spirits. One shader, many parameters, so a Spirit keeps the
// same face, hair and wardrobe in every snap.
precision highp float;
precision highp int;

out vec4 fragColor;

uniform vec2 uRes;
uniform int uHair;      // 0 bob, 1 curls + beard, 2 waved updo, 3 slicked, 4 crest + headphones, 5 long
uniform int uWear;      // 0 high collar, 1 work jacket, 2 velvet gown, 3 vest + bow tie, 4 hoodie, 5 roll neck
uniform int uPlace;     // 0 alley, 1 lounge, 2 rooftop
uniform vec3 uKey;
uniform vec3 uRim;
uniform vec3 uFill;
uniform vec3 uSkin;
uniform vec3 uHairCol;
uniform vec3 uCloth;
uniform vec3 uHead;     // yaw, pitch, roll
uniform vec3 uCam;      // yaw, pitch, distance
uniform vec2 uPan;
uniform vec3 uKeyDir;
uniform vec3 uRimDir;
uniform vec4 uFace;     // jaw width, lip fullness, eye openness, brow weight
uniform float uKeyI;
uniform float uRimI;
uniform float uSeed;
uniform float uRain;
uniform float uFlash;
uniform float uWind;
uniform int uAA;

const float PI = 3.14159265;

// ---------------------------------------------------------------- helpers
float h11(float n) { return fract(sin(n * 127.1 + uSeed * 3.7) * 43758.5453); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  vec4 a = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0)) * 43758.5453);
  vec4 b = fract(sin(vec4(n + 113.0, n + 114.0, n + 170.0, n + 171.0)) * 43758.5453);
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}
float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-4); }
float cap(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r; }
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(r1, r2, h); }
float torus(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; }

// ---------------------------------------------------------------- anatomy (head space, +z forward)
const vec3 EYE = vec3(0.285, 0.105, 0.64);

float lipSdf(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float lip = uFace.y;
  float up = cone(q, vec3(0.048, -0.408, 0.868), vec3(0.190, -0.452, 0.742), 0.036 * lip, 0.010);
  float lo = cone(q, vec3(0.0, -0.502, 0.846), vec3(0.150, -0.474, 0.765), 0.050 * lip, 0.014);
  return min(up, lo);
}

float faceSdf(vec3 p) {
  float jaw = uFace.x;
  vec3 q = vec3(abs(p.x), p.yz);
  float d = ell(p - vec3(0, 0.30, -0.10), vec3(0.70, 0.84, 0.87));
  d = smin(d, ell(p - vec3(0, -0.24, 0.10), vec3(0.555 * jaw, 0.66, 0.63)), 0.36);
  d = smin(d, ell(p - vec3(0, -0.81, 0.45), vec3(0.18 * jaw, 0.115, 0.13)), 0.24);
  d = smin(d, length(q - vec3(0.335, -0.11, 0.47)) - 0.195, 0.28);
  d = smin(d, cap(q, vec3(0.10, 0.285, 0.80), vec3(0.42, 0.315, 0.60), 0.045), 0.13);
  d = smax(d, -(ell(q - vec3(0.285, 0.115, 0.94), vec3(0.20, 0.125, 0.20))), 0.14);
  float n = cone(p, vec3(0, 0.25, 0.77), vec3(0, -0.150, 0.955), 0.043, 0.074);
  n = smin(n, length(q - vec3(0.070, -0.185, 0.872)) - 0.050, 0.07);
  d = smin(d, n, 0.11);
  d = smin(d, lipSdf(p), 0.030);
  d = smax(d, -(cone(q, vec3(0.0, -0.450, 0.930), vec3(0.19, -0.458, 0.790), 0.010, 0.004)), 0.02);
  d = smin(d, ell(q - vec3(0.70, 0.03, -0.08), vec3(0.06, 0.19, 0.12)), 0.06);
  return d;
}

// Lids are a shell around the eyeball with an almond-shaped opening.
float lidSdf(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz) - EYE;
  float shell = length(q) - 0.168;
  float open = uFace.z;
  if (open > 0.01) {
    float w = clamp(1.0 - pow(abs(q.x) / 0.150, 2.0), 0.0, 1.0);
    float gap = abs(q.y + 0.034 - 0.10 * q.x) - 0.058 * open * sqrt(w);
    shell = smax(shell, -max(gap, -q.z), 0.012);
  }
  return shell;
}

float strands(vec3 p) {
  if (uHair == 4) return sin((p.x * 0.9 + 0.22 * sin(p.z * 3.6 + p.y * 2.4)) * 64.0) * 0.5 + (vnoise(p * vec3(40.0, 14.0, 14.0)) - 0.5) * 0.9;
  if (uHair == 1) return (vnoise(p * 30.0) - 0.5) * 3.2 + (vnoise(p * 62.0) - 0.5) * 1.8;
  if (uHair == 2) { float f = p.y * 0.95 + 0.16 * sin(p.x * 3.4 + 0.8) + 0.10 * p.z; return sin(f * 82.0) * 0.40 + sin(f * 171.0 + p.x * 9.0) * 0.25; }
  if (uHair == 3) return sin(atan(p.x, p.y + 0.4) * 95.0 + p.z * 4.0) * 0.5;
  float a = atan(p.x, p.z);
  return sin(a * 70.0 + sin(p.y * 4.0) * 1.6) * 0.45 + sin(a * 151.0 + p.y * 3.0) * 0.25;
}

float hairSdf(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float d;
  if (uHair == 0) {
    d = ell(p - vec3(0, 0.36, -0.12), vec3(0.86, 0.90, 0.98));
    float side = ell(p - vec3(0, -0.10, -0.14), vec3(0.94, 1.02, 0.90));
    d = smin(d, side, 0.12);
    d = smax(d, -(p.y + 0.62 + 0.10 * p.z), 0.05);
    d = smax(d, -ell(p - vec3(0, -0.56, 1.04), vec3(0.50, 0.88, 0.84)), 0.03);
  } else if (uHair == 1) {
    d = ell(p - vec3(0, 0.42, -0.14), vec3(0.79, 0.82, 0.92));
    d = smax(d, -ell(p - vec3(0, -0.30, 1.02), vec3(0.86, 0.88, 0.66)), 0.05);
    d = smax(d, -(p.y - 0.02 - 0.30 * p.z), 0.08);
    vec3 b = p * 11.0;
    d -= 0.050 * (sin(b.x) * sin(b.y + 1.3) * sin(b.z)) + 0.030 * (vnoise(p * 17.0) - 0.5);
    float beard = ell(p - vec3(0, -0.47, 0.15), vec3(0.560 * uFace.x, 0.57, 0.66));
    beard = smax(beard, p.y + 0.25 - 0.46 * abs(p.x), 0.05);
    beard = smax(beard, -ell(p - vec3(0, -0.455, 0.98), vec3(0.200, 0.078, 0.34)), 0.03);
    beard -= 0.034 * (vnoise(p * 24.0) - 0.5) + 0.022 * (vnoise(p * 55.0) - 0.5) - 0.004;
    d = min(d, beard);
  } else if (uHair == 2) {
    d = ell(p - vec3(0, 0.335, -0.12), vec3(0.785, 0.845, 0.93));
    float side = ell(p - vec3(0, 0.02, -0.10), vec3(0.785, 0.62, 0.70));
    d = smin(d, side, 0.10);
    d = smax(d, -ell(p - vec3(-0.10, -0.40, 1.02), vec3(0.635, 0.96, 0.66)), 0.03);
    float w = sin(p.y * 12.5 + 1.5 * sin(p.x * 2.6 + p.z * 1.6 + 0.7));
    d -= 0.026 * w;
    d = smin(d, cone(p, vec3(0.16, 0.90, 0.62), vec3(0.70, 0.12, 0.42), 0.075, 0.11) - 0.016 * w, 0.16);
    d = smin(d, length(p - vec3(0.06, -0.42, -0.86)) - 0.38 - 0.018 * sin(p.y * 24.0 + p.x * 12.0), 0.08);
    float part = abs(p.x + 0.20 + 0.1 * p.z);
    d += 0.030 * smoothstep(0.035, 0.0, part) * smoothstep(0.7, 1.1, p.y);
    d = smax(d, -(p.y + 0.80), 0.06);
  } else if (uHair == 3) {
    d = ell(p - vec3(0, 0.38, -0.17), vec3(0.755, 0.80, 0.94));
    d = smin(d, ell(p - vec3(0.10, 0.98, 0.30), vec3(0.46, 0.20, 0.46)), 0.22);
    d = smax(d, -ell(p - vec3(0, -0.34, 1.00), vec3(0.74, 0.98, 0.62)), 0.04);
    d = smax(d, -(p.y + 0.02 - 0.10 * p.z), 0.06);
  } else if (uHair == 4) {
    d = ell(p - vec3(0.02, 0.86, -0.04), vec3(0.47, 0.36, 0.82));
    d = smin(d, ell(p - vec3(0.12, 1.06, 0.44), vec3(0.43, 0.27, 0.44)), 0.26);
    d = smin(d, ell(p - vec3(0.26, 0.92, 0.72), vec3(0.30, 0.17, 0.20)), 0.16);
    d -= 0.020 * sin(p.x * 13.0 + p.z * 3.0);
    d += 0.012 * strands(p);
  } else {
    float wave = sin(p.y * 3.6 + 0.6) * 0.09;
    vec3 w = p;
    w.x += uWind * pow(max(0.3 - p.y, 0.0), 1.5) + wave * smoothstep(0.4, -0.6, p.y);
    vec3 wq = vec3(abs(w.x), w.yz);
    d = ell(p - vec3(0, 0.36, -0.12), vec3(0.84, 0.88, 0.97));
    d = smin(d, cone(wq, vec3(0.60, 0.35, -0.10), vec3(0.88, -2.0, 0.05), 0.34, 0.42), 0.22);
    d = smin(d, cone(w, vec3(0, 0.1, -0.55), vec3(0, -2.0, -0.55), 0.6, 0.75), 0.2);
    d = smax(d, -ell(p - vec3(0.06, -0.52, 1.06), vec3(0.62, 1.10, 0.80)), 0.05);
  }
  float edge = uHair == 1 || uHair == 4 ? 1.0 : smoothstep(0.02, 0.16, faceSdf(p));
  return d + 0.006 * strands(p) * edge;
}

// ---------------------------------------------------------------- wardrobe (body space)
float torsoSdf(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz);
  float wide = uWear == 1 || uWear == 3 || uWear == 4 ? 1.10 : 0.96;
  float d = ell(p - vec3(0, -2.95, -0.32), vec3(1.55 * wide, 1.25, 0.80));
  d = smin(d, cone(q, vec3(0.25, -1.45, -0.28), vec3(1.42 * wide, -2.18, -0.34), 0.34, 0.42), 0.35);
  return d;
}

// 1 skin, 2 hair, 3 cloth, 4 trim (glows), 5 metal, 6 glass, 7 second cloth, 8 iris
vec2 pick(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec3 toHead(vec3 p) {
  p -= vec3(0, -1.05, -0.15);
  p.xz = rot(uHead.x) * p.xz;
  p.yz = rot(uHead.y) * p.yz;
  p.xy = rot(uHead.z) * p.xy;
  return p + vec3(0, -1.05, -0.15);
}

vec2 mapScene(vec3 p) {
  vec3 h = toHead(p);
  vec3 hq = vec3(abs(h.x), h.yz);
  float skin = faceSdf(h);
  float neck = cone(p, vec3(0, -0.55, -0.12), vec3(0, -1.75, -0.30), 0.36 * uFace.x, 0.43 * uFace.x);
  skin = smin(skin, neck, 0.12);
  skin = smin(skin, lidSdf(h), 0.022);
  vec2 r = vec2(skin, 1.0);
  if (uFace.z > 0.01) r = pick(r, vec2(length(hq - EYE) - 0.150, 8.0));
  r = pick(r, vec2(hairSdf(h), 2.0));

  vec3 q = vec3(abs(p.x), p.yz);
  float body = torsoSdf(p);
  vec2 wear = vec2(body - 0.05, 3.0);

  if (uWear == 0) {
    float c = cone(p, vec3(0, -0.98, -0.16), vec3(0, -1.85, -0.30), 0.60, 0.72);
    c = abs(c) - 0.030;
    c = smax(c, p.y + 0.98 + 0.22 * p.z, 0.03);
    c = smax(c, -(p.y + 2.0), 0.05);
    float v = max(q.x - 0.30 - 0.28 * (p.y + 1.7), -p.z);
    c = smax(c, -v, 0.03);
    wear.x = smin(wear.x, c, 0.06);
    float edge = abs(cone(p, vec3(0, -0.98, -0.16), vec3(0, -1.85, -0.30), 0.60, 0.72));
    float pipe = length(vec2(edge, p.y + 1.00 + 0.22 * p.z)) - 0.017;
    pipe = max(pipe, -v);
    r = pick(r, vec2(pipe, 4.0));
    r = pick(r, vec2(length(hq - vec3(0.80, -0.36, -0.02)) - 0.075, 4.0));
  } else if (uWear == 1) {
    float nk = cone(p, vec3(0, -1.02, -0.18), vec3(0, -1.95, -0.30), 0.62, 0.74);
    float c = abs(nk) - 0.045;
    c = smax(c, p.y + 1.12 + 0.26 * p.z, 0.05);
    c = smax(c, -(p.y + 2.1), 0.05);
    float v = max(q.x - 0.34 - 0.42 * (p.y + 1.75), -p.z);
    c = smax(c, -v, 0.04);
    c += 0.006 * sin(p.y * 70.0);
    wear.x = smin(wear.x, c, 0.08);
    // goggles pushed up on the forehead
    vec3 g = hq - vec3(0.30, 0.66, 0.70);
    g.yz = rot(-0.62) * g.yz;
    r = pick(r, vec2(length(vec2(length(g.xy) - 0.20, g.z)) - 0.040, 5.0));
    r = pick(r, vec2(ell(g, vec3(0.19, 0.19, 0.05)), 6.0));
    float strap = abs(length((h - vec3(0, 0.42, -0.14)) / vec3(0.83, 0.86, 0.96)) - 1.0) * 0.8 - 0.012;
    vec3 sp = h; sp.yz = rot(-0.30) * sp.yz;
    strap = max(strap, abs(sp.y - 0.42) - 0.060);
    r = pick(r, vec2(strap, 7.0));
  } else if (uWear == 2) {
    float col = neck - 0.035;
    col = smax(col, p.y + 1.02 + 0.12 * p.z, 0.03);
    wear.x = smin(wear.x, col, 0.18);
    wear.x -= 0.018 * sin(p.x * 13.0 + sin(p.y * 2.0) * 1.4) * smoothstep(-1.5, -2.3, p.y);
    vec3 b = p - vec3(0, -1.36, 0.285);
    r = pick(r, vec2(length(vec2(length(b.xy * vec2(1.0, 0.8)) - 0.105, b.z)) - 0.026, 5.0));
    r = pick(r, vec2(ell(b, vec3(0.085, 0.105, 0.055)), 4.0));
    r = pick(r, vec2(cap(hq, vec3(0.77, -0.20, -0.04), vec3(0.79, -0.50, -0.02), 0.014), 5.0));
    r = pick(r, vec2(ell(hq - vec3(0.79, -0.60, -0.02), vec3(0.052, 0.110, 0.052)), 5.0));
  } else if (uWear == 3) {
    vec3 c = q - vec3(0.235, -1.36, 0.20);
    c.xy = rot(-0.95) * c.xy;
    c.yz = rot(0.42) * c.yz;
    float wing = length(max(abs(c) - vec3(0.17, 0.15, 0.012), 0.0)) - 0.022;
    float ring = torus(p - vec3(0, -1.34, -0.20), 0.45, 0.085);
    r = pick(r, vec2(smin(wing, ring, 0.05), 7.0));
    float shirt = max(body - 0.065, q.x - 0.36 - 0.24 * (p.y + 1.9));
    r = pick(r, vec2(max(shirt, -p.z), 7.0));
    vec3 b = q - vec3(0, -1.53, 0.30);
    float bow = cone(b, vec3(0.05, 0, 0), vec3(0.26, 0, -0.03), 0.035, 0.105);
    bow = smin(bow, length(b) - 0.062, 0.02);
    r = pick(r, vec2(bow, 3.0));
    // round spectacles
    vec3 g = hq - vec3(0.295, 0.09, 0.865);
    r = pick(r, vec2(length(vec2(length(g.xy) - 0.205, g.z)) - 0.0135, 5.0));
    r = pick(r, vec2(cap(hq, vec3(0.0, 0.135, 0.915), vec3(0.10, 0.125, 0.875), 0.012), 5.0));
    r = pick(r, vec2(cap(hq, vec3(0.495, 0.12, 0.85), vec3(0.76, 0.10, 0.05), 0.012), 5.0));
  } else if (uWear == 4) {
    vec3 t = p - vec3(0, -1.50, -0.24);
    t.yz = rot(0.28) * t.yz;
    float hood = torus(t, 0.66, 0.235);
    hood = smin(hood, ell(p - vec3(0, -1.45, -0.98), vec3(0.66, 0.50, 0.36)), 0.22);
    wear.x = smin(wear.x, hood, 0.10);
    r = pick(r, vec2(cap(q, vec3(0.24, -1.62, 0.52), vec3(0.28, -2.45, 0.60), 0.022), 7.0));
    // headphones
    vec3 a = h - vec3(0, 0.18, -0.06);
    float band = length(vec2(length(a.xy) - 0.985, a.z)) - 0.055;
    band = max(band, -(a.y - 0.05));
    r = pick(r, vec2(band, 5.0));
    vec3 c = hq - vec3(0.86, 0.02, -0.06);
    float cup = max(length(c.yz) - 0.285, abs(c.x) - 0.10) - 0.03;
    r = pick(r, vec2(cup, 3.0));
    r = pick(r, vec2(length(vec2(length(c.yz) - 0.215, c.x - 0.128)) - 0.018, 4.0));
  } else {
    float col = neck - 0.085 - 0.016 * sin(p.y * 42.0);
    col = smax(col, p.y + 0.96 + 0.10 * p.z, 0.05);
    r = pick(r, vec2(col, 7.0));
    vec3 s1 = p - vec3(0.0, -1.26, -0.17); s1.yz = rot(0.24) * s1.yz; s1.xy = rot(0.10) * s1.xy;
    vec3 s2 = p - vec3(0.02, -1.50, -0.16); s2.yz = rot(0.20) * s2.yz; s2.xy = rot(-0.12) * s2.xy;
    float wrap = smin(torus(s1, 0.50, 0.165), torus(s2, 0.60, 0.185), 0.05);
    wrap = smin(wrap, cone(p, vec3(0.26, -1.55, 0.50), vec3(0.34, -2.9, 0.62), 0.16, 0.24), 0.06);
    wrap -= 0.012 * sin(atan(p.x, p.z) * 44.0 + p.y * 8.0) + 0.020 * (vnoise(p * 7.0) - 0.5);
    r = pick(r, vec2(wrap, 7.0));
  }
  return pick(r, wear);
}

vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * mapScene(p + k.xyy * e).x + k.yyx * mapScene(p + k.yyx * e).x +
                   k.yxy * mapScene(p + k.yxy * e).x + k.xxx * mapScene(p + k.xxx * e).x);
}
float softShadow(vec3 p, vec3 l) {
  float s = 1.0, t = 0.04;
  for (int i = 0; i < 26; i++) {
    float d = mapScene(p + l * t).x;
    s = min(s, 4.6 * d / t);
    t += clamp(d, 0.03, 0.25);
    if (s < 0.005 || t > 4.0) break;
  }
  s = clamp(s, 0.0, 1.0);
  return s * s * (3.0 - 2.0 * s);
}
float occlusion(vec3 p, vec3 n) {
  float o = 0.0, w = 1.0;
  for (int i = 1; i <= 5; i++) { float t = 0.05 * float(i); o += (t - mapScene(p + n * t).x) * w; w *= 0.72; }
  return clamp(1.0 - 1.9 * o, 0.0, 1.0);
}

// ---------------------------------------------------------------- places, already out of focus
float disc(vec2 p, vec2 c, float r) { float d = length(p - c); return smoothstep(r, r * 0.80, d) * (0.65 + 0.5 * smoothstep(r * 0.45, r, d)); }
float softBox(vec2 p, vec2 c, vec2 s, float b) { vec2 d = abs(p - c) - s; return 1.0 - smoothstep(-b, b, length(max(d, 0.0)) + min(max(d.x, d.y), 0.0)); }

vec3 bokeh(vec2 uv, vec3 a, vec3 b, float n, float lo, float hi, float size) {
  vec3 c = vec3(0);
  for (float i = 0.0; i < n; i++) {
    vec2 q = vec2(h11(i) * 1.5 - 0.75, mix(lo, hi, h11(i + 40.0)));
    float r = size * mix(0.35, 1.0, h11(i + 80.0));
    vec3 col = mix(a, b, step(0.55, h11(i + 120.0)));
    c += col * disc(uv, q, r) * mix(0.05, 0.30, pow(h11(i + 160.0), 2.0));
  }
  return c;
}

vec3 place(vec2 uv) {
  vec3 c;
  if (uPlace == 0) {
    c = mix(uFill * 0.05, uFill * 0.55, smoothstep(-1.0, 0.9, uv.y + 0.25 * fbm(vec3(uv * 2.0, uSeed))));
    float side = smoothstep(0.10, 0.62, abs(uv.x));
    c *= mix(1.25, 0.35, side);
    for (float i = 0.0; i < 9.0; i++) {
      float s = h11(i + 3.0) > 0.5 ? 1.0 : -1.0;
      vec2 q = vec2(s * mix(0.26, 0.56, h11(i + 9.0)), mix(-0.35, 0.95, h11(i + 21.0)));
      vec2 z = vec2(mix(0.020, 0.060, h11(i + 33.0)), mix(0.06, 0.20, h11(i + 45.0)));
      vec3 col = h11(i + 57.0) > 0.5 ? uKey : uRim;
      float box = softBox(uv, q, z, 0.030);
      float glyph = 0.55 + 0.45 * sin(uv.y * 90.0 + i * 5.0) * sin(uv.x * 70.0 + i);
      c += col * box * glyph * 0.95;
      c += col * exp(-7.0 * length((uv - q) / vec2(0.8, 1.2))) * 0.42;
    }
    for (float i = 0.0; i < 5.0; i++) {
      float y = mix(0.35, 0.95, h11(i + 70.0));
      float sag = y - 0.10 * (1.0 - pow(uv.x * 1.7, 2.0)) * h11(i + 75.0);
      c *= 1.0 - 0.55 * smoothstep(0.010, 0.002, abs(uv.y - sag));
    }
    c += bokeh(uv, uKey, uRim, 16.0, -0.7, 0.5, 0.085);
  } else if (uPlace == 1) {
    float x = uv.x * 9.0 + 0.7 * sin(uv.y * 1.6 + uSeed) + 0.35 * sin(uv.x * 21.0);
    float fold = 0.5 + 0.5 * sin(x);
    float crease = pow(fold, 1.8);
    float spot = exp(-2.2 * length((uv - vec2(-0.12, 0.42)) * vec2(1.25, 0.85)));
    c = uFill * (0.07 + 0.85 * crease * (0.16 + 1.5 * spot));
    c += uKey * pow(fold, 9.0) * 0.16 * (0.3 + spot);
    c *= smoothstep(-1.15, 0.35, uv.y) * 0.92 + 0.08;
    c += bokeh(uv, uRim, mix(uRim, vec3(1.0, 0.75, 0.45), 0.6), 17.0, -0.85, -0.10, 0.105) * 1.15;
    c += uRim * exp(-9.0 * length(uv - vec2(0.40, -0.22))) * 0.45;
  } else {
    float t = smoothstep(-0.45, 1.0, uv.y);
    c = mix(uFill * 0.85, uFill * 0.10, t);
    c += uRim * 0.20 * exp(-5.0 * abs(uv.y + 0.22));
    float cl = fbm(vec3(uv * vec2(2.2, 4.0) + uSeed, uSeed));
    c += mix(uFill, uKey, 0.4) * smoothstep(0.42, 0.85, cl) * 0.35 * smoothstep(-0.2, 0.5, uv.y);
    vec2 m = vec2(h11(2.0) * 0.5 - 0.25 + 0.14, 0.66);
    if (uFlash < 0.5) {
      float md = length(uv - m);
      c += mix(uKey, vec3(1), 0.6) * (smoothstep(0.095, 0.088, md) * (0.80 - 0.35 * fbm(vec3(uv * 18.0, 2.0))) + 0.20 * exp(-9.0 * md));
    } else {
      for (float k = 0.0; k < 2.0; k++) {
        float bx = -0.30 + 0.50 * k;
        float yy = uv.y;
        float jag = 0.0, amp = 0.10, f = 5.0;
        for (int i = 0; i < 5; i++) { jag += amp * (vnoise(vec3(yy * f, k * 9.0, uSeed)) - 0.5) * 2.0; amp *= 0.55; f *= 2.3; }
        float dl = abs(uv.x - bx - jag);
        float mask = smoothstep(-0.05, 0.15, yy);
        c += mix(uKey, vec3(1), 0.75) * mask * (0.0040 / (dl + 0.0022) * 0.55 + 0.16 * exp(-7.0 * dl)) * (1.0 - 0.45 * k);
      }
    }
    for (float L = 0.0; L < 3.0; L++) {
      float w = mix(9.0, 5.0, L / 2.0);
      float id = floor(uv.x * w + L * 3.3);
      float fx = fract(uv.x * w + L * 3.3);
      float top = mix(-0.02, 0.24, h21(vec2(id, L + uSeed))) - 0.16 * L;
      float b = smoothstep(top + 0.010, top - 0.010, uv.y);
      vec3 wall = mix(uFill * 0.30, uFill * 0.05, L / 2.0);
      vec2 g = vec2(fx * 7.0, uv.y * 52.0);
      float on = step(0.70, h21(floor(g) + id * 7.0 + L)) * mix(0.25, 1.0, h21(floor(g) * 1.7 + id));
      float lit = on * exp(-5.5 * dot(fract(g) - 0.5, fract(g) - 0.5) * 2.2);
      vec3 wc = mix(uRim, vec3(1.0, 0.76, 0.48), 0.35 + 0.65 * h21(floor(g) + 3.0));
      c = mix(c, wall + wc * lit * 0.26, b);
    }
    c += bokeh(uv, uRim, uKey, 13.0, -0.85, -0.28, 0.080);
  }
  return c;
}

// ---------------------------------------------------------------- shading
vec3 shade(vec3 ro, vec3 rd, vec2 uv) {
  float t = max(uCam.z - 3.4, 0.5), m = 0.0, glow = 0.0;
  for (int i = 0; i < 150; i++) {
    vec2 h = mapScene(ro + rd * t);
    if (h.y == 4.0) glow += 0.010 / (0.018 + abs(h.x));
    if (h.x < 0.0008 * t) { m = h.y; break; }
    t += h.x * 0.72;
    if (t > uCam.z + 4.5) break;
  }
  vec3 bg = place(uv);
  vec3 col = bg;
  if (m > 0.5) {
    vec3 p = ro + rd * t;
    vec3 h = toHead(p);
    vec3 hq = vec3(abs(h.x), h.yz);
    vec3 n = normalAt(p, 0.0012);
    vec3 v = -rd;
    float ao = occlusion(p, n);
    vec3 kd = normalize(uKeyDir), rl = normalize(uRimDir);
    float ks = softShadow(p + n * 0.012, kd);
    float rs = softShadow(p + n * 0.012, rl);
    float kl = dot(n, kd), rr = dot(n, rl);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);

    // crew-neck tee under the work jacket
    if (m == 1.0 && uWear == 1 && p.y < -1.40 + 0.18 * p.x * p.x) m = 7.0;
    if (m == 1.0 && uWear == 3 && p.y < -1.30) m = 7.0;

    vec3 base = uSkin;
    float rough = 0.42, spec = 0.35, metal = 0.0, wrap = 0.28;
    vec3 emit = vec3(0);
    if (m == 1.0) {
      base *= 0.92 + 0.16 * fbm(p * 5.0);
      base = mix(base, base * vec3(1.16, 0.74, 0.72), 0.55 * exp(-14.0 * pow(length(hq - vec3(0.42, -0.12, 0.62)), 2.0)));
      float lips = smoothstep(0.016, 0.000, lipSdf(h)) * step(0.6, h.z);
      vec3 lipCol = mix(uSkin * vec3(0.72, 0.30, 0.32), uKey * vec3(0.40, 0.16, 0.20), uWear == 2 ? 0.8 : (uWear == 0 ? 0.25 : 0.0));
      base = mix(base, lipCol, lips * 0.88);
      rough = mix(rough, 0.20, lips);
      vec3 e = hq - EYE;
      float almond = sqrt(clamp(1.0 - pow(abs(e.x) / 0.152, 2.0), 0.0, 1.0));
      float lid = smoothstep(0.215, 0.165, length(e)) * step(0.0, e.z);
      float lash = uFace.z > 0.01 ? e.y + 0.028 - 0.10 * e.x - 0.058 * uFace.z * almond : e.y + 0.058 * almond + 0.012;
      base = mix(base, base * mix(vec3(0.42), uKey * 0.5, 0.22), lid * smoothstep(-0.03, 0.11, e.y) * 0.75);
      base = mix(base, base * 0.45, lid * smoothstep(0.012, 0.0, abs(e.y - 0.030 - 0.060 * almond)) * 0.8);
      base = mix(base, vec3(0.010), lid * smoothstep(uFace.z > 0.01 ? 0.024 : 0.017, 0.006, abs(lash)) * step(abs(e.x), 0.158));
      float wing = smoothstep(0.012, 0.004, abs(e.y + 0.004 - 0.55 * (e.x - 0.13))) * step(0.115, e.x) * step(e.x, 0.185);
      base = mix(base, vec3(0.012), wing * lid);
      float bw = uFace.w;
      float arch = 0.335 + 0.055 * smoothstep(0.08, 0.32, hq.x) - 0.10 * smoothstep(0.32, 0.52, hq.x);
      float brow = smoothstep(0.034 * bw, 0.012 * bw, abs(hq.y - arch)) * smoothstep(0.085, 0.135, hq.x) * smoothstep(0.51, 0.42, hq.x) * step(0.4, h.z);
      base = mix(base, uHairCol * 0.35 + 0.008, brow * (0.90 + 0.10 * sin(hq.x * 520.0 + hq.y * 260.0)));
      if (uHair == 4) {
        float scalp = smoothstep(0.50, 0.62, h.y + 0.38 * smoothstep(0.55, -0.15, h.z));
        base = mix(base, uHairCol * 0.22, scalp * (0.72 + 0.2 * vnoise(h * 60.0)));
      }
      if (uHair == 1 || uHair == 3) {
        float fade = smoothstep(0.02, 0.35, h.y + 0.5 * smoothstep(0.45, -0.2, h.z) - 0.25);
        base = mix(base, uHairCol * 0.3, fade * step(h.z, 0.55) * 0.75);
      }
    } else if (m == 2.0) {
      float st = strands(h);
      base = uHairCol * (0.62 + 0.55 * smoothstep(-0.55, 0.6, st)) * (0.8 + 0.4 * vnoise(h * vec3(7.0, 2.0, 7.0)));
      bool curly = uHair == 1;
      rough = curly ? 0.60 : 0.33; spec = curly ? 0.16 : 0.42; wrap = 0.12;
      n = normalize(n + 0.16 * vec3(strands(h + vec3(0.012, 0, 0)) - strands(h - vec3(0.012, 0, 0)), 0.0, 0.0));
    } else if (m == 3.0) {
      base = uCloth;
      rough = uWear == 0 ? 0.24 : (uWear == 2 ? 0.75 : 0.62); spec = uWear == 0 ? 0.85 : 0.16; wrap = 0.18;
      base *= 0.86 + 0.28 * fbm(p * vec3(24.0, 9.0, 24.0));
      if (uWear == 2) emit += uCloth * fres * 1.5 * (uKey + uRim) * 0.5;
      if (uWear == 1) { float seam = smoothstep(0.012, 0.004, abs(abs(p.x) - 0.62 - 0.03 * p.y)); base = mix(base, uRim * 0.35, seam * 0.6); }
    } else if (m == 4.0) {
      vec3 g = uWear == 0 ? uRim : (uWear == 4 ? uRim : uKey);
      base = g * 0.4; emit = g * (uWear == 2 ? 0.55 : 1.9); spec = 1.0; rough = 0.1;
    } else if (m == 5.0) {
      base = uWear == 4 ? vec3(0.05) : vec3(0.86, 0.62, 0.30); metal = uWear == 4 ? 0.2 : 1.0; rough = 0.20; spec = 1.0;
    } else if (m == 6.0) {
      base = vec3(0.012); rough = 0.07; spec = 1.6; emit = uKey * 0.10 + uRim * pow(max(n.y, 0.0), 6.0) * 0.55;
    } else if (m == 7.0) {
      base = uWear == 3 ? vec3(0.74, 0.70, 0.62) : (uWear == 5 ? uCloth * 2.4 + 0.02 : vec3(0.035)); rough = 0.7; spec = 0.12;
    } else {
      vec3 e = vec3(abs(h.x), h.yz) - EYE;
      vec2 g = e.xy + vec2(0.0, 0.010);
      float rad = length(g);
      base = vec3(0.62, 0.64, 0.70) * 0.30;
      float iris = smoothstep(0.074, 0.066, rad);
      float ray = 0.72 + 0.28 * sin(atan(g.y, g.x) * 26.0);
      vec3 ic = mix(uKey, vec3(1), 0.12) * ray * (0.55 + 0.9 * smoothstep(0.03, 0.07, rad));
      base = mix(base, ic * 0.35, iris);
      emit = ic * iris * 0.85;
      float pupil = smoothstep(0.031, 0.025, rad);
      base *= 1.0 - pupil; emit *= 1.0 - pupil;
      emit += vec3(0.95) * smoothstep(0.018, 0.010, length(g - vec2(-0.026, 0.030)));
      float lidShade = smoothstep(0.045, -0.03, e.y);
      base *= lidShade; emit *= mix(0.45, 1.0, lidShade);
      rough = 0.06; spec = 1.2;
    }

    vec3 hk = normalize(kd + v), hr = normalize(rl + v);
    float a = rough * rough;
    float pw = 2.0 / max(a * a, 0.0004);
    float sk = pow(max(dot(n, hk), 0.0), min(pw, 900.0)) * (pw + 2.0) * 0.022;
    float sr = pow(max(dot(n, hr), 0.0), min(pw, 900.0)) * (pw + 2.0) * 0.022;
    float dk = clamp((kl + wrap) / (1.0 + wrap), 0.0, 1.0) * mix(0.10, 1.0, ks);
    float dr = clamp((rr + 0.10) / 1.10, 0.0, 1.0) * mix(0.06, 1.0, rs);
    vec3 sss = m == 1.0 ? vec3(1.0, 0.30, 0.22) * smoothstep(0.35, 0.0, abs(kl + 0.02)) * 0.13 * ks : vec3(0);

    vec3 dif = base * (1.0 - metal);
    vec3 kc = mix(uKey, vec3(1.0, 0.90, 0.84), m == 1.0 ? 0.56 : 0.24);
    col = dif * (kc * dk * uKeyI + uRim * dr * uRimI + uFill * 0.42 * ao * (0.6 + 0.4 * n.y));
    col += dif * sss * uKeyI;
    col += mix(vec3(spec * 0.10), base * 1.2, metal) * (kc * min(sk, 9.0) * max(kl, 0.0) * ks * uKeyI + uRim * min(sr, 9.0) * max(rr, 0.0) * rs * uRimI);
    col += uRim * fres * smoothstep(-0.35, 0.65, rr) * uRimI * (m == 1.0 ? 0.30 : 0.36) * (0.35 + 0.65 * ao);
    col += uKey * fres * smoothstep(-0.1, 0.8, kl) * uKeyI * 0.12 * ao;
    col += metal * base * (place(reflect(rd, n).xy * 0.55) * 1.6 + 0.05);
    if (m == 6.0) col += place(reflect(rd, n).xy * 0.6) * 0.9;
    col *= mix(0.55, 1.0, ao);
    col += emit;
    float haze = smoothstep(uCam.z - 1.0, uCam.z + 2.6, t);
    col = mix(col, bg * 0.7, haze * 0.35);
    col = mix(col, col * 0.30, smoothstep(-1.7, -3.3, p.y));
  }
  vec3 gc = uWear == 2 ? uKey : uRim;
  col += gc * min(glow, 2.2) * 0.11;
  return col;
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec3 acc = vec3(0);
  int n = max(uAA, 1);
  for (int ay = 0; ay < n; ay++) for (int ax = 0; ax < n; ax++) {
    vec2 px = gl_FragCoord.xy + (vec2(ax, ay) + 0.5) / float(n) - 0.5;
    vec2 uv = (px - 0.5 * uRes) / uRes.y * 2.0;
    float cy = uCam.x, cp = uCam.y;
    vec3 ta = vec3(uPan.x, uPan.y, 0.0);
    vec3 ro = ta + uCam.z * vec3(sin(cy) * cos(cp), sin(cp), cos(cy) * cos(cp));
    vec3 f = normalize(ta - ro), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
    vec3 rd = normalize(uv.x * r + uv.y * u + 2.9 * f);
    vec3 c = shade(ro, rd, uv);

    if (uRain > 0.01) {
      vec2 q = uv; q.x += q.y * 0.07;
      for (float L = 0.0; L < 3.0; L++) {
        vec2 g = q * vec2(24.0 + 14.0 * L, 1.35 + 0.5 * L) + vec2(L * 3.1, uSeed * 1.7 + L);
        vec2 id = floor(g); g = fract(g);
        float r0 = h21(id + L * 17.0);
        float s = smoothstep(0.055, 0.0, abs(g.x - 0.5 + (r0 - 0.5) * 0.7)) * smoothstep(0.0, 0.5, g.y) * smoothstep(1.0, 0.55, g.y);
        c += mix(uKey, vec3(0.9), 0.45) * s * step(0.62, r0) * uRain * 0.20;
      }
    }
    float mist = fbm(vec3(uv * vec2(1.4, 2.6), uSeed + 4.0));
    c += mix(uFill, uRim, 0.35) * smoothstep(-0.25, -1.05, uv.y) * mist * 0.28;
    c += (vec3(1) - c) * uFlash * 0.035;
    acc += aces(c * 1.12);
  }
  vec3 c = acc / float(n * n);
  vec2 s = gl_FragCoord.xy / uRes - 0.5;
  c *= 1.0 - 0.62 * pow(length(s * vec2(1.05, 1.0)) * 1.25, 2.6);
  c = pow(max(c, 0.0), vec3(0.4545));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
  c += (h21(gl_FragCoord.xy + uSeed) - 0.5) * 0.030;
  fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
