// The playground's opening: 54 toy bricks on the floor, one for each pattern, that build themselves
// into a robot as you scroll. The robot waves when it is done.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mix, playOpening, random, smooth } from "../opening.mjs";

const LILAC = 0xcdb8ff, U = .5, TALL = .6;
const COLOURS = { o: 0xff6a2b, y: 0xffc61a, b: 0x2457e6, r: 0xe3262e, g: 0x12a06a, w: 0xfffaf0, k: 0x241a3d };
// The robot from its feet up. Each row: [left edge, width, colour, depth, how far forward], in pegs.
const ROWS = [
  [[-5, 4, "k", 6, 1], [1, 4, "k", 6, 1]], [[-4, 3, "b", 4], [1, 3, "b", 4]], [[-4, 3, "y", 4], [1, 3, "y", 4]], [[-5, 4, "b", 4], [-1, 2, "k", 4], [1, 4, "b", 4]],
  [[-5, 3, "o", 4], [-2, 4, "o", 4], [2, 3, "o", 4]], [[-5, 2, "o", 4], [-3, 3, "w", 4], [0, 3, "w", 4], [3, 2, "o", 4]], [[-5, 3, "o", 4], [-2, 4, "r", 4], [2, 3, "o", 4]], [[-5, 2, "o", 4], [-3, 3, "w", 4], [0, 3, "w", 4], [3, 2, "o", 4]],
  [[-7, 4, "o", 4], [-3, 6, "o", 4], [3, 4, "o", 4]], [[-1, 2, "k", 2]], [[-4, 4, "y", 5], [0, 4, "y", 5]], [[-4, 2, "y", 5], [-2, 4, "r", 5], [2, 2, "y", 5]],
  [[-4, 1, "y", 5], [-3, 2, "k", 5], [-1, 2, "y", 5], [1, 2, "k", 5], [3, 1, "y", 5]], [[-4, 4, "y", 5], [0, 4, "y", 5]], [[-3, 6, "b", 4]], [[-.5, 1, "k", 1]], [[-1, 2, "g", 2]],
];
const EARS = [[-5, 1, "g", 3, 0, 12], [4, 1, "g", 3, 0, 12]], LEFT = [7, 6, 5, 4].map((row) => [-7, 2, row % 2 ? "b" : "g", 2, 0, row]).concat([[-7, 2, "w", 2, 0, 3]]), WAVE = [9, 10, 11, 12].map((row) => [5, 2, row % 2 ? "b" : "g", 2, 0, row]).concat([[5, 2, "w", 2, 0, 13]]);

