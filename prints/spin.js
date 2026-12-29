/* A post's turning lead picture. The page ships the still; this lays the clip over it: the same 14 s turn
 * the home page plays (web/turn.js), on the light or the dark ground. It plays only while it is on screen,
 * Pause stops it (WCAG 2.2.2), and under reduced motion or Save-Data the still stays and nothing is fetched.
 */
const box = document.querySelector('.spin');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement, scheme = matchMedia('(prefers-color-scheme: dark)');
const theme = () => {
  if (!window.CSS?.supports?.('color', 'light-dark(#000, #fff)')) return 'light';
  return (root.dataset.theme ? root.dataset.theme === 'dark' : scheme.matches) ? 'dark' : 'light';
};

if (box && !calm.matches && !navigator.connection?.saveData) {
  const v = document.createElement('video');
  v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.tabIndex = -1;
  v.setAttribute('aria-hidden', 'true');      // the still under it carries the description
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn-plain';
  let seen = false, held = false, now = '';
  const run = () => { if (now && seen && !held) v.play().catch(() => {}); else v.pause(); };
  const say = () => { b.innerHTML = `${held ? 'Play' : 'Pause'}<span class="sr"> the turning picture</span>`; };
  const load = () => {
    const t = theme();
    if (t === now) return;
    const at = v.currentTime || 0;
    now = t; box.classList.remove('on');
    v.addEventListener('loadeddata', () => { if (at) v.currentTime = at; box.classList.add('on'); b.hidden = false; run(); }, { once: true });
    v.src = `${box.dataset.clip}-${t}.mp4`;
  };
  b.hidden = true; say();
  b.addEventListener('click', () => { held = !held; say(); run(); });
  box.append(v, b);
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen && !now) load(); run(); }, { threshold: 0.2 }).observe(box);
  const retheme = () => { if (now) load(); };
  document.addEventListener('theme-change', retheme);
  scheme.addEventListener('change', retheme);
  calm.addEventListener('change', () => { if (calm.matches) { held = true; say(); run(); } });
}
