/* The home page's run ("One take", see home.css).
 *
 * The page is one run of the game. Eight sections are the eight sides of a ring. On the first screen
 * a ball drops on it and catches side 1. Scrolling unrolls the ring into a rail down the left edge,
 * and the ball rides it. Reaching a section catches its side: the bar fills, the ring in the header
 * gains a side, and with Sound on the side's chord plays (the game's own loop, Am F C G Am F C E7, in
 * its chime voice: band.js, copied from sfx.gd). A side jumped over stays open. The last screen rolls
 * the rail back up into the ring.
 *
 * There it plays the run back in page order, two beats a side at the site's 120 BPM, with the
 * game's layer gates: the bass joins at two catches in a row, the arpeggio at five, the lead at
 * eight, and an open side is a rest that ends the streak, as a miss does in the game. A full run
 * ends on the loop's home chord.
 *
 * Five sides can also be played: a tap on the beat (1), the five colours (2), the state machine (3),
 * the Buddy's screen (4) and the turntable (5).
 * A played side carries a mark on the ring and the rail, and sounds its whole chord in the run back,
 * so two visitors who did different things hear different runs.
 *
 * Nothing here is needed to read the page. Without this file every side is drawn caught. Under
 * reduced motion the catches still count but nothing animates. Sound starts only inside a press.
 *
 * Also boots the page's small figures: Fig. 05 (one run, on first view), the
 * gameplay loop, the five colours, the stream state machine, the Buddy's screen and the turntable.
 */
const root = document.documentElement, body = document.body;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (id) => document.getElementById(id);
const SIDES = JSON.parse($('sides').textContent);
const N = SIDES.length;
const MEDIA = $('loop').dataset.media;            // the game's folder: loop clip and band.js
const sections = [...document.querySelectorAll('.side')];
const ball = $('ball');
const caught = new Set();
// The run lives as long as the visit: a reload, or a return the browser does not serve from its
// back/forward cache, picks it up again (sessionStorage, like the Sound choice in tap.js).
const played = new Set();
let turnable = false;      // side 5 can be played once its turntable is up (turn.js)
const RUN = 'run-v2';      // v1 had other sides behind the same numbers
const keep = () => { try { sessionStorage.setItem(RUN, JSON.stringify({ caught: [...caught], played: [...played] })); } catch (e) {} };
const kept = (() => { try { return JSON.parse(sessionStorage.getItem(RUN)) || {}; } catch (e) { return {}; } })();
const paint = (n) => { body.classList.add('c' + n); sections[n - 1].classList.add('caught'); };
for (const n of kept.played || []) if (sections[n - 1]) { played.add(n); body.classList.add('p' + n); }
for (const n of kept.caught || []) if (sections[n - 1]) { caught.add(n); paint(n); }

/* ---- sound: one context, opened only inside a press ---- */
const soundBtn = $('sound');
const soundOn = () => soundBtn?.getAttribute('aria-pressed') === 'true';
let ac = null, bus = null, M = null, voice = null, engine = null;
// A failed fetch is forgotten, so the next press tries again.
const load = () => engine ||= import(MEDIA + '/band.js').then((m) => (M = m), (e) => { engine = null; throw e; });
const ready = () => load().then(() => { voice ||= M.voicer(ac, bus); return true; }, () => false);
function audio() {
  if (!window.AudioContext) return null;
  if (!ac) {
    ac = new AudioContext();
    bus = ac.createGain(); bus.gain.value = 0.8;
    bus.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  }
  if (ac.state !== 'running' && !document.hidden) ac.resume();
  ready();
  return ac;
}
// A Sound choice carried over from another page can only start with the first press here.
addEventListener('pointerdown', () => { if (soundOn()) audio(); }, { passive: true });
addEventListener('keydown', () => { if (soundOn()) audio(); });
// The rule's own Sound button is the status bar's toggle, said out loud: one state, two places to press it.
const sound2 = $('sound2');
const mirror = () => { sound2?.setAttribute('aria-pressed', String(soundOn())); body.classList.toggle('snd', soundOn()); };
soundBtn?.addEventListener('click', () => {
  mirror();
  if (!soundOn()) { stop(); ac?.suspend(); return; }
  audio();
  // the answer to the press: the chord of the side you are on
  ready().then((ok) => { if (ok && !playing && here) chord(here - 1, ac.currentTime + 0.05, -14); });
});
sound2?.addEventListener('click', () => soundBtn.click());
addEventListener('pageshow', mirror); mirror();
document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden || !soundOn() ? ac.suspend() : ac.resume(); });

