/* The trace: the one moving thing on the site.
 *
 * Lanes run left to right, a switch line stands across them, and a 120 BPM clock fires a burst of
 * packets on every beat. Each packet turns amber the instant it crosses the switch, because that is
 * the moment it is verified. It is E-Jam's test bench and PolyBall's beat in the same drawing, and
 * it is literally true of both: the bench fires packets through a switch and checks what comes out,
 * the game synthesises a note the instant a tap lands on the beat.
 *
 * Drawn as light on a phosphor screen. Raw WebGL 1 + ANGLE_instanced_arrays, no library. Three draw
 * calls a frame: the lane field (one fullscreen fragment pass carrying antialiased hairlines, the
 * switch and the beat pulse), packet bodies and packet heads (instanced: every packet is a pure
 * function of time, so the CPU touches a few uniforms and one 16 KB buffer per frame), plus a
 * persistence layer: a CSS-pixel-resolution framebuffer that fades by e^(-t/0.4 s) and receives
 * every frame's packets, so the field keeps an afterglow of everything that moved. In the light
 * theme the same layer composites as ink, so it reads as graphite on paper instead of light.
 *
 * three.js would have been ~150 KB gzipped for three shaders and five draw calls. This is 9 KB with
 * its own 2D fallback inside it.
 *
 * Fallback: the 2D Canvas trace below takes over on a second canvas when WebGL is missing, blocked,
 * fails to compile, or the context is lost, carrying the pause state and the verified count with it.
 *
 * Accessibility: one rAF, stopped off-screen and in hidden tabs. Pause is a real <button> whose
 * visible label is its name (WCAG 2.2.2). Under prefers-reduced-motion it draws one static frame and
 * the clock never starts.
 *
 *   import { start } from './trace.js';
 *   const trace = start(glCanvas, { fallback: canvas2d, onBeat });
 *   trace.pause(); trace.resume(); trace.burst(); trace.recolor(); trace.verified(); trace.dispose();
 *
 * Tap on the beat (tap.js): pass `onTap(ms)` and every press on the hero asks it how to colour the
 * burst, given the press's signed distance from the nearest beat. It answers 0 (plain), 1 (on the
 * beat, amber from birth) or 2 (a miss: red, stops dead at the switch, fades, never verified).
 * trace.offset(timeStamp) and trace.shot(kind) are the same judgement for the keyboard's button.
 *
 * Also dispatches a `trace-beat` event on the canvas every beat, for anything that wants the clock
 * without owning the trace.
 *
 * Two knobs if a real phone drops frames (measured on a desktop GPU only, see PLAN.md §6.6):
 * `dprCap` (2 -> 1.5) first, then `persist: false` to skip the framebuffer pass.
 */

const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');

