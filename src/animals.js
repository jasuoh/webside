import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, lengths, toPoints } from './geometry.js';

// Down the Neckar, past the experimenta and out at the northern edge: [x, z] in metres.
const RIVER = [[20, 690], [89, 567], [142, 417], [172, 368], [212, 253], [209, 119], [75, -15], [-45, -164], [-194, -358], [-275, -470]];
const ROOF = [430, 215];

const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z);
const cone = (r, h, x, y, z) => new THREE.ConeGeometry(r, h, 10).translate(x, y, z);
const part = (color, ...shapes) => new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshLambertMaterial({ color }));

/** You found the source of the rumours. Please do not feed them. */
export function createAnimals(buildings) {
  const group = new THREE.Group();

  const duck = new THREE.Group();
  duck.add(
    part('#ffd21f', ball(5, 0, 3, 0, 0.85, 0.65, 1.25), ball(3, 0, 8, 4), cone(2, 4, 0, 5.5, -6.5)),
    part('#f07a1a', ball(1.5, 0, 7.6, 7.2, 1.1, 0.4, 1.3)));
  const cum = lengths(RIVER);
  group.add(duck);

  const cat = new THREE.Group();
  const eyes = new THREE.Mesh(
    mergeGeometries([ball(0.8, -1.3, 13.6, 3.4), ball(0.8, 1.3, 13.6, 3.4)]), new THREE.MeshBasicMaterial({ color: '#d8ff6a' }));
  cat.add(part('#05070f',
    ball(4, 0, 5, 0, 0.85, 1.3, 0.95), ball(3.4, 0, 13, 0.8), cone(1.3, 3.4, -2, 16.4, 0.8), cone(1.3, 3.4, 2, 16.4, 0.8),
    new THREE.TorusGeometry(4.4, 0.8, 6, 14, Math.PI).rotateX(-Math.PI / 2).translate(3.4, 1, 0)), eyes);
  // a flat roof with few corners, so the middle is really on it
  const [x, y, z] = buildings.filter((b) => !b[1] && b.length <= 14).map((b) => {
    const pts = toPoints(b, 2);
    return [pts.reduce((s, p) => s + p[0], 0) / pts.length, b[0] / 10, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  }).reduce((a, b) => (Math.hypot(b[0] - ROOF[0], b[2] - ROOF[1]) < Math.hypot(a[0] - ROOF[0], a[2] - ROOF[1]) ? b : a));
  cat.position.set(x, y, z);
  group.add(cat);

  return {
    group,
    /** The duck swims with the hours, the cat comes out at night. */
    update(hour, dark) {
      const day = (((hour - 4) % 24) + 24) % 24 / 24;
      const [dx, dz, heading] = along(RIVER, cum, day * cum.at(-1));
      duck.position.set(dx, 0.6 + Math.sin(hour * 40) * 0.3, dz);
      duck.rotation.y = heading;
      cat.visible = dark > 0.9;
    },
  };
}
