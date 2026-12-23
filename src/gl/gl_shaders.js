/* BeamShot real-time view, part 1: shader sources (WebGL2, GLSL ES 3.00).
 * Every shader that touches the HDR buffers is compiled with HDR_K, the scale between scene luminance (cd/m2) and the stored value:
 * 1 for 32 bit float targets, smaller when only 16 bit floats are available. Radiance is carried as X, Y, Z in cd/m2 plus the scotopic luminance in alpha. */
(function () {
'use strict';
const G = window.BSGL = window.BSGL || {};
const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';

/* ---------- scene geometry ---------- */
G.VS_INST = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 iA; layout(location=3) in vec4 iB;
uniform mat4 uVP; uniform vec3 uLpos;
out vec3 vPos; out vec3 vN; flat out float vMat; out float vDist;
void main() {
  float c = cos(iA.w), s = sin(iA.w); vec3 l = aPos * iB.xyz;
  vec3 w = vec3(c * l.x + s * l.z, l.y, -s * l.x + c * l.z) + iA.xyz;
  vPos = w; vN = vec3(c * aNrm.x + s * aNrm.z, aNrm.y, -s * aNrm.x + c * aNrm.z); vMat = iB.w; vDist = length(w - uLpos);
  gl_Position = uVP * vec4(w, 1.0);
}`;
G.VS_QUAD = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=4) in float aMat;
uniform mat4 uVP; uniform vec3 uLpos;
out vec3 vPos; out vec3 vN; flat out float vMat; out float vDist;
void main() { vPos = aPos; vN = aNrm; vMat = aMat; vDist = length(aPos - uLpos); gl_Position = uVP * vec4(aPos, 1.0); }`;
G.FS_SHADOW = HEAD + `
in vec3 vPos; in vec3 vN; flat in float vMat; in float vDist; out float oDist;
void main() { oDist = vDist; }`;

G.FS_SCENE = HEAD + `
in vec3 vPos; in vec3 vN; flat in float vMat; in float vDist;
out vec4 oColor;
uniform vec3 uCam, uLpos, uLf; uniform float uOn, uPeakCd, uApR, uPeakNorm;
uniform sampler2D uProf, uMat, uShadow;
uniform mat4 uLVP; uniform vec4 uShInfo;      /* x: world size of a shadow texel per metre of distance, y: enabled, z: constant bias (m), w: 1 / map size */
const float PI = 3.14159265, NTH = 512.0, NA = 28.0, AMIN = 0.15, AMAX = 75.0;
vec4 profRow(float row, float u) {
  float i0 = floor(u), t = u - i0; int x0 = int(i0), x1 = min(x0 + 1, 511), r = int(row);
  return mix(texelFetch(uProf, ivec2(x0, r), 0), texelFetch(uProf, ivec2(x1, r), 0), t);
}
float relI(float thDeg, float alDeg) {
  float u = (NTH - 1.0) * sqrt(clamp(thDeg / 90.0, 0.0, 1.0));
  if (alDeg <= AMIN) return profRow(0.0, u).x;
  float g = (NA - 1.0) * log(min(alDeg, AMAX) / AMIN) / log(AMAX / AMIN), j0 = min(NA - 2.0, floor(g)), t = g - j0;
  return mix(profRow(j0 + 1.0, u).x, profRow(j0 + 2.0, u).x, t);
}
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float detail(vec3 p, float amp, float fq) {
  if (amp <= 0.0) return 1.0;
  float n = 0.6 * vnoise(p * fq) + 0.4 * vnoise(p * fq * 5.3 + 11.0);
  return max(0.05, 1.0 + amp * (n - 0.5) * 2.0);
}
float shadowAt(vec3 P, vec3 N, float d, float cosI) {
  if (uShInfo.y < 0.5) return 1.0;
  float texW = uShInfo.x * d;
  vec4 q = uLVP * vec4(P + N * texW * 1.2, 1.0);
  if (q.w <= 0.0) return 1.0;
  vec2 uv = q.xy / q.w * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 1.0;
  float sl = sqrt(max(0.0, 1.0 - cosI * cosI)) / max(cosI, 0.08);
  float ref = d - (uShInfo.z + 0.004 * d + 1.5 * texW * min(sl, 4.0));
  float m = 1.0 / uShInfo.w, sh = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 o = (k == 0 ? vec2(-0.5, -0.5) : vec2(0.5, 0.5)) * 0.8;
    vec2 p = (uv + o * uShInfo.w) * m - 0.5; vec2 f = fract(p); ivec2 b = ivec2(floor(p));
    ivec2 hi = ivec2(int(m) - 1);
    float a = texelFetch(uShadow, clamp(b, ivec2(0), hi), 0).r, bb = texelFetch(uShadow, clamp(b + ivec2(1, 0), ivec2(0), hi), 0).r,
          c = texelFetch(uShadow, clamp(b + ivec2(0, 1), ivec2(0), hi), 0).r, dd = texelFetch(uShadow, clamp(b + ivec2(1, 1), ivec2(0), hi), 0).r;
    float s0 = ref <= a ? 1.0 : 0.0, s1 = ref <= bb ? 1.0 : 0.0, s2 = ref <= c ? 1.0 : 0.0, s3 = ref <= dd ? 1.0 : 0.0;
    sh += mix(mix(s0, s1, f.x), mix(s2, s3, f.x), f.y);
  }
  return sh * 0.5;
}
void main() {
  vec3 N = normalize(vN), V = uCam - vPos; float dV = length(V); V /= max(dV, 1e-6);
  if (dot(N, V) < 0.0) N = -N;
  int mi = int(vMat + 0.5);
  vec4 mT = texelFetch(uMat, ivec2(0, mi), 0), mA = texelFetch(uMat, ivec2(1, mi), 0), mP = texelFetch(uMat, ivec2(2, mi), 0);
  float det = detail(vPos, mP.z, mP.w);
  vec4 L = mA * (0.5 + 0.5 * N.y) * det;
  if (uOn > 0.5) {
    vec3 v = vPos - uLpos; float d = length(v); vec3 u = v / max(d, 1e-5);
    float cosT = dot(u, uLf), cosI = -dot(N, u);
    if (cosT > 0.03 && cosI > 1e-4) {
      float th = degrees(acos(clamp(cosT, -1.0, 1.0))), al = degrees(atan(uApR, d));
      float rel = relI(th, al);
      vec3 cr = profRow(0.0, (NTH - 1.0) * sqrt(clamp(th / 90.0, 0.0, 1.0))).yzw;
      float sh = shadowAt(vPos, N, d, cosI);
      float E = rel * uPeakCd / (d * d) * sh;                       /* illuminance on a plane facing the light (lux) */
      vec4 white = vec4(cr.x, 1.0, cr.y, cr.z);
      float F = 0.0, spec = 0.0;
      if (mP.x > 0.0) {
        vec3 H = normalize(V - u); float nh = max(dot(N, H), 0.0), a = mP.y * mP.y, a2 = a * a, dd = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (PI * dd * dd);
        float k = a * 0.5, co = max(dot(N, V), 1e-3), G = (cosI / (cosI * (1.0 - k) + k)) * (co / (co * (1.0 - k) + k));
        F = mP.x + (1.0 - mP.x) * pow(1.0 - max(dot(V, H), 0.0), 5.0);
        spec = F * D * G / (4.0 * co);
      }
      L += white * ((1.0 - F) * E * cosI / PI) * mT * det + white * (E * spec);
    }
  }
  oColor = min(L * HDR_K, vec4(HDR_MAX));
}`;

/* the flashlight itself when it stands in the scene: a dark body and a lens that shines with I(theta) / (area * cos) */
G.VS_LAMP = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
uniform mat4 uVP, uM; out vec3 vPos; out vec3 vN;
void main() { vec4 w = uM * vec4(aPos, 1.0); vPos = w.xyz; vN = mat3(uM) * aNrm; gl_Position = uVP * w; }`;
G.FS_LAMP = HEAD + `
in vec3 vPos; in vec3 vN; out vec4 oColor;
uniform vec3 uCam, uLpos, uLf; uniform float uKind, uOn, uPeakCd, uLensR; uniform vec4 uAmb;
uniform sampler2D uProf;
const float PI = 3.14159265;
void main() {
  if (uKind < 0.5) {                      /* body */
    vec3 N = normalize(vN); vec4 L = uAmb * 0.12 * (0.55 + 0.45 * N.y) + vec4(0.0006, 0.0006, 0.0006, 0.0008);
    oColor = min(L * HDR_K, vec4(HDR_MAX)); return;
  }
  vec3 e = normalize(uCam - uLpos); float c = dot(e, uLf);
  if (c <= 0.02 || uOn < 0.5) { oColor = vec4(0.0) + uAmb * 0.05 * HDR_K; return; }
  float th = degrees(acos(clamp(c, -1.0, 1.0))), u = 511.0 * sqrt(clamp(th / 90.0, 0.0, 1.0));
  float i0 = floor(u), t = u - i0; vec4 pr = mix(texelFetch(uProf, ivec2(int(i0), 0), 0), texelFetch(uProf, ivec2(min(int(i0) + 1, 511), 0), 0), t);
  float Y = pr.x * uPeakCd / (PI * uLensR * uLensR * c);
  oColor = min(vec4(Y * pr.y, Y, Y * pr.z, Y * pr.w) * HDR_K, vec4(HDR_MAX));
}`;

/* ---------- full screen helpers ---------- */
G.VS_FS = HEAD + `
out vec2 vUV;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUV = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

/* haze: march the view ray through the part of the beam cone it crosses, add single scattering */
G.FS_HAZE = HEAD + `
in vec2 vUV; out vec4 oColor;
uniform sampler2D uHdr, uDepth, uProf, uShadow;
uniform vec3 uCam, uFwd, uRight, uUp, uLpos, uLf; uniform vec2 uTan, uRes; uniform vec2 uNF;   /* tan of the half fields of view; near, far */
uniform float uSigT, uSigS, uG, uPeakCd, uApR, uCosMax, uCosHot, uRange, uTime, uOn;
uniform mat4 uLVP; uniform vec4 uShInfo;
const float PI = 3.14159265, NTH = 512.0, NA = 28.0, AMIN = 0.15, AMAX = 75.0;
vec4 profRow(float row, float u) { float i0 = floor(u), t = u - i0; int x0 = int(i0), x1 = min(x0 + 1, 511), r = int(row); return mix(texelFetch(uProf, ivec2(x0, r), 0), texelFetch(uProf, ivec2(x1, r), 0), t); }
float relI(float thDeg, float alDeg) {
  float u = (NTH - 1.0) * sqrt(clamp(thDeg / 90.0, 0.0, 1.0));
  if (alDeg <= AMIN) return profRow(0.0, u).x;
  float g = (NA - 1.0) * log(min(alDeg, AMAX) / AMIN) / log(AMAX / AMIN), j0 = min(NA - 2.0, floor(g)), t = g - j0;
  return mix(profRow(j0 + 1.0, u).x, profRow(j0 + 2.0, u).x, t);
}
float shadowTap(vec3 P, float d) {
  if (uShInfo.y < 0.5) return 1.0;
  vec4 q = uLVP * vec4(P, 1.0); if (q.w <= 0.0) return 1.0;
  vec2 uv = q.xy / q.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 1.0;
  float m = 1.0 / uShInfo.w; ivec2 p = clamp(ivec2(uv * m), ivec2(0), ivec2(int(m) - 1));
  return d - (uShInfo.z + 0.01 * d + 2.0 * uShInfo.x * d) <= texelFetch(uShadow, p, 0).r ? 1.0 : 0.0;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
/* where the ray o + s rd crosses the cone of half angle acos(c) around the beam axis */
int addCone(float c, vec3 o, vec3 rd, float Tm, inout float br[8], int nb) {
  float c2 = c * c, df = dot(rd, uLf), of = dot(o, uLf);
  float a = df * df - c2, b = of * df - c2 * dot(o, rd), e = of * of - c2 * dot(o, o), disc = b * b - a * e;
  if (abs(a) > 1e-9 && disc >= 0.0) { float sq = sqrt(disc), s1 = (-b - sq) / a, s2 = (-b + sq) / a; if (s1 > 0.0 && s1 < Tm) br[nb++] = s1; if (s2 > 0.0 && s2 < Tm) br[nb++] = s2; }
  else if (abs(a) <= 1e-9 && abs(b) > 1e-12) { float s1 = -e / (2.0 * b); if (s1 > 0.0 && s1 < Tm) br[nb++] = s1; }
  return nb;
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 base = texelFetch(uHdr, px, 0) * (1.0 / HDR_K);
  vec2 nd = vUV * 2.0 - 1.0;
  vec3 rd = normalize(uFwd + nd.x * uTan.x * uRight + nd.y * uTan.y * uUp);
  float dz = texelFetch(uDepth, px, 0).r, zn = dz * 2.0 - 1.0, n = uNF.x, f = uNF.y;
  float viewZ = 2.0 * n * f / (f + n - zn * (f - n)), T = dz >= 0.99999 ? 1e9 : viewZ / dot(rd, uFwd);
  float Tm = min(T, uRange);
  vec4 acc = vec4(0.0);
  if (uOn > 0.5) {
    /* cut the ray where it crosses the beam cone and the hotspot cone; every piece inside the cone is then sampled on its own */
    vec3 o = uCam - uLpos; float c2 = uCosMax * uCosMax, df = dot(rd, uLf), of = dot(o, uLf);
    float br[8]; int nb = 0; br[nb++] = 0.0; br[nb++] = Tm;
    nb = addCone(uCosMax, o, rd, Tm, br, nb); nb = addCone(uCosHot, o, rd, Tm, br, nb);
    if (abs(df) > 1e-9) { float s0 = -of / df; if (s0 > 0.0 && s0 < Tm) br[nb++] = s0; }
    for (int i = 1; i < 8; i++) { if (i >= nb) break; float v = br[i]; int j = i - 1; while (j >= 0 && br[j] > v) { br[j + 1] = br[j]; j--; } br[j + 1] = v; }
    float jit = fract(ign(gl_FragCoord.xy) + uTime * 0.61803398875);
    float sC = -dot(o, rd), aC = max(length(o + rd * sC), max(uApR, 0.02));          /* closest approach of the ray to the light */
    for (int sgi = 0; sgi < 7; sgi++) {
      if (sgi + 1 >= nb) break;
      float s0 = br[sgi], s1 = br[sgi + 1]; if (s1 - s0 < 1e-4) continue;
      vec3 pm = o + rd * (0.5 * (s0 + s1)); float dm = dot(pm, uLf);
      if (!(dm > 0.0 && dm * dm >= c2 * dot(pm, pm))) continue;
      /* equiangular sampling: the light falls off as 1 / d^2, so put the samples where d is small */
      const int NS = 20; float tA = atan(s0 - sC, aC), tB = atan(s1 - sC, aC);
      for (int i = 0; i < NS; i++) {
        float tt = mix(tA, tB, (float(i) + jit) / float(NS)), s = sC + aC * tan(tt), rr = s - sC;
        float ds = (tB - tA) * (aC * aC + rr * rr) / (aC * float(NS));
        vec3 P = uCam + rd * s, v = P - uLpos; float d = length(v), cosT = dot(v / d, uLf);
        if (cosT <= 0.03) continue;
        float th = degrees(acos(clamp(cosT, -1.0, 1.0))), al = degrees(atan(uApR, d)), rel = relI(th, al);
        float E = rel * uPeakCd / (d * d) * shadowTap(P, d);
        float mu = dot(v / d, -rd), gg = uG * uG, ph = (1.0 - gg) / (4.0 * PI * pow(1.0 + gg - 2.0 * uG * mu, 1.5));
        float Y = uSigS * ph * E * exp(-uSigT * (d + s)) * ds;
        vec3 cr = profRow(0.0, (NTH - 1.0) * sqrt(clamp(th / 90.0, 0.0, 1.0))).yzw;
        acc += vec4(Y * cr.x, Y, Y * cr.y, Y * cr.z);
      }
    }
  }
  float tr = exp(-uSigT * min(T, uRange));
  oColor = min((base * tr + acc) * HDR_K, vec4(HDR_MAX));
}`;

/* ---------- glare pyramid and field statistics ---------- */
G.FS_DOWN = HEAD + `
in vec2 vUV; out vec4 oColor; uniform sampler2D uSrc; uniform int uFirst; uniform ivec2 uSrcSize;
vec2 ys(ivec2 p) { p = clamp(p, ivec2(0), uSrcSize - 1); vec4 t = texelFetch(uSrc, p, 0); return uFirst == 1 ? vec2(t.y, t.w) : t.xy; }
void main() {
  ivec2 o = ivec2(gl_FragCoord.xy) * 2; vec2 acc = vec2(0.0);
  float w[4] = float[4](0.125, 0.375, 0.375, 0.125);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) acc += w[i] * w[j] * ys(o + ivec2(i - 1, j - 1));
  oColor = vec4(acc, 0.0, 0.0);
}`;
/* acc_k = wOct * binomial(level k) + bilinear(acc_{k+1}); uCoarse = 0 for the coarsest level */
G.FS_UP = HEAD + `
in vec2 vUV; out vec4 oColor; uniform sampler2D uLevel, uCoarse; uniform ivec2 uSize, uCSize; uniform float uW; uniform int uHasCoarse;
vec2 lv(ivec2 p) { p = clamp(p, ivec2(0), uSize - 1); return texelFetch(uLevel, p, 0).xy; }
vec2 co(ivec2 p) { p = clamp(p, ivec2(0), uCSize - 1); return texelFetch(uCoarse, p, 0).xy; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 bl = (lv(p + ivec2(-1, -1)) + 2.0 * lv(p + ivec2(0, -1)) + lv(p + ivec2(1, -1)) + 2.0 * (lv(p + ivec2(-1, 0)) + 2.0 * lv(p) + lv(p + ivec2(1, 0))) + lv(p + ivec2(-1, 1)) + 2.0 * lv(p + ivec2(0, 1)) + lv(p + ivec2(1, 1))) * (1.0 / 16.0);
  vec2 r = uW * bl;
  if (uHasCoarse == 1) {
    vec2 f = (vec2(p) + 0.5) * vec2(uCSize) / vec2(uSize) - 0.5;
    f = clamp(f, vec2(0.0), vec2(uCSize) - 1.001); ivec2 i0 = ivec2(floor(f)); vec2 t = f - vec2(i0);
    r += mix(mix(co(i0), co(i0 + ivec2(1, 0)), t.x), mix(co(i0 + ivec2(0, 1)), co(i0 + ivec2(1, 1)), t.x), t.y);
  }
  oColor = vec4(r, 0.0, 0.0);
}`;
/* statistics grid: 34 columns x 18 rows twice (left: mean ln Y, mean ln S, mean Y, mean S; right: mean X Y, mean Y Y, mean Z Y); column 32 holds the centre patch */
G.FS_STATS = HEAD + `
in vec2 vUV; out vec4 oColor; uniform sampler2D uHdr; uniform ivec2 uSize; uniform float uPatch;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); int half_ = p.x / 34, cx = p.x - half_ * 34, cy = p.y;
  if (cx >= 33) { oColor = vec4(0.0); return; }
  ivec2 lo, hi;
  if (cx == 32) { if (cy != 0) { oColor = vec4(0.0); return; } ivec2 c = uSize / 2; int r = int(uPatch); lo = c - r; hi = c + r + 1; }
  else { lo = ivec2(cx * uSize.x / 32, cy * uSize.y / 18); hi = ivec2((cx + 1) * uSize.x / 32, (cy + 1) * uSize.y / 18); }
  lo = max(lo, ivec2(0)); hi = min(hi, uSize);
  int sx = max(1, (hi.x - lo.x) / 12), sy = max(1, (hi.y - lo.y) / 12);
  vec4 s = vec4(0.0); float n = 0.0;
  for (int y = lo.y; y < hi.y; y += sy) for (int x = lo.x; x < hi.x; x += sx) {
    vec4 t = texelFetch(uHdr, ivec2(x, y), 0) * (1.0 / HDR_K);
    if (half_ == 0) s += vec4(log(t.y + 1e-5), log(t.w + 1e-6), t.y, t.w); else s += vec4(t.x * t.y, t.y * t.y, t.z * t.y, 0.0);
    n += 1.0;
  }
  oColor = n > 0.0 ? s / n : vec4(0.0);
}`;

/* ---------- the eye, a camera, a light meter ---------- */
G.FS_FINAL = HEAD + `
in vec2 vUV; out vec4 oColor;
uniform sampler2D uHdr, uVeil, uPal; uniform ivec2 uSize, uVSize; uniform vec2 uOutSize;
uniform int uMode;                                           /* 0 eye, 1 camera, 2 light meter */
uniform float uVeilW, uExpo, uSigCn, uSigRn, uNC, uNR, uFloor, uWM, uA, uPk, uNoise, uTime, uDither, uGrain;
uniform vec2 uWn; uniform mat3 uCat;
uniform vec4 uCam1;                                          /* camera: base exposure, noise full well, read noise, vignette */
uniform vec4 uCam2;                                          /* camera: tone (0 linear 1 srgb 2 filmic), glare, unused, unused */
uniform vec2 uMeter;                                         /* log10 range start, scale */
const float PI = 3.14159265;
vec2 ys(ivec2 p) { p = clamp(p, ivec2(0), uSize - 1); vec4 t = texelFetch(uHdr, p, 0); return vec2(t.y, t.w); }
vec4 hdr(ivec2 p) { p = clamp(p, ivec2(0), uSize - 1); return texelFetch(uHdr, p, 0) * (1.0 / HDR_K); }
vec2 veilAt(ivec2 p) { p = clamp(p, ivec2(0), uVSize - 1); return texelFetch(uVeil, p, 0).xy; }
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float srgb(float v) { v = clamp(v, 0.0, 1.0); return v <= 0.0031308 ? 12.92 * v : 1.055 * pow(v, 1.0 / 2.4) - 0.055; }
float gauss4(vec2 p) { return (h1(p) + h1(p + 17.1) + h1(p + 41.7) + h1(p + 93.3) - 2.0) * 1.7320508; }
void main() {
  vec2 pos = vUV * vec2(uSize) - 0.5; ivec2 i0 = ivec2(floor(pos)); vec2 t = pos - vec2(i0);
  vec4 c = mix(mix(hdr(i0), hdr(i0 + ivec2(1, 0)), t.x), mix(hdr(i0 + ivec2(0, 1)), hdr(i0 + ivec2(1, 1)), t.x), t.y);
  float X = c.x, Y = c.y, Z = c.z, S = c.w;
  vec2 vl = vec2(0.0);
  if (uVeilW > 0.0) {
    /* the finest octave from the full image, the others from the coarse pyramid */
    ivec2 p = clamp(i0, ivec2(0), uSize - 1); vec2 b = vec2(0.0);
    b += ys(p + ivec2(-1, -1)) + 2.0 * ys(p + ivec2(0, -1)) + ys(p + ivec2(1, -1)) + 2.0 * (ys(p + ivec2(-1, 0)) + 2.0 * ys(p) + ys(p + ivec2(1, 0))) + ys(p + ivec2(-1, 1)) + 2.0 * ys(p + ivec2(0, 1)) + ys(p + ivec2(1, 1));
    vl = uVeilW * b * (1.0 / 16.0);
    vec2 f = (pos + 0.5) * vec2(uVSize) / vec2(uSize) - 0.5; f = clamp(f, vec2(0.0), vec2(uVSize) - 1.001); ivec2 j = ivec2(floor(f)); vec2 u = f - vec2(j);
    vl += mix(mix(veilAt(j), veilAt(j + ivec2(1, 0)), u.x), mix(veilAt(j + ivec2(0, 1)), veilAt(j + ivec2(1, 1)), u.x), u.y);
    vl *= 1.0 / HDR_K;
  }
  vec3 rgb = vec3(0.0);
  vec2 q = gl_FragCoord.xy + vec2(uTime * 61.0, uTime * 29.0);
  if (uMode == 2) {
    float lg = Y > 1e-9 ? log(Y) / 2.302585093 : -9.0;
    rgb = texture(uPal, vec2(clamp((lg - uMeter.x) * uMeter.y, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)).rgb;
    oColor = vec4(rgb, 1.0); return;
  }
  X += vl.x * uWn.x; Z += vl.x * uWn.y; Y += vl.x; S += vl.y;
  if (uMode == 0) {
    X *= uExpo; Y *= uExpo; Z *= uExpo; S *= uExpo;
    float Rc = 0.0, Rr = 0.0, fk = 1.0 / (1.0 - uFloor);
    if (Y > 0.0) { float a = pow(Y, uNC); Rc = a / (a + uSigCn); }
    if (S > 0.0) { float a = pow(S, uNR); Rr = a / (a + uSigRn); }
    Rc = Rc > uFloor ? (Rc - uFloor) * fk : 0.0;
    if (uNoise > 0.0 && Rr > 0.0) { vec2 qe = floor(gl_FragCoord.xy / uGrain) + vec2(uTime * 61.0, uTime * 29.0); float Ts = max(S, 1e-9) * uA * uPk; float rel = min(1.0, 0.45 / sqrt(Ts)) * uNoise; Rr = max(0.0, Rr * (1.0 + 0.8 * rel * (h1(qe) + h1(qe + 7.3) + h1(qe + 19.9) - 1.5) * 1.15)); }
    Rr = Rr > uFloor ? (Rr - uFloor) * fk : 0.0;
    if (Y > 1e-12) {
      vec3 cc = uCat * vec3(X, Y, Z); float ix, iz;
      if (cc.y > 1e-12) { ix = cc.x / cc.y; iz = cc.z / cc.y; } else { ix = X / Y; iz = Z / Y; }
      float lr = 3.2404542 * ix - 1.5371385 - 0.4985314 * iz, lg = -0.9692660 * ix + 1.8760108 + 0.0415560 * iz, lb = 0.0556434 * ix - 0.2040259 + 1.0572252 * iz;
      float mn = min(lr, min(lg, lb));
      if (mn < 0.0) { float l = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb, tt = min(1.0, -mn / (l - mn + 1e-9)); lr += (l - lr) * tt; lg += (l - lg) * tt; lb += (l - lb) * tt; }
      rgb = vec3(lr, lg, lb) * Rc;
    }
    float wr = Rr * (1.0 - Rc) * 0.85 * uWM;
    rgb += wr * vec3(0.80, 0.92, 1.0);
  } else {
    /* camera: white balance on the beam, exposure by the reflected light meter equation, shot and read noise, clip, tone curve */
    vec3 cc = uCat * vec3(X, Y, Z);
    vec2 pc = (vUV - 0.5) * vec2(uOutSize.x / uOutSize.y, 1.0); float rad2 = dot(pc, pc) / (0.25 * (uOutSize.x * uOutSize.x / (uOutSize.y * uOutSize.y) + 1.0));
    vec3 s = cc * uCam1.x * (1.0 - uCam1.w * rad2 * 0.7);
    if (uNoise > 0.0) { float fw = uCam1.y, rn = uCam1.z; vec3 e = s * fw; vec3 g = vec3(gauss4(q), gauss4(q + 3.7), gauss4(q + 8.1)), g2 = vec3(gauss4(q + 12.9), gauss4(q + 15.3), gauss4(q + 21.7)); s = max(vec3(0.0), (e + sqrt(max(e, vec3(0.0))) * g + rn * g2) / fw); }
    s = min(s, vec3(1.0));
    vec3 lin = vec3(3.2404542 * s.x - 1.5371385 * s.y - 0.4985314 * s.z, -0.9692660 * s.x + 1.8760108 * s.y + 0.0415560 * s.z, 0.0556434 * s.x - 0.2040259 * s.y + 1.0572252 * s.z);
    lin = max(lin, vec3(0.0));
    if (uCam2.x > 1.5) { vec3 v = lin * 0.8; lin = clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14), 0.0, 1.0); }
    rgb = lin;
    if (uCam2.x < 0.5) { oColor = vec4(min(rgb, vec3(1.0)), 1.0); return; }
  }
  float d = (h1(gl_FragCoord.xy + uTime * 13.0) - 0.5) * uDither;
  oColor = vec4(srgb(rgb.x) + d, srgb(rgb.y) + d, srgb(rgb.z) + d, 1.0);
}`;
})();
