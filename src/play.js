import * as THREE from 'three';

const WAYS = { arrowup: [0, 1], w: [0, 1], arrowdown: [0, -1], s: [0, -1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
const REACH = 30; // pixels around a small thing that still count as hitting it

/** Everything a visitor can touch in the model, and the labels and speech bubbles above it. */
export function startPlay(city, azimuth, still) {
  const { pacman, animals, drones } = city;
  const layer = document.createElement('div');
  layer.className = 'labels'; layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const label = (name) => { const el = document.createElement('div'); el.className = name; el.hidden = true; layer.append(el); return el; };
  const bubble = label('bubble'), start = label('tag'), goal = label('tag');
  const score = document.getElementById('score'), turn = document.getElementById('turn');
  const sin = Math.sin(azimuth * Math.PI / 180), cos = Math.cos(azimuth * Math.PI / 180), v = new THREE.Vector3();
  let speaker = null, timer = 0, stage = '', best = 0, pointer = [0, 0];

  const put = (el, position, lift) => {
    const [x, y, seen] = city.project(v.copy(position).setY(position.y + lift));
    const half = el.offsetWidth / 2 + 8;
    el.style.visibility = seen ? '' : 'hidden';
    el.style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, x))}px, ${Math.max(el.offsetHeight + 76, y)}px) translate(-50%, -100%)`;
  };
  function say(text, position, lift) {
    speaker = { position, lift };
    bubble.textContent = text; bubble.hidden = false;
    put(bubble, position, lift);
    clearTimeout(timer);
    timer = setTimeout(hush, 1600 + text.length * 55);
  }
  const hush = () => { speaker = null; bubble.hidden = true; };

  const show = (points) => { score.textContent = `${points} points${best ? `, best ${best}` : ''}`; };
  pacman.listen(({ event, score: points }) => {
    if (event === 'score') { show(points); return; }
    if (event === 'idle') { score.textContent = ''; return; }
    best = Math.max(best, points);
    say(event === 'caught' ? `Got me! ${points} points.` : 'Old town cleared. They get faster now.', pacman.body.position.clone(), 24);
    if (event === 'caught') show(0);
  });

  /** Is the click within reach of a thing in the model? Returns the distance in pixels. */
  const away = (x, y, position, lift) => {
    const [px, py] = city.project(v.copy(position).setY(position.y + lift));
    return Math.hypot(px - x, py - y);
  };
  const overDuck = (x, y) => stage !== 'pacman' && away(x, y, animals.duck.position, 6) < REACH;
  const overCat = (x, y) => animals.cat.visible && away(x, y, animals.cat.position, 14) < REACH + 4;

  function press(e) {
    if (e.target.closest('a, button, input, .words') || getSelection()?.toString()) return;
    const x = e.clientX, y = e.clientY;
    pointer = [x, y];
    if (overCat(x, y)) say(animals.pokeCat(still.matches), animals.cat.position, 38);
    else if (overDuck(x, y)) say(animals.pokeDuck(still.matches), animals.duck.position, 18);
    else if (stage === 'flyin') {
      const hit = drones.nearest((p) => away(x, y, p, 0), REACH);
      if (hit < 0) return;
      drones.follow(hit);
      say(drones.story(hit), drones.positionOf(hit), 14);
    } else if (stage === 'pacman') pacman.goTo(city.ground(x, y));
    play.touched = true;
  }
  for (const section of document.querySelectorAll('.chapter')) section.addEventListener('click', press);

  addEventListener('keydown', (e) => {
    if (stage !== 'pacman' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input')) return;
    const key = e.key.toLowerCase(), way = WAYS[key];
    if (key === 'escape') { pacman.release(); return; }
    // up and down keep scrolling the page until the visitor has taken over
    if (!way || (!pacman.driven && (key === 'arrowup' || key === 'arrowdown'))) return;
    e.preventDefault();
    if (!e.repeat) pacman.steer([way[0] * cos - way[1] * sin, -way[0] * sin - way[1] * cos]);
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer = [e.clientX, e.clientY];
    document.body.style.cursor = e.target.closest('.chapter') && !e.target.closest('.words') && (overDuck(...pointer) || overCat(...pointer)) ? 'pointer' : '';
  });

  const play = {
    touched: false, // the picture has to be drawn once more
    get active() { return pacman.driven || (!still.matches && animals.busy); },
    setStage(name) {
      stage = name;
      hush();
      if (name !== 'pacman') pacman.release();
    },
    /** After each drawn frame: keep the labels above their things. */
    frame(view) {
      play.touched = false;
      if (speaker) put(bubble, speaker.position, speaker.lift);
      if (animals.cat.visible) {
        const [x, y] = city.project(animals.cat.position), clamp = (n) => Math.max(-1, Math.min(1, n));
        animals.lookAt(clamp((pointer[0] - x) / 320), clamp((pointer[1] - y) / 320));
      }
      start.hidden = goal.hidden = view.drones < 0.85;
      if (start.hidden) return;
      const { waiting, landed, now, turns, total } = drones.state();
      start.textContent = `Start: ${waiting} waiting`;
      goal.textContent = `Goal: ${landed} of ${total}`;
      turn.textContent = `Turn ${now} of ${turns}`;
      put(start, drones.start, 26); put(goal, drones.goal, 26);
    },
  };
  return play;
}
