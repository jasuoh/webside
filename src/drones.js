import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GAP = 128, HEIGHT = 135, TURN = 0.75, REST = 2.5;

/** Replays the recorded planner output: one position per drone and turn. */
export function createDrones({ tracks, zones, links, turns }) {
  const group = new THREE.Group();
  const at = (x, y) => [(x - 4) * GAP, (y - 2.5) * GAP];

  const arm = (angle) => new THREE.BoxGeometry(21, 1.6, 2.4).rotateY(angle);
  const rotor = (x, z) => new THREE.CylinderGeometry(4.6, 4.6, 0.9, 14).translate(x, 1.4, z);
  const mesh = new THREE.InstancedMesh(
    mergeGeometries([arm(Math.PI / 4), arm(-Math.PI / 4), new THREE.BoxGeometry(7, 4, 7),
      rotor(7, 7), rotor(-7, 7), rotor(7, -7), rotor(-7, -7)]).scale(1.35, 1.35, 1.35),
    new THREE.MeshLambertMaterial({ color: '#27324a' }), tracks.length);
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const ring = new THREE.TorusGeometry(17, 1.1, 6, 36).rotateX(Math.PI / 2);
  const open = zones.filter((z) => !z[2]);
  const rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: '#ffffff' }), open.length);
  const m = new THREE.Matrix4(), blocked = new Set(zones.filter((z) => z[2]).map((z) => `${z[0]},${z[1]}`));
  open.forEach(([x, y, , slow], i) => {
    const [px, pz] = at(x, y);
    rings.setMatrixAt(i, m.makeTranslation(px, HEIGHT - 5, pz));
    rings.setColorAt(i, new THREE.Color(slow ? '#e2661a' : '#ffffff'));
  });
  const line = [];
  for (const [ax, ay, bx, by] of links) {
    if (blocked.has(`${ax},${ay}`) || blocked.has(`${bx},${by}`)) continue;
    const [x0, z0] = at(ax, ay), [x1, z1] = at(bx, by), l = Math.hypot(x1 - x0, z1 - z0);
    const cut = 17 / l;
    line.push(x0 + (x1 - x0) * cut, HEIGHT - 5, z0 + (z1 - z0) * cut, x1 - (x1 - x0) * cut, HEIGHT - 5, z1 - (z1 - z0) * cut);
  }
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(line, 3)),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
  group.add(mesh, rings, lines);

  // drones sharing a zone sit on a small spiral instead of inside each other
  const slot = tracks.map((_, i) => [Math.cos(i * 2.4) * Math.sqrt(i) * 5.5, Math.sin(i * 2.4) * Math.sqrt(i) * 5.5]);
  const count = tracks.map((t) => {
    const crowd = []; // how strongly to spread at each turn
    for (let k = 0; k <= turns; k++) {
      let n = 0;
      for (const o of tracks) if (o[k * 2] === t[k * 2] && o[k * 2 + 1] === t[k * 2 + 1]) n++;
      crowd.push(n > 1 ? Math.min(1, 0.45 + n / 40) : 0);
    }
    return crowd;
  });
  let clock = 7 * TURN; // start with some drones already on their way
  return {
    group,
    update(dt) {
      clock = (clock + dt) % (turns * TURN + REST);
      const turn = Math.min(turns, clock / TURN), k = Math.min(turns - 1, Math.floor(turn));
      let t = turn - k; t = t * t * (3 - 2 * t);
      tracks.forEach((p, i) => {
        const mix = (a, b) => a + (b - a) * t;
        const [x, z] = at(mix(p[k * 2], p[k * 2 + 2]), mix(p[k * 2 + 1], p[k * 2 + 3]));
        const s = mix(count[i][k], count[i][k + 1]);
        mesh.setMatrixAt(i, m.makeTranslation(x + slot[i][0] * s, HEIGHT + Math.sin(clock * 3 + i) * 1.5, z + slot[i][1] * s));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
