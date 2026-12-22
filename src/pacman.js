import * as THREE from 'three';
import { along, lengths, toPoints } from './geometry.js';

const SIZE = 10, SPEED = 62, GHOST_SPEED = 50, FLEE_SPEED = 32, FRIGHT = 7, STEP = 15;
const GHOSTS = ['#ff4b3e', '#ff9ed2', '#3fd0e0', '#ff9a2e'];

/**
 * Pac-Man on the street graph. Ghosts follow the rules of the 42 project:
 * breadth-first search to the player, no turning back unless it is a dead end,
 * and when frightened the step that ends farthest away in walking distance.
 */
export function createPacman({ nodes, edges }) {
  const group = new THREE.Group();
  const links = Array.from({ length: nodes }, () => []);
  const pellets = [], where = [];
  edges.forEach(([u, v, ...flat]) => {
    const pts = toPoints(flat), cum = lengths(pts), len = cum.at(-1);
    const back = pts.slice().reverse(), forth = { to: v, pts, cum, len, dots: [] };
    const rev = { to: u, pts: back, cum: lengths(back), len, dots: forth.dots };
    forth.from = u; rev.from = v; forth.rev = rev; rev.rev = forth;
    links[u].push(forth); links[v].push(rev);
    where[u] = pts[0]; where[v] = pts.at(-1);
    const n = Math.max(1, Math.round(len / STEP));
    for (let i = 0; i < n; i++) {
      const [x, z] = along(pts, cum, ((i + 0.5) / n) * len);
      forth.dots.push(pellets.length);
      pellets.push({ x, z, on: true });
    }
  });

  // the four outermost crossings: ghost corners and power pellets, as in the game
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) =>
    where.reduce((b, p, i) => (p[0] * sx + p[1] * sz > where[b][0] * sx + where[b][1] * sz ? i : b), 0));
  const mid = where.reduce((s, p) => [s[0] + p[0] / nodes, s[1] + p[1] / nodes], [0, 0]);
  const home = where.reduce((b, p, i) =>
    (Math.hypot(p[0] - mid[0], p[1] - mid[1]) < Math.hypot(where[b][0] - mid[0], where[b][1] - mid[1]) ? i : b), 0);
  corners.forEach((c) => pellets.push({ x: where[c][0], z: where[c][1], on: true, power: true }));

  const dots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe3b8' }), pellets.length);
  const m = new THREE.Matrix4();
  const drawDots = () => {
    pellets.forEach((p, i) => {
      const s = p.on ? (p.power ? 5 : 2) : 0;
      dots.setMatrixAt(i, m.makeScale(s, s, s).setPosition(p.x, 6, p.z));
    });
    dots.instanceMatrix.needsUpdate = true;
  };
  dots.frustumCulled = false;
  group.add(dots);

  const yellow = new THREE.MeshLambertMaterial({ color: '#ffd21f', emissive: '#c98a00', side: THREE.DoubleSide });
  const half = new THREE.SphereGeometry(SIZE, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const body = new THREE.Group();
  const upper = new THREE.Mesh(half, yellow), lower = new THREE.Mesh(half, yellow);
  body.add(upper, lower);
  group.add(body);

  const ghostShape = new THREE.LatheGeometry(
    [[9, 0], [9, 10], [8.2, 14], [6, 17.5], [3, 19.4], [0, 20]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const pupil = new THREE.MeshBasicMaterial({ color: '#12204a' });
  const ghosts = GHOSTS.map((color, i) => {
    const mesh = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.55 });
    mesh.add(new THREE.Mesh(ghostShape, skin));
    for (const side of [-3.4, 3.4]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), white);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), pupil);
      eye.position.set(side, 13, 7); dot.position.set(side, 13, 9.2);
      mesh.add(eye, dot);
    }
    group.add(mesh);
    return { mesh, skin, color, corner: corners[i] };
  });

  // characters are drawn over the roofs, so no house ever cuts one in half
  const lift = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  lift.frustumCulled = false; lift.renderOrder = 9;
  lift.onBeforeRender = (renderer) => renderer.clearDepth();
  group.add(lift);
  for (const part of [body, ...ghosts.map((g) => g.mesh)]) part.traverse((o) => { o.renderOrder = 10; });

  const distances = (goal, avoid) => {
    const dist = new Array(nodes).fill(Infinity), queue = [goal];
    dist[goal] = 0;
    for (const n of queue) for (const e of links[n]) {
      if (dist[e.to] === Infinity && !avoid?.has(e.to)) { dist[e.to] = dist[n] + 1; queue.push(e.to); }
    }
    return dist;
  };
  const best = (list, score) => list.reduce((a, b) => (score(b) < score(a) ? b : a));
  const forward = (mover, node) => {
    const open = links[node].filter((e) => e !== mover.edge?.rev);
    return open.length ? open : links[node];
  };

  const pac = {};
  let fright = 0, clock = 0;
  const place = (mover, node) => { mover.edge = best(links[node], () => Math.random()); mover.d = 0; };
  const reset = () => { place(pac, home); ghosts.forEach((g) => { place(g, g.corner); g.wait = 0; }); fright = 0; };
  const refill = () => { pellets.forEach((p) => { p.on = true; }); drawDots(); };

  function steerPac(node) {
    const danger = new Set(fright > 0 ? [] : ghosts.flatMap((g) => [g.edge.to, g.edge.from]));
    const options = links[node].filter((e) => !danger.has(e.to));
    const usable = options.length ? options : links[node];
    // nearest street that still has pellets
    return best(usable, (e) => {
      if (e.dots.some((i) => pellets[i].on)) return e === pac.edge?.rev ? 0.5 : 0;
      const dist = distances(e.to, danger);
      let near = 99;
      links.forEach((l, n) => { if (dist[n] + 1 < near && l.some((k) => k.dots.some((i) => pellets[i].on))) near = dist[n] + 1; });
      return near + Math.random() * 0.1;
    });
  }
  const advance = (mover, step, steer) => {
    mover.d += step;
    while (mover.d >= mover.edge.len) {
      mover.d -= mover.edge.len;
      mover.edge = steer(mover.edge.to);
    }
    return along(mover.edge.pts, mover.edge.cum, mover.d);
  };

  refill(); reset();

  return {
    group,
    centre: mid,
    update(dt) {
      clock += dt;
      fright = Math.max(0, fright - dt);
      const [px, pz, heading] = advance(pac, SPEED * dt, steerPac);
      body.position.set(px, SIZE + 1, pz);
      body.rotation.set(0, heading, Math.PI / 2); // on his side, so the mouth shows from above
      const bite = 0.12 + 0.55 * Math.abs(Math.sin(clock * 9));
      upper.rotation.x = -bite; lower.rotation.x = Math.PI + bite;

      let eaten = false;
      for (const p of pellets) if (p.on && Math.hypot(p.x - px, p.z - pz) < 9) {
        p.on = false; eaten = true;
        if (p.power) fright = FRIGHT;
      }
      if (eaten) { if (pellets.every((p) => !p.on)) refill(); else drawDots(); }

      let caught = false;
      for (const g of ghosts) {
        g.wait = Math.max(0, g.wait - dt);
        const [x, z, turn] = advance(g, g.wait ? 0 : (fright ? FLEE_SPEED : GHOST_SPEED) * dt, (node) => {
          const dist = distances(pac.edge.to);
          return best(forward(g, node), (e) => (fright ? -dist[e.to] : dist[e.to]));
        });
        g.mesh.position.set(x, 1.5 + Math.sin(clock * 5 + x) * 0.8, z);
        g.mesh.rotation.y = turn;
        g.mesh.visible = !g.wait || Math.floor(clock * 6) % 2 === 0;
        const skin = fright ? '#2f4dff' : g.color;
        g.skin.color.set(skin); g.skin.emissive.set(skin);
        if (!g.wait && Math.hypot(x - px, z - pz) < 13) {
          if (fright) { place(g, g.corner); g.wait = 3; } else caught = true;
        }
      }
      if (caught) reset();
    },
  };
}