const chord = (i, when, db, notes = 3) => { for (let k = 0; k < notes; k++) voice(M.CHIME, M.CHORD_MIDI[i][k], when, db); };

/* ---- the catch ---- */
let here = 0, intro = false;
const again = (el, k) => { if (!el || calm.matches) return; el.classList.remove(k); void el.getBoundingClientRect(); el.classList.add(k); };
const flash = (bar, ms = 260) => { if (!bar) return; again(bar, 'now'); setTimeout(() => bar.classList.remove('now'), ms); };
function take(n) {
  if (n === 1 && intro) return;              // the ball is still in the air: it catches side 1 itself
  here = n;
  body.style.setProperty('--ballc', `var(--s${n})`);
  body.style.setProperty('--mark', `${(1 - n) * 45}deg`);
  if (caught.has(n)) return;
  caught.add(n); paint(n); keep();
  again(ball, 'land'); flash(bars[n - 1], 520);
  if (soundOn() && voice && ac?.state === 'running') chord(n - 1, ac.currentTime, -16);
  show();
  if (n === N) arrive();
}
// Doing the thing in a section plays its side. It also catches it: your hand was on it.
function playSide(n) {
  if (played.has(n)) return;
  played.add(n); body.classList.add('p' + n); keep();
  if (caught.has(n)) { flash(bars[n - 1], 520); show(); } else take(n);
}
// A side is caught when it crosses the ball: the middle of the screen.
const line = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) take(+e.target.dataset.side); }), { rootMargin: '-50% 0px -50% 0px' });
sections.forEach((s) => line.observe(s));
// Announced only while the last side is on screen: on the way down it would interrupt on every catch.
new IntersectionObserver((es) => { es[es.length - 1].isIntersecting ? say?.setAttribute('role', 'status') : say?.removeAttribute('role'); }).observe(sections[N - 1]);
// A link to a side catches that side. A short section under the header can sit wholly above the middle
// of a tall screen, so the line alone would never close it. On the click, not on hashchange: pressing
// the same link twice changes no hash.
const target = (hash) => { let el = null; try { el = hash.length > 1 && $(decodeURIComponent(hash.slice(1))); } catch (e) {} const n = +el?.closest?.('.side')?.dataset.side; if (n) take(n); };
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a) target(a.hash); });
addEventListener('hashchange', () => target(location.hash));
// On a tall screen the last side never reaches the middle: the end of the page catches it.
const end = document.querySelector('.contact .foot');
if (end) new IntersectionObserver(([e]) => { if (e.isIntersecting) take(N); }, { threshold: 1 }).observe(end);

/* ---- the ring, unrolled ----
 * The ring is a chain of eight bars. t = 0 is the ring, t = 1 the rail. In between, the angle at every
 * joint opens from 45 degrees to 0 while the middle of the chain travels to the left edge, so the ring
 * really does uncurl. t follows the scroll position and nothing else: no timer, no loop, one update per
 * frame that scrolled. At t = 0 the ring in the page is shown and these bars are hidden, so it scrolls
 * with the page and costs nothing. Under reduced motion none of this runs (see .side::before). */
