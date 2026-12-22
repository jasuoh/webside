import * as THREE from 'three';

/** Flat [x, y, x, y] decimetres (east, north) to [[x, z]] metres in scene space. */
export const toPoints = (flat, from = 0) => {
  const out = [];
  for (let i = from; i < flat.length; i += 2) out.push([flat[i] / 10, -flat[i + 1] / 10]);
  return out;
};

const area = (pts) => pts.reduce((sum, [x, z], i) => {
  const [px, pz] = pts[(i + pts.length - 1) % pts.length];
  return sum + px * z - x * pz;
}, 0);

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/**
 * All houses as one mesh. `wall` holds metres along the wall, metres above
 * ground and a per-house seed; the shader draws lit windows from it at night.
 */
export function housesGeometry(houses) {
  const pos = [], wall = [], col = [];
  houses.forEach((house, id) => {
    const pts = toPoints(house, 2);
    if (area(pts) > 0) pts.reverse(); // outward-facing walls
    const top = house[0] / 10, seed = hash(id + 1), tint = 0.94 + 0.06 * hash(id + 9);
    const tri = (a, b, c, wa, wb, wc) => {
      pos.push(...a, ...b, ...c);
      for (const w of [wa, wb, wc]) wall.push(w ? w[0] : -1, w ? w[1] : 0, seed);
      for (let i = 0; i < 9; i++) col.push(tint);
    };
    const len = (i, j) => Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    const n = pts.length;
    let eaves = top;
    if (house[1]) {
      if (len(0, 1) > len(1, 2)) pts.push(pts.shift()); // edge 0-1 is now a gable end
      eaves = top - Math.min(top * 0.45, len(0, 1) * 0.42);
    }
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], l = Math.hypot(ax - bx, az - bz);
      const a0 = [ax, 0, az], b0 = [bx, 0, bz], a1 = [ax, eaves, az], b1 = [bx, eaves, bz];
      tri(a0, b0, b1, [0, 0], [l, 0], [l, eaves]);
      tri(a0, b1, a1, [0, 0], [l, eaves], [0, eaves]);
    }
    if (house[1]) {
      const mid = (i, j) => [(pts[i][0] + pts[j][0]) / 2, top, (pts[i][1] + pts[j][1]) / 2];
      const at = (i) => [pts[i][0], eaves, pts[i][1]];
      const r = mid(0, 1), s = mid(2, 3);
      tri(at(0), at(1), r); tri(at(2), at(3), s);
      tri(at(1), at(2), s); tri(at(1), s, r);
      tri(at(3), at(0), r); tri(at(3), r, s);
    } else {
      const flat = pts.map(([x, z]) => new THREE.Vector2(x, z));
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) {
        const v = [a, b, c].map((i) => [pts[i][0], top, pts[i][1]]);
        const up = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]);
        if (up > 0) tri(v[0], v[1], v[2]); else tri(v[0], v[2], v[1]);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('wall', new THREE.Float32BufferAttribute(wall, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Flat ribbons along polylines: [{ pts, width }] merged into one geometry. */
export function ribbons(lines, y) {
  const pos = [], index = [];
  for (const { pts, width } of lines) {
    const base = pos.length / 3;
    pts.forEach(([x, z], i) => {
      const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / l) * width / 2, nz = ((bx - ax) / l) * width / 2;
      pos.push(x + nx, y, z + nz, x - nx, y, z - nz);
      if (i) { const k = base + i * 2; index.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

export function flatShape(flat, y) {
  const shape = new THREE.Shape(toPoints(flat).map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0);
}

/** Point at distance d along a polyline, plus its heading. */
export function along(pts, cum, d) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < d) i++;
  const t = Math.min(1, Math.max(0, (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
  const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
  return [ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bx - ax, bz - az)];
}

export const lengths = (pts) => pts.reduce((c, p, i) => {
  c.push(i ? c[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0);
  return c;
}, []);
