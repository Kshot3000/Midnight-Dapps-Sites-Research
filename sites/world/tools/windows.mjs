// The directory's opening: an apartment house with one window for each app. A blind is pulled down
// as far as the app's score, so the apps that give more away are the ones you can look into.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, random, smooth } from "../opening.mjs";

const SKY = 0xffdf94, PINK = 0xf58ba0, CREAM = 0xfff3dc, PLUM = 0x3b1236, TEAL = 0x14808a, RED = 0xd9343a;
const ROOMS = [0xf2b544, 0x6f4bb8, 0xe8663d, 0x3f8f6b, 0xd8548a, 0x3d6fc4], PEOPLE = [0x14808a, 0xf58ba0, 0xffcf4a, 0xfff3dc, 0xd9343a, 0x8fd0c0];
const CW = 3.05, CH = 3.9, W = 1.95, H = 2.35;

const sign = (w, h, paper, paint) => {
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; const c = canvas.getContext("2d");
  if (paper) { c.fillStyle = paper; c.fillRect(0, 0, w, h); } c.textAlign = "center"; c.textBaseline = "middle"; paint(c);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
};

// apps: [{ name, score, grade }], best score first
export async function openScene(hero, apps) {
  await Promise.all(["700 90px", "600 60px"].map((font) => document.fonts.load(`${font} "Josefin Sans"`)));
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, cols = innerWidth < innerHeight ? 4 : 5, rows = Math.ceil((apps.length + 1) / cols), door = Math.floor(cols / 2);
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 3, 160); scene.background = new THREE.Color(SKY);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; studio.dispose();
  const width = cols * CW + .9, height = rows * CH + .5, top = height;
  const sun = new THREE.DirectionalLight(0xffe7bd, 2.7); sun.position.set(-13, height + 9, 20); sun.target.position.set(0, height / 2, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 60 }); scene.add(sun, sun.target);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene, shade = true) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = shade; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const paint = (color, roughness = .75) => new THREE.MeshStandardMaterial({ color, roughness }), box = (w, h, d, r = .05) => new RoundedBoxGeometry(w, h, d, 2, r), rand = random(11);
  const pink = paint(PINK), cream = paint(CREAM), plum = paint(PLUM), teal = paint(TEAL), red = paint(RED);

  // The front wall with a hole for each window
  const wall = new THREE.Shape([[-width / 2, 0], [width / 2, 0], [width / 2, height], [-width / 2, height]].map(([x, y]) => new THREE.Vector2(x, y)));
  const spot = (i) => ({ x: (i % cols - (cols - 1) / 2) * CW, y: (rows - 1 - Math.floor(i / cols)) * CH + 2.45 }), doorAt = (rows - 1) * cols + door;
  const places = [...Array(rows * cols).keys()].filter((i) => i !== doorAt).slice(0, apps.length), hole = (x, y, w, h) => wall.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => new THREE.Vector2(x + a * w / 2, y + b * h / 2))));
  for (const i of places) { const { x, y } = spot(i); hole(x, y, W, H); }
  put(new THREE.ExtrudeGeometry(wall, { depth: .5, bevelEnabled: false }), pink, 0, 0, -.5);
  put(box(width, height, 2.4, .02), pink, 0, height / 2, -4.2); for (const side of [-1, 1]) put(box(.3, height, 3.6, .02), pink, side * (width / 2 - .15), height / 2, -2.3); put(box(width, .3, 4.2, .02), pink, 0, height - .15, -2.4);
  // Ledges, roof and street
  for (let r = 1; r < rows; r++) put(box(width + .2, .2, .4), cream, 0, r * CH + .28, .1);
  put(box(width + .7, .42, 5.6, .1), cream, 0, top + .1, -2.2); put(box(width + .3, .5, .4, .06), pink, 0, top + .5, .1); put(box(width + .5, .16, .6, .05), cream, 0, top + .8, .1); put(box(width + .3, .4, .24), cream, 0, .2, .08);
  put(new THREE.PlaneGeometry(200, 60).rotateX(-Math.PI / 2), paint(0xf3b36b, 1), 0, 0, 0, scene, false); put(box(60, .16, 3.4), cream, 0, .02, 1.9);
  // The sign on the roof
  const letters = [..."PRIVACY"], step = width * .78 / letters.length; letters.forEach((letter, i) => {
    const map = sign(256, 256, "", (c) => { c.fillStyle = "#d9343a"; c.font = '700 290px "Josefin Sans"'; c.fillText(letter, 128, 156); }), x = (i - (letters.length - 1) / 2) * step;
    for (let k = 0; k < 5; k++) { const face = put(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ map, alphaTest: .5, roughness: .5, color: k === 4 ? 0xffffff : 0x9a4040, side: THREE.DoubleSide }), x, top + 2.35, -.6 + k * .05, scene, k === 4); if (k === 4) face.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .5 }); }
    put(box(.08, 1.1, .08, .02), plum, x, top + 1.1, -.75);
  }); put(box(step * letters.length, .1, .1, .03), plum, 0, top + 1.5, -.75);
  // The door, its awning and two trees
  const way = spot(doorAt).x; put(box(1.9, 3, .2), cream, way, 1.55, .05); put(box(1.5, 2.7, .2), teal, way, 1.45, .13); for (const y of [.9, 2]) put(box(1, .75, .1), plum, way, y, .22); put(new THREE.SphereGeometry(.08, 16, 12), cream, way + .55, 1.35, .3);
  for (let i = 0; i < 6; i++) { const strip = put(box(.4, .07, 1.3, .02), i % 2 ? cream : red, way + (i - 2.5) * .4, 3.24, .72); strip.rotation.x = .42; }
  for (const side of [-1, 1]) { const x = way + side * (width / 2 + .2); put(new THREE.CylinderGeometry(.5, .38, .8, 24), plum, x, .5, 2.2); put(new THREE.CylinderGeometry(.07, .09, 1.6, 10), plum, x, 1.5, 2.2); for (const [y, r] of [[2.3, .78], [3.15, .58], [3.8, .36]]) put(new THREE.IcosahedronGeometry(r, 4), teal, x, y, 2.2); }

  // Rooms, people and blinds
  const pane = new THREE.PlaneGeometry(W - .1, 1).translate(0, -.5, 0), slats = sign(64, 512, "#17919c", (c) => { for (let y = 0; y < 512; y += 32) { c.fillStyle = "#0f6f7a"; c.fillRect(0, y, 64, 5); c.fillStyle = "#2ba9b2"; c.fillRect(0, y + 5, 64, 4); } });
  const room = new THREE.BoxGeometry(CW - .1, CH - .2, 2.5), glow = new THREE.PlaneGeometry(CW, CH), head = new THREE.SphereGeometry(.3, 24, 18), body = new THREE.CapsuleGeometry(.42, 1, 6, 20), bar = { side: box(.12, H + .2, .2, .03), flat: box(W + .24, .12, .2, .03), sill: box(W + .55, .16, .55, .05), rail: box(W - .08, .1, .1, .03), plaque: box(W + .1, .62, .08, .03), face: new THREE.PlaneGeometry(W + .04, .56) };
  const blinds = places.map((i, n) => {
    const app = apps[n], { x, y } = spot(i), group = new THREE.Group(); group.position.set(x, y, 0); scene.add(group); const color = ROOMS[(n * 5 + Math.floor(n / cols)) % ROOMS.length];
    put(room, new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.BackSide, emissive: color, emissiveIntensity: .42 }), 0, 0, -1.76, group, false);
    const who = new THREE.Group(); who.position.set((rand() - .5) * .7, -H / 2, -1.35); group.add(who); who.scale.setScalar(.6); const skin = paint([0x8a5138, 0xf0b795, 0xc98560][n % 3]), coat = paint(PEOPLE[(n * 5 + 2) % PEOPLE.length]); put(body, coat, 0, .55, 0, who, false); put(head, skin, 0, 1.55, 0, who, false); const hair = put(head, plum, 0, 1.63, -.07, who, false); hair.scale.setScalar(1.05); if (n % 3 === 1) put(head, plum, 0, 2, -.08, who, false).scale.setScalar(.5);
    const shade = put(new THREE.ConeGeometry(.3, .36, 24, 1, true), new THREE.MeshStandardMaterial({ color: CREAM, emissive: 0xffd27a, emissiveIntensity: 1, side: THREE.DoubleSide }), (n % 2 ? -1 : 1) * .62, .72, -1.3, group, false); put(new THREE.CylinderGeometry(.015, .015, 1, 6), plum, shade.position.x, 1.35, -1.3, group, false);
    if (n % 2) { const pot = put(new THREE.CylinderGeometry(.16, .12, .26, 18), red, .6, -H / 2 + .2, -.5, group, false); for (let k = 0; k < 5; k++) { const leaf = put(new THREE.SphereGeometry(.13, 12, 8), teal, pot.position.x + (k - 2) * .09, -H / 2 + .5 + (k % 2) * .12, -.5, group, false); leaf.scale.set(.55, 1.5, .55); leaf.rotation.z = (2 - k) * .3; } }
    for (const side of [-1, 1]) put(bar.side, cream, side * (W / 2 + .05), 0, .03, group); put(bar.flat, cream, 0, H / 2 + .05, .03, group); put(bar.sill, cream, 0, -H / 2 - .08, .16, group);
    const map = slats.clone(); map.wrapT = THREE.RepeatWrapping; const blind = put(pane, new THREE.MeshStandardMaterial({ map, roughness: .6, side: THREE.DoubleSide }), 0, H / 2, -.16, group), rail = put(bar.rail, cream, 0, 0, -.15, group);
    const paper = { A: "#14808a", B: "#fff3dc", C: "#ffcf4a", D: "#d9343a", F: "#d9343a" }[app.grade], ink = "AD F".includes(app.grade) ? "#fff3dc" : "#3b1236";
    const plate = new THREE.Group(); plate.position.set(0, -H / 2 - .5, .1); group.add(plate); put(bar.plaque, plum, 0, 0, 0, plate); put(bar.face, new THREE.MeshStandardMaterial({ roughness: .7, map: sign(640, 180, paper, (c) => { c.fillStyle = ink; c.textAlign = "left"; c.font = '600 62px "Josefin Sans"'; c.fillText(app.name.replace(/^Midnight | Pro$/g, ""), 26, 102, 440); c.textAlign = "right"; c.font = '700 110px "Josefin Sans"'; c.fillText(app.score, 616, 106); }) }), 0, 0, .045, plate, false);
    return { app, n, who, blind, rail, map, plate, row: Math.floor(i / cols), col: i % cols };
  });

  function draw({ shown, time, calm, tall, pointer }) {
    for (const b of blinds) {
      const at = .14 + (b.col + b.row * .6) * .018, open = smooth(at, at + .13, shown), sway = calm ? 0 : Math.sin(time * 1.3 + b.n * 2) * .004, cover = mix(1, clamp(b.app.score / 100), open) + sway * open, length = Math.max(.02, cover * (H - .03));
      b.blind.scale.y = length; b.map.repeat.y = length / H; b.map.offset.y = 0; b.rail.position.y = H / 2 - length;
      b.who.rotation.y = calm ? .3 : Math.sin(time * .5 + b.n) * .5; b.who.position.y = -H / 2 + (calm ? 0 : Math.abs(Math.sin(time * 1.1 + b.n * 1.7)) * .03);
      const turn = smooth(.3 + b.n * .008, .42 + b.n * .008, shown); b.plate.rotation.x = (1 - turn) * 1.55; b.plate.visible = turn > .01;
    }
    const close = smooth(.5, .95, shown), rise = smooth(.1, .32, shown), middle = height / 2 + 1.5, half = Math.tan(THREE.MathUtils.degToRad(10));
    const whole = Math.max((height + 6.4) / 2 / half, (width + 2) / 2 / half / camera.aspect * (tall ? 1 : 1.0)), low = spot(places.at(-1)), end = tall ? CW * 2.35 / 2 / half / camera.aspect : CH * 2.35 / 2 / half;
    const far = mix(whole * (tall ? .98 : .94), end, close), shift = tall ? 0 : far * half * camera.aspect * mix(.47, .34, close);
    const aim = { x: mix(0, tall ? CW * .5 : CW * 1, close), y: mix(tall ? middle + mix(height * .72, height * .1, rise) : middle, low.y + CH * (tall ? .8 : .46), close) };
    const turn = mix(-.42, -.16, smooth(0, .5, shown)) * (tall ? .6 : 1) + pointer.x * .05, lift = mix(.02, .06, close) + pointer.y * .03;
    camera.position.set(aim.x + Math.sin(turn) * far, Math.max(1, aim.y + Math.sin(lift) * far), Math.cos(turn) * far); camera.lookAt(aim.x, aim.y, 0); camera.translateX(-shift);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.08, "words"], [.14, ""], [.5, "blinds"], [.6, ""], [1, "look"]] });
}
