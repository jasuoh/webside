/**
 * What floats in the air: seeds by day, golden dust in the evening, fireflies
 * at night. The mouse stirs them; fireflies are curious and come closer.
 * A plain 2D canvas of its own, so the city underneath can stay at rest.
 */
const LOOK = {
  morning: { color: '110,128,138', alpha: 0.5, size: 1, glow: 0 },
  day: { color: '112,130,112', alpha: 0.5, size: 1, glow: 0 },
  evening: { color: '190,92,22', alpha: 0.6, size: 1.1, glow: 0.25 },
  night: { color: '255,208,120', alpha: 0.95, size: 1.15, glow: 1 },
  dawn: { color: '104,126,158', alpha: 0.5, size: 1, glow: 0 },
};
const REACH = 170;

const sprites = Object.fromEntries(Object.entries(LOOK).map(([name, { color, glow }]) => {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 64;
  const paint = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  paint.addColorStop(0, `rgba(${color},1)`);
  paint.addColorStop(0.2, `rgba(${color},.95)`);
  paint.addColorStop(0.28, `rgba(${color},${0.3 * glow})`);
  paint.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = paint;
  g.fillRect(0, 0, 64, 64);
  return [name, c];
}));

export function startMotes(canvas) {
  const g = canvas.getContext('2d'), root = document.documentElement;
  let w = 0, h = 0, motes = [], limit = 1, slow = 0, last = 0, lastScroll = scrollY;
  const mouse = { x: -999, y: -999, vx: 0, vy: 0, on: false };

  const create = () => ({
    x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0,
    depth: 0.35 + Math.random() ** 2 * 0.65, // near ones are larger and faster
    phase: Math.random() * 6.28, look: root.dataset.theme, wait: 0,
  });
  function resize() {
    const ratio = Math.min(devicePixelRatio, 1.5);
    w = innerWidth; h = innerHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(190, Math.max(45, (w * h) / 9500)) * limit);
    motes.length = Math.min(motes.length, count);
    while (motes.length < count) motes.push(create());
  }
  resize();
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (mouse.on) { mouse.vx += e.clientX - mouse.x; mouse.vy += e.clientY - mouse.y; }
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { mouse.on = false; });

  function frame(t) {
    requestAnimationFrame(frame);
    const real = (t - last) / 1000, dt = Math.min(0.04, Math.max(0.001, real));
    last = t;
    // fewer motes on machines that struggle
    slow = real > 0.5 ? 0 : Math.max(0, slow + (real > 0.024 ? 1 : -0.5));
    if (slow > 40 && limit > 0.3) { slow = 0; limit *= 0.7; resize(); }

    const theme = root.dataset.theme, night = theme === 'night', time = t / 1000;
    const scrolled = Math.max(-120, Math.min(120, scrollY - lastScroll));
    lastScroll = scrollY;
    const push = 1 - Math.exp(-dt * 9), drag = Math.exp(-dt * 1.9);
    // pointer speed in px/s, capped so a flick does not empty the screen
    const speed = Math.hypot(mouse.vx, mouse.vy) / dt, cap = Math.min(1, 900 / (speed || 1)) / dt;
    const wx = mouse.vx * cap, wy = mouse.vy * cap;
    mouse.vx = mouse.vy = 0;

    g.clearRect(0, 0, w, h);
    for (const m of motes) {
      if (m.look !== theme) { // change one by one, not all at once
        m.wait += dt;
        if (m.wait > (m.phase / 6.28) * 0.9) { m.look = theme; m.wait = 0; }
      }
      const dx = m.x - mouse.x, dy = m.y - mouse.y, d = Math.hypot(dx, dy) || 1;
      if (mouse.on && d < REACH) {
        const near = (1 - d / REACH) ** 2;
        m.vx += (wx * 0.75 - (dy / d) * speed * 0.12 * cap * dt) * near * push;
        m.vy += (wy * 0.75 + (dx / d) * speed * 0.12 * cap * dt) * near * push;
        if (!night) { m.vx += (dx / d) * near * 260 * dt; m.vy += (dy / d) * near * 260 * dt; }
      }
      if (night && mouse.on && d < REACH * 2 && d > 46) { m.vx -= (dx / d) * 42 * dt; m.vy -= (dy / d) * 42 * dt; }
      m.vx *= drag; m.vy *= drag;
      const calm = night ? 0.45 : 1;
      m.x += (m.vx + (13 + Math.sin(time * 0.5 + m.phase) * 11) * calm * m.depth) * dt;
      m.y += (m.vy + (Math.sin(time * 0.8 + m.phase * 3) * 10 - 3) * m.depth) * dt - scrolled * 0.22 * m.depth;
      if (m.x < -20) m.x += w + 40; else if (m.x > w + 20) m.x -= w + 40;
      if (m.y < -20) m.y += h + 40; else if (m.y > h + 20) m.y -= h + 40;

      const look = LOOK[m.look];
      const blink = look.glow === 1 ? 0.2 + 0.8 * Math.max(0, Math.sin(time * 1.3 + m.phase * 5)) ** 2 : 1;
      const size = 26 * look.size * m.depth;
      g.globalAlpha = look.alpha * blink * (0.35 + 0.65 * m.depth);
      g.drawImage(sprites[m.look], m.x - size / 2, m.y - size / 2, size, size);
    }
  }
  requestAnimationFrame(frame);
}
