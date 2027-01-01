// The opening: a lock cut open so you can see its pins. The first key fits. Recompiling cuts a new key,
// the pins stop at the wrong height, and the lock only turns once its pins are replaced too.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, smooth } from "../../../sites/world/opening.mjs";

const ORANGE = 0xff7a1f, BLACK = 0x1b1512, CREAM = 0xffead0, STEEL = 0xdfe4ea, LIME = new THREE.Color(0xc8ff2e), RED = new THREE.Color(0xe01200);
const PINS = [-3.2, -1.6, 0, 1.6, 3.2], FLOOR = -2.15, REST = -1.95, TIP = -4.5, SHOULDER = 4.9;
const OLD = [-1.15, -1.65, -.95, -1.5, -1.25], NEW = [-1.15, -.95, -1.7, -1.5, -.85];   // how high each cut leaves its pin

// The top edge of a key, from tip to shoulder
function edge(cuts) {
  const points = [[TIP, -1.95], [TIP + .5, -1.45]];
  cuts.forEach((cut, i) => { points.push([PINS[i] - .24, cut], [PINS[i] + .24, cut]); if (i < 4) { const peak = Math.max(cut, cuts[i + 1]) + .3; points.push([PINS[i] + .8, peak]); } });
  return [...points, [PINS[4] + .8, -.6], [SHOULDER, -.6]];
}
const height = (points, x) => {
  if (x <= points[0][0]) return REST; if (x >= points.at(-1)[0]) return points.at(-1)[1];
  const i = points.findIndex(([px]) => px >= x), [ax, ay] = points[i - 1], [bx, by] = points[i]; return Math.max(REST, mix(ay, by, (x - ax) / (bx - ax || 1)));
};

