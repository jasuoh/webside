import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, lengths, toPoints } from './geometry.js';

// Down the Neckar and past the experimenta, at least 8 m from the banks in `city.json`: [x, z] in metres.
const RIVER = [[12, 680], [82, 564], [131, 452], [151, 380], [160, 364], [182, 336], [188, 324], [222, 204], [224, 180],
  [222, 140], [215, 124], [180, 81], [156, 62], [134, 53], [116, 36], [78, -16], [58, -48], [44, -64],
  [-44, -147], [-104, -196], [-141, -240], [-175, -276], [-189, -296], [-204, -324], [-235, -364], [-281, -444], [-288, -460]];
const DASH = 55, JUMP = 0.8, TAME = 3;

const DUCK = ['Quack.', 'Have you tried reading the error message?', 'Explain it to me. Slowly.', 'It works on my pond.',
  'Fine. Meet the interns.', 'Did you save the file?', 'Segfault? I blame the cat.', 'Quack. That is a code review.'];
const CAT = ['Hey! Private roof.', 'You again?', 'Okay. You may stay.'];
const TAMED = ['Purrr.', 'Purrr. The duck knows nothing.', 'Purrr. No bugs up here, only birds.'];

const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz).translate(x, y, z);
const cone = (r, h, x, y, z) => new THREE.ConeGeometry(r, h, 10).translate(x, y, z);
const part = (color, ...shapes) => new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshLambertMaterial({ color }));
const glow = (color, ...shapes) => new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshBasicMaterial({ color }));
const smooth = (t) => t * t * (3 - 2 * t);

function makeDuck(scale) {
  const duck = new THREE.Group();
  duck.add(
    part('#ffd21f', ball(5, 0, 3, 0, 0.85, 0.65, 1.25), ball(3, 0, 8, 4), cone(2, 4, 0, 5.5, -6.5)),
    part('#f07a1a', ball(1.5, 0, 7.6, 7.2, 1.1, 0.4, 1.3)));
  duck.scale.setScalar(scale);
  return duck;
}

/** Sits upright and looks along +z; leans back a little, because everyone looks down on her. */
function makeCat() {
  const cat = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group(), fur = '#0b0f1e';
  const body = new THREE.LatheGeometry(
    [[0, 0], [5.4, 0], [6.2, 2.5], [5.8, 6], [4.3, 10], [3.2, 13], [0, 14.5]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  cat.add(part(fur, body, ball(1.7, -2.2, 1.2, 5.4, 1, 0.7, 1.5), ball(1.7, 2.2, 1.2, 5.4, 1, 0.7, 1.5)));
  cat.add(glow('#ff9a2e', new THREE.TorusGeometry(3.4, 0.55, 8, 24).rotateX(Math.PI / 2).translate(0, 12.6, 0.4), ball(0.95, 0, 11.6, 4)));
  head.add(part(fur, ball(4.3, 0, 0, 0, 1.12, 0.92, 1), cone(1.9, 4.2, -2.9, 4.4, 0), cone(1.9, 4.2, 2.9, 4.4, 0), ball(1.5, 0, -1.2, 3.7, 1.3, 0.8, 0.8)));
  head.add(glow('#ffa3b5', ball(0.45, 0, -0.5, 4.9)));
  const eyes = new THREE.Group();
  eyes.add(glow('#d8ff6a', ball(1.25, -1.9, 0.6, 3.3), ball(1.25, 1.9, 0.6, 3.3)),
    glow('#05070f', ball(0.6, -1.9, 0.6, 4.3, 0.55, 1.5, 0.5), ball(0.6, 1.9, 0.6, 4.3, 0.55, 1.5, 0.5)));
  head.add(eyes);
  head.position.set(0, 16.2, 0.8);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [5, 0, 1], [9, 2, 2], [10.5, 7, 2], [8.5, 10.5, 2]].map((p) => new THREE.Vector3(...p)));
  tail.add(part(fur, new THREE.TubeGeometry(curve, 24, 1.05, 8), ball(1.05, 8.5, 10.5, 2)));
  tail.position.set(3.5, 1.2, -2);
  cat.add(head, tail);
  cat.scale.setScalar(1.5);
  return { cat, head, eyes, tail };
}