export async function openScene(hero) {
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, upright = innerWidth < innerHeight;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 3, 140); scene.background = new THREE.Color(LILAC);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .75; studio.dispose();
  const sun = new THREE.DirectionalLight(0xfff1de, 2.4); sun.position.set(-9, 17, 11); sun.target.position.set(0, 3, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, far: 50 }); scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x3a1f8a, opacity: .34 })); floor.receiveShadow = true; scene.add(floor);

  const shapes = new Map(), paints = Object.fromEntries(Object.entries(COLOURS).map(([key, color]) => [key, new THREE.MeshPhysicalMaterial({ color, roughness: .28, clearcoat: .6, clearcoatRoughness: .2 })]));
  const shape = (w, d) => {
    const key = w + "x" + d; if (shapes.has(key)) return shapes.get(key);
    const parts = [new RoundedBoxGeometry(w * U - .015, TALL - .01, d * U - .015, 2, .045)];
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) { const peg = new THREE.CylinderGeometry(.15, .15, .14, small ? 14 : 20).toNonIndexed(); peg.translate((x - (w - 1) / 2) * U, TALL / 2 + .06, (z - (d - 1) / 2) * U); parts.push(peg); }
    const geometry = mergeGeometries(parts); shapes.set(key, geometry); return geometry;
  };
  const arm = new THREE.Group(); arm.position.set(6 * U, 9 * TALL, 0); scene.add(arm);
  const rand = random(29), spots = [], order = [...ROWS.flatMap((row, r) => row.map((brick) => [...brick.slice(0, 4), brick[4] ?? 0, r])), ...EARS, ...LEFT, ...WAVE].sort((a, b) => a[5] - b[5]);
  // Somewhere on the floor, or on top of the pile where the floor is full. The big ones go down first.
  for (const i of [...order.keys()].sort((a, b) => order[b][1] * order[b][3] - order[a][1] * order[a][3])) {
    const size = Math.hypot(order[i][1], order[i][3]) * U * .44; let at;
    for (let tries = 0; !at; tries++) {
      const turn = rand() * Math.PI * 2, out = Math.sqrt(rand()), x = Math.cos(turn) * out * (upright ? 4.4 : 7.6), z = Math.sin(turn) * out * (upright ? 6.2 : 5.6), layer = Math.floor(tries / 150);
      if (layer && !spots.some((s) => s?.layer === layer - 1 && Math.hypot(s.x - x, s.z - z) < s.size * .7)) { if (tries < 3000) continue; }
      if (!spots.some((s) => s?.layer === layer && Math.hypot(s.x - x, s.z - z) < s.size + size)) at = { x, z, size, layer };
    }
    spots[i] = at;
  }
  const bricks = order.map(([left, w, color, d, forward, row], i) => {
    const mesh = new THREE.Mesh(shape(w, d), paints[color]); mesh.castShadow = mesh.receiveShadow = true;
    const waving = left === 5 && row > 8; (waving ? arm : scene).add(mesh);
    const home = new THREE.Vector3((left + w / 2) * U, (row + .5) * TALL, forward * U), start = new THREE.Vector3(spots[i].x, TALL / 2 + spots[i].layer * (TALL + .13), spots[i].z); if (waving) { home.sub(arm.position); start.sub(arm.position); }
    return { mesh, home, start, turn: (rand() - .5) * 5, flip: rand() > .5 ? 1 : -1, i, row };
  });
  const aim = new THREE.Vector3(), total = (bricks.length - 1);

  function draw({ shown, time, calm, tall, pointer }) {
    for (const b of bricks) {
      const from = .2 + b.i / total * .5, t = smooth(from, from + .13, shown), up = Math.sin(t * Math.PI);
      b.mesh.position.lerpVectors(b.start, b.home, t); b.mesh.position.y += up * (2.2 + b.row * .12); b.mesh.position.z += up * 2;
      b.mesh.rotation.set(up * .9 * b.flip, b.turn * (1 - t), up * .6 * b.flip);
    }
    const done = smooth(.84, .92, shown); arm.rotation.z = done * (calm ? -.22 : -.2 + Math.sin(time * 5) * .2);
    const rise = smooth(.1, .72, shown), half = Math.tan(THREE.MathUtils.degToRad(11));
    const far = tall ? mix(Math.max(30, 5.2 / half / camera.aspect), Math.max(34, 4.6 / half / camera.aspect), rise) : mix(33, 36, rise) * Math.max(1, 1.5 / camera.aspect), lift = mix(tall ? .82 : .72, .1, rise) + pointer.y * .03, turn = mix(-.35, .38, rise) + pointer.x * .08;
    aim.set(0, mix(tall ? 3.4 : .6, tall ? 6.1 : 5, rise), 0); if (tall) aim.y = mix(mix(7.2, 2.6, smooth(.03, .14, shown)), 6.1, rise);
    camera.position.set(Math.sin(turn) * Math.cos(lift) * far, aim.y + Math.sin(lift) * far, Math.cos(turn) * Math.cos(lift) * far); camera.lookAt(aim); if (!tall) camera.translateX(-far * half * camera.aspect * mix(.4, .36, rise));
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.07, "words"], [.12, ""], [.36, "pieces"], [.44, ""], [.72, "warn"], [.8, ""], [1, "build"]] });
}