const rings = [$('ring1'), $('ring2')].map((r) => r.querySelector('.oct'));
const [oct1, oct2] = rings;
const rail = Object.assign(document.createElement('div'), { className: 'run-rail' });
rail.setAttribute('aria-hidden', 'true');
rail.innerHTML = '<b class="rail-x"></b>' + SIDES.map((_, i) => `<i class="s${i + 1}" style="--k:${i};--c:var(--s${i + 1})"></i>`).join('');
const bars = [...rail.querySelectorAll('i')];
const hero = sections[0], last = sections[N - 1];
const RAD = Math.PI / 180, STEP = 360 / N, TAN = 2 * Math.tan(STEP / 2 * RAD);
const clamp = (v) => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k, soft = (k) => k * k * (3 - 2 * k);
// over the hero's canvases, under every word
const house = (el) => el === hero ? $('trace2d').after(rail) : el.prepend(rail);
let G = null, dock = -1, lastT = -1, turn = 0;
// Everything the scroll handler needs, in page coordinates, read once per layout change.
function measure() {
  const y = scrollY, box = rail.getBoundingClientRect(), probe = rail.firstChild.getBoundingClientRect(), vh = innerHeight;
  const ring = (o) => {
    const r = o.getBoundingClientRect(), i = o.querySelector('i'), S = r.width;
    return { x: r.left + S / 2, y: r.top + y + S / 2, S, top: r.top + y, w: i.offsetWidth, h: i.offsetHeight, a: 0.44 * S, ball: o.querySelector('b').offsetWidth };
  };
  const max = root.scrollHeight - vh, two = ring(oct2);
  // rolled up when the ring's centre is a little below the middle of the screen, or the page ends,
  // whichever comes first
  const done = Math.min(two.y - vh * 0.62, max - 2);
  G = {
    vh, top: box.top, one: ring(oct1), two, done, from: done - vh * 0.55, open: vh * 0.5,
    x: probe.left + probe.width / 2, w: probe.width, y0: box.top + 10, len: vh - box.top - 20,
    tops: sections.map((s) => s.getBoundingClientRect().top + y), end: last.getBoundingClientRect().bottom + y,
  };
  lastT = -1; place();
}
function setDock(d) {
  if (d === dock) return;
  dock = d;
  root.classList.toggle('dock1', d === 1); root.classList.toggle('dock2', d === 2); root.classList.toggle('docked', d > 0);
  if (d) root.classList.remove('flying');
}
function place() {
  if (!G) return;
  const y = scrollY, up = clamp(y / G.open), down = clamp((y - G.from) / (G.done - G.from));
  if (up === 0) return setDock(1);
  if (down === 1 || playing) return setDock(2);        // a run back keeps the ring whole wherever it is
  setDock(0);
  const t = Math.min(up, 1 - down), R = down > 0 ? G.two : G.one, a0 = down > 0 ? turnTop() : 0;
  const home = down > 0 || y > G.tops[N - 1] - G.vh ? last : hero;
  if (rail.parentNode !== home) house(home);
  root.classList.toggle('flying', t < 1);
  const e = soft(clamp(t / 0.85)), m = soft(t);
  const phi = STEP * (1 - e), h1 = mix(a0, 90, m), F = mix(R.a * TAN, G.len / N, e);
  const W = mix(R.w, G.len / N - G.w * 0.75, e), H = mix(R.h, G.w, m);
  // joints first, then the whole chain is moved so its middle is where it should be
  const P = [[0, 0]]; let cx = 0, cy = 0;
  for (let k = 0; k < N; k++) {
    const h = (h1 + k * phi) * RAD, [px, py] = P[k];
    P.push([px + F * Math.cos(h), py + F * Math.sin(h)]);
    cx += (px + P[k + 1][0]) / 2 / N; cy += (py + P[k + 1][1]) / 2 / N;
  }
  const ox = mix(R.x, G.x, m) - cx, oy = mix(R.y - y, G.y0 + G.len / 2, m) - cy;
  if (t !== lastT || t < 1) {
    bars.forEach((b, k) => {
      const mx = ox + (P[k][0] + P[k + 1][0]) / 2, my = oy + (P[k][1] + P[k + 1][1]) / 2 - G.top;
      b.style.width = W + 'px'; b.style.height = H + 'px';
      b.style.transform = `translate(${mx - W / 2}px, ${my - H / 2}px) rotate(${h1 + k * phi}deg)`;
    });
    lastT = t;
  }
  // the ball: how far down the page you are, in sides. On the ring it sits on the top bar.
  const mid = y + G.vh / 2; let n = 0;
  while (n < N - 1 && G.tops[n + 1] <= mid) n++;
  const at = n + clamp((mid - G.tops[n]) / ((G.tops[n + 1] ?? G.end) - G.tops[n]));
  const s = down > 0 ? mix(at, N - 0.5, soft(down)) : mix(0.5, at, up), k = Math.min(N - 1, Math.floor(s)), h = (h1 + k * phi) * RAD;
  const lift = (R.h + R.ball) / 2 * (1 - m), size = mix(R.ball, 18, m) / 18;
  const bx = ox + P[k][0] + (s - k) * F * Math.cos(h) + lift * Math.sin(h), by = oy + P[k][1] + (s - k) * F * Math.sin(h) - lift * Math.cos(h);
  ball.style.transform = `translate(${bx}px, ${by}px) scale(${size})`;
}
// The ring on the last screen rests with side 8, the one you are on, on top; a run back turns it on.
const turnTop = () => ((turn % 360) + 540) % 360 - 180;
const spin = (deg) => { turn = deg; oct2.style.setProperty('--turn', deg + 'deg'); };
function roll() {
  const on = !calm.matches && !!ball;
  root.classList.toggle('run', on);
  spin(STEP);
  if (!on) { rail.remove(); setDock(-1); G = null; return; }
  if (!rail.parentNode) house(hero);
  measure();
}
let frame = 0;
addEventListener('scroll', () => { frame ||= requestAnimationFrame(() => { frame = 0; place(); }); }, { passive: true });
new ResizeObserver(() => { if (G) measure(); }).observe(body);
addEventListener('resize', () => { if (G) measure(); });
calm.addEventListener('change', roll);

