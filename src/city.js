import * as THREE from 'three';
import { housesGeometry, ribbons, flatShape, toPoints } from './geometry.js';
import { createDrones } from './drones.js';
import { createPacman } from './pacman.js';
import { createAnimals } from './animals.js';
import { sunAt } from './sun.js';

const rad = THREE.MathUtils.degToRad;
const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** Colours of the model for day (0) and night (1). */
const PAINT = {
  house: ['#ffffff', '#53618a'], ground: ['#d9dcda', '#26345c'], street: ['#f3f4f2', '#46568a'],
  water: ['#a9c3cc', '#101c40'], tree: ['#a5b79c', '#233650'],
};

/** A small label that keeps its size on screen and stands on its lower edge. */
function sign(text) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 128; c.height = 104;
  g.fillStyle = '#172036';
  g.beginPath(); g.roundRect(0, 0, 128, 80, 12); g.fill();
  g.beginPath(); g.moveTo(50, 79); g.lineTo(64, 104); g.lineTo(78, 79); g.fill();
  g.fillStyle = '#ffffff';
  g.font = "600 60px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 43);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, transparent: true }));
  s.center.set(0.5, 0); s.scale.set(0.03, 0.0244, 1); s.renderOrder = 3;
  return s;
}

export function createCity(canvas, city, droneData) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // see render()
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 40, 9000);

  const paint = Object.fromEntries(Object.entries(PAINT).map(([name, [day, night]]) => [name, {
    material: new THREE.MeshLambertMaterial({ color: day }), day: new THREE.Color(day), night: new THREE.Color(night),
  }]));
  const add = (geometry, name, { cast = false } = {}) => {
    const mesh = new THREE.Mesh(geometry, paint[name].material);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // the model: plinth, water, streets, houses, trees
  add(new THREE.CylinderGeometry(city.r, city.r, 16, 128).translate(0, -8, 0), 'ground');
  city.water.outer.forEach((w) => add(flatShape(w, 0.5), 'water'));
  city.water.inner.forEach((w) => add(flatShape(w, 0.9), 'ground'));
  add(ribbons(city.streets.map((s) => ({ pts: toPoints(s, 1), width: s[0] / 10 })), 1.4), 'street');

  const night = { value: 0 };
  paint.house.material.vertexColors = true;
  paint.house.material.onBeforeCompile = (shader) => {
    shader.uniforms.night = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 wall; varying vec3 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float night; varying vec3 vWall;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `
        if (vWall.x >= 0.0 && night > 0.0) {
          vec2 cell = vWall.xy / vec2(3.4, 3.2), id = floor(cell), f = fract(cell);
          float pane = step(0.28, f.x) * step(f.x, 0.72) * step(0.3, f.y) * step(f.y, 0.78);
          float lit = step(0.66, rnd(id + vWall.z * 91.7));
          vec3 lamp = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.83, 0.55), rnd(id.yx + vWall.z * 13.0));
          totalEmissiveRadiance += lamp * pane * lit * night;
        }`);
  };
  add(housesGeometry(city.buildings), 'house', { cast: true });

  const trees = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 1), paint.tree.material, city.trees.length);
  const m = new THREE.Matrix4();
  city.trees.forEach(([x, y, crown, h], i) => {
    const r = clamp(crown / 20, 1.5, 7), top = Math.max(h / 10, r * 1.5);
    trees.setMatrixAt(i, m.makeScale(r, r * 1.05, r).setPosition(x / 10, top - r, -y / 10));
  });
  trees.castShadow = trees.receiveShadow = true;
  scene.add(trees);

  // the two walking routes to 42, drawn as the chapter opens
  const routes = [['shortest', '#e2661a', 5], ['shadiest', '#1c4f9c', 5.6]].map(([name, color, y]) => {
    const g = ribbons([{ pts: toPoints(city.routes[name]), width: 9 }], y);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    const ghost = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      color, side: THREE.DoubleSide, transparent: true, opacity: 0.35, depthTest: false }));
    ghost.renderOrder = 2;
    scene.add(mesh, ghost);
    return { mesh, ghost, total: g.index.count };
  });
  const school = sign('42');
  school.position.set(...toPoints(city.routes.school)[0].toSpliced(1, 0, 60));
  scene.add(school);
  const drones = createDrones(droneData), pacman = createPacman(city.pac);
  const animals = createAnimals(city.buildings);
  scene.add(drones.group, pacman.group, animals.group);

  const sun = new THREE.DirectionalLight('#ffffff', 3);
  sun.castShadow = true;
  const small = Math.min(innerWidth, innerHeight) < 700;
  sun.shadow.mapSize.setScalar(small ? 1536 : 2560);
  Object.assign(sun.shadow.camera, { left: -850, right: 850, top: 850, bottom: -850, near: 100, far: 4200 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 1.2;
  const sky = new THREE.HemisphereLight('#dfe9f5', '#cfc9c0', 1.5);
  scene.add(sun, sky);

  const noon = new THREE.Color('#fff6ea'), low = new THREE.Color('#ff9f4a'), moon = new THREE.Color('#8fa6e8');
  const skyDay = new THREE.Color('#dfe9f5'), skyNight = new THREE.Color('#4d63a8');

  function light(hour) {
    const { elevation, azimuth } = sunAt(hour);
    const dark = 1 - smoothstep(elevation, -5, 5), up = Math.max(elevation, 0);
    const moonlit = elevation < 0, evening = azimuth > 180 && azimuth < 360;
    const el = rad(moonlit ? 42 : Math.max(elevation, 3)), az = rad(moonlit ? 215 : azimuth);
    sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(2000);
    sun.color.copy(moonlit ? moon : low).lerp(noon, moonlit ? 0 : evening ? smoothstep(elevation, 6, 40) : smoothstep(elevation, 0, 20));
    sun.intensity = moonlit ? 1.1 * smoothstep(-elevation, 0, 6) : 3.6 * smoothstep(elevation, -1, 12) - up / 90;
    sky.color.copy(skyDay).lerp(skyNight, dark);
    sky.intensity = lerp(evening ? 1.5 : 1.75, 1.6, dark);
    night.value = dark;
    animals.update(hour, dark);
    for (const p of Object.values(paint)) p.material.color.copy(p.day).lerp(p.night, dark);
  }

  let width = 0, height = 0, shadowHour = -1, hadDrones = true, tick = 0;
  let ratio = Math.min(devicePixelRatio, 1.5), slow = 0;
  function resize() {
    width = innerWidth; height = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  }
  resize();
  const spot = new THREE.Vector3(), spot2 = new THREE.Vector2(), ray = new THREE.Raycaster();

  // build every shader and buffer now, not in the middle of a scroll
  light(12);
  camera.position.set(0, 3000, 10);
  camera.lookAt(0, 0, 0);
  renderer.shadowMap.needsUpdate = true;
  drones.update(0); pacman.update(0); animals.tick(0);
  renderer.render(scene, camera);

  return {
    resize,
    /** Lower the resolution a step when a machine cannot keep up. */
    pace(seconds) {
      if (performance.now() < 4000 || seconds > 0.2) return; // loading or a paused tab, not a slow machine
      slow = Math.max(0, slow + (seconds > 0.024 ? 1 : -0.5));
      if (slow < 24 || ratio <= 0.75) return;
      slow = 0;
      ratio = Math.max(0.75, ratio * 0.82);
      resize();
    },
    pacman, animals, drones,
    /** Where a point of the model is on screen: x and y in pixels, and whether it is in view. */
    project(p) {
      const q = spot.copy(p).project(camera);
      return [(q.x + 1) / 2 * width, (1 - q.y) / 2 * height, Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05];
    },
    /** The place on the ground under a pixel, as [x, z]. */
    ground(x, y) {
      ray.setFromCamera(spot2.set((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
      const t = -ray.ray.origin.y / ray.ray.direction.y;
      return [ray.ray.origin.x + ray.ray.direction.x * t, ray.ray.origin.z + ray.ray.direction.z * t];
    },
    /** view: target x/z, distance, azimuth/tilt in degrees, weights per chapter. */
    render(view, dt) {
      light(view.hour);
      animals.tick(dt);
      const wide = width > 860;
      const dist = view.distance * (wide ? Math.max(1, 1.5 / camera.aspect) : 1.12 / Math.min(1, camera.aspect * 1.25));
      const a = rad(view.azimuth), t = rad(view.tilt);
      camera.position.set(view.x + Math.sin(a) * Math.cos(t) * dist, Math.sin(t) * dist, view.z + Math.cos(a) * Math.cos(t) * dist);
      camera.lookAt(view.x, 0, view.z);
      // leave room for the text: left on wide screens, below on narrow ones
      camera.setViewOffset(width, height, wide ? -width * 0.21 * view.shift : 0, wide ? 0 : height * 0.2, width, height);
      routes.forEach(({ mesh, ghost, total }, i) => {
        const part = clamp(view.routes * 2.4 - i * 0.5, 0, 1);
        mesh.visible = ghost.visible = part > 0.001;
        mesh.geometry.setDrawRange(0, Math.floor((total * part) / 6) * 6);
      });
      school.material.opacity = clamp(view.routes * 2 - 1, 0, 1);
      school.visible = school.material.opacity > 0;
      drones.group.visible = view.drones > 0.25;
      drones.group.position.y = (1 - view.drones) * 420;
      if (drones.group.visible) drones.update(dt);
      pacman.group.visible = view.pacman > 0.02;
      pacman.group.scale.y = Math.max(0.01, view.pacman);
      if (pacman.group.visible) pacman.update(dt);
      // shadows move only with the sun and the drones; every other frame is enough
      const flying = drones.group.visible, moved = Math.abs(view.hour - shadowHour) > 0.002;
      const redraw = flying !== hadDrones || ((moved || flying) && ++tick % 2 === 0);
      if (redraw) {
        renderer.shadowMap.needsUpdate = true;
        shadowHour = view.hour; hadDrones = flying;
      }
      renderer.render(scene, camera);
      return moved && !redraw; // the shadows still owe a frame
    },
  };
}
