// The opening: a crowd standing on the letter one of them wrote.
// From above, the crowd is the black bar over the writer's name.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { motionButton, runScene } from "../../../sites/world/src/loop.mjs";

const INK = 0x0b0d14, CARBON = 0x2136c9;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const damp = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));

function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
function tint(geometry, color) {
  const c = new THREE.Color(color), n = geometry.attributes.position.count, data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(data, i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(data, 3));
  return geometry.index ? geometry.toNonIndexed() : geometry;
}
const lathe = (points, segments) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);

// A person in a long dark coat, hands in pockets.
function bodyShape() {
  const coat = lathe([[.001, .3], [.215, .3], [.205, .55], [.185, .82], [.17, 1], [.19, 1.2], [.215, 1.34], [.19, 1.43], [.1, 1.5], [.066, 1.53], [.064, 1.6], [.001, 1.6]], 18).scale(1, 1, .62);
  const parts = [tint(coat, 0x171b2b)];
  for (const s of [-1, 1]) {
    parts.push(tint(new THREE.CylinderGeometry(.062, .05, .36, 8).translate(s * .085, .17, 0), 0x0b0d14));
    parts.push(tint(new THREE.BoxGeometry(.1, .07, .25).translate(s * .085, .035, .05), 0x0b0d14));
    const arm = new THREE.CapsuleGeometry(.058, .46, 3, 8).rotateZ(s * .1).translate(s * .228, 1.1, .015);
    parts.push(tint(arm, 0x1b2033));
  }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute("uv"); return g; }));
}
// A head with no face, only the bar. The head turns on its own.
function headShape() {
  const parts = [
    tint(new THREE.SphereGeometry(.112, 18, 14).scale(.94, 1.2, 1.02), 0xe6eaf6),
    tint(new THREE.SphereGeometry(.121, 18, 10, 0, Math.PI * 2, 0, Math.PI * .5).scale(.98, 1.17, 1.06).rotateX(-.62).translate(0, .016, -.012), 0x10131f),
    tint(new THREE.BoxGeometry(.29, .062, .05).translate(0, -.004, .1), INK),
  ];
  return mergeGeometries(parts.map((g) => { g.deleteAttribute("uv"); return g; }));
}