/* The opening: with the page at its top, the ball is in the air. It lands on the page's own beat, and
 * side 1 is caught. After that it hops on every second beat for as long as the ring is on the first
 * screen: the beat you can tap to, seen. The beats come from the hero's trace, so Pause stops the ball. */
function open1() {
  if (calm.matches || scrollY > 4 || caught.has(1)) return;
  intro = true;
  const land = () => {
    if (!intro) return;
    intro = false; take(1); oct1.classList.remove('drop');
    flash(oct1.querySelector('.s1'));
    // the other seven answer once round: these are yours to catch
    if (dock === 1) oct1.querySelectorAll('i:not(.s1)').forEach((b, i) => setTimeout(() => flash(b, 140), 90 + i * 55));
  };
  const drop = () => { oct1.classList.add('drop'); setTimeout(land, 500); };
  const first = () => { removeEventListener('scroll', hurry); $('trace').removeEventListener('trace-beat', first); clearTimeout(late); drop(); };
  const hurry = () => { $('trace').removeEventListener('trace-beat', first); clearTimeout(late); land(); };      // scrolled away before it fell
  const late = setTimeout(() => { $('trace').removeEventListener('trace-beat', first); drop(); }, 1500);          // no clock: fall anyway
  $('trace').addEventListener('trace-beat', first);
  addEventListener('scroll', hurry, { passive: true, once: true });
}
let beats = 0;
$('trace').addEventListener('trace-beat', () => { if (dock === 1 && !intro && !calm.matches && ++beats % 2) again(oct1, 'hop'); });
// a tap on the beat rings the bar the ball is on
addEventListener('judged', (e) => { if (e.detail === 1) { flash(oct1.querySelector('.s1')); playSide(1); } });

/* ---- the last screen ---- */
const count = $('take-n'), say = $('take-line'), playBtn = $('take-play'), label = $('take-label');
const big = [...oct2.querySelectorAll('i')];
const open = () => SIDES.map((s, i) => ({ ...s, n: i + 1 })).filter((s) => !caught.has(s.n));
const names = (list) => list.flatMap((s, i) => {
  const a = Object.assign(document.createElement('a'), { href: '#' + s.id, textContent: s.name });
  return i ? [i === list.length - 1 ? ' and ' : ', ', a] : [a];
});
// what was played, and what else can be: the tap needs the moving clock, the colours need Web Audio
const side = (n) => ({ ...SIDES[n - 1], n });
function byHand() {
  const can = [!calm.matches && 1, window.AudioContext && 2, 3, 4, turnable && 5].filter(Boolean), did = can.filter((n) => played.has(n)), rest = can.filter((n) => !played.has(n));
  if (!rest.length) return [' You played every side that can be played.'];
  return [...(did.length ? [' You played ', ...names(did.map(side)), '.'] : []), ' Also playable: ', ...names(rest.map(side)), '.'];
}
let playing = 0, timers = [], run = null;
// The middle of the ring: the count at rest, the side's name while the run plays (readable with no sound).
const box = $('take-count'), under = $('take-of');
const middle = (name, small) => { box.classList.toggle('named', !!name); count.textContent = name || caught.size; under.textContent = name ? small : 'of 8 caught'; };
const pressed = (on) => { playBtn.classList.toggle('on', on); label.textContent = on ? 'Stop' : 'Play it again'; };
function show() {
  if (!say || playing) return;
  middle();
  const left = open();
  say.replaceChildren(...(left.length ? [`${left.length === 1 ? 'One side' : left.length + ' sides'} still open: `, ...names(left), '.'] : ['All eight sides caught.']), ...byHand());
}
// Arriving with the ring whole: it lights once round, silently. The sound is behind the button.
let arrived = false;
function arrive() {
  if (arrived || calm.matches || caught.size < N) return;
  arrived = true;
  big.forEach((p, i) => setTimeout(() => flash(p), 700 + i * 90));
}