export async function openScene(hero) {
  await document.fonts.load('900 90px "Red Hat Display Variable"');
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(18, 1, 3, 120); scene.background = new THREE.Color(ORANGE);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .9; studio.dispose();
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.2); sun.position.set(-8, 12, 15); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -15, right: 20, top: 10, bottom: -10, far: 50 }); scene.add(sun);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const box = (w, h, d, r = .08) => new RoundedBoxGeometry(w, h, d, 3, r), black = new THREE.MeshPhysicalMaterial({ color: BLACK, roughness: .45, clearcoat: .5, clearcoatRoughness: .3 }), cream = new THREE.MeshStandardMaterial({ color: CREAM, roughness: .55 });
  const steel = new THREE.MeshStandardMaterial({ color: STEEL, roughness: .22, metalness: 1 }), deep = new THREE.MeshStandardMaterial({ color: 0x0c0908, roughness: .9 }), turned = new THREE.MeshStandardMaterial({ color: 0xffc27a, roughness: .6 });
  put(new THREE.PlaneGeometry(120, 80), new THREE.ShadowMaterial({ color: 0x8a2a00, opacity: .45 }), 0, 0, -2.2).castShadow = false;

  // The body of the lock: a back, and a wall between each pair of pins. The plug in the middle takes the key.
  const wide = 9.9, walls = [-wide / 2, ...PINS.flatMap((x) => [x - .42, x + .42]), wide / 2], band = (material, y, h, depth) => { for (let i = 0; i < walls.length; i += 2) put(box(walls[i + 1] - walls[i], h, depth, .05), material, (walls[i] + walls[i + 1]) / 2, y, depth / 2 - .5); };
  put(box(wide, 7.3, 1.3, .2), black, 0, .35, -1.3); put(box(wide - .1, 5, .1, .02), deep, 0, 1, -.62);
  band(black, 1.72, 3.34, 1.5); put(box(wide, .55, 1.5, .1), black, 0, 3.64, .25); put(box(wide, .55, 1.5, .1), black, 0, -2.98, .25);
  band(cream, -.28, .5, 1.42); put(box(wide, .42, 1.42, .05), cream, 0, -2.44, .21); put(box(wide, 1.75, .1, .02), new THREE.MeshStandardMaterial({ color: 0xc9a982, roughness: .8 }), 0, -1.35, -.5);
  const label = document.createElement("canvas"); label.width = 900; label.height = 110; { const c = label.getContext("2d"); c.fillStyle = "#ffead0"; c.font = '800 84px "Red Hat Display Variable"'; c.textBaseline = "middle"; c.fillText("Contract on chain", 8, 60); }
  const face = new THREE.CanvasTexture(label); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8; const plate = put(new THREE.PlaneGeometry(3.2, .39), new THREE.MeshStandardMaterial({ map: face, transparent: true, roughness: .7 }), -wide / 2 + 1.95, 3.64, 1.01); plate.castShadow = false;
  const seam = put(box(wide - .1, .07, .06, .02), new THREE.MeshBasicMaterial({ color: LIME }), 0, 0, 1.03); seam.castShadow = false;

  const rod = new THREE.CylinderGeometry(.31, .31, 1, 32), cone = new THREE.CylinderGeometry(.31, .14, .2, 32), coil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(97).keys()].map((i) => new THREE.Vector3(Math.cos(i / 96 * Math.PI * 14) * .22, i / 96, Math.sin(i / 96 * Math.PI * 14) * .22))), 200, .04, 8);
  const pins = PINS.map((x) => { const paint = new THREE.MeshStandardMaterial({ color: LIME, emissive: LIME, emissiveIntensity: .25, roughness: .35 }); return { paint, x, low: put(rod, paint, x, 0, .1), nose: put(cone, paint, x, 0, .1), high: put(rod, steel, x, 0, .1), spring: put(coil, turned, x, 0, .1), fits: 1 }; });

  // Two keys on one shaft, back to back in time: only one is ever shown
  const key = new THREE.Group(); scene.add(key); const spin = new THREE.Group(); spin.position.y = -1.45; key.add(spin);
  const keys = [[OLD, "1"], [NEW, "2"]].map(([cuts, name]) => {
    const group = new THREE.Group(); group.position.y = 1.45; spin.add(group); const top = edge(cuts), blade = new THREE.Shape([...top, [SHOULDER, FLOOR], [TIP + .35, FLOOR]].map(([x, y]) => new THREE.Vector2(x, y)));
    put(new THREE.ExtrudeGeometry(blade, { depth: .3, bevelSize: .03, bevelThickness: .04, bevelSegments: 2, curveSegments: 4 }), steel, 0, 0, -.05, group); put(box(.45, 2.3, .55, .08), steel, SHOULDER + .2, -1.4, .1, group);
    const bow = new THREE.Shape(); bow.absarc(SHOULDER + 2.15, -1.4, 1.95, 0, Math.PI * 2); const hole = new THREE.Path(); hole.absarc(SHOULDER + 3.35, -1.4, .34, 0, Math.PI * 2, true); bow.holes.push(hole);
    put(new THREE.ExtrudeGeometry(bow, { depth: .4, bevelSize: .08, bevelThickness: .08, bevelSegments: 4, curveSegments: 48 }), name === "1" ? black : cream, 0, 0, -.1, group);
    const tag = document.createElement("canvas"); tag.width = tag.height = 320; const c = tag.getContext("2d"); c.fillStyle = name === "1" ? "#ffead0" : "#1b1512"; c.textAlign = "center"; c.font = '800 66px "Red Hat Display Variable"'; c.fillText("Build", 160, 92); c.font = '900 210px "Red Hat Display Variable"'; c.fillText(name, 160, 268);
    const map = new THREE.CanvasTexture(tag); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const print = put(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .6 }), SHOULDER + 1.75, -1.4, .4, group); print.castShadow = false;
    return { group, top };
  });

  function draw({ shown, time, calm, tall, pointer }) {
    const out = smooth(.13, .25, shown) * (1 - smooth(.42, .54, shown)), slide = out * 11.5, flip = smooth(.24, .33, shown), second = flip > .5, now = keys[second ? 1 : 0];
    keys[0].group.visible = !second; keys[1].group.visible = second; key.position.x = slide; spin.rotation.x = flip * Math.PI * 2; key.position.y = calm ? 0 : Math.sin(time * 1.6) * .05 * out;
    const swap = smooth(.72, .82, shown); let good = 1;
    for (const [i, p] of pins.entries()) {
      const bottom = clamp(height(now.top, p.x - slide), REST, -.4), length = -mix(OLD[i], NEW[i], swap), join = bottom + length, off = Math.abs(join); p.fits = clamp(1 - off * 9); good = Math.min(good, p.fits);
      p.low.scale.y = length - .2; p.low.position.y = bottom + .2 + (length - .2) / 2; p.nose.position.y = bottom + .1; p.high.scale.y = .95; p.high.position.y = join + .5; p.spring.position.y = join + .99; p.spring.scale.y = Math.max(.2, 3.3 - join - .99);
      p.paint.color.lerpColors(RED, LIME, p.fits); p.paint.emissive.copy(p.paint.color); p.paint.emissiveIntensity = .3 + (1 - p.fits) * (calm ? .5 : .4 + Math.sin(time * 6) * .2);
    }
    seam.material.color.lerpColors(RED, LIME, good);
    const half = Math.tan(THREE.MathUtils.degToRad(9)), watch = smooth(.15, .28, shown) * (1 - smooth(.4, .52, shown)), near = smooth(.52, .62, shown);
    const far = tall ? (mix(4.6, 5.4, watch) - near * .1) / half / camera.aspect * 1.05 : mix(mix(49, 38, watch), 43, near) * Math.max(1, 1.6 / camera.aspect);
    const x = mix(tall ? 1.1 : 2, tall ? 15 : 17.2, watch) - near * (tall ? 1.1 : 1), y = tall ? mix(mix(2.9, 1.2, smooth(.03, .12, shown)), -.1, watch) : mix(.5, -.2, watch), turn = mix(-.3, -.14, near) + pointer.x * .07;
    camera.position.set(x + Math.sin(turn) * far, y + far * (.1 + pointer.y * .03), Math.cos(turn) * far); camera.lookAt(x, y, 0); if (!tall) camera.translateX(-far * half * camera.aspect * mix(.42, .38, near) * (1 - watch)); if (tall) camera.translateY(far * half * .12);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.07, "words"], [.14, ""], [.4, "new"], [.5, ""], [.7, "stuck"], [.76, ""], [1, "fixed"]] });
}
