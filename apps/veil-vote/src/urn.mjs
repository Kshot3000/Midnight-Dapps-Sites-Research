// The opening: a Greek voting urn. Clay-covered pebbles go in, all alike. When voting closes the urn
// tips, the clay cracks off, and the light and dark pebbles line up to be counted.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clamp, mix, playOpening, random, smooth } from "../../../sites/world/opening.mjs";

const CLAY = 0xd4622f, GLAZE = "#17100e", RED = "#cf6030", CREAM = "#f0dcc0", TAU = Math.PI * 2;
const VOTES = "0100101001100".split("").map(Number), STONE = .25;

// The picture that runs round the urn: key pattern, tongues, and a queue of people each holding a pebble
function frieze(wide) {
  const canvas = document.createElement("canvas"); canvas.width = wide; canvas.height = wide / 2;
  const c = canvas.getContext("2d"), k = wide / 4096, W = 4096, H = 2048; c.scale(k, k);
  c.fillStyle = GLAZE; c.fillRect(0, 0, W, H);
  const band = (top, bottom, color) => { c.fillStyle = color; c.fillRect(0, top, W, bottom - top); };
  const key = (top, size, color) => { c.strokeStyle = color; c.lineWidth = size * .13; c.lineJoin = "miter"; const step = W / Math.round(W / size); c.beginPath(); for (let x = 0; x < W; x += step) { const u = step / 8; c.moveTo(x, top + size); for (const [a, b] of [[7, 8], [7, 1], [2, 1], [2, 5.500], [4.700, 5.500], [4.700, 3.300]]) c.lineTo(x + a * u, top + b * size / 8); c.moveTo(x + 7 * u, top + size); c.lineTo(x + 8 * u, top + size); } c.stroke(); };
  band(560, 760, RED); key(585, 150, GLAZE); band(800, 1400, RED); band(1440, 1560, RED); c.fillStyle = CREAM; c.fillRect(0, 782, W, 9); c.fillRect(0, 1414, W, 9);
  for (let i = 0; i < 64; i++) { c.fillStyle = i % 2 ? GLAZE : CREAM; c.beginPath(); c.ellipse((i + .5) * 64, 1444, 24, 96, 0, 0, Math.PI); c.fill(); }
  for (let i = 0; i < 40; i++) { c.fillStyle = RED; c.beginPath(); c.moveTo(i * 102.4 + 10, 2048); c.lineTo(i * 102.4 + 51, 1700); c.lineTo(i * 102.4 + 92, 2048); c.fill(); }
  const count = 10;
  for (let i = 0; i < count; i++) {
    const x = (i + .5) * W / count; c.save(); c.translate(x, 1392); const long = i % 3 !== 1;
    c.fillStyle = GLAZE; c.strokeStyle = GLAZE; c.lineCap = c.lineJoin = "round";
    c.lineWidth = 34; c.beginPath(); c.moveTo(-26, -190); c.lineTo(-78, -84); c.lineTo(-104, -12); c.lineTo(-66, -12); c.moveTo(18, -190); c.lineTo(58, -92); c.lineTo(50, -12); c.lineTo(92, -12); c.stroke();
    c.beginPath(); c.moveTo(-46, -405); c.quadraticCurveTo(0, -430, 44, -400); c.lineTo(38, -270); c.lineTo(long ? 92 : 58, long ? -62 : -165); c.quadraticCurveTo(0, long ? -40 : -140, long ? -86 : -64, long ? -62 : -165); c.lineTo(-40, -270); c.fill();
    c.lineWidth = 27; c.beginPath(); c.moveTo(34, -385); c.lineTo(104, -340); c.lineTo(150, -420); c.stroke(); c.beginPath(); c.moveTo(-36, -385); c.lineTo(-92, -300); c.lineTo(-40, -250); c.stroke();
    c.beginPath(); c.ellipse(8, -478, 47, 55, .1, 0, TAU); c.fill(); c.beginPath(); c.moveTo(40, -500); c.lineTo(70, -474); c.lineTo(44, -462); c.fill(); if (i % 2) { c.beginPath(); c.moveTo(0, -450); c.lineTo(52, -448); c.lineTo(36, -392); c.fill(); } else { c.beginPath(); c.arc(-42, -492, 26, 0, TAU); c.fill(); }
    c.strokeStyle = RED; c.lineWidth = 7; c.beginPath(); c.arc(8, -486, 50, Math.PI * 1.08, Math.PI * 1.85); c.stroke(); c.beginPath(); c.arc(26, -482, 5, 0, TAU); c.stroke(); c.lineWidth = 5; for (let j = -1; j < 3; j++) { c.beginPath(); c.moveTo(j * 15 - 8, -385); c.quadraticCurveTo(j * 15 + 14, -260, j * 30 - 8, long ? -74 : -178); c.stroke(); } c.beginPath(); c.moveTo(-40, -272); c.lineTo(40, -272); c.stroke();
    c.fillStyle = i % 2 ? CREAM : GLAZE; c.beginPath(); c.arc(156, -446, 24, 0, TAU); c.fill(); c.strokeStyle = GLAZE; c.lineWidth = 6; c.stroke(); c.restore();
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.wrapS = THREE.RepeatWrapping; map.repeat.x = -1; map.offset.x = 1;
  return map;
}

export async function openScene(hero) {
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, r = random(31);
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27, 1, 2, 80); scene.background = new THREE.Color(CLAY);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .6; studio.dispose();
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.8); sun.position.set(-7, 11, 9); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 5; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -7, far: 34 }); scene.add(sun);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  // Floor and wall in one sweep, so there is no edge behind the urn
  const sweep = new THREE.Shape(); sweep.moveTo(22, 0); sweep.lineTo(-5, 0); sweep.quadraticCurveTo(-10, 0, -10, 5); sweep.lineTo(-10, 26); sweep.lineTo(-10.1, 26); sweep.lineTo(-10.1, -.1); sweep.lineTo(22, -.1);
  put(new THREE.ExtrudeGeometry(sweep, { depth: 90, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -45).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbb5526, roughness: 1, envMapIntensity: .7 })).castShadow = false;

  const urn = new THREE.Group(), lean = new THREE.Group(); scene.add(lean); lean.add(urn);
  const glaze = new THREE.MeshPhysicalMaterial({ color: 0x17100e, roughness: .3, clearcoat: .8, clearcoatRoughness: .2, side: THREE.DoubleSide });
  const outline = new THREE.SplineCurve([[.72, .0], [.78, .12], [.5, .34], [.52, .5], [1.1, 1.1], [1.52, 1.85], [1.62, 2.5], [1.42, 3.1], [.98, 3.5], [.74, 3.78], [.7, 4.15], [.84, 4.45], [1.02, 4.56]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(90), round = new THREE.LatheGeometry(outline, 120), uv = round.attributes.uv, at = round.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, at.getY(i) / 4.56);
  put(round, new THREE.MeshPhysicalMaterial({ map: frieze(small ? 2048 : 4096), roughness: .38, clearcoat: .6, clearcoatRoughness: .25 }), 0, 0, 0, urn);
  const inner = put(new THREE.LatheGeometry(outline.slice(58).map((p) => new THREE.Vector2(Math.max(.05, p.x - .07), p.y)), 72), glaze, 0, 0, 0, urn); inner.castShadow = false;
  put(new THREE.TorusGeometry(1.0, .075, 14, 72).rotateX(Math.PI / 2), glaze, 0, 4.55, 0, urn); put(new THREE.CylinderGeometry(.77, .8, .12, 64), glaze, 0, .06, 0, urn);
  for (const side of [-1, 1]) put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.72, 4.1], [1.25, 4.3], [1.75, 3.95], [1.8, 3.35], [1.48, 2.85]].map(([x, y]) => new THREE.Vector3(side * x, y, 0))), 48, .1, 14), glaze, 0, 0, 0, urn);

  // Each pebble wears two halves of clay until the count
  const ball = new THREE.SphereGeometry(STONE, 36, 24), shell = new THREE.SphereGeometry(STONE * 1.16, 32, 14, 0, TAU, 0, Math.PI / 2);
  const wraps = new THREE.MeshStandardMaterial({ color: 0x84402a, roughness: .95, side: THREE.DoubleSide }), light = new THREE.MeshPhysicalMaterial({ color: 0xfbf1de, roughness: .25, clearcoat: .8 }), dark = new THREE.MeshPhysicalMaterial({ color: 0x17100e, roughness: .2, clearcoat: 1 });
  const rows = [0, 0], stones = VOTES.map((vote, i) => { const group = new THREE.Group(); scene.add(group); put(ball, vote ? dark : light, 0, 0, 0, group); const top = put(shell, wraps, 0, 0, 0, group), bottom = put(shell, wraps, 0, 0, 0, group); bottom.rotation.x = Math.PI; return { group, top, bottom, vote, place: rows[vote]++, wait: i / VOTES.length, spin: r() * 6, off: (r() - .5) * .7 }; });

  const mouth = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  function draw({ shown, time, calm, tall, pointer }) {
    const tip = smooth(.47, .58, shown), near = smooth(.1, .25, shown) * (1 - smooth(.44, .56, shown));
    // It rests on the edge of its foot and leans until the mouth points at the floor
    lean.position.set(tall ? tip * 2.5 : mix(1.9, 5.4, tip), tip * 1.62, tip * -1.9); lean.rotation.z = tip * (tall ? 1.72 : 1.78);
    urn.rotation.y = mix(.3 + shown * 5 + (calm ? 0 : Math.sin(time * .25) * .5) + pointer.x * .25, Math.PI * 1.5, tip);    // lying down, it rests between its handles
    lean.updateMatrixWorld(); mouth.set(0, 4.5, 0).applyMatrix4(lean.matrixWorld);

    stones.forEach((s, i) => {
      const { group, top, bottom } = s, start = .07 + s.wait * .3, fall = clamp((shown - start) / .075), roll = smooth(.54 + s.wait * .1, .68 + s.wait * .1, shown), crack = smooth(.8 + s.wait * .04, .87 + s.wait * .04, shown);
      const gap = STONE * 2.5, across = tall ? 4 : 8, left = tall ? -1.62 : -1.9; let hop = 0;
      if (roll > 0) {
        to.set(left + (s.place % across) * gap, STONE, tall ? .9 + (s.vote ? 1.75 : 0) + Math.floor(s.place / across) * .72 : s.vote ? 3.65 : 2.4); from.copy(mouth).setY(Math.max(STONE, mouth.y - .3));
        group.position.lerpVectors(from, to, roll); hop = Math.abs(Math.sin(roll * Math.PI * 2.5)) * (1 - roll) * .5; group.position.y = mix(from.y, STONE, smooth(0, .35, roll)) + hop; group.visible = true; group.scale.setScalar(1); group.rotation.set(s.spin + (1 - roll) * 9, 0, (1 - roll) * 12 * (1 - crack));
      } else if (fall < 1 && shown < .5) {
        const idle = calm ? 0 : Math.sin(time * 1.4 + i) * .06;              // the queue of pebbles hangs over the mouth, then drops in
        const wait = clamp((start - shown) / .3), high = 5.5 + i * .62 - smooth(.05, .42, shown) * i * .5;
        group.position.set(lean.position.x + s.off * (1 - fall) * .8 + Math.sin(i * 1.7 + (calm ? 0 : time * .5)) * .25 * Math.min(1, wait * 4), mix(high + idle, 3.4, fall * fall), Math.cos(i * 1.7) * .25 * Math.min(1, wait * 4)); group.visible = true; group.scale.setScalar(tall ? Math.max(.001, smooth(6.1, 5.3, group.position.y)) : 1); group.rotation.set(s.spin + fall * 4, calm ? 0 : time * .4 + i, 0);
      } else group.visible = false;
      top.rotation.set(0, 0, 0); top.position.set(0, crack * .12, 0); bottom.position.set(0, 0, 0); top.visible = bottom.visible = crack < 1;
      if (crack > 0) { group.rotation.set(s.spin * (1 - crack), s.spin, 0); top.position.set(crack * .34, Math.sin(crack * Math.PI) * .5, -crack * .2); top.rotation.z = -crack * 2.4; bottom.position.set(-crack * .3, -crack * .1, 0); const size = 1 - smooth(.55, 1, crack); top.scale.setScalar(Math.max(.001, size)); bottom.scale.setScalar(Math.max(.001, size)); } else { top.scale.setScalar(1); bottom.scale.setScalar(1); }
    });

    const fit = tall ? clamp(.47 / camera.aspect, .95, 1.25) : clamp(1.6 / camera.aspect, 1, 1.4);
    const far = (tall ? mix(mix(23, 20, near), 20, tip) : mix(mix(16.5, 14, near), 14.5, tip)) * fit, high = mix(mix(tall ? 2.6 : 2.4, 3, near), 5.6, tip), x = tall ? mix(0, .1, tip) : mix(-.45, .55, tip), y = tall ? mix(mix(6.5, 4, smooth(.03, .12, shown)), 2.3, tip) : mix(mix(2.95, 3.3, near), 1.35, tip);
    camera.position.set(x + pointer.x * .8 + tip * .5, high + (tall ? tip * 2.5 : 0) + pointer.y * .4, far); camera.lookAt(x, y, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.06, "words"], [.14, ""], [.44, "cast"], [.56, ""], [1, "count"]] });
}
