/* The inventory on /prints/. Every slot is a button; the picked print goes on the turntable the home page
 * uses (web/turn.js: drag or arrow keys turn it) and its sheet opens beside it. The address keeps the
 * pick (#bowl-lid), so a print can be linked. Without this file the slots link to the sheets.
 * Reduced motion: nothing turns until it is dragged. Save-Data: the stills stay, no clip is fetched.
 */
import { boot } from '/turn.js';
import { plates } from './plates.js';

const box = document.querySelector('.inv');
if (box) {
  const sheets = [...box.querySelectorAll('.sheet')], ids = sheets.map((s) => s.id);
  const slots = [...box.querySelectorAll('.objects > li')];
  const fromHash = () => ids.indexOf(decodeURIComponent(location.hash.slice(1)));
  const tag = document.createElement('p'); tag.className = 'turn-tag'; tag.setAttribute('aria-hidden', 'true');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = Math.max(0, fromHash());
  let first = true, stage, tray;
  const say = document.createElement('p'); say.className = 'sr'; say.setAttribute('role', 'status'); box.append(say);
  const name = (i) => sheets[i].querySelector('h2').textContent;
  const t = boot(box, {
    start, calm, clips: !navigator.connection?.saveData,
    onPick(i) {
      tray?.show(ids[i] === 'crown', slots[i]);
      sheets.forEach((s, k) => { s.hidden = k !== i; });
      tag.innerHTML = `<b>${slots[i].dataset.short}</b> ${String(i + 1).padStart(2, '0')} / ${ids.length}`;
      if (first) { first = false; return; }
      say.textContent = `${name(i)}, ${i + 1} of ${ids.length}`;
      history.replaceState(null, '', '#' + ids[i]);
      stage.classList.remove('in'); void stage.offsetWidth; stage.classList.add('in');
    },
  });
  stage = t.stage; stage.append(tag);
  if (ids.includes('crown')) { tray = plates(t, ids.indexOf('crown'), { calm: calm || !!navigator.connection?.saveData, say }); tray.show(ids[start] === 'crown'); }
  box.querySelector('.objects').setAttribute('aria-label', 'Inventory: pick a print');
  addEventListener('hashchange', () => { const i = fromHash(); if (i >= 0) t.pick(i); });

  // arrow keys walk the slots like a game inventory; Enter or Space picks
  const btns = slots.map((s) => s.querySelector('button'));
  btns.forEach((b, i) => b.setAttribute('aria-label', `${slots[i].dataset.short}: ${name(i)}`));
  // a shared link on a phone: show the render, not only the sheet under it
  if (fromHash() >= 0 && innerWidth < 960) {
    let own = false; for (const k of ['pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(k, () => { own = true; }, { once: true, passive: true });
    const up = () => { if (!own) box.scrollIntoView(); };
    requestAnimationFrame(up); addEventListener('load', () => setTimeout(up, 60), { once: true });
  }
  box.querySelector('.objects').addEventListener('keydown', (e) => {
    const at = btns.indexOf(document.activeElement); if (at < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const cols = getComputedStyle(box.querySelector('.objects')).gridTemplateColumns.split(' ').length;
    const to = at + ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key] || 0);
    if (to === at || !btns[to]) return;
    e.preventDefault(); btns[to].focus();
  });
}
