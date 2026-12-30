/* Off the bed: one printed object at a time, on a turntable.
 *
 * The page ships the stills (transparent, on a backdrop drawn by the stylesheet) as plain links.
 * This file is fetched when the section comes near and turns them into a stage: one object, large,
 * turning slowly; the others wait as buttons. Each object is one short clip, a full turn rendered
 * from the file he publishes (336 frames, 14 s), on the same backdrop, in a light and a dark version.
 * Dragging sideways scrubs the clip, so the object follows the finger. Left and Right turn it from
 * the keyboard, Home brings the front back. It turns by itself only while it is on screen, and Pause
 * stops it (it runs past five seconds: WCAG 2.2.2).
 *
 * The clip is fetched whole and played from memory, so scrubbing never waits for the network and
 * does not depend on the server answering range requests. Only the object on stage is fetched.
 * /prints/ uses the same stage for its inventory (prints/inventory.js): onPick says which object is up,
 * calm starts it held, clips = false keeps the stills.
 * Under reduced motion, Save-Data or without this file the stills stay as they are.
 */
const root = document.documentElement;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const darkNow = () => {
  if (!window.CSS?.supports?.('color', 'light-dark(#000, #fff)')) return false;      // the page is light only there
  return root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};

export function boot(box, { onTurn, onPick, start = 0, calm = false, clips = true } = {}) {
  const list = box.querySelector('.objects');
  const items = [...list.children].map((li) => {
    const a = li.querySelector('a'), img = li.querySelector('img');
    return { li, a, img, id: li.dataset.obj, short: li.dataset.short, credit: li.querySelector('small'), href: a.getAttribute('href'), title: a.querySelector('span').textContent, alt: img.alt, clips: {} };
  });
  if (!items.length) return;
  const dir = list.dataset.clips;

  /* ---- the stage ---- */
  const view = el('div', 'turn-view');
  const stage = el('div', 'turn-stage');
  stage.tabIndex = 0;
  stage.setAttribute('role', 'slider');
  stage.setAttribute('aria-orientation', 'horizontal');
  stage.setAttribute('aria-valuemin', '0'); stage.setAttribute('aria-valuemax', '359');
  const still = el('img'); still.alt = ''; still.decoding = 'async'; still.draggable = false;
  const video = el('video');
  video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto'; video.disablePictureInPicture = true;
  video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true'); video.tabIndex = -1;
  const hint = el('span', 'turn-hint', 'Drag to turn'); hint.setAttribute('aria-hidden', 'true');
  stage.append(still, video, hint);
  const pause = el('button', 'btn-plain turn-pause'); pause.type = 'button'; pause.hidden = true;
  pause.innerHTML = '<span class="p-on">Pause</span><span class="p-off">Play</span><span class="sr"> the turntable</span>';
  view.append(stage, pause);

  const say = el('div', 'turn-say');
  const title = el('a', 'turn-title'); const name = el('span');
  title.append(name); title.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>');
  const credit = el('div', 'turn-credit');      // a credit a licence asks for (the page's own <small>, with its link), moved here with its object
  say.append(title, credit);

  /* ---- the others wait as buttons ---- */
  list.setAttribute('aria-label', 'Which print is on the turntable');
  items.forEach((it, i) => {
    const b = el('button', 'ob-pick'); b.type = 'button';
    it.img.alt = ''; it.credit?.remove();
    b.append(it.img, el('span', '', it.short));
    it.a.replaceWith(b); it.btn = b;
    b.addEventListener('click', () => pick(i));
  });
  box.prepend(view); view.after(list); list.after(say);      // the title changes length: it goes last, so nothing under the stage jumps
  box.classList.add('live'); box.closest('.side')?.classList.add('turning');

  /* ---- the clip ---- */
  let cur = -1, dur = 14, ready = false, held = false, stopped = calm, seen = false, moving = false, want = null, busy = false, used = false, timer = 0, drag = null;
  const angle = () => Math.round(((video.currentTime || 0) / dur) * 360) % 360;
  const tell = () => { const d = angle(); stage.setAttribute('aria-valuenow', d); stage.setAttribute('aria-valuetext', d + ' degrees'); };
  const run = () => { if (ready && seen && !held && !moving) video.play().catch(() => {}); };
  const seek = (t) => { want = ((t % dur) + dur) % dur; if (!busy) go(); };
  const go = () => { if (want === null) return; busy = true; const t = want; want = null; video.currentTime = t; };
  video.addEventListener('seeked', () => { busy = false; if (want !== null) go(); });
  const fetchClip = (it, theme, id = it.clip || it.id) => it.clips[id + theme] ||= fetch(`${dir}/${id}-${theme}.mp4`)
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then((b) => URL.createObjectURL(b), (e) => { delete it.clips[id + theme]; throw e; });
  function load(at = 0) {
    if (!clips) return;
    const it = items[cur], n = cur, was = it.clip, theme = darkNow() ? 'dark' : 'light';
    fetchClip(it, theme).then((url) => {
      if (n !== cur || was !== it.clip || theme !== (darkNow() ? 'dark' : 'light')) return;
      video.addEventListener('loadeddata', () => {
        if (n !== cur || was !== it.clip) return;
        dur = video.duration || dur;
        if (at) video.currentTime = Math.min(at, dur - 0.05);
        ready = true; video.classList.add('on'); box.classList.add('ready'); pause.hidden = false;
        tell(); run();
      }, { once: true });
      video.src = url; video.load();
    }, () => {});      // no clip: the still stays
  }
  function pick(i) {
    if (i === cur) return;
    cur = i; const it = items[i];
    ready = moving = false; want = null; busy = false; video.pause(); video.classList.remove('on'); box.classList.remove('ready');
    held = stopped; pause.dataset.paused = String(held);      // a turn by keyboard holds this object only; Pause holds them all
    still.src = it.img.dataset.full || it.img.currentSrc || it.img.src;
    items.forEach((o, k) => o.btn.setAttribute('aria-pressed', String(k === i)));
    name.textContent = it.title; title.href = it.href;
    credit.replaceChildren(...(it.credit ? [it.credit] : [])); credit.hidden = !it.credit;
    stage.setAttribute('aria-label', `${it.alt} Turn it with the left and right arrow keys.`);
    stage.setAttribute('aria-valuenow', '0'); stage.setAttribute('aria-valuetext', '0 degrees');
    onPick?.(i, it);
    load();
  }
  /* an object that can change (the crown's name plate): front() turns it to its first frame and holds it there,
   * wear() gives it another clip and still */
  function front(ms = 420) {
    if (!ready) return Promise.resolve();
    moving = true; drag = null; clearTimeout(timer); video.pause(); stage.classList.remove('drag');
    const n = cur, from = video.currentTime || 0, by = from > dur / 2 ? dur - from : -from, t0 = performance.now();
    return new Promise((done) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / (ms * Math.min(1, Math.abs(by) / 3 + 0.2)));
        if (n !== cur || !ready) { done(); return; }      // the object or its clip changed under it
        seek(k < 1 ? from + by * (1 - (1 - k) ** 3) : 0);
        if (k < 1) requestAnimationFrame(step);
        else (function rest() { ready && n === cur && (busy || want !== null) ? setTimeout(rest, 16) : done(); })();
      };
      requestAnimationFrame(step);
    });
  }
  function wear(i, id, full, alt) {
    const it = items[i]; it.clip = id; it.img.dataset.full = full; moving = false; if (alt) it.alt = alt;
    if (i !== cur) return;
    stage.setAttribute('aria-label', `${it.alt} Turn it with the left and right arrow keys.`);
    ready = false; want = null; busy = false; video.pause(); video.classList.remove('on'); still.src = full; load();
  }
  const hold = (on) => { held = on; pause.dataset.paused = String(on); on ? video.pause() : run(); };
  pause.addEventListener('click', () => { stopped = !held; hold(stopped); });
  const mine = () => { if (!used) { used = true; box.classList.add('used'); onTurn?.(); } };

  /* ---- by finger: sideways turns, up and down still scrolls the page (touch-action: pan-y) ---- */
  stage.addEventListener('pointerdown', (e) => { if (e.button || !ready) return; drag = { id: e.pointerId, x: e.clientX, t: video.currentTime || 0 }; });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!moving) {
      if (Math.abs(dx) < 6) return;
      moving = true; clearTimeout(timer); video.pause(); mine();
      stage.classList.add('drag'); try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    }
    seek(drag.t + (dx / stage.clientWidth) * dur / 2);      // the width of the stage is half a turn
  });
  const drop = (e) => {
    if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    drag = null;
    if (!moving) return;
    moving = false; stage.classList.remove('drag'); tell();
    timer = setTimeout(run, 900);
  };
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(k, drop);
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  /* ---- by keyboard: it stays where you put it ---- */
  stage.addEventListener('keydown', (e) => {
    if (!ready || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowRight: 15, ArrowLeft: -15, PageUp: 45, PageDown: -45 }[e.key];
    if (step === undefined && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault(); mine(); hold(true);
    const now = (want ?? video.currentTime ?? 0);
    const t = e.key === 'Home' ? 0 : e.key === 'End' ? dur * 345 / 360 : now + (step / 360) * dur;
    seek(t);
    const d = Math.round((((t % dur) + dur) % dur) / dur * 360) % 360;
    stage.setAttribute('aria-valuenow', d); stage.setAttribute('aria-valuetext', d + ' degrees');
  });

  /* ---- it turns only while it is looked at; a theme change swaps the backdrop, not the angle ---- */
  // the last entry of a batch is the state now: a resize or a rotation can deliver "left" and "came back" together
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; seen ? run() : video.pause(); }, { threshold: 0.35 }).observe(stage);
  const retheme = () => { if (cur < 0) return; const at = video.currentTime || 0; ready = false; video.pause(); load(at); };
  document.addEventListener('theme-change', retheme);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retheme);

  pick(start);
  return { stage, view, video, pick, front, wear, state: () => ({ cur, ready, held, seen, dur, angle: angle() }) };
}
