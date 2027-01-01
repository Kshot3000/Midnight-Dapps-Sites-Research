// The Android prover's opening: a phone in clear grape plastic. It comes apart to show the chip that
// makes the proof, then closes, turns round and shows the mainnet proof it made on December 5, 2026.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mix, playOpening, random, smooth } from "../opening.mjs";

const LIME = 0xd9f25a, GRAPE = 0x6a2be0, INK = 0x1c0a3d, MINT = 0x12b48a, AMBER = 0xff8a1c, STEEL = 0xd9dbe6, COPPER = 0xe07b45, WHITE = 0xfdfcff;
const W = 3.5, H = 7.3, R = .52;

const picture = (w, h, paint) => {
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; paint(canvas.getContext("2d"), w, h);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
};
const rounded = (w, h, r, shape = new THREE.Shape()) => {
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); shape.lineTo(x + w, y + h - r); shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h); shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); shape.lineTo(x, y + r); shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return shape;
};

export async function openScene(hero) {
  await Promise.all(["800 90px", "500 60px"].map((font) => document.fonts.load(`${font} Rubik`)));
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 2, 90); scene.background = new THREE.Color(LIME);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .75; studio.dispose();
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-7, 11, 12); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 40 }); scene.add(sun);

  // The phone is built with its back towards us (+z).
  const phone = new THREE.Group(); scene.add(phone);
  const layer = (spread) => { const group = new THREE.Group(); group.userData.spread = spread; phone.add(group); return group; };
  const put = (parent, geometry, material, x = 0, y = 0, z = 0, shade = true) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = shade; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const paint = (color, roughness = .5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const box = (w, h, d, r = .04) => new RoundedBoxGeometry(w, h, d, 3, r), disc = (r, d, n = 48) => new THREE.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2);
  const plastic = (opacity) => new THREE.MeshPhysicalMaterial({ color: GRAPE, transparent: true, opacity, roughness: .07, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.5, depthWrite: false });
  const ink = paint(INK, .35), steel = paint(STEEL, .28, .85), amber = paint(AMBER, .45), white = paint(WHITE, .6), copper = paint(COPPER, .3, .8), gold = paint(0xffc94d, .3, .7);
  const screwAt = [[-1.45, 3.35], [1.45, 3.35], [-1.45, .2], [1.45, .2], [-1.45, -3.35], [1.45, -3.35]];

  // Back shell, with a hole for the cameras
  const back = layer(2.7), shell = rounded(W, H, R), island = { x: -.86, y: 2.42, w: 1.34, h: 1.98 };
  const hole = rounded(island.w, island.h, .34, new THREE.Path()); hole.curves.forEach((curve) => { for (const key of ["v1", "v2"]) curve[key]?.add(new THREE.Vector2(island.x, island.y)); if ("aX" in curve) { curve.aX += island.x; curve.aY += island.y; } }); shell.holes.push(hole);
  const bevel = { bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 4, curveSegments: 20 };
  const cover = plastic(.3); put(back, new THREE.ExtrudeGeometry(shell, { depth: .05, ...bevel }), cover, 0, 0, .3).renderOrder = 4;
  const wordmark = picture(1024, 256, (c) => { c.fillStyle = "#fdfcff"; c.font = '800 118px Rubik'; c.textAlign = "center"; c.fillText("Midnight Prover", 512, 160); });
  put(back, new THREE.PlaneGeometry(2.5, .625), new THREE.MeshBasicMaterial({ map: wordmark, transparent: true, depthWrite: false }), 0, -2.75, .42, false).renderOrder = 5;

  // Cameras and the charging coil
  const middle = layer(1.45);
  put(middle, new THREE.ExtrudeGeometry(rounded(island.w - .1, island.h - .1, .3), { depth: .2, ...bevel }), ink, island.x, island.y, .18);
  for (const [x, y, r] of [[-.02, .55, .33], [-.02, -.3, .33], [.38, -.74, .1]]) { put(middle, disc(r, .16), steel, island.x + x, island.y + y, .5); put(middle, disc(r * .82, .18), ink, island.x + x, island.y + y, .505); const lens = put(middle, new THREE.SphereGeometry(r * .5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x3a1d9c, roughness: .05, clearcoat: 1, metalness: .3 }), island.x + x, island.y + y, .58); lens.scale.z = .35; }
  for (let i = 0; i < 9; i++) put(middle, new THREE.TorusGeometry(.5 + i * .075, .027, 8, 80), copper, 0, -1.02, .2);
  put(middle, box(.12, .95, .04), copper, .86, -.1, .2);

  // The board: two arms around the battery, like a real one
  const board = layer(.25), trace = [[[-1.5, 1.05], [-.9, 1.05], [-.55, 1.4], [.1, 1.4]], [[1.5, 3.05], [1.1, 3.05], [.85, 2.75], [.85, 2.1]], [[1.5, .95], [1.15, .95], [.95, 1.2], [.95, 1.4]], [[-.05, 3.2], [-.05, 2.5], [.25, 2.1], [.4, 1.95]], [[1.55, 1.9], [1.3, 1.9], [1.2, 1.75], [1.1, 1.75]]];
  const px = (x) => (x + W / 2) / W * 1024, py = (y) => (H / 2 - y) / H * 2136;
  const art = picture(1024, 2136, (c, w, h) => {
    c.fillStyle = "#0fae86"; c.fillRect(0, 0, w, h); const r = random(5); c.lineWidth = 5; c.lineJoin = "round"; c.strokeStyle = "#5fe0b9";
    for (let i = 0; i < 46; i++) { let x = r() * w, y = r() < .8 ? r() * h * .46 : h * (.88 + r() * .12); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 3; k++) { const d = 30 + r() * 110, way = Math.floor(r() * 4); x += [d, -d, d * .7, 0][way]; y += [0, 0, d * .7, d][way]; c.lineTo(x, y); } c.stroke(); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = "#ffe08a"; c.fill(); }
    c.strokeStyle = "#ffe08a"; c.lineWidth = 11; for (const path of trace) { c.beginPath(); path.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](px(x), py(y))); c.stroke(); }
  });
  const pcb = new THREE.Shape(); pcb.moveTo(-1.6, 3.5); pcb.lineTo(1.6, 3.5); pcb.lineTo(1.6, .55); pcb.lineTo(-1.6, .55); pcb.closePath();
  const plate = (shape) => { const geometry = new THREE.ExtrudeGeometry(shape, { depth: .07, bevelEnabled: false }), at = geometry.attributes.position, uv = geometry.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + W / 2) / W, (at.getY(i) + H / 2) / H); return geometry; };
  const mask = new THREE.MeshStandardMaterial({ map: art, roughness: .45 });
  put(board, plate(pcb), mask, 0, 0, -.06); const foot = new THREE.Shape(); foot.moveTo(-1.6, -2.85); foot.lineTo(1.6, -2.85); foot.lineTo(1.6, -3.5); foot.lineTo(-1.6, -3.5); foot.closePath(); put(board, plate(foot), mask, 0, 0, -.06);
  const chipFace = picture(512, 512, (c) => { c.fillStyle = "#1c0a3d"; c.fillRect(0, 0, 512, 512); c.fillStyle = "#fdfcff"; c.textAlign = "center"; c.font = '800 88px Rubik'; c.fillText("PROOF", 256, 216); c.fillText("SERVER", 256, 306); c.font = '500 60px Rubik'; c.fillText("9.0.2", 256, 404); c.beginPath(); c.arc(60, 60, 16, 0, 7); c.fill(); });
  const chip = new THREE.Group(); chip.position.set(.55, 1.72, .1); board.add(chip); put(chip, box(1.16, 1.16, .17, .03), ink); const face = new THREE.MeshStandardMaterial({ map: chipFace, roughness: .5, emissive: 0xffffff, emissiveMap: chipFace, emissiveIntensity: .25 }); put(chip, new THREE.PlaneGeometry(1.1, 1.1), face, 0, 0, .09, false);
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) { put(chip, box(.06, .1, .05, .01), gold, (i - 4) * .12, side * .61, -.05, false); put(chip, box(.1, .06, .05, .01), gold, side * .61, (i - 4) * .12, -.05, false); }
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffb04d, map: picture(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 30, 128, 128, 128); g.addColorStop(0, "#fff"); g.addColorStop(.5, "#555"); g.addColorStop(1, "#000"); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) })); halo.position.set(.55, 1.72, .03); board.add(halo);
  const r = random(21); for (const [x, y, w, h, m] of [[1.28, 2.65, .42, .5, ink], [-.2, .84, .62, .36, steel], [.42, .84, .36, .36, ink], [1.25, 1.18, .3, .3, white], [-1.25, .85, .44, .34, ink], [.5, 3.1, .7, .46, steel], [1.3, 3.25, .3, .22, white], [-1.05, -3.2, .6, .34, ink], [0, -3.25, .74, .34, steel], [1.05, -3.2, .5, .5, amber]]) put(board, box(w, h, .13, .02), m, x, y, .06);
  for (let i = 0; i < 46; i++) { const low = i > 36, x = (r() - .5) * 2.9, y = low ? -2.95 - r() * .45 : .65 + r() * 2.7; if (Math.hypot(x - .55, y - 1.72) < .95) continue; put(board, box(.09, .05, .06, .01), i % 3 ? white : gold, x, y, .03, false).rotation.z = i % 2 ? Math.PI / 2 : 0; }
  const label = picture(900, 1100, (c, w, h) => { c.fillStyle = "#ff8a1c"; c.fillRect(0, 0, w, h); c.fillStyle = "#1c0a3d"; c.font = '800 128px Rubik'; for (const [i, line] of ["Holds no", "keys. Signs", "nothing."].entries()) c.fillText(line, 70, 190 + i * 136); c.fillRect(70, 560, 760, 8); c.font = '500 52px Rubik'; for (const [i, line] of ["It only makes the proof.", "Your wallet does the rest."].entries()) c.fillText(line, 70, 660 + i * 74); c.font = '800 150px Rubik'; c.fillText("+", 700, 1010); c.fillText("–", 90, 1010); });
  put(board, box(2.9, 3.1, .22, .1), amber, 0, -1.17, .02); put(board, new THREE.PlaneGeometry(2.54, 2.9), new THREE.MeshStandardMaterial({ map: label, roughness: .55 }), 0, -1.17, .135, false);
  for (const [x, y] of screwAt) { put(board, disc(.1, .1, 24), steel, x, y, .05); put(board, box(.13, .03, .03, .005), ink, x, y, .1, false).rotation.z = x + y; }
  const sparks = trace.flatMap((path, n) => { const curve = new THREE.CurvePath(); for (let i = 1; i < path.length; i++) curve.add(new THREE.LineCurve3(new THREE.Vector3(...path[i - 1], .06), new THREE.Vector3(...path[i], .06))); return [0, .5].map((lag) => { const mesh = put(board, new THREE.SphereGeometry(.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6c8 }), 0, 0, 0, false); return { mesh, curve, at: lag + n * .17 }; }); });

  // The frame and the screen
  const frame = layer(-.9), ring = rounded(W, H, R); ring.holes.push(rounded(W - .22, H - .22, R - .1, new THREE.Path()));
  put(frame, new THREE.ExtrudeGeometry(ring, { depth: .36, ...bevel }), plastic(.55), 0, 0, -.14).renderOrder = 3; put(frame, box(.09, .7, .12, .03), amber, W / 2 + .06, 1.1, .05); put(frame, box(.09, 1.3, .12, .03), ink, W / 2 + .06, 2.4, .05);
  const front = layer(-2.1); put(front, new THREE.ExtrudeGeometry(rounded(W, H, R), { depth: .04, ...bevel }), ink, 0, 0, -.24);
  const SW = 900, SH = 1940, screen = picture(SW, SH, () => {}), glass = put(front, new THREE.ShapeGeometry(rounded(W - .16, H - .16, R - .08), 24), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }), 0, 0, -.296, false); glass.rotation.y = Math.PI;
  { const at = glass.geometry.attributes.position, uv = glass.geometry.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / (W - .16) + .5, at.getY(i) / (H - .16) + .5); }
  let painted = -1;
  function show(progress, settled) {
    const key = Math.round(progress * 60) + (settled ? 100 : 0); if (key === painted) return; painted = key;
    const c = screen.image.getContext("2d"); c.fillStyle = "#1c0a3d"; c.fillRect(0, 0, SW, SH); c.textAlign = "center";
    c.fillStyle = "#6a2be0"; c.beginPath(); c.arc(SW / 2, 106, 22, 0, 7); c.fill();
    c.fillStyle = "#cdbdf5"; c.font = '500 58px Rubik'; c.fillText(progress < 1 ? "Proving a DUST spend" : "DUST spend proved", SW / 2, 330);
    c.lineWidth = 64; c.lineCap = "round"; c.strokeStyle = "#3b1d78"; c.beginPath(); c.arc(SW / 2, 800, 300, 0, 7); c.stroke(); c.strokeStyle = progress < 1 ? "#ff8a1c" : "#d9f25a"; c.beginPath(); c.arc(SW / 2, 800, 300, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.002, progress)); c.stroke();
    c.fillStyle = "#fdfcff"; c.font = '800 210px Rubik'; c.fillText((progress * 1.6).toFixed(1), SW / 2, 850); c.font = '500 62px Rubik'; c.fillText("seconds", SW / 2, 950);
    if (settled) { c.fillStyle = "#d9f25a"; c.beginPath(); c.roundRect(70, 1310, SW - 140, 400, 60); c.fill(); c.fillStyle = "#1c0a3d"; c.font = '500 56px Rubik'; c.fillText("Confirmed in", SW / 2, 1420); c.font = '800 128px Rubik'; c.fillText("3,754,184", SW / 2, 1628); c.font = '500 50px Rubik'; c.fillText("mainnet block", SW / 2, 1488); }
    screen.needsUpdate = true;
  }
  const wallShade = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x4b6a00, opacity: .3 })); wallShade.position.z = -5.2; wallShade.receiveShadow = true; scene.add(wallShade);

  function draw({ shown, time, calm, tall, pointer }) {
    const apart = smooth(.1, .36, shown) * (1 - smooth(.5, .68, shown)), turn = smooth(.56, .8, shown), bob = calm ? 0 : Math.sin(time * 1.1) * .07;
    for (const group of phone.children) if (group.userData.spread !== undefined) group.position.z = group.userData.spread * apart * (tall ? .82 : 1);
    phone.rotation.set(mix(-.12, -.42, apart) * (1 - turn) + .02 + pointer.y * -.06, mix(mix(-.5, -.95, apart), Math.PI + .34, turn) + pointer.x * .1 + (calm ? 0 : Math.sin(time * .5) * .05), mix(mix(.14, .05, apart), -.05, turn)); phone.position.y = bob;
    cover.opacity = mix(.28, .58, apart);
    const busy = smooth(.16, .34, shown); halo.material.opacity = busy * (calm ? .7 : .6 + Math.sin(time * 5) * .2) * (1 - turn); face.emissiveIntensity = .25 + busy * .7;
    for (const spark of sparks) { const t = ((calm ? .3 : time * .55) + spark.at) % 1; spark.curve.getPointAt(t, spark.mesh.position); spark.mesh.visible = busy > .05; spark.mesh.scale.setScalar(busy * Math.sin(Math.PI * t) * 1.25 + .001); }
    show(smooth(.72, .86, shown), shown > .88);
    const half = Math.tan(THREE.MathUtils.degToRad(11)), far = tall ? Math.max(mix(7.4, 8.6, apart) / half / 1, 2.9 / half / camera.aspect) : mix(4.55, 5.1, apart) / half;
    const words = 1 - smooth(.04, .12, shown), shift = tall ? 0 : far * half * camera.aspect * mix(.36, .3, turn), lift = tall ? mix(1.4, 3.4, words) : 0;
    camera.position.set(-shift, lift, far); camera.lookAt(-shift, lift, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.08, "words"], [.15, ""], [.54, "inside"], [.7, ""], [1, "proof"]] });
}
