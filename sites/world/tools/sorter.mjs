// The auditor's opening: a sorting hall. Lines of a contract ride in as plain parcels, a scanner reads
// them, and each one is pushed down the chute it belongs to: shared, proven, or kept private.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, smooth } from "../opening.mjs";

const MINT = 0xb9efcd, INK = 0x10231a, CORAL = 0xff5b43, YELLOW = 0xffcf33, GREEN = 0x0b7a4f, WHITE = 0xfffdf4;
const SCAN = -2.4, LENGTH = 28, FIRST = -13, GAP = 2.15;
const ENDS = [{ x: 2.2, color: CORAL, name: "Shares" }, { x: 6.2, color: YELLOW, name: "Proves" }, { x: 10.2, color: GREEN, name: "Keeps" }];
// What each parcel says, where it goes, and whether it is a secret heading the wrong way
const LINES = [["ledger owner", 0], ["assert(age >= 18)", 1], ["witness secret", 2], ["ledger total", 0], ["witness salary", 2], ["disclose(name)", 0, 1], ["assert(paid)", 1], ["witness vote", 2], ["ledger round", 0], ["assert(member)", 1], ["witness salt", 2], ["ledger price", 0], ["witness key", 2]];

const words = (text, size, ink, paper, w = 640, h = 320, font = `600 ${size}px ui-monospace, Consolas, monospace`, mark) => {
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; const c = canvas.getContext("2d");
  c.fillStyle = paper; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2 + size * .04, w * .9); mark?.(c);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
};