const PAPER = [38, 44];
function drawLetter() {
  const canvas = document.createElement("canvas");
  canvas.width = 1824; canvas.height = 2112;
  const c = canvas.getContext("2d"), unit = canvas.width / PAPER[0];
  c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#15217c"; c.textBaseline = "alphabetic";
  // Centre of the sheet is (0, -11.5), so the bar over the name lands on (0, 0).
  const x = (v) => (v + PAPER[0] / 2) * unit, y = (v) => (v + 11.5 + PAPER[1] / 2) * unit;
  const write = (text, left, line, size) => { c.font = `${size * unit}px "Courier Prime", "Courier New", monospace`; c.fillText(text, x(left), y(line)); };
  write("To: The Evening Ledger", -12.5, -26.5, 1.5);
  write("From:", -12.5, -24.4, 1.5);
  c.fillStyle = "#0b0d14"; c.fillRect(x(-7), y(-25.6), 4.2 * unit, 1.45 * unit); c.fillRect(x(-2.2), y(-25.6), 5.8 * unit, 1.45 * unit);
  c.fillStyle = "#15217c";
  ["The cold room at the harbor", "plant has been above 45°F", "since May. The log is filled", "in by hand every Friday, for", "the whole week."].forEach((text, i) => write(text, -12.5, -20.6 + i * 2.1, 1.5));
  write("Signed,", -12.5, -3.9, 3.4);
  // the stamp
  c.save(); c.translate(x(6.6), y(-6.2)); c.rotate(-.09);
  c.strokeStyle = c.fillStyle = "#2136c9"; c.lineWidth = .16 * unit;
  c.strokeRect(-5.4 * unit, -1.75 * unit, 10.8 * unit, 3.3 * unit);
  c.font = `700 ${.8 * unit}px "Courier Prime", monospace`; c.textAlign = "center";
  c.fillText("Sent from inside", 0, -.35 * unit); c.fillText("harborfoods.example", 0, .85 * unit);
  c.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

export async function openCrowd(hero) {
  const canvas = hero.querySelector(".crowd");
  const stage = hero.querySelector(".stage");
  await Promise.all([document.fonts.load('40px "Courier Prime"'), document.fonts.load('700 40px "Courier Prime"')]);
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(CARBON, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(CARBON, 10, 46);
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 400);
  scene.add(new THREE.HemisphereLight(0xaebcff, 0x8a97e8, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 3.2);
  sun.position.set(-9, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 12, bottom: -12, near: 1, far: 45 });
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  scene.add(sun);

  const sheet = new THREE.Group(); sheet.rotation.x = -Math.PI / 2; sheet.position.set(0, 0, -11.5); scene.add(sheet);
  sheet.add(new THREE.Mesh(new THREE.PlaneGeometry(...PAPER), new THREE.MeshBasicMaterial({ map: drawLetter() })));
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(...PAPER), new THREE.ShadowMaterial({ color: 0x15217c, opacity: .5 }));
  shade.position.z = .01; shade.receiveShadow = true; sheet.add(shade);
  const closing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0 }));
  closing.rotation.x = -Math.PI / 2; closing.position.y = .02; scene.add(closing);

  const columns = small ? 34 : 46, rows = small ? 9 : 10, count = columns * rows;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const bodies = new THREE.InstancedMesh(bodyShape(), material, count);
  const heads = new THREE.InstancedMesh(headShape(), material, count);
  for (const mesh of [bodies, heads]) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); }
  const r = random(97);
  const people = Array.from({ length: count }, (_, i) => {
    const c = i % columns - (columns - 1) / 2, w = Math.floor(i / columns) - (rows - 1) / 2;
    return { c, w, dx: (r() - .5) * .42, dz: (r() - .5) * .46, tall: .9 + r() * .2, wide: .92 + r() * .2, turn: (r() - .5) * .9, tilt: 0, face: (r() - .5) * 1.4, lag: 1.4 + r() * 3.4, phase: r() * 7, shy: r() };
  });

  const pointer = { x: 0, y: .1, at: 0 };
  let progress = 0, shown = 0, clock = 0;
  const o = new THREE.Object3D(), look = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), up = new THREE.Vector3(), spot = new THREE.Vector3();

  function size(w, h, ratio) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function draw(dt, time) {
    clock = time;
    shown = scenePlayer?.still ? progress : damp(shown, progress, 6, dt);
    const tall = camera.aspect < 1;
    const rise = smooth(.1, .78, shown), close = smooth(.25, .72, shown);

    // from inside the crowd, up over it, to straight above the page
    const low = [1.1, tall ? 1.95 : 1.82, tall ? 13 : 11.2];
    const wide = (tall ? 36 : 29.5) / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
    const top = [0, wide, tall ? -8 : -2.5];
    const arc = Math.sin(rise * Math.PI);
    eye.set(mix(low[0], top[0], rise) + arc * 6, low[1] * (top[1] / low[1]) ** rise, mix(low[2], top[2] + .01, rise) + arc * 9);
    aim.set(mix(-.6, top[0], smooth(0, .8, rise)), mix(tall ? 2.5 : 2.62, 0, smooth(0, .6, rise)), mix(0, top[2], smooth(0, 1, rise)));
    up.set(0, 1 - smooth(.6, 1, rise), -smooth(.35, 1, rise) - .0001).normalize();
    camera.up.copy(up);
    camera.position.copy(eye);
    if (!scenePlayer?.still) { camera.position.x += Math.sin(time * .22) * .12 * (1 - rise); camera.position.y += Math.sin(time * .31) * .03 * (1 - rise); }
    camera.lookAt(aim);
    scene.fog.near = mix(9, 400, smooth(0, .5, rise)); scene.fog.far = mix(34, 900, smooth(0, .5, rise));

    // where everybody is looking: the pointer, then up at you
    spot.set(pointer.x, pointer.y, .5).unproject(camera).sub(camera.position).normalize().multiplyScalar(5.5).add(camera.position);
    const sx = mix(.86, (small ? .66 : .5), close), sz = mix(.98, .41, close);
    people.forEach((p, i) => {
      const loose = 1 - close * .88;
      const x = p.c * sx + p.dx * loose + (p.w % 2 ? .18 : 0), z = p.w * sz + p.dz * loose;
      const sway = scenePlayer?.still ? 0 : Math.sin(time * .8 + p.phase) * .012 * (1 - close);
      o.position.set(x, 0, z); o.rotation.set(0, p.turn * (1 - close), sway); o.scale.set(p.wide, p.tall, p.wide); o.updateMatrix();
      bodies.setMatrixAt(i, o.matrix);
      look.set(spot.x - x, spot.y - 1.7 * p.tall, spot.z - z);
      const watching = p.shy > .12 ? 1 : 0;
      const face = clamp(Math.atan2(look.x, look.z), -1.25, 1.25) * watching + p.face * (1 - watching);
      const tilt = clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -.75, .4) * watching;
      const speed = scenePlayer?.still || dt === 0 ? 1 : 1 - Math.exp(-p.lag * dt);
      p.now = mix(p.now ?? face, face * (1 - close), speed); p.tilt = mix(p.tilt, tilt * (1 - close), speed);
      o.position.y = 1.685 * p.tall; o.rotation.set(p.tilt, p.now, sway, "YXZ"); o.scale.setScalar(.98); o.updateMatrix();
      heads.setMatrixAt(i, o.matrix);
    });
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    closing.scale.set(columns * sx + .7, rows * sz + .5, 1);
    closing.material.opacity = smooth(.5, 1, close);
    renderer.render(scene, camera);
  }

  let scenePlayer;
  function follow() {
    const room = hero.offsetHeight - stage.offsetHeight;
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, room));
    hero.style.setProperty("--p", progress.toFixed(4));
    hero.dataset.part = progress < .14 ? "words" : progress < .3 ? "" : progress < .58 ? "crowd" : progress < .8 ? "" : "bar";
    scenePlayer?.repaint();
  }
  follow();
  shown = progress;
  scenePlayer = runScene({ canvas, watch: stage, size, draw, maxRatio: small ? 1.5 : 1.75, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  addEventListener("scroll", follow, { passive: true });
  addEventListener("pointermove", (event) => {
    pointer.x = event.clientX / innerWidth * 2 - 1; pointer.y = 1 - event.clientY / innerHeight * 2;
  }, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); document.documentElement.classList.remove("has-3d"); });
  motionButton(hero.querySelector(".motion"), scenePlayer);
  hero.classList.add("ready");
}