function stop() {
  timers.forEach(clearTimeout); timers = [];
  big.forEach((p) => p.classList.remove('now'));
  oct2.classList.remove('hop', 'fall'); if (!calm.matches && playing) spin(top(N - 1));
  // the run's notes are booked ahead on their own gain: closing it drops the ones not yet played
  if (run) { const r = run; run = null; r.gain.setTargetAtTime(0, ac.currentTime, 0.03); setTimeout(() => r.disconnect(), 250); }
  const was = playing; playing = 0; say?.removeAttribute('aria-live'); place();
  if (was) pressed(false);
  show();
}
// the next turn that brings side i to the top, always the same way round
const top = (i) => { let d = -i * STEP; while (d > turn) d -= 360; return d; };
async function play() {
  if (playing) return stop();
  if (!soundOn()) soundBtn?.click();     // pressing Play is asking for sound; the status bar's toggle says so too
  let ctx = audio(), v = null;
  if (ctx && !(await ready())) ctx = null;      // no engine, no sound: the run still plays on the ring
  if (ctx) { run = ac.createGain(); run.connect(bus); v = M.voicer(ac, run); }
  const chordOn = (i, when, db, notes = 3) => { for (let k = 0; k < notes; k++) v(M.CHIME, M.CHORD_MIDI[i][k], when, db); };
  playing = 1; pressed(true); place(); say.setAttribute('aria-live', 'off'); say.replaceChildren();
  const SLOT = 1, BEAT = 0.5, LEAD = 0.65, t0 = ctx ? ac.currentTime + LEAD : 0;
  const at = (i, fn, early = 0) => timers.push(setTimeout(fn, (LEAD + i * SLOT) * 1000 - early));
  let streak = 0;
  SIDES.forEach((s, i) => {
    const got = caught.has(i + 1), t = t0 + i * SLOT;
    streak = got ? streak + 1 : 0;
    if (got && ctx) {
      const own = played.has(i + 1);
      chordOn(i, t, -12, own ? 5 : 3); chordOn(i, t + BEAT, own ? -14 : -17, own ? 5 : 2);      // a side you played: all five notes of its chord, both beats
      if (streak >= 2) { v(BASS, M.CHORD_MIDI[i][0] - 24, t, -9); v(BASS, M.CHORD_MIDI[i][0] - 17, t + BEAT, -11); }
      if (streak >= 5) for (let k = 0; k < 4; k++) v(ARP, M.CHORD_MIDI[i][(k * 2) % 5] + 12, t + k * BEAT / 2, -15);
      if (streak >= 8) { v(M.CHIME, M.CHORD_MIDI[i][2] + 12, t, -10); v(M.CHIME, M.CHORD_MIDI[i][3] + 12, t + BEAT, -10); }
    }
    // half a beat early the ring turns this side up and the ball leaves; both arrive on the beat
    if (!calm.matches) at(i, () => {
      big.forEach((p) => p.classList.remove('now'));
      spin(top(i)); body.style.setProperty('--ballc', `var(--s${i + 1})`);
      oct2.classList.remove('fall'); again(oct2, 'hop');
    }, 500);
    at(i, () => {
      if (!got) { oct2.classList.remove('hop'); again(oct2, 'fall'); }      // nothing there: it falls through
      big.forEach((p) => p.classList.remove('now'));
      if (got) big[i].classList.add('now');
      middle(s.name, !got ? 'open, a rest' : `${i + 1} of ${N}${played.has(i + 1) ? ', played' : ''}`);
    });
  });
  const full = caught.size === N;
  if (full && ctx) { const t = t0 + N * SLOT; for (const m of [57, 64, 69, 72, 76]) v({ ...M.CHIME, tau: 0.9 }, m, t, -11); }
  at(N, () => {
    big.forEach((p) => p.classList.toggle('now', full));
    timers.push(setTimeout(() => {
      big.forEach((p) => p.classList.remove('now'));
      playing = 0; run?.disconnect(); run = null; pressed(false); middle(); place(); say.removeAttribute('aria-live');
      if (full) {
        const did = [...played].sort().map(side);
        say.replaceChildren('That was your run. Every note in it, you caught on the way down.', ...(did.length ? [' The full chords are the ones you played: ', ...names(did), '.'] : []));
      }
      else say.replaceChildren('The rests are the sides you skipped: ', ...names(open()), '.');
    }, full ? 1600 : 300));
  });
}
// the two layers band.js keeps to itself, from the same recipes (sfx.gd): a triangle bass and a short chime
const BASS = { parts: [['triangle', 1, 0, 1], ['sine', 0.5, 0, 0.4]], attack: 0.012, tau: 0.16, amp: 0.5 };
const ARP = { parts: [['sine', 1, 0, 1], ['sine', 2, 0, 0.28], ['sine', 4, 0, 0.08]], attack: 0.01, tau: 0.18, amp: 0.3 };
playBtn?.addEventListener('click', play);
show();
roll(); open1();
target(location.hash);      // arrived by a deep link