/** Flat roofs around Marktplatz with four corners, far enough apart to be worth a jump. */
function findRoofs(buildings) {
  const roofs = [];
  const all = buildings.filter((b) => !b[1] && b.length === 10).map((b) => {
    const pts = toPoints(b, 2), mean = (i) => pts.reduce((s, p) => s + p[i], 0) / 4;
    const side = (i) => Math.hypot(pts[i][0] - pts[i + 1][0], pts[i][1] - pts[i + 1][1]);
    return { at: new THREE.Vector3(mean(0), b[0] / 10, mean(1)), size: Math.min(side(0), side(1)) };
  }).filter(({ at, size }) => size > 11 && at.x > 230 && at.x < 470 && at.z > 150 && at.z < 440)
    .sort((a, b) => b.at.y - a.at.y);
  for (const { at } of all) if (roofs.every((r) => r.distanceTo(at) > 75)) roofs.push(at);
  // she starts at the edge of the old town, not in the middle of the picture
  roofs.sort((a, b) => Math.hypot(b.x - 330, b.z - 290) - Math.hypot(a.x - 330, a.z - 290));
  return roofs.length ? roofs : [new THREE.Vector3(430, 15, 215)];
}

/** You found the source of the rumours. Please do not feed them. */
export function createAnimals(buildings) {
  const group = new THREE.Group(), cum = lengths(RIVER), total = cum.at(-1);

  const duck = makeDuck(1.3), brood = [0, 1, 2].map(() => makeDuck(0.62));
  brood.forEach((d) => { d.visible = false; });
  group.add(duck, ...brood);
  let quacks = 0, hour = 8, ahead = 0, aheadTo = 0, hop = 0, clock = 0;

  const { cat, head, eyes, tail } = makeCat(), roofs = findRoofs(buildings);
  let finds = 0, purrs = 0, roof = 0, jump = 0, look = [0, 0];
  const from = roofs[0].clone();
  cat.position.copy(roofs[0]);
  group.add(cat);

  function swim() {
    const s = Math.min(total, Math.max(0, (((hour - 4) % 24) + 24) % 24 / 24 * total + ahead));
    const float = (d, at, lift) => {
      const [x, z, heading] = along(RIVER, cum, Math.max(0, at));
      d.position.set(x, 0.6 + Math.sin(hour * 40 + clock * 3 + at) * 0.3 + lift, z);
      d.rotation.y = heading;
    };
    float(duck, s, Math.sin(Math.min(1, hop * 2 % 1) * Math.PI) * 9 * (hop > 0 ? 1 : 0));
    brood.forEach((d, i) => float(d, s - 17 - i * 11, 0));
  }

  return {
    group, duck, cat,
    /** True while something still moves and wants to be drawn. */
    get busy() { return hop > 0 || jump > 0 || Math.abs(aheadTo - ahead) > 0.3; },
    /** The duck swims with the hours, the cat comes out at night. */
    update(now, dark) {
      hour = now;
      swim();
      cat.visible = dark > 0.9;
    },
    tick(dt) {
      clock += dt;
      hop = Math.max(0, hop - dt);
      ahead += (aheadTo - ahead) * (1 - Math.exp(-dt * 3));
      if (Math.abs(aheadTo - ahead) <= 0.3) ahead = aheadTo;
      swim();
      jump = Math.max(0, jump - dt);
      const t = smooth(1 - jump / JUMP);
      cat.position.lerpVectors(from, roofs[roof], t);
      cat.position.y += Math.sin(t * Math.PI) * 55;
      const tame = finds >= TAME;
      cat.rotation.x = -0.5 + Math.sin(t * Math.PI) * 0.5;
      head.rotation.set(look[1] * 0.35, look[0] * 0.8, 0);
      tail.rotation.set(0, Math.sin(clock * 1.7) * 0.25 + Math.max(0, Math.sin(clock * 0.9) - 0.9) * Math.sin(clock * 22) * 3, 0);
      eyes.scale.y = clock % 4.3 < 0.13 ? 0.1 : tame ? 0.45 : 1;
      const breath = tame ? Math.sin(clock * 24) * 0.012 : 0;
      cat.scale.set(1.5 * (1 + breath), 1.5, 1.5 * (1 + breath));
    },
    /** Where the pointer is, seen from the cat: -1 to 1 to the right and down. */
    lookAt(x, y) { look = [x, y]; },
    /** The visitor caught the duck. Returns what she has to say. */
    pokeDuck(still) {
      const line = DUCK[quacks++ % DUCK.length];
      if (quacks === 5) brood.forEach((d) => { d.visible = true; });
      if (still) { swim(); return line; }
      hop = 0.95;
      const day = (((hour - 4) % 24) + 24) % 24 / 24 * total;
      aheadTo += day + aheadTo + DASH > total ? -3 * DASH : DASH;
      return line;
    },
    pokeCat(still) {
      if (finds >= TAME) return TAMED[purrs++ % TAMED.length];
      const line = CAT[finds++];
      if (finds < TAME) {
        from.copy(roofs[roof]);
        roof = (roof + 1) % roofs.length;
        if (still) cat.position.copy(roofs[roof]); else jump = JUMP;
      }
      return line;
    },
  };
}
