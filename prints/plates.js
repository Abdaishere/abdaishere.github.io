/* The crown's name plate slides out, so here it does: a tray of plates under the stage. Drag one onto the
 * crown, or press it: the crown turns to the front, the old plate slides up and out of its slot, the new one slides in,
 * and the crown turns on with it. All of it is rendered from the print files (tools/turn/plates.py): an
 * empty crown, and sixteen pictures of each plate on its way out, cut to the part of the frame that changes.
 * They are fetched when somebody reaches for the tray. Reduced motion, or a picture that fails: a straight change.
 */
const DIR = '/img/turn/', CUT = [454, 196, 368, 460], N = 16;
const PLATES = [['legend', 'Certified legend', 'crown'], ['clown', 'Certified clown', 'crown-clown'], ['birthday', 'Happy birthday', 'crown-birthday'], ['king', 'King of Ls', 'crown-king']];
const el = (tag, cls) => { const n = document.createElement(tag); n.className = cls; return n; };

export function plates(t, at, { calm, say }) {
  const { stage, view } = t;
  let on = 0, busy = false, up = false, run = 0;
  const canvas = el('canvas', 'plate-anim'); canvas.width = 960; canvas.height = 720; canvas.hidden = true; canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas); const cx = canvas.getContext('2d');
  const tray = el('div', 'plates'); tray.hidden = true; tray.setAttribute('role', 'group'); tray.setAttribute('aria-labelledby', 'plates-h');
  tray.innerHTML = '<p id="plates-h">Swap the plate <span>' + (matchMedia('(pointer: coarse)').matches ? 'tap one, or hold and drag it on' : 'drag one on, or tap it') + '</span></p>';
  const btns = PLATES.map(([id, name], i) => {
    const b = el('button', 'plate'); b.type = 'button'; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', String(!i));
    const im = new Image(320, 114); im.alt = ''; im.draggable = false; im.dataset.src = `${DIR}crown-plate-${id}.webp`; b.append(im); tray.append(b);
    return b;
  });
  const box = el('div', 'turn-frame'); view.prepend(box); box.append(...[...view.children].filter((n) => n !== box));      // Pause keeps to the corner of the stage
  view.append(tray);

  const pics = {};
  const pic = (name) => pics[name] ||= new Promise((ok, no) => { const im = new Image(); im.onload = () => (im.decode ? im.decode() : Promise.resolve()).then(() => ok(im), () => ok(im)); im.onerror = () => { delete pics[name]; no(); }; im.src = `${DIR}${name}.webp`; });
  const ready = (i) => Promise.all([pic('crown-empty'), pic('crown-slide-' + PLATES[on][0]), pic('crown-slide-' + PLATES[i][0])]);
  const warm = () => { if (!calm && !navigator.connection?.saveData) { pic('crown-empty').catch(() => {}); pic('crown-slide-' + PLATES[on][0]).catch(() => {}); } };
  const [x, y, w, h] = CUT;
  function draw(empty, sheet, k, alpha = 1) {
    cx.clearRect(0, 0, 960, 720); cx.drawImage(empty, 0, 0);
    if (!sheet || alpha <= 0) return;
    // the picture replaces its part of the empty crown (the soft shadow under it would double otherwise)
    if (alpha >= 1) { cx.clearRect(x, y, w, h); }
    cx.globalAlpha = alpha; cx.drawImage(sheet, k % 4 * w, (k >> 2) * h, w, h, x, y, w, h); cx.globalAlpha = 1;
  }
  const slide = (ms, paint, mine) => new Promise((done) => { const t0 = performance.now(); const f = (now) => { if (mine !== run) return done(); const k = Math.min(1, Math.max(0, (now - t0) / ms)); paint(k); k < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });

  async function swap(i) {
    if (busy || !up || i === on) return;
    busy = true; const mine = ++run; tray.classList.add('busy');
    btns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    if (!calm) {
      try {
        const [, got] = await Promise.all([t.front(), Promise.race([ready(i).catch(() => null), new Promise((r) => setTimeout(r, 1500))])]);
        if (got && mine === run) { const [empty, out, into] = got;
          draw(empty, out, 0); canvas.hidden = false;
          const fade = (k) => Math.min(1, (N - 1 - k) / 3);
          await slide(480, (p) => { const k = p * p * (N - 1); draw(empty, out, Math.round(k), fade(k)); }, mine);
          await slide(620, (p) => { const k = (1 - p) ** 2 * (N - 1); draw(empty, into, Math.round(k), fade(k)); }, mine);
        }
      } catch (e) { /* a picture is missing: change it straight */ }
    }
    on = i; const [, name, clip] = PLATES[i];
    t.wear(at, clip, `${DIR}${clip}.webp`, `Render of a gold and red crown with gold gems and a black name plate at the front that reads ${name.toUpperCase()}.`);
    if (mine === run) { say.textContent = `The plate now reads ${name}`; pic(clip).catch(() => {}).then(() => { if (mine === run) canvas.hidden = true; }); }
    busy = false; tray.classList.remove('busy');
  }

  /* drag: a copy of the plate follows the pointer, the stage lights up, letting go over it swaps */
  let d = null, dragged = false, esc = false;
  const over = (e) => { const r = stage.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
  const end = (e, drop) => {
    if (!d || e.pointerId !== d.id) return;
    const { i, ghost, x: x0, y: y0 } = d; d = null; ghost?.remove(); stage.classList.remove('drop', 'over'); btns[i].classList.remove('lifted');
    if (!ghost) return;
    dragged = true; setTimeout(() => { dragged = false; }, 350);
    if (drop && (over(e) || Math.hypot(e.clientX - x0, e.clientY - y0) < 16)) swap(i);
  };
  const lift = (b, me, e) => { if (me.ghost) return; me.ghost = b.firstElementChild.cloneNode(); me.ghost.className = 'plate-ghost'; document.body.append(me.ghost);
    me.ghost.style.width = `${stage.clientWidth * 0.33}px`; me.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -60%)`;
    b.classList.add('lifted'); stage.classList.add('drop'); pic('crown-slide-' + PLATES[me.i][0]).catch(() => {}); };
  btns.forEach((b, i) => {
    b.addEventListener('click', () => { if (!dragged && !esc) swap(i); });
    b.addEventListener('pointerdown', (e) => { if (e.button || busy || i === on || d) return; warm(); const touch = e.pointerType === 'touch'; d = { id: e.pointerId, i, x: e.clientX, y: e.clientY, touch, held: !touch }; b.setPointerCapture(e.pointerId);
      if (touch) { const me = d; setTimeout(() => { if (d === me && !me.gone) { me.held = true; lift(b, me, e); } }, 220); } });
    b.addEventListener('touchmove', (e) => { if (d?.held && e.cancelable) e.preventDefault(); }, { passive: false });
    b.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.held) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d.gone = true; return; }      // a finger that moves before the hold is a scroll
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        lift(b, d, e);
      }
      d.ghost.style.width = `${stage.clientWidth * 0.33}px`;
      d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -60%)`;
      stage.classList.toggle('over', over(e));
    });
    b.addEventListener('pointerup', (e) => { end(e, true); setTimeout(() => { esc = false; }, 0); });
    b.addEventListener('pointercancel', (e) => end(e, false));
  });
  tray.addEventListener('pointerenter', warm); tray.addEventListener('focusin', warm);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && d) { esc = true; end({ pointerId: d.id }, false); } });

  return {
    swap,
    /** only the crown has a tray. It opens above the slots on a phone: keep the pressed slot under the finger */
    show(yes, slot) {
      if (yes === up) return;
      up = yes; run++; canvas.hidden = true;
      const y0 = slot?.getBoundingClientRect().top;
      tray.hidden = !yes;
      if (yes) btns.forEach((b) => { const im = b.firstElementChild; if (!im.src) im.src = im.dataset.src; });
      if (slot) { const by = slot.getBoundingClientRect().top - y0; if (Math.abs(by) > 1) scrollBy({ top: by, behavior: 'instant' }); }
    },
  };
}