/* ---- figures that run once, on first view (their final state is the stylesheet's default) ---- */
const once = (el, margin = '0px 0px -25% 0px') => {
  if (!el || calm.matches) return;
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('play'); io.disconnect(); } }, { rootMargin: margin });
  io.observe(el);
};
once($('sent'));

/* ---- the gameplay loop: four silent seconds of a real run over its own first frame ----
 * Fetched only when the phone is on the screen, and not at all under reduced motion, Save-Data or
 * a 2G connection: those keep the still. Muted, inline, decorative (the poster's alt says what it
 * shows). It runs past five seconds, so it gets a Pause (WCAG 2.2.2), and it stops off screen. */
const stage = $('loop'), net = navigator.connection;
const lean = net?.saveData || /(^|-)2g$/.test(net?.effectiveType || '');
if (stage && !calm.matches && !lean) {
  let v = null, held = false;
  const btn = $('loop-pause');
  btn.addEventListener('click', () => { held = btn.dataset.paused !== 'true'; btn.dataset.paused = String(held); held ? v.pause() : v.play().catch(() => {}); });
  new IntersectionObserver((es) => {
    if (!es[es.length - 1].isIntersecting) { v?.pause(); return; }
    if (v) { if (!held) v.play().catch(() => {}); return; }
    v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.poster = stage.querySelector('img').src;
    for (const [src, type] of [['loop.webm', 'video/webm'], ['loop.mp4', 'video/mp4']]) v.appendChild(Object.assign(document.createElement('source'), { src: `${MEDIA}/${src}`, type }));
    v.addEventListener('playing', () => { btn.hidden = false; }, { once: true });
    stage.appendChild(v);
  }, { rootMargin: '0px' }).observe(stage);      // only once it is on screen: the game is the first section, and a margin would fetch the clip with the first screen
}

/* ---- the five colours: band.js is fetched when the keys come near, so the first tap already sounds ---- */
const bandEl = $('band');
bandEl?.addEventListener('click', (e) => { if (e.target.closest('.band-key')) playSide(2); });
if (bandEl && window.AudioContext) {
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    const boot = () => load().then(() => M.band(bandEl), () => bandEl.addEventListener('pointerdown', boot, { once: true }));
    boot();
  }, { rootMargin: '600px 0px' });
  near.observe(bandEl);
} else if (bandEl) bandEl.hidden = true;

/* ---- Fig. 03: E-Jam's stream state machine, as drawn in the project's Documentation/FSMs ----
 * Seven states, eleven edges. A press that is not an edge out of the current state is refused. */
