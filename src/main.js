import './style.css';
import { gantt } from './figures.js';
import { search } from './search.js';
import { temperatureAt } from './weather.js';
import { startMotes } from './motes.js';

gantt();
search();

const root = document.documentElement, clock = document.getElementById('clock');
const slider = document.getElementById('hour'), time = document.getElementById('time'), degrees = document.getElementById('degrees');
const themeColor = document.querySelector('meta[name="theme-color"]');
const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Camera and light per chapter. Hours above 24 are the next morning. */
const VIEWS = {
  hero: { hour: 8, x: 0, z: 0, distance: 3350, azimuth: 24, tilt: 34, shift: 1, routes: 0, drones: 0, pacman: 0, show: 1 },
  shade: { hour: 15, x: 270, z: -190, distance: 2780, azimuth: 0, tilt: 58, shift: 1, routes: 1, drones: 0, pacman: 0, show: 1 },
  flyin: { hour: 19.2, x: 0, z: 0, distance: 2950, azimuth: -62, tilt: 33, shift: 1, routes: 0, drones: 1, pacman: 0, show: 1 },
  pacman: { hour: 23, x: 330, z: 310, distance: 1200, azimuth: -10, tilt: 62, shift: 1, routes: 0, drones: 0, pacman: 1, show: 1 },
  work: { hour: 24, x: 200, z: 0, distance: 1900, azimuth: 0, tilt: 40, shift: 1, routes: 0, drones: 0, pacman: 0, show: 0 },
  end: { hour: 31, x: 0, z: 0, distance: 3000, azimuth: 60, tilt: 32, shift: 1, routes: 0, drones: 0, pacman: 0, show: 1 },
};
// on phones the ways to 42 and across the drone network lie across the screen, above the text
if (matchMedia('(max-width: 860px)').matches) {
  Object.assign(VIEWS.shade, { azimuth: -84, distance: 3000 });
  Object.assign(VIEWS.flyin, { azimuth: -6, distance: 3250, tilt: 40, z: 60 });
}
const KEYS = Object.keys(VIEWS.hero);
/** Differences too small to see, so the picture can come to rest. */
const REST = { hour: 0.004, x: 0.2, z: 0.2, distance: 1, azimuth: 0.02, tilt: 0.02, shift: 0.002, routes: 0.002, drones: 0.002, pacman: 0.002, show: 0.002 };
const stages = [...document.querySelectorAll('[data-stage]')];

const ease = (t) => t * t * (3 - 2 * t);
/** The view the scroll position asks for: hold inside a chapter, move between two. */
function wanted() {
  const h = innerHeight, line = h * 0.5;
  const boxes = stages.map((s) => s.getBoundingClientRect());
  let i = boxes.findIndex((b) => b.bottom > line);
  if (i < 0) i = stages.length - 1;
  const a = VIEWS[stages[i].dataset.stage], theme = stages[i].dataset.theme;
  // the last 55 % of a screen before the border and the first 35 % after it are travel
  const before = h * 0.55, after = h * 0.35, view = { ...a };
  const mix = (from, to, t) => KEYS.forEach((k) => { view[k] = from[k] + (to[k] - from[k]) * ease(t); });
  const left = boxes[i].bottom - line, past = line - boxes[i].top;
  if (i < stages.length - 1 && left < before) mix(a, VIEWS[stages[i + 1].dataset.stage], (before - left) / (before + after));
  else if (i > 0 && past < after) mix(VIEWS[stages[i - 1].dataset.stage], a, (before + past) / (before + after));
  return { view, theme, stage: stages[i].dataset.stage };
}

const nav = [...document.querySelectorAll('.top nav a[href^="#"]')];
function setNav(stage) {
  const here = stage === 'hero' || stage === 'end' ? '' : '#projects';
  for (const a of nav) {
    if (a.hash === here) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }
}

let shownTheme = '';
function setTheme(theme) {
  if (theme === shownTheme) return;
  shownTheme = theme;
  root.dataset.theme = theme;
  themeColor.content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

function setClock(hour, dragging) {
  const h = ((hour % 24) + 24) % 24, minutes = Math.round((h * 60) / 5) * 5 % 1440;
  time.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  degrees.textContent = `usually ${Math.round(temperatureAt(hour))} °C`;
  slider.setAttribute('aria-valuetext', `${time.textContent}, ${degrees.textContent}`);
  if (!dragging) slider.value = h < 4 ? h + 24 : h;
}

// without WebGL the page still works, just without the model
const plainScroll = () => { const { theme, stage } = wanted(); setTheme(theme); setNav(stage); };
plainScroll();
addEventListener('scroll', plainScroll, { passive: true });
if (!still.matches) startMotes(document.getElementById('air'));

async function start() {
  const canvas = document.getElementById('city');
  const [{ createCity }, { startPlay }, { default: data }, { default: drones }] = await Promise.all([
    import('./city.js'), import('./play.js'), import('./data/city.json'), import('./data/drones.json')]);
  const city = createCity(canvas, data, drones);
  removeEventListener('scroll', plainScroll);

  let shownStage = '', override = null, sway = 0, swayTo = 0, last = 0, dirty = true, lively = 0, now = { ...wanted().view };
  slider.addEventListener('input', () => { override = +slider.value; });
  addEventListener('scroll', () => { override = null; }, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') swayTo = (e.clientX / innerWidth - 0.5) * 9; });
  addEventListener('resize', () => { city.resize(); dirty = true; });
  const play = startPlay(city, VIEWS.pacman.azimuth, still);
  root.classList.add('ready');

  function frame(t) {
    requestAnimationFrame(frame);
    const real = Math.min(0.5, (t - last) / 1000 || 0.016), dt = Math.min(0.05, real);
    last = t;
    const { view, theme, stage } = wanted();
    if (stage !== shownStage) { shownStage = stage; setNav(stage); play.setStage(stage); }
    setTheme(override === null ? theme : view.show < 0.5 ? theme : themeFor(override));
    if (override !== null) view.hour = override;
    const k = still.matches ? 1 : 1 - Math.exp(-real * 5);
    let moving = false;
    for (const key of KEYS) {
      const gap = view[key] - now[key];
      if (Math.abs(gap) < REST[key]) { if (gap) { now[key] = view[key]; moving = true; } continue; }
      now[key] += gap * k; moving = true;
    }
    if (!still.matches && Math.abs(swayTo - sway) > 0.02) { sway += (swayTo - sway) * (1 - Math.exp(-real * 3)); moving = true; }
    const animated = play.active || play.touched || (!still.matches && (now.drones > 0.25 || now.pacman > 0.02));
    if (!moving && !animated && !dirty) { lively = 0; return; } // nothing changed, nothing to draw
    dirty = false;
    canvas.style.opacity = now.show.toFixed(3);
    clock.classList.toggle('off', now.show < 0.6);
    if (now.show < 0.01) { lively = 0; return; }
    if (++lively > 5) city.pace(real);
    setClock(now.hour, override !== null);
    dirty = city.render({ ...now, azimuth: now.azimuth + (still.matches ? 0 : sway) }, still.matches && !play.active ? 0 : dt);
    play.frame(now);
  }
  requestAnimationFrame(frame);
}
const themeFor = (hour) => (hour < 5.6 ? 'night' : hour < 6.8 ? 'dawn' : hour < 10 ? 'morning' : hour < 17.8 ? 'day' : hour < 21.2 ? 'evening' : 'night');

start().catch((error) => {
  console.warn('3D model unavailable:', error);
  root.classList.add('no-city');
});