export async function openScene(hero) {
  await document.fonts.load('800 90px "Big Shoulders"');
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(17, 1, 5, 120); scene.background = new THREE.Color(MINT);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55; studio.dispose();
  const sun = new THREE.DirectionalLight(0xfff6e2, 2.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -12, far: 50 }); scene.add(sun, sun.target);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const paint = (color, roughness = .5) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: .35, clearcoatRoughness: .4 }), box = (w, h, d, r = .08) => new RoundedBoxGeometry(w, h, d, 3, r);
  const ink = paint(INK, .6), white = paint(WHITE, .6), coral = paint(CORAL), yellow = paint(YELLOW), green = paint(GREEN);
  put(new THREE.PlaneGeometry(160, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa4e6bd, roughness: 1, envMapIntensity: .7 }), 0, -1.9, 0).castShadow = false;

  // The belt. Its stripes are what moves.
  const belt = document.createElement("canvas"); belt.width = 256; belt.height = 16; { const c = belt.getContext("2d"); c.fillStyle = "#17302a"; c.fillRect(0, 0, 256, 16); c.fillStyle = "#21443a"; c.fillRect(0, 0, 14, 16); }
  const run = new THREE.CanvasTexture(belt); run.colorSpace = THREE.SRGBColorSpace; run.wrapS = THREE.RepeatWrapping; run.repeat.x = 34; run.anisotropy = 8;
  const top = put(new THREE.PlaneGeometry(38, 1.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: run, roughness: .8 }), 0, .01, 0); top.castShadow = false;
  put(box(38, .5, 1.9, .1), ink, 0, -.27, 0); for (const z of [-1.06, 1.06]) { if (z < 0) put(box(38, .34, .16, .06), white, 0, .04, z); else for (const [a, b] of [[-19, 1.1], [3.3, 5.1], [7.3, 9.1], [11.3, 19]]) put(box(b - a, .34, .16, .06), white, (a + b) / 2, .04, z); }
  for (let x = -18; x < 19; x += 4) for (const z of [-.75, .75]) put(new THREE.CylinderGeometry(.09, .09, 1.4, 14), white, x, -1.2, z);

  // The scanner
  const arch = new THREE.Group(); arch.position.set(SCAN, 0, 0); scene.add(arch);
  for (const z of [-1.5, 1.5]) put(box(1.7, 4.7, .6, .16), green, 0, .45, z, arch); put(box(1.7, .95, 3.6, .16), green, 0, 2.75, 0, arch);
  put(box(.06, .5, 2.5, .02), [0, 1, 2, 3, 4, 5].map(() => white), .87, 2.75, 0, arch); const title = put(new THREE.PlaneGeometry(1.4, .62), new THREE.MeshStandardMaterial({ roughness: .6, map: words("Scan", 200, "#10231a", "#fffdf4", 560, 248, '800 210px "Big Shoulders", sans-serif') }), 0, 1.5, 1.81, arch); title.castShadow = false;
  const eye = put(new THREE.SphereGeometry(.42, 36, 24), white, 0, 3.55, 0, arch), pupil = put(new THREE.SphereGeometry(.2, 28, 18), ink, 0, 0, 0, arch), stalk = put(new THREE.CylinderGeometry(.1, .1, .5, 16), ink, 0, 3.2, 0, arch); stalk.castShadow = false;
  const beam = put(new THREE.PlaneGeometry(2.3, 2.3).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false }), 0, 1.15, 0, arch); beam.castShadow = beam.receiveShadow = false;
  const siren = put(new THREE.SphereGeometry(.24, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: CORAL, emissive: 0xff2200, emissiveIntensity: 0, roughness: .3 }), .55, 3.22, 1.2, arch);

  // A chute and a bin for each answer, and an arm that pushes
  const arms = ENDS.map(({ x, color, name }, i) => {
    const material = [coral, yellow, green][i], slide = put(box(2, .14, 2.9, .05), material, x, -.52, 2.25); slide.rotation.x = .37; for (const side of [-1, 1]) { const edge = put(box(.12, .4, 2.9, .05), white, x + side * 1.03, -.4, 2.25); edge.rotation.x = .37; }
    const bin = new THREE.Group(); bin.position.set(x, -1.9, 4.75); scene.add(bin); put(box(2.5, .16, 2.3, .06), material, 0, .08, 0, bin); for (const side of [-1, 1]) put(box(.14, 1.5, 2.3, .05), material, side * 1.2, .78, 0, bin); put(box(2.5, 1.05, .14, .05), material, 0, .55, -1.1, bin); put(box(2.5, 1.5, .14, .05), material, 0, .78, 1.1, bin);
    const plate = put(new THREE.PlaneGeometry(2.1, .84), new THREE.MeshStandardMaterial({ roughness: .6, map: words(name, 200, i === 1 ? "#10231a" : "#fffdf4", "#" + color.toString(16).padStart(6, "0"), 700, 280, '800 250px "Big Shoulders", sans-serif') }), 0, .78, 1.18, bin); plate.castShadow = false;
    const arm = new THREE.Group(); arm.position.set(x, .55, -1.4); scene.add(arm); put(box(1.3, .75, .16, .06), coral, 0, 0, 0, arm); put(new THREE.CylinderGeometry(.09, .09, 2.2, 14).rotateX(Math.PI / 2), white, 0, 0, -1.1, arm); put(box(1, 1.2, .8, .1), ink, x, -.05, -2.75);
    return arm;
  });

  const body = box(1.35, .8, 1.15, .09), colours = ENDS.map(({ color }) => new THREE.Color(color)), paper = new THREE.Color(WHITE);
  const parcels = LINES.map(([text, end, leak], i) => {
    const group = new THREE.Group(), skin = new THREE.MeshPhysicalMaterial({ color: WHITE, roughness: .6, clearcoat: .2 }); scene.add(group); put(body, skin, 0, .42, 0, group);
    const tag = new THREE.MeshStandardMaterial({ roughness: .7, map: words(text, text.length > 13 ? 62 : 74, "#10231a", "#fffdf4", 640, 200) }), face = put(new THREE.PlaneGeometry(1.2, .375), tag, 0, .44, .585, group), lid = put(new THREE.PlaneGeometry(1.2, .375).rotateX(-Math.PI / 2), tag, 0, .826, 0, group); face.castShadow = lid.castShadow = false;
    const flag = leak ? put(new THREE.PlaneGeometry(.72, .36).rotateX(-Math.PI / 2).rotateY(-.25), new THREE.MeshStandardMaterial({ roughness: .6, map: words("Leak", 150, "#fffdf4", "#c81e0a", 360, 180, '800 170px "Big Shoulders", sans-serif') }), .28, .84, .34, group) : null;
    return { group, skin, end, leak, flag, i };
  });

  const total = LINES.length * GAP;
  function draw({ shown, time, calm, tall, pointer }) {
    const ride = 9.4 + shown * 17 + (calm ? 0 : time * .75); run.offset.x = -ride / 38 * 34; let alarm = 0; const push = [0, 0, 0];
    for (const p of parcels) {
      const at = ((ride - p.i * GAP) % total + total) % total, x = FIRST + at, end = ENDS[p.end], read = smooth(SCAN - .35, SCAN + .5, x), over = x - end.x;
      let y = 0, z = 0, tilt = 0, px = x; p.group.visible = at < LENGTH;
      if (over > 0) { const go = over / 2.6; px = end.x; push[p.end] = Math.max(push[p.end], smooth(0, .22, go) * (1 - smooth(.26, .5, go))); z = clamp(go / .26) * 1.3 + smooth(.24, .8, go) * 3.35; const drop = clamp((z - 1.1) / 2.4); y = -drop * 1.02 - smooth(.72, .9, go) * .75; tilt = smooth(.9, 1.4, z) * .37 * (1 - smooth(.72, .88, go)); p.group.visible = go < 1.55 && at < total; }
      p.group.position.set(px, y, z); p.group.rotation.x = tilt; p.skin.color.copy(paper).lerp(colours[p.end], read);
      if (p.flag) { p.flag.visible = x > SCAN + .2; alarm = Math.max(alarm, smooth(SCAN - .2, SCAN + .2, x) * (1 - smooth(end.x + 1, end.x + 3, x))); }
      if (x > SCAN - .8 && x < SCAN + .9) beam.material.opacity = .55;
    }
    arms.forEach((arm, i) => { arm.position.z = -1.4 + push[i] * 1.5; });
    beam.material.opacity = calm ? .4 : .3 + Math.sin(time * 9) * .08; siren.material.emissiveIntensity = alarm * (calm ? 2 : 1 + Math.sin(time * 10)); siren.scale.setScalar(1 + alarm * .25);
    const look = calm ? .6 : Math.sin(time * .9) * .5 + pointer.x * .4; pupil.position.set(Math.sin(look + .5) * .28, 3.5 + pointer.y * .05, Math.cos(look + .5) * .28); eye.position.y = 3.55;

    const go = smooth(.12, .62, shown), focus = tall ? mix(-2.4, 6.2, go) : mix(mix(-5, -2.9, smooth(.05, .25, shown)), 3.5, go), near = tall ? mix(62, 58, go) : mix(50, 46, go);
    const far = near * (tall ? clamp(.47 / camera.aspect, .95, 1.25) : clamp(1.6 / camera.aspect, 1, 1.45)) * (tall ? mix(.72, .92, go) : 1), y = tall ? mix(mix(5, 2.8, smooth(.03, .12, shown)), 1.9, go) : mix(mix(4.9, 2.9, smooth(.05, .2, shown)), 2.5, go);
    sun.position.set(focus - 7, 15, 9); sun.target.position.set(focus, 0, 0);
    camera.position.set(focus + far * ((tall ? .34 : -.36) + pointer.x * .03), y + far * (.5 + pointer.y * .02), far * .78); camera.lookAt(focus, y, tall ? 1 : .8);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.07, "words"], [.12, ""], [.38, "scan"], [.5, ""], [1, "sort"]] });
}