const FSM = {
  Created: { Start: 'Sent' },
  Sent: { 'Queue Stream': 'Queued', 'Force Start Stream': 'Running', Failure: 'Error' },
  Queued: { 'Start Stream': 'Running', 'Dequeue Stream': 'Stopped' },
  Running: { 'Stream Finished': 'Finished', 'Stop Stream': 'Stopped' },
  Error: { Restarted: 'Sent' }, Stopped: { Restarted: 'Sent' }, Finished: { Restarted: 'Sent' },
};
const fsm = $('fsm');
if (fsm) {
  const map = fsm.querySelector('.fsm-map'), log = $('fsm-log'), ok = $('fsm-ok'), no = $('fsm-no');
  const b = (t) => Object.assign(document.createElement('b'), { textContent: t });
  let state = 'Created', made = 0, refused = 0;
  fsm.querySelector('.fsm-keys').addEventListener('click', (e) => {
    const ev = e.target.closest('button')?.dataset.ev;
    if (!ev) return;
    playSide(3);
    const to = FSM[state][ev];
    map.querySelectorAll('path.hot').forEach((p) => p.classList.remove('hot'));
    if (!to) {
      no.textContent = ++refused;
      log.replaceChildren('Refused. A stream that is ', b(state), ` has no move called ${ev}.`);
      map.classList.remove('no'); void map.offsetWidth; map.classList.add('no');
      return;
    }
    map.classList.remove('no');
    map.querySelector(`path[data-e="${state}>${to}"]`)?.classList.add('hot');
    map.querySelector('.st.on')?.classList.remove('on');
    map.querySelector(`.st[data-s="${to}"]`).classList.add('on');
    log.replaceChildren(b(ev), `: ${state} to `, b(to), '.');
    ok.textContent = ++made;
    state = to; map.dataset.state = to;
    map.setAttribute('aria-label', map.getAttribute('aria-label').replace(/The stream is \w+\./, `The stream is ${to}.`));
  });
}

/* ---- Fig. 04: the Buddy's screen ----
 * Each key is something that happens at the desk; the screen answers with the face the Buddy really
 * shows for it (screens read from its own frame buffer, the pictures of /prints/monitor-buddy/). A
 * shake is two faces, in order. The words are the write-up's own. */
const FACES = {
  'lunch-break': ['Lunch break. It starts chewing.', 'The Buddy\'s screen: closed happy eyes, a chewing mouth and falling crumbs, with the caption LUNCH BREAK.'],
  'on-air': ['The microphone is in use, so it says ON AIR.', 'The Buddy\'s screen: a red ON AIR sign.'],
  'claude-needs-you': ['Claude Code stopped to ask something. It looks up, surprised, and says so.', 'The Buddy\'s screen: tall surprised eyes with the caption CLAUDE NEEDS YOU.'],
  dizzy: ['Spiral eyes and circling stars.', 'The Buddy\'s screen: spiral eyes with stars and the caption WHOAAA.'],
  really: ['Then a flat REALLY?', 'The Buddy\'s screen: flat half-shut eyes with the caption REALLY?'],
};
const buddy = $('buddy-fig');
if (buddy) {
  const face = $('bd-face'), screen = face.parentNode, log = $('bd-log'), keys = buddy.querySelector('.fsm-keys');
  const src = (f) => `/prints/monitor-buddy/face-${f}-800.webp`;
  let after = 0;
  const put = (f, add) => {
    face.src = src(f); face.alt = FACES[f][1];
    add ? log.append(' ', FACES[f][0]) : log.replaceChildren(FACES[f][0]);
    if (!calm.matches) again(screen, 'swap');
  };
  // the other faces are a few KB each: fetched when the figure comes near, so a press answers at once
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    for (const f in FACES) new Image().src = src(f);
  }, { rootMargin: '600px 0px' });
  near.observe(buddy);
  keys.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    playSide(4);
    clearTimeout(after);
    keys.querySelectorAll('button').forEach((k) => k.setAttribute('aria-pressed', String(k === b)));
    const f = b.dataset.face;
    put(f);
    if (f === 'dizzy') {
      if (!calm.matches) again(screen, 'shake');
      after = setTimeout(() => put('really', true), 1300);
    }
  });
}

/* ---- Off the bed: the turntable ----
 * turn.js and the first clip are fetched when the section comes near, never with the first screen.
 * Under reduced motion, Save-Data or a 2G connection the three stills stay as they are. Turning an
 * object by hand plays side 5. */
const turnEl = $('turn');
if (turnEl && !calm.matches && !lean) {
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    import('/turn.js').then((m) => {
      const t = m.boot(turnEl, { onTurn: () => playSide(5) });
      turnable = !!t; show();
      if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__turn = t;      // gate hook
    }, () => {});
  }, { rootMargin: '600px 0px' });
  near.observe(turnEl);
}

if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__take = { caught, play, stop };   // gate hook
