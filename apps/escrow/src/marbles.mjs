// The opening: a wooden marble run. The gold marble is the money, and the black ring in the middle
// has a single gap, so what goes in can only ever come out one way.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, smooth } from "../../../sites/world/opening.mjs";

const YELLOW = 0xf7b90c, RED = 0xd42c19, BLUE = 0x1a4aa5, BLACK = 0x191714, WHITE = 0xf6f1e6;
const BALL = .3, RING = .86, GAP = 1.16;              // the ring's inside radius, and its gap in radians

function label(text, ink, paper) {
  const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 128;
  const c = canvas.getContext("2d"); c.fillStyle = paper; c.fillRect(0, 0, 512, 128);
  c.fillStyle = ink; c.font = '650 74px "Jost Variable", Futura, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 256, 66);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

export async function openScene(hero) {
  await document.fonts.load('650 74px "Jost Variable"');
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 80);
  scene.background = new THREE.Color(YELLOW);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55; studio.dispose();
  const sun = new THREE.DirectionalLight(0xfff3dd, 2.7); sun.position.set(-5, 8, 11); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, far: 32 });
  scene.add(sun, sun.target);

  const paint = (color, roughness = .48) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: .35, clearcoatRoughness: .4 });
  const red = paint(RED), blue = paint(BLUE), black = paint(BLACK, .4), white = paint(WHITE, .6);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: .14, envMapIntensity: 2 });
  const toy = new THREE.Group(); scene.add(toy);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = toy) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const wall = put(new THREE.PlaneGeometry(80, 50), new THREE.MeshStandardMaterial({ color: YELLOW, roughness: .95, envMapIntensity: .5 }), 0, 0, -1.3, scene); wall.castShadow = false;

  // Big painted shapes on the wall, then the parts that do something
  const flat = (geometry, material, x, y) => put(geometry, material, x, y, -1.15);
  flat(new THREE.CylinderGeometry(2.35, 2.35, .2, 72).rotateX(Math.PI / 2), white, 0, 0);
  flat(new THREE.CylinderGeometry(1.25, 1.25, .24, 64, 1, false, 0, Math.PI).rotateX(Math.PI / 2), blue, -2.5, 1.35);
  flat(new RoundedBoxGeometry(1.9, 1.9, .22, 3, .04), red, 2.75, 3.15);
  flat(new THREE.CylinderGeometry(.62, .62, .3, 48).rotateX(Math.PI / 2), white, 2.75, 3.15);

  const depth = .95;
  function ramp(x1, y1, x2, y2, material) {             // the marble rolls along the line from one point to the other
    const length = Math.hypot(x2 - x1, y2 - y1), mesh = put(new RoundedBoxGeometry(length + .2, .2, depth, 3, .06), material, (x1 + x2) / 2, (y1 + y2) / 2 - BALL - .1);
    mesh.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    for (const at of [-.34, .34]) put(new THREE.CylinderGeometry(.1, .1, .9, 20).rotateX(Math.PI / 2), black, mesh.position.x + at * (x2 - x1), mesh.position.y + at * (y2 - y1), -.8);
    return mesh;
  }
  ramp(-3.6, 3.75, .95, 2.95, blue); ramp(1.75, 2.15, .18, 1.72, black);
  put(new RoundedBoxGeometry(.2, 1.1, depth, 3, .06), red, 2.12, 2.42);               // turns the marble round
  ramp(.95, -1.42, 2.35, -2.05, red); ramp(-.95, -1.42, -2.35, -2.05, blue);

  // The ring: one gap, pointing up to begin with
  const ring = new THREE.Group(); toy.add(ring);
  const band = new THREE.Shape(); band.absarc(0, 0, RING + .24, Math.PI / 2 + GAP / 2, Math.PI * 2.5 - GAP / 2, false); band.absarc(0, 0, RING, Math.PI * 2.5 - GAP / 2, Math.PI / 2 + GAP / 2, true);
  put(new THREE.ExtrudeGeometry(band, { depth: depth - .1, bevelEnabled: true, bevelSize: .035, bevelThickness: .05, bevelSegments: 4, curveSegments: 72 }).translate(0, 0, -(depth - .1) / 2), black, 0, 0, 0, ring);
  const teeth = new THREE.Shape(), count = 30;
  for (let i = 0; i < count * 4; i++) { const a = i / (count * 4) * Math.PI * 2, far = i % 4 < 2 ? 1.34 : 1.2; teeth[i ? "lineTo" : "moveTo"](Math.cos(a) * far, Math.sin(a) * far); }
  put(new THREE.ExtrudeGeometry(teeth, { depth: .16, bevelEnabled: true, bevelSize: .015, bevelThickness: .02, bevelSegments: 2 }), white, 0, 0, -.86, ring);
  put(new THREE.BoxGeometry(.16, .5, .05), red, 0, .98, -.66, ring);
  const cog = new THREE.Shape(), few = 13;
  for (let i = 0; i < few * 4; i++) { const a = i / (few * 4) * Math.PI * 2, far = i % 4 < 2 ? .62 : .48; cog[i ? "lineTo" : "moveTo"](Math.cos(a) * far, Math.sin(a) * far); }
  const wheel = put(new THREE.ExtrudeGeometry(cog, { depth: .16, bevelEnabled: true, bevelSize: .015, bevelThickness: .02, bevelSegments: 2 }), red, 1.84, .18, -.86);
  put(new THREE.CylinderGeometry(.16, .16, .3, 24).rotateX(Math.PI / 2), black, 1.84, .18, -.62);

  // Cups: one for each side, and a pair in the middle for a split
  const cup = new THREE.LatheGeometry([[.001, 0], [.5, 0], [.56, .06], [.66, 1.02], [.66, 1.08], [.6, 1.08], [.5, .14], [.001, .12]].map(([x, y]) => new THREE.Vector2(x, y)), 56);
  const shelf = -4.25;
  put(new RoundedBoxGeometry(8.4, .22, 1.9, 3, .06), white, 0, shelf - .12, -.1);
  put(cup, blue, -2.95, shelf, 0); put(cup, red, 2.95, shelf, 0);
  const halves = [[-.02, Math.PI * 1.5, blue], [.02, Math.PI * .5, red]];
  for (const [x, start, material] of halves) put(new THREE.LatheGeometry(cup.parameters.points, 28, start, Math.PI), material, x, shelf, 0).material.side = THREE.DoubleSide;
  const tag = (text, x, ink, paper) => put(new RoundedBoxGeometry(1.5, .375, .06, 2, .02), [0, 1, 2, 3, 4, 5].map((i) => i === 4 ? new THREE.MeshStandardMaterial({ map: label(text, ink, paper), roughness: .7 }) : white), x, shelf - .45, .86);
  tag("Client", -2.95, "#f6f1e6", "#1a4aa5"); tag("Split", 0, "#191714", "#f6f1e6"); tag("Freelancer", 2.95, "#f6f1e6", "#d42c19");

  // The work: a parcel that rides in on a shelf and presses the button
  put(new RoundedBoxGeometry(2.1, .2, depth, 3, .06), black, 3.75, -.62);
  const parcel = new THREE.Group(); toy.add(parcel);
  put(new RoundedBoxGeometry(.86, .7, .78, 3, .05), new THREE.MeshStandardMaterial({ color: 0xc08a52, roughness: .9 }), 0, .36, 0, parcel);
  for (const turn of [0, 1]) put(new THREE.BoxGeometry(turn ? .07 : .89, .735, turn ? .82 : .07), white, 0, .36, 0, parcel);
  const button = put(new THREE.CylinderGeometry(.2, .2, .34, 28).rotateZ(Math.PI / 2), red, 2.68, -.22);
  const ball = put(new THREE.SphereGeometry(BALL, 48, 32), gold, 0, 0, 0);
  const pin = put(new THREE.CylinderGeometry(.09, .09, 1.5, 20).rotateX(Math.PI / 2), red, 0, 0, .1);
  const swing = new THREE.Group(); swing.position.set(-2.5, .55, -.55); toy.add(swing);
  put(new THREE.CylinderGeometry(.035, .035, 1.5, 10), black, 0, -.75, 0, swing); put(new THREE.SphereGeometry(.24, 32, 20), red, 0, -1.55, 0, swing); put(new THREE.CylinderGeometry(.13, .13, .5, 24).rotateX(Math.PI / 2), black, 0, 0, -.1, swing);

  // Where the marble is at each point of the scroll: [scroll, x, y, falling?]
  const rest = -(RING - BALL);
  const road = [[.05, -2.55, 3.57], [.15, .95, 2.95], [.168, 1.82, 2.2, 1], [.225, .18, 1.72], [.25, 0, rest, 1], [.69, 0, rest], [.712, .62, -.92], [.726, .98, -1.43, 1], [.79, 2.35, -2.05], [.825, 2.95, shelf + .98, 1], [1, 2.95, shelf + .98]];
  function place(at) {
    let i = road.findIndex(([when]) => at < when);
    if (i === 0) i = 1; else if (i < 0) i = road.length - 1;
    const [a, x1, y1] = road[i - 1], [b, x2, y2, drop] = road[i], t = clamp((at - a) / (b - a));
    ball.position.set(mix(x1, x2, t), mix(y1, y2, drop ? t * t : t), 0);
  }

  function draw({ shown, time, calm, tall, pointer }) {
    place(shown);
    ball.rotation.z = -ball.position.x / BALL;
    pin.position.set(-2.17, 3.42 - smooth(.03, .055, shown) * .1, mix(.1, -1.2, smooth(.02, .05, shown)));
    // Shut once the marble is in. Opens toward the freelancer once the work is there.
    const shut = smooth(.255, .36, shown), open = smooth(.62, .69, shown);
    ring.rotation.z = shut * Math.PI * .5 + open * (Math.PI * 1.5 - .62 - Math.PI * .5) + (calm || shown > .25 ? 0 : Math.sin(time * 1.1) * .03);
    wheel.rotation.z = -ring.rotation.z * count / few + .1;
    if (shown > .25 && shown < .69 && !calm) { const sway = Math.sin(time * 2.1) * .12 * (1 - smooth(.3, .6, shown)); ball.position.x = Math.sin(sway) * -rest; ball.position.y = Math.cos(sway) * rest; ball.rotation.z = -sway * 3; }
    const arrive = smooth(.46, .6, shown); parcel.position.set(mix(8.5, 3.3, arrive), -.52, 0); button.position.x = mix(2.68, 2.58, smooth(.57, .6, shown));
    swing.rotation.z = calm ? .2 : Math.sin(time * 1.7) * .32;

    const near = smooth(.1, .26, shown) * (1 - smooth(.7, .8, shown)), x = tall ? 0 : mix(-3.15, -2.5, near);
    const middle = tall ? mix(mix(4.7, 2.9, smooth(.03, .12, shown)), 2.35, near) : mix(-.25, mix(-.1, 0, near), near), far = tall ? mix(33, 27, near) : mix(23.5, 19, near);
    const fit = tall ? clamp(.56 / camera.aspect, .9, 1.25) : clamp(1.6 / camera.aspect, 1, 1.35);
    camera.position.set(x + (tall ? 0 : 1.9) + pointer.x * 1.3, middle + 1.5 + pointer.y * .8, far * fit); camera.lookAt(x, middle, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.06, "words"], [.27, ""], [.52, "held"], [.66, ""], [1, "paid"]] });
}