const GLSL_BEND = `
uniform vec2 uRes, uPtr; uniform float uSwX, uAge, uPar, uPtrW;
float near(vec2 p) { vec2 d = (p - uPtr) / 150.0; return exp(-dot(d, d)) * uPtrW; }     // the probe: 1 under the pointer, 0 a lane away
float bend(float x, float ly, float far) {
  float dx = (x - uPtr.x) / 220.0;
  float p = clamp((uPtr.y - ly) * 0.15, -24.0, 24.0) * exp(-dx * dx) * uPtrW;         // the pointer pulls the lane
  float d = abs(x - uSwX) - uAge * 1500.0;                                               // a pluck runs out from the switch on the beat
  float w = 9.0 * exp(-d * d / 9000.0) * exp(-uAge * 3.5) * sign(ly - uRes.y * 0.5 + 0.001);
  return mix(p + w, 0.5 * (p + w) + uPar, far);                                          // far lanes: half the bend, plus parallax
}
vec2 clip(vec2 p) { return vec2(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0); }
// A tap on the hero is judged (tap.js): kind 1 landed on the beat and is amber from birth, kind 2
// missed it, stops dead where it meets the switch (or 1.2 s after it was born, whichever is first)
// and fades out over 240 ms, never stamped. The kind rides in aB.x on top of the alpha: alpha + 2 * kind.
float kindOf(float a) { return floor(a / 2.0); }
float dieAt(vec4 aA, vec4 aB) { return min((uSwX - aB.w) / aA.z, 1.2); }`;
const GLSL_PREC = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const VS_FIELD = `attribute vec2 aUV; uniform vec2 uRes; varying vec2 vXY;
void main() { vXY = vec2((aUV.x * 0.5 + 0.5) * uRes.x, (0.5 - aUV.y * 0.5) * uRes.y); gl_Position = vec4(aUV, 0.0, 1.0); }`;
const FS_FIELD = GLSL_PREC + `varying vec2 vXY; uniform float uN, uFlash, uSign, uGlowW; uniform vec3 uBg, uMid, uSig; uniform sampler2D uGlow;
${GLSL_BEND}
float lane(float ly, float far) { return 1.0 - smoothstep(0.35, 1.1, abs(vXY.y - ly - bend(vXY.x, ly, far))); }
void main() {
  float sp = uRes.y / uN, i = floor(vXY.y / sp);
  float near = lane((i + 0.5) * sp, 0.0) + lane((i - 0.5) * sp, 0.0);                 // near lanes at (i+.5)sp, the two closest
  float far = lane(i * sp, 1.0) * step(0.5, i) + lane((i + 1.0) * sp, 1.0) * step(i + 1.5, uN); // far lanes between them, none on the edges
  float dsw = abs(vXY.x - uSwX);
  float sw = (1.0 - smoothstep(0.6, 1.6, dsw)) * (0.45 + 0.55 * uFlash);
  float s = 9.0 + 20.0 * uFlash;
  float glow = exp(-dsw * dsw / (2.0 * s * s)) * (0.06 + 0.18 * uFlash);
  float wf = dsw - uAge * 1500.0;
  float wave = exp(-wf * wf / 6000.0) * exp(-uAge * 3.5) * 0.12;
  vec3 c = mix(uBg, uMid, clamp(near * 0.14 + far * 0.07, 0.0, 1.0));
  c = mix(c, uSig, clamp(sw + glow + wave, 0.0, 1.0));
  c += uSign * uGlowW * texture2D(uGlow, vec2(vXY.x / uRes.x, 1.0 - vXY.y / uRes.y)).rgb;   // the afterglow: light in the dark theme, ink in the light one
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
// Where a judged packet is and how much of it is left. A miss (kind 2) freezes at its death point
// and fades; a hit (kind 1) is amber from birth but is stamped and ringed at the switch like any other.
const GLSL_KIND = `
void judged(vec4 aA, vec4 aB, float t, out float kind, out float x1, out float fade) {
  kind = kindOf(aB.x); x1 = -20.0 + aA.z * t; fade = 1.0;
  if (kind > 1.5) { float d = dieAt(aA, aB), s = (x1 - aB.w) / aA.z; x1 = min(x1, aB.w + aA.z * d); fade = 1.0 - clamp((s - d) / 0.24, 0.0, 1.0); }
}`;
const VS_BODY = `attribute vec2 aUV; attribute vec4 aA; attribute vec4 aB; uniform float uTime, uN;
varying vec2 vUV; varying float vAlpha, vSeen, vNear, vHot, vMiss;
${GLSL_BEND}${GLSL_KIND}
void main() {
  float t = uTime - aA.x, far = aB.y, kind, x1, fade;
  judged(aA, aB, t, kind, x1, fade);
  float k = kind > 1.5 ? 0.0 : clamp((x1 - uSwX) / aA.z, 0.0, 1.0);                       // seconds since verification, 0..1
  float x0 = x1 - aA.w * fade - 70.0 * (1.0 - exp(-k * 3.0));                               // phosphor: the tail stretches after the switch; a dying miss's tail catches up with its head
  if (t < 0.0 || x0 > uRes.x + 20.0 || fade <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUV = vec2(0.0); vAlpha = 0.0; vSeen = 0.0; vNear = 0.0; vHot = 0.0; vMiss = 0.0; return; }
  float ly = (aA.y + 0.5 - 0.5 * far) * uRes.y / uN;
  float x = mix(x0, x1, aUV.x);
  float y = ly + bend(x, ly, far) + aB.z * exp(-max(0.0, x - aB.w) / 160.0) + aUV.y * mix(1.6, 1.1, far);   // aB.z: born off-lane under the pointer, eases on
  gl_Position = vec4(clip(vec2(x, y)), 0.0, 1.0);
  vSeen = kind > 1.5 ? 0.0 : step(uSwX, x1);
  vUV = aUV; vAlpha = (aB.x - 2.0 * kind) * mix(1.0, 0.4, far) * fade; vNear = near(vec2(x, y));
  vHot = max(vSeen, step(0.5, kind) * (1.0 - step(1.5, kind))); vMiss = step(1.5, kind);
}`;
const FS_BODY = GLSL_PREC + `varying vec2 vUV; varying float vAlpha, vSeen, vNear, vHot, vMiss; uniform vec3 uInk, uSig, uBg, uMiss; uniform float uToGlow;
void main() {
  float core = 1.0 - smoothstep(0.5, 0.9, abs(vUV.y));
  float a = core * (0.18 + 0.82 * vUV.x * vUV.x) * vAlpha * mix(0.8, 0.95, max(vHot, vMiss)) * (1.0 + 0.4 * vNear);   // tail: bright at the head, brighter under the probe
  vec3 c = mix(mix(uInk, uSig, vHot), uMiss, vMiss);
  gl_FragColor = vec4(mix(c, abs(c - uBg) * (0.7 + 0.5 * vNear), uToGlow), min(a, 1.0));
}`;
const VS_HEAD = `attribute vec2 aUV; attribute vec4 aA; attribute vec4 aB; uniform float uTime, uN;
varying vec2 vUV; varying float vAlpha, vSeen, vK, vHalf, vNear, vHot, vMiss;
${GLSL_BEND}${GLSL_KIND}
void main() {
  float t = uTime - aA.x, far = aB.y, kind, x1, fade;
  judged(aA, aB, t, kind, x1, fade);
  if (t < 0.0 || x1 - aA.w > uRes.x + 20.0 || fade <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUV = vec2(0.0); vAlpha = 0.0; vSeen = 0.0; vK = 1.0; vHalf = 1.0; vNear = 0.0; vHot = 0.0; vMiss = 0.0; return; }
  float ly = (aA.y + 0.5 - 0.5 * far) * uRes.y / uN;
  float y = ly + bend(x1, ly, far) + aB.z * exp(-max(0.0, x1 - aB.w) / 160.0);
  vSeen = kind > 1.5 ? 0.0 : step(uSwX, x1);
  vK = clamp((x1 - uSwX) / aA.z / 0.28, 0.0, 1.0);                                      // verification ring, 0..1 over 280 ms
  float ring = (vSeen > 0.5 && vK < 1.0) ? 5.0 + 16.0 * vK : 0.0;
  vHalf = max(ring, 12.0) * mix(1.0, 0.7, far) * fade;                                  // a miss shrinks to nothing as it fades
  gl_Position = vec4(clip(vec2(x1, y) + aUV * vHalf), 0.0, 1.0);
  vUV = aUV; vAlpha = (aB.x - 2.0 * kind) * mix(1.0, 0.4, far) * fade; vNear = near(vec2(x1, y));
  vHot = max(vSeen, step(0.5, kind) * (1.0 - step(1.5, kind))); vMiss = step(1.5, kind);
}`;
const FS_HEAD = GLSL_PREC + `varying vec2 vUV; varying float vAlpha, vSeen, vK, vHalf, vNear, vHot, vMiss; uniform vec3 uInk, uSig, uBg, uMiss; uniform float uAdd, uToGlow;
void main() {
  float d = length(vUV) * vHalf;
  float dot = (1.0 - smoothstep(2.4, 3.4, d)) * (1.0 - uToGlow);                       // the dot itself never persists (it would bead the trail)
  float ring = (vSeen > 0.5 && vK < 1.0) ? (1.0 - smoothstep(0.5, 1.8, abs(d - (3.0 + 16.0 * vK)))) * (1.0 - vK) * 0.9 : 0.0;
  float glow = exp(-d * d / 50.0) * mix(0.12, 0.32, vHot) * (1.0 - vMiss) * (0.5 + 0.5 * uAdd) * (1.0 + vNear);   // bloom, wider in the additive dark theme, doubled under the probe; a miss gets none
  vec3 c = mix(mix(uInk, uSig, vHot), uMiss, vMiss);
  gl_FragColor = vec4(mix(c, abs(c - uBg) * (0.7 + 0.5 * vNear), uToGlow), min((max(dot, ring) + glow) * vAlpha, 1.0));
}`;
// dst *= 1 - k, and the phosphor holds twice as long under the probe
const FS_DECAY = GLSL_PREC + `varying vec2 vXY; uniform float uK;
${GLSL_BEND}
void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uK * (1.0 - 0.5 * near(vXY))); }`;

function startGL(canvas, { beatMs = 500, lanes = 12, onBeat, onLost, onTap, dprCap = 2, persist = true, verified: verified0 = 0 } = {}) {
  // preserveDrawingBuffer only for the reduced-motion still, so the one frame stays readable (and testable) after it is drawn
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: calm.matches });
  const ext = gl && gl.getExtension('ANGLE_instanced_arrays');
  if (!gl || !ext) return null;
  const CAP = 512, N_UNI = ['uRes', 'uPtr', 'uPtrW', 'uSwX', 'uAge', 'uPar', 'uTime', 'uN', 'uFlash', 'uAdd', 'uBg', 'uMid', 'uInk', 'uSig', 'uSign', 'uGlowW', 'uGlow', 'uToGlow', 'uK', 'uMiss'];
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (vs, fs) => {
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    ['aUV', 'aA', 'aB'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const n of N_UNI) u[n] = gl.getUniformLocation(p, n); return { p, u };
  };
  const buf = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
  let field, body, head, decay, bFull, bStrip, bSquare, bInst;
  try {
    field = prog(VS_FIELD, FS_FIELD); body = prog(VS_BODY, FS_BODY); head = prog(VS_HEAD, FS_HEAD); decay = prog(VS_FIELD, FS_DECAY);
    bFull = buf(new Float32Array([-1, -1, 3, -1, -1, 3]));
    const strip = []; for (let k = 0; k <= 6; k++) strip.push(k / 6, -1, k / 6, 1); bStrip = buf(new Float32Array(strip));
    bSquare = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  } catch (e) { return null; }
  const inst = new Float32Array(CAP * 8).fill(1e9), seen = new Uint8Array(CAP);
  bInst = buf(inst, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
  ext.vertexAttribDivisorANGLE(1, 1); ext.vertexAttribDivisorANGLE(2, 1);
  // persistence layer: one RGBA texture at CSS-pixel resolution (a quarter of the pixels at DPR 2), linear so it upsamples soft
  const tex = gl.createTexture(), fbo = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const clearGlow = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };

  let W = 0, H = 0, N = lanes, switchX = 0, par = 0, flash = 0, age = 10, time = 0, live = 0, cursor = 0, dirty = true, verified = verified0;
  // The probe: where the pointer is (px,py follow tx,ty on a spring) and how much it counts (w eases 0..1 in and
  // out, so the lanes notice the pointer arriving and let go when it leaves instead of snapping). `held` while pressed.
  let tx = 0, ty = 0, px = 0, py = 0, w = 0, wT = 0, held = false;
  let col = { bg: [0, 0, 0], mid: [0, 0, 0], ink: [0, 0, 0], sig: [0, 0, 0], miss: [0, 0, 0] }, additive = true;
  const rgb = (s) => { const m = s.match(/[\d.]+/g) || [0, 0, 0]; return [m[0] / 255, m[1] / 255, m[2] / 255]; };
  const recolor = () => {
    const cs = getComputedStyle(root), g = (n) => rgb(cs.getPropertyValue(n));
    col = { bg: g('--c-bg'), mid: g('--c-mid'), ink: g('--c-ink'), sig: g('--c-signal'), miss: g('--c-miss') };
    additive = 0.2126 * col.bg[0] + 0.7152 * col.bg[1] + 0.0722 * col.bg[2] < 0.5;
  };
  const size = () => {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(dprCap, devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    N = W < 720 ? Math.max(4, Math.round(lanes / 2)) : lanes; switchX = W < 720 ? W * 0.84 : W * 0.62;
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindTexture(gl.TEXTURE_2D, null); clearGlow();
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // spawn: `far` packets run slower and dimmer on the lanes between the near ones; `pre` scatters them mid-flight;
  // `at` = [x, y] starts them right under the pointer, heads on it, and lets them ease onto the nearest lane
  // over the next ~160 px (the click burst and the held pump)
  const spawn = (count, far, pre, at, kind = 0) => {
    const sp = H / N;
    for (let i = 0; i < count && live < CAP - 1; i++) {
      let s = cursor; while (inst[s * 8] < 1e8) s = (s + 1) % CAP;
      cursor = (s + 1) % CAP;
      const v = far ? rnd(140, 240) : rnd(240, 420);
      const lane = at ? Math.min(N - 1, Math.max(far ? 1 : 0, Math.round(at[1] / sp - (far ? 0 : 0.5)))) : far ? 1 + Math.floor(Math.random() * (N - 1)) : Math.floor(Math.random() * N);
      const x = at ? at[0] - rnd(0, 10) : 0;
      const t0 = at ? time - (x + 20) / v : pre ? time - rnd(0, (W + 40) / v) : time + rnd(0, 0.18);
      const dy = at ? at[1] + rnd(-3, 3) - (lane + 0.5 - 0.5 * far) * sp : 0;
      inst.set([t0, lane, v, rnd(24, 90) * (far ? 0.7 : 1), rnd(0.6, 1) + 2 * kind, far, dy, x], s * 8);
      seen[s] = 0; live++; dirty = true;
    }
  };
  const sweep = () => { // count verifications, free packets that left the screen
    for (let i = 0; i < CAP; i++) {
      const o = i * 8, t0 = inst[o]; if (t0 > 1e8) continue;
      const x1 = -20 + inst[o + 2] * (time - t0);
      if (inst[o + 4] >= 4) { // a miss: never verified, gone 240 ms after it stops (the shader's dieAt)
        if ((x1 - inst[o + 7]) / inst[o + 2] > Math.min((switchX - inst[o + 7]) / inst[o + 2], 1.2) + 0.25) { inst[o] = 1e9; live--; dirty = true; }
        continue;
      }
      if (!seen[i] && x1 >= switchX) { seen[i] = 1; verified++; }
      if (x1 - inst[o + 3] > W + 20) { inst[o] = 1e9; live--; dirty = true; }
    }
  };
  const use = (P) => {
    gl.useProgram(P.p); const u = P.u;
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uPtr, px, py); gl.uniform1f(u.uPtrW, w); gl.uniform1f(u.uSwX, switchX); gl.uniform1f(u.uAge, age); gl.uniform1f(u.uPar, par);
    gl.uniform1f(u.uTime, time); gl.uniform1f(u.uN, N); gl.uniform1f(u.uFlash, flash); gl.uniform1f(u.uAdd, additive ? 1 : 0);
    gl.uniform3fv(u.uBg, col.bg); gl.uniform3fv(u.uMid, col.mid); gl.uniform3fv(u.uInk, col.ink); gl.uniform3fv(u.uSig, col.sig); gl.uniform3fv(u.uMiss, col.miss);
    gl.uniform1f(u.uSign, additive ? 1 : -1); gl.uniform1f(u.uGlowW, persist ? (additive ? 0.7 : 0.45) : 0); gl.uniform1i(u.uGlow, 0);
  };
  const geom = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
  const packets = (toGlow) => {
    use(body); gl.uniform1f(body.u.uToGlow, toGlow); geom(bStrip); ext.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 14, CAP);
    use(head); gl.uniform1f(head.u.uToGlow, toGlow); geom(bSquare); ext.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, CAP);
  };
  const draw = (dt) => {
    if (dirty) { gl.bindBuffer(gl.ARRAY_BUFFER, bInst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst); dirty = false; }
    gl.bindBuffer(gl.ARRAY_BUFFER, bInst); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    if (persist) { // 1. persistence layer: fade what is there by e^(-dt/0.4), add this frame's packets
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
      use(decay); gl.uniform1f(decay.u.uK, 1 - Math.exp(-dt / 0.4)); geom(bFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); packets(1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // 2. screen: the field composites the layer, crisp full-resolution packets go on top
    gl.viewport(0, 0, canvas.width, canvas.height); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.disable(gl.BLEND); use(field); geom(bFull); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); packets(0);
  };

  recolor(); size();
  const still = calm.matches;
  const seedCount = () => Math.max(6, Math.round(N * 2));
  let io = null, paused = false, lost = false, raf = 0, last = 0, onScreen = true, beatIdx = 0, tBeat = 0, trickle = 0, pump = 0;
  const ro = new ResizeObserver(() => { size(); if (still) { inst.fill(1e9); live = 0; spawn(seedCount(), 0, true); spawn(seedCount() - 4, 1, true); sweep(); draw(0); } });
  ro.observe(canvas);
  // Signed distance in ms from the nearest beat of this clock (late is positive), for an event
  // stamped `ts`: the beat time at the last frame plus the time since it. Judged against the clock
  // the flash is drawn from, so "on the beat" means on the beat the reader saw.
  const offset = (ts) => { const t = tBeat + Math.max(0, Math.min(100, ts - (last || ts))), ph = t % beatMs; return ph > beatMs / 2 ? ph - beatMs : ph; };
  // A burst from `at`: kind 0 is today's press, 1 landed on the beat, 2 missed it. A miss does not
  // flash the switch: nothing got through.
  const shot = (kind, at) => { spawn(W < 720 ? 6 : 10, 0, false, at, kind); spawn(4, 1, false, at, kind); if (kind !== 2) { flash = 1; age = 0; } };
  const api = {
    pause() { paused = true; }, resume() { paused = false; go(); }, burst() { spawn(8, 0); spawn(4, 1); flash = 1; age = 0; go(); },
    offset, shot: (kind, at = [W * 0.2, H * 0.5]) => { shot(kind, at); go(); },
    recolor: () => { recolor(); if (still) { clearGlow(); draw(0); } }, paused: () => paused, verified: () => verified, mode: 'webgl',
    lose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); }, // test hook: forces the context-loss path
    dispose() { paused = true; ro.disconnect(); io?.disconnect(); if (raf) cancelAnimationFrame(raf); raf = 0; },
  };
  // No preventDefault: we do not want the context back, we want the 2D trace to take over for good.
  canvas.addEventListener('webglcontextlost', () => { if (lost) return; lost = true; api.dispose(); onLost?.(verified, api.paused()); });

  if (still) { // static frame: packets mid-flight, nothing moves, no clock
    spawn(seedCount(), 0, true); spawn(seedCount() - 4, 1, true); sweep(); draw(0);
    api.pause = api.resume = api.burst = api.shot = () => {}; api.paused = () => true;
    return api;
  }
  const frame = (now) => {
    raf = 0;
    if (paused || !onScreen || document.hidden || lost) { last = 0; return; }
    const dt = last ? Math.max(0, Math.min(0.05, (now - last) / 1000)) : 0; last = now;   // both ways: a negative delta runs the beat and the packets backwards
    time += dt; tBeat += dt * 1000; age += dt;
    // performance.now()-driven, never setInterval: a dropped frame must not drift the beat
    const idx = Math.floor(tBeat / beatMs);
    if (idx !== beatIdx) {
      beatIdx = idx; flash = 1; age = 0; spawn(W < 720 ? 4 : 8, 0); spawn(W < 720 ? 3 : 6, 1); onBeat?.();
      if (held) { spawn(3, 0, false, [tx, ty]); spawn(2, 1, false, [tx, ty]); }   // held: a bigger shot on the beat
    }
    if (held) { pump += dt; while (pump > 0.07) { pump -= 0.07; spawn(1, 0, false, [tx, ty]); } }   // and a steady stream from under the pointer between beats
    trickle += dt; if (trickle > 0.09) { trickle = 0; spawn(1, 0); spawn(1, 1); } // steady background traffic between bursts
    flash = Math.max(0, flash - dt / 0.3);
    const k = Math.min(1, dt * 12);
    px += (tx - px) * k; py += (ty - py) * k; w += (wT - w) * Math.min(1, dt * (wT > w ? 10 : 5));
    par += ((py - H / 2) * 0.03 * w - par) * Math.min(1, dt * 6);                    // far layer drifts with the pointer, springy
    sweep(); draw(dt);
    raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!raf && !lost) raf = requestAnimationFrame(frame); };
  io = new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; if (onScreen) go(); }, { threshold: 0.05 });
  io.observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  // Pointer events come from the hero section, not the canvas: the canvas sits at z-index -1 under the name, the
  // copy and the ledger, so it only ever saw the padding strip. Nothing is prevented, so touch still scrolls.
  const host = canvas.parentElement;
  const at = (e) => { const r = canvas.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; };
  host.addEventListener('pointermove', (e) => { at(e); if (w < 0.05) { px = tx; py = ty; } wT = 1; }, { passive: true });
  host.addEventListener('pointerleave', () => { wT = 0; held = false; });
  host.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button') || e.button > 0) return;
    at(e); if (w < 0.05) { px = tx; py = ty; } wT = 1; held = true;
    shot(onTap?.(offset(e.timeStamp)) || 0, [tx, ty]);
  }, { passive: true });
  const release = (e) => { held = false; if (e.pointerType !== 'mouse') wT = 0; };   // a finger lifting is a pointer leaving
  host.addEventListener('pointerup', release); host.addEventListener('pointercancel', release);
  spawn(seedCount(), 0, true); spawn(seedCount() - 4, 1, true); go();
  return api;
}

/* ---------- the trace, 2D fallback ----------
   Canvas 2D, same drawing without the phosphor. Takes over when WebGL is missing, blocked, fails to
   compile, or the context is lost. */
function start2D(canvas, { beatMs = 500, lanes: laneCount = 12, onBeat, onTap, verified: verified0 = 0 } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, lanes = [], packets = [], ticks = [], px = -1e9, py = -1e9, switchX = 0, flash = 0, verified = verified0, trickle = 0;
  let col = {};
  const recolor = () => {
    const cs = getComputedStyle(root);
    col = { mid: cs.getPropertyValue('--c-mid').trim(), ink: cs.getPropertyValue('--c-ink').trim(), sig: cs.getPropertyValue('--c-signal').trim(), miss: cs.getPropertyValue('--c-miss').trim() };
  };
  const size = () => {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = W < 720 ? Math.max(4, Math.round(laneCount / 2)) : laneCount;
    lanes = Array.from({ length: n }, (_, i) => ({ y: H * (i + 0.5) / n }));
    switchX = W < 720 ? W * 0.84 : W * 0.62;
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // `kind`: 0 plain, 1 on the beat (amber from birth), 2 a miss (stops at the switch or after 1.2 s, fades in 240 ms, never counted)
  const spawn = (count, at, kind = 0) => { // `at` = [x, y]: start right under the pointer, then ease onto its nearest lane
    for (let i = 0; i < count && packets.length < 400; i++) {
      const lane = at ? lanes[Math.min(lanes.length - 1, Math.max(0, Math.round(at[1] / (H / lanes.length) - 0.5)))] : lanes[Math.floor(Math.random() * lanes.length)];
      const x = at ? at[0] - rnd(0, 10) : rnd(-90, -20);
      const v = rnd(240, 420);
      packets.push({ lane, x, sx: x, dy: at ? at[1] + rnd(-3, 3) - lane.y : 0, len: rnd(24, 90), v, a: rnd(0.6, 1), seen: false, kind, die: Math.min((switchX - x) / v, 1.2), age: 0 });
    }
  };
  // lane bend: a spring toward the pointer, strongest right under it, max 24 px
  const bend = (x, lane) => {
    const dx = (x - px) / 220, g = Math.exp(-dx * dx);
    return Math.max(-24, Math.min(24, (py - lane.y) * 0.15)) * g;
  };
  const yAt = (x, lane, p) => lane.y + bend(x, lane) + (p && p.dy ? p.dy * Math.exp(-Math.max(0, x - p.sx) / 160) : 0);
  const draw = (dt) => {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.strokeStyle = col.mid; ctx.globalAlpha = 0.14; ctx.lineWidth = 1;
    for (const lane of lanes) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) { const y = yAt(x, lane); x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 0.06 + 0.2 * flash; ctx.fillStyle = col.sig; ctx.fillRect(switchX - 14 - 30 * flash, 0, 28 + 60 * flash, H);
    ctx.globalAlpha = 0.45 + 0.55 * flash; ctx.strokeStyle = col.sig; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(switchX, 0); ctx.lineTo(switchX, H); ctx.stroke();
    ctx.lineWidth = 2.5;
    for (const p of packets) {
      p.age += dt;
      let fade = 1;
      if (p.kind === 2) { fade = 1 - Math.min(1, Math.max(0, (p.age - p.die) / 0.24)); if (p.age < p.die) p.x += p.v * dt; }
      else p.x += p.v * dt;
      if (p.kind !== 2 && !p.seen && p.x >= switchX) { p.seen = true; verified++; ticks.push({ x: switchX, y: yAt(switchX, p.lane, p), t: 0 }); }
      const x0 = p.x - p.len * fade, x1 = p.x;
      ctx.strokeStyle = p.kind === 2 ? col.miss : p.seen || p.kind === 1 ? col.sig : col.ink; ctx.globalAlpha = p.a * fade * (p.seen || p.kind ? 0.95 : 0.8);
      ctx.beginPath(); ctx.moveTo(x0, yAt(x0, p.lane, p)); ctx.lineTo((x0 + x1) / 2, yAt((x0 + x1) / 2, p.lane, p)); ctx.lineTo(x1, yAt(x1, p.lane, p)); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(x1, yAt(x1, p.lane, p), 3 * fade, 0, 6.28); ctx.fill();
    }
    packets = packets.filter((p) => p.x - p.len < W + 10 && (p.kind !== 2 || p.age < p.die + 0.24));
    for (const t of ticks) { // verification tick: a ring that blooms and fades in 280 ms
      t.t += dt; const k = Math.min(1, t.t / 0.28);
      ctx.globalAlpha = (1 - k) * 0.9; ctx.strokeStyle = col.sig; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(t.x, t.y, 3 + 16 * k, 0, 6.28); ctx.stroke();
    }
    ticks = ticks.filter((t) => t.t < 0.28);
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 1;
  };

  recolor(); size();
  const still = calm.matches;
  const ro = new ResizeObserver(() => { size(); if (still) { for (const p of packets) p.x = rnd(0, W); draw(0); } }); ro.observe(canvas);

  if (still) { // static frame: packets mid-flight, nothing moves, no clock
    spawn(36); for (const p of packets) { p.x = rnd(0, W); p.seen = p.x >= switchX; }
    draw(0);
    return { pause() {}, resume() {}, burst() {}, recolor: () => { recolor(); draw(0); }, dispose() { ro.disconnect(); }, paused: () => true, verified: () => verified0 + packets.filter((p) => p.seen).length, mode: '2d' };
  }

  let raf = 0, last = 0, paused = false, onScreen = true, beatIdx = 0, tBeat = 0, held = false, pump = 0;
  const frame = (now) => {
    raf = 0;
    if (paused || !onScreen || document.hidden) { last = 0; return; }
    const dt = last ? Math.max(0, Math.min(0.05, (now - last) / 1000)) : 0; last = now;   // both ways: a negative delta runs the beat and the packets backwards
    tBeat += dt * 1000;
    const idx = Math.floor(tBeat / beatMs);
    if (idx !== beatIdx) { beatIdx = idx; flash = 1; spawn(W < 720 ? 4 : 8); onBeat?.(); }
    trickle += dt; if (trickle > 0.09) { trickle = 0; spawn(1); }
    if (held) { pump += dt; while (pump > 0.07) { pump -= 0.07; spawn(1, [px, py]); } }   // held: a steady stream from under the pointer
    flash = Math.max(0, flash - dt / 0.3);
    draw(dt);
    raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; if (onScreen) go(); }, { threshold: 0.05 });
  io.observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  const host = canvas.parentElement; // the section, not the canvas: see startGL
  const at = (e) => { const r = canvas.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
  host.addEventListener('pointermove', at, { passive: true });
  host.addEventListener('pointerleave', () => { px = py = -1e9; held = false; });
  const offset = (ts) => { const t = tBeat + Math.max(0, Math.min(100, ts - (last || ts))), ph = t % beatMs; return ph > beatMs / 2 ? ph - beatMs : ph; };
  const shot = (kind, at) => { spawn(W < 720 ? 6 : 10, at, kind); if (kind !== 2) flash = 1; };
  host.addEventListener('pointerdown', (e) => { if (e.target.closest('a, button') || e.button > 0) return; at(e); held = true; shot(onTap?.(offset(e.timeStamp)) || 0, [px, py]); }, { passive: true });
  const release = () => { held = false; }; host.addEventListener('pointerup', release); host.addEventListener('pointercancel', release);
  spawn(24); for (const p of packets) p.x = rnd(0, W); go();
  return {
    pause() { paused = true; }, resume() { paused = false; go(); }, burst() { spawn(8); flash = 1; },
    offset, shot: (kind, at = [W * 0.2, H * 0.5]) => { shot(kind, at); go(); }, recolor, dispose() { paused = true; ro.disconnect(); io.disconnect(); }, paused: () => paused, verified: () => verified, mode: '2d',
  };
}

/** Start the trace on `canvas`, falling back to `opts.fallback` (a second canvas) if WebGL cannot
 *  run or is lost mid-visit. Returns a stable facade whose `mode` reflects whichever is drawing. */
export function start(canvas, opts = {}) {
  const fire = () => { canvas.dispatchEvent(new CustomEvent('trace-beat')); opts.onBeat?.(); };
  const inner = { ...opts, onBeat: fire };
  let impl = null;
  const fallback = (verified = 0, wasPaused = false) => {
    const c2d = opts.fallback;
    if (!c2d) return; // no fallback canvas on the page: the hero is simply still
    canvas.classList.add('off'); c2d.classList.remove('off');
    impl = start2D(c2d, { ...inner, verified });
    if (wasPaused) impl.pause();
  };
  impl = startGL(canvas, { ...inner, onLost: fallback });
  if (!impl) { fallback(); }
  if (!impl) impl = { pause() {}, resume() {}, burst() {}, recolor() {}, dispose() {}, paused: () => true, verified: () => 0, mode: 'none' };
  /* A press on the hero is a play with the trace, not the start of a text selection, so selection is
   * off only while a press lasts. Permanent user-select: none would also stop anyone copying the name
   * and the lede; this way select-all and copy still carry them. Released on the window, since a drag
   * can end anywhere. */
  const host = canvas.parentElement;
  const unpress = () => host.classList.remove('pressing');
  host.addEventListener('pointerdown', (e) => {
    // under reduced motion the trace is a still picture, so a drag there is a reader selecting text
    if (calm.matches || e.button > 0 || e.target.closest('a, button, input, textarea')) return;
    host.classList.add('pressing');
  }, { passive: true });
  addEventListener('pointerup', unpress); addEventListener('pointercancel', unpress);
  // Belt and braces for touch: Android starts its long-press word selection after the pointer has
  // already been cancelled, so the class alone is gone by then. The CSS keeps touch heroes
  // unselectable; these catch whatever still slips through on a press.
  host.addEventListener('selectstart', (e) => { if (host.classList.contains('pressing') || coarse.matches && !calm.matches) e.preventDefault(); });
  host.addEventListener('contextmenu', (e) => { if (coarse.matches && !calm.matches && !e.target.closest('a, button, input, textarea')) e.preventDefault(); });
  return {
    pause: () => impl.pause(), resume: () => impl.resume(), burst: () => impl.burst(), recolor: () => impl.recolor(),
    offset: (ts) => impl.offset?.(ts) ?? 0, shot: (kind, at) => impl.shot?.(kind, at),
    dispose: () => impl.dispose(), paused: () => impl.paused(), verified: () => impl.verified(),
    lose: () => impl.lose?.(), get mode() { return impl.mode; },
  };
}
