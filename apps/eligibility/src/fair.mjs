// The opening: a funfair ride with an age limit. A visitor walks into a striped booth, the sign on top
// says yes, and the gate opens. Nobody outside sees what was measured.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, random, smooth } from "../../../sites/world/opening.mjs";

const SKY = 0x17929c, PINK = 0xe23763, CREAM = 0xfff1d6, SUN = 0xffc233, NAVY = 0x17324a;

function picture(width, height, draw) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
const words = (c, text, x, y, size, ink) => { c.fillStyle = ink; c.font = `400 ${size}px Shrikhand, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y); };

export async function openScene(hero) {
  await document.fonts.load("400 90px Shrikhand");
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, r = random(11);
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .5, 120);
  scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 24, 70);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5; studio.dispose();
  const sun = new THREE.DirectionalLight(0xffe7c2, 2.6); sun.position.set(-9, 13, 12); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -8, far: 45 });
  scene.add(sun, new THREE.HemisphereLight(0xbff4f0, 0xd98e6b, .8));

  const paint = (color, roughness = .5) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: .3, clearcoatRoughness: .4 });
  const pink = paint(PINK), cream = paint(CREAM, .6), yellow = paint(SUN), navy = paint(NAVY), teal = paint(0x0b6670);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const box = (w, h, d, radius = .05) => new RoundedBoxGeometry(w, h, d, 3, radius);
  put(new THREE.CircleGeometry(90, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf2b27a, roughness: 1, envMapIntensity: .6 })).castShadow = false;

  // The booth, with its candy stripes and scalloped roof
  const booth = new THREE.Group(); scene.add(booth);
  const stripes = picture(1024, 8, (c) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? "#fff1d6" : "#e23763"; c.fillRect(i * 64, 0, 64, 8); } });
  const cloth = new THREE.MeshStandardMaterial({ map: stripes, roughness: .85, side: THREE.DoubleSide });
  const DOOR = .62, wallShape = new THREE.CylinderGeometry(1.5, 1.5, 3.1, 96, 1, true, DOOR, Math.PI * 2 - DOOR * 2);
  for (let i = 0, at = wallShape.attributes.position, uv = wallShape.attributes.uv; i < at.count; i++) { const wave = 1 + Math.sin(uv.getX(i) * 16 * Math.PI * 2) * .012; at.setX(i, at.getX(i) * wave); at.setZ(i, at.getZ(i) * wave); }
  put(wallShape, cloth, 0, 1.65, 0, booth);
  put(new THREE.CylinderGeometry(1.7, 1.78, .16, 64), navy, 0, .08, 0, booth);
  const inside = put(new THREE.CylinderGeometry(1.42, 1.42, 3, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x35101f, side: THREE.BackSide }), 0, 1.62, 0, booth); inside.castShadow = false;
  const roof = put(new THREE.ConeGeometry(1.95, 1.35, 96, 1, true), cloth, 0, 4, 0, booth); roof.material.shadowSide = THREE.DoubleSide;
  const scallop = new THREE.Shape(); scallop.absarc(0, 0, .2, Math.PI, 0, false); scallop.lineTo(-.2, 0);
  const scallops = new THREE.ExtrudeGeometry(scallop, { depth: .05, bevelEnabled: false, curveSegments: 16 });
  for (let i = 0; i < 32; i++) { const a = (i + .5) / 32 * Math.PI * 2, mesh = put(scallops, i % 2 ? cream : pink, Math.sin(a) * 1.93, 3.34, Math.cos(a) * 1.93, booth); mesh.rotation.y = a; }
  const half = (side) => { const mesh = put(new THREE.PlaneGeometry(.94, 2.9, 14, 1), yellow.clone(), side * .46, 1.6, 1.28, booth); mesh.material.side = THREE.DoubleSide; const at = mesh.geometry.attributes.position; for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 20) * .05); mesh.geometry.computeVertexNormals(); return mesh; };
  const curtains = [half(-1), half(1)];

  // The sign on the roof. It can only ever say one word.
  const sign = new THREE.Group(); sign.position.set(0, 5.55, 0); booth.add(sign);
  put(new THREE.CylinderGeometry(.07, .07, 1.2, 12), navy, 0, -1, 0, sign);
  put(new THREE.CylinderGeometry(1.02, 1.02, .26, 64).rotateX(Math.PI / 2), navy, 0, 0, 0, sign);
  const face = (text, paper, ink, size) => new THREE.MeshBasicMaterial({ toneMapped: false, map: picture(512, 512, (c) => { c.fillStyle = paper; c.fillRect(0, 0, 512, 512); words(c, text, 250, 268, size, ink); }) });
  const blank = face("?", "#0b6670", "#fff1d6", 320), yes = face("Yes", "#ffc233", "#17324a", 200);
  const plate = put(new THREE.CircleGeometry(.84, 56), blank, 0, 0, .14, sign); plate.castShadow = false;
  const bulbs = Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2, mesh = put(new THREE.SphereGeometry(.075, 16, 12), new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffb52e, emissiveIntensity: 0 }), Math.cos(a) * .93, Math.sin(a) * .93, .15, sign); mesh.castShadow = false; return mesh; });
  const glow = new THREE.PointLight(0xffc14a, 0, 9, 1.5); glow.position.set(0, .2, 1.6); sign.add(glow);

  // The limit, on a board beside the booth
  const board = new THREE.Group(); board.position.set(-2.55, 0, 1.15); board.rotation.y = .22; scene.add(board);
  put(box(.12, 3, .12), navy, 0, 1.5, -.08, board);
  put(box(1.45, 1.75, .1, .08), [0, 1, 2, 3, 4, 5].map((i) => i === 4 ? new THREE.MeshStandardMaterial({ roughness: .6, map: picture(464, 560, (c) => { c.fillStyle = "#fff1d6"; c.fillRect(0, 0, 464, 560); c.strokeStyle = "#e23763"; c.lineWidth = 16; c.strokeRect(24, 24, 416, 512); words(c, "You must be", 232, 120, 58, "#17324a"); words(c, "21", 226, 278, 238, "#e23763"); words(c, "or over", 232, 440, 74, "#17324a"); }) }) : cream), 0, 2.3, .02, board);

  // The gate, and a fence on each side of it
  const gate = new THREE.Group(); gate.position.set(4.1, 0, .6); scene.add(gate);
  put(box(.42, 1.7, .42, .08), pink, 0, .85, 0, gate); put(new THREE.SphereGeometry(.24, 32, 20), yellow, 0, 1.86, 0, gate);
  const bar = new THREE.Group(); bar.position.set(0, 1.25, .05); gate.add(bar);
  const striped = new THREE.MeshStandardMaterial({ roughness: .5, map: picture(512, 8, (c) => { for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? "#e23763" : "#fff1d6"; c.fillRect(i * 51.2, 0, 52, 8); } }) });
  put(new THREE.BoxGeometry(2.5, .15, .09), striped, 0, 0, 1.45, bar).rotation.y = Math.PI / 2; put(box(.3, .32, .55, .06), navy, 0, 0, -.12, bar);
  for (let i = 0; i < 9; i++) { const z = -.6 - i * .9; put(box(.13, 1.1, .13), cream, 4.1, .55, z); put(box(.08, .1, .92, .03), pink, 4.1, .9, z - .45); put(box(.08, .1, .92, .03), pink, 4.1, .45, z - .45); }

  // The ride: a big wheel turning behind it all
  const wheel = new THREE.Group(); wheel.position.set(8.5, 9.1, -14); scene.add(wheel);
  const spin = new THREE.Group(); wheel.add(spin);
  for (const z of [-.75, .75]) { put(new THREE.TorusGeometry(7.6, .13, 10, 96), cream, 0, 0, z, spin); put(new THREE.TorusGeometry(5.2, .08, 8, 72), cream, 0, 0, z, spin); for (let i = 0; i < 12; i++) put(new THREE.BoxGeometry(15.2, .09, .09), cream, 0, 0, z, spin).rotation.z = i / 12 * Math.PI; for (const side of [-1, 1]) { const leg = put(box(.36, 10.6, .36), navy, side * 2.35, -4.6, z * 1.9, wheel); leg.rotation.z = side * .46; } }
  put(new THREE.CylinderGeometry(.75, .75, 2.6, 40).rotateX(Math.PI / 2), pink, 0, 0, 0, wheel);
  const colours = [pink, yellow, teal, cream], cabins = Array.from({ length: 12 }, (_, i) => { const cabin = new THREE.Group(); wheel.add(cabin); put(box(1.35, .95, 1.1, .16), colours[i % 4], 0, -1, 0, cabin); put(new THREE.ConeGeometry(.95, .5, 24), colours[(i + 1) % 4], 0, -.1, 0, cabin); return cabin; });
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, mesh = put(new THREE.SphereGeometry(.17, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffc14a, emissiveIntensity: 1.4 }), Math.cos(a) * 7.6, Math.sin(a) * 7.6, .95, spin); mesh.castShadow = false; }
  // Flags strung from the booth
  const wire = new THREE.CatmullRomCurve3([[.1, 4.72, 0], [3.4, 3.75, .1], [7.4, 4.7, -1.2], [12.5, 7.4, -4]].map((p) => new THREE.Vector3(...p)));
  put(new THREE.TubeGeometry(wire, 60, .025, 5), navy);
  const flag = new THREE.Shape(); flag.moveTo(-.28, 0); flag.lineTo(.28, 0); flag.lineTo(0, -.7);
  const flags = Array.from({ length: 30 }, (_, i) => { const at = wire.getPointAt((i + .5) / 30), material = [pink, cream, yellow][i % 3].clone(); material.side = THREE.DoubleSide; return put(new THREE.ShapeGeometry(flag), material, at.x, at.y, at.z); });

  // Visitors: round wooden people
  const body = new THREE.LatheGeometry([[.001, 0], [.4, 0], [.44, .07], [.42, .5], [.3, 1.02], [.17, 1.24], [.001, 1.28]].map(([x, y]) => new THREE.Vector2(x, y)), 40), skins = [0xf0c39a, 0x8d5a3b, 0xd79b6c, 0x5f3a27];
  function person(coat, skin, tall) { const group = new THREE.Group(); put(body, coat, 0, 0, 0, group); put(new THREE.SphereGeometry(.34, 36, 24), paint(skins[skin], .6), 0, 1.5, 0, group); const hair = put(new THREE.SphereGeometry(.365, 36, 20, 0, Math.PI * 2, 0, Math.PI * .46), navy, 0, 1.53, -.03, group); hair.rotation.x = -.3; group.scale.setScalar(tall); scene.add(group); return group; }
  const visitor = person(yellow, 1, 1.06), queue = [person(teal, 0, 1), person(pink, 2, .86), person(cream, 3, 1.1), person(navy, 0, .94)];
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(.13, .2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), 140), pieces = Array.from({ length: 140 }, (_, i) => { confetti.setColorAt(i, new THREE.Color([0xe23763, 0xffc233, 0xfff1d6, 0x17324a][i % 4])); const a = r() * 6.28; return { x: Math.cos(a) * (1 + r() * 3.4), z: Math.sin(a) * (1 + r() * 2.4), up: 2.4 + r() * 3.4, spin: r() * 9 }; });
  confetti.frustumCulled = false; scene.add(confetti);
  const dummy = new THREE.Object3D();

  function draw({ shown, time, calm, tall, pointer }) {
    const enter = smooth(.1, .25, shown), leave = smooth(.66, .78, shown), ride = smooth(.8, .97, shown);
    const walk = enter * 2.6 + leave * 2.4 + ride * 4, hop = Math.abs(Math.sin(walk * Math.PI * 1.6)) * .13, rock = Math.sin(walk * Math.PI * 1.6) * .07;
    // In through the curtain, out through the curtain, then on to the gate
    visitor.position.set(mix(mix(mix(-.9, 0, enter), 1.2, leave), 6.4, ride), hop, mix(mix(mix(4.6, .15, enter), 3, leave), 2, ride)); visitor.rotation.set(0, mix(mix(Math.PI - .25, Math.PI, enter), 1.2, smooth(.6, .68, shown)), rock);
    const part = clamp(smooth(.13, .19, shown) - smooth(.25, .31, shown) + smooth(.63, .69, shown) - smooth(.76, .82, shown));
    curtains.forEach((half, i) => { const side = i ? 1 : -1; half.scale.x = 1 - part * .72; half.position.x = side * mix(.46, .78, part); });
    const ask = smooth(.3, .36, shown), said = shown > .58;
    plate.material = said ? yes : blank; sign.rotation.y = (calm ? 0 : Math.sin(time * .9) * .12) + smooth(.5, .62, shown) * Math.PI * 4;
    bulbs.forEach((bulb, i) => { bulb.material.emissiveIntensity = said ? 2.6 : ask * (calm || Math.floor(time * 9) % 5 === i % 5 ? 1.8 : .15); }); glow.intensity = said ? 26 : 0;
    booth.rotation.z = calm ? 0 : Math.sin(time * 17) * .012 * ask * (1 - smooth(.52, .6, shown));
    bar.rotation.x = -smooth(.76, .82, shown) * 1.35;
    queue.forEach((one, i) => { const beat = calm ? 0 : time * 1.8 + i * 1.7; one.position.set(-3.1 - i * 1.15 - (tall ? 0 : (1 - smooth(.04, .14, shown)) * 10), Math.abs(Math.sin(beat)) * .04, 3.5 - i * .35); one.rotation.set(0, 1.9 - i * .1 + Math.sin(beat * .4) * .2, Math.sin(beat) * .03); });
    wheel.position.set(tall ? 11.5 : 8.5, tall ? 5.6 : 9.1, -14); wheel.scale.setScalar(tall ? .72 : 1);
    spin.rotation.z = time * .07 + shown * 1.4; cabins.forEach((cabin, i) => { const a = spin.rotation.z + i / 12 * Math.PI * 2; cabin.position.set(Math.cos(a) * 7.6, Math.sin(a) * 7.6, 0); cabin.rotation.z = calm ? 0 : Math.sin(time * 1.1 + i) * .07; });
    flags.forEach((one, i) => { one.rotation.x = calm ? .1 : Math.sin(time * 2.4 + i * .7) * .35; });
    const burst = smooth(.58, .66, shown), fall = smooth(.62, .98, shown); confetti.visible = burst > 0 && fall < 1;
    if (confetti.visible) { pieces.forEach((p, i) => { dummy.position.set(p.x * burst, 5.5 + p.up * burst - fall * (p.up + 5.5), 1 + p.z * burst); dummy.rotation.set(p.spin + fall * 14 + time, p.spin * 2 + fall * 9, 0); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix); }); confetti.instanceMatrix.needsUpdate = true; }

    const close = smooth(.12, .3, shown) * (1 - smooth(.68, .84, shown)), end = smooth(.7, .86, shown);
    const x = tall ? mix(0, 1.6, end) : mix(mix(-2.7, -1.9, close), .2, end), y = tall ? mix(mix(6.1, 5.4, smooth(.03, .12, shown)), 4.6, close) : mix(3.5, 3.4, close), far = tall ? mix(26, 20, close) : mix(18, 14.5, close);
    camera.position.set(x + pointer.x * 1.1 + (tall ? 0 : mix(-1.6, 1, smooth(0, .6, shown))), 2.2 + pointer.y * .5 + close * .5, far * (tall ? clamp(.5 / camera.aspect, .95, 1.2) : clamp(1.6 / camera.aspect, 1, 1.4)) + 1); camera.lookAt(x, y, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.06, "words"], [.27, ""], [.55, "booth"], [.63, ""], [1, "yes"]] });
}
