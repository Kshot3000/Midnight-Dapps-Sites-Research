// One object per app. Everything is dark except the part that the public ledger learns.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { copies, paint, random, smooth } from "./kit.mjs";

const box = (w, h, d, r = .04, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const plane = (w, h) => new THREE.PlaneGeometry(w, h);
const disc = (r, h, s = 64) => new THREE.CylinderGeometry(r, r, h, s);

export function createMaterials(surroundings) {
  const shared = { envMap: surroundings };
  return {
    stone: new THREE.MeshPhysicalMaterial({ ...shared, color: 0x0a0d16, roughness: .34, clearcoat: .7, clearcoatRoughness: .2, envMapIntensity: .75 }),
    gloss: new THREE.MeshPhysicalMaterial({ ...shared, color: 0x04060c, roughness: .09, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1 }),
    matte: new THREE.MeshStandardMaterial({ ...shared, color: 0x0d1220, roughness: .72, envMapIntensity: .7 }),
    paper: new THREE.MeshStandardMaterial({ ...shared, color: 0x1d2740, roughness: .8, envMapIntensity: .9 }),
    metal: new THREE.MeshStandardMaterial({ ...shared, color: 0x39435e, roughness: .28, metalness: 1, envMapIntensity: .9 }),
    silk: new THREE.MeshPhysicalMaterial({ ...shared, color: 0x2a3556, roughness: .62, sheen: 1, sheenRoughness: .35, sheenColor: new THREE.Color(.5, .62, .95), side: THREE.DoubleSide, envMapIntensity: .9 }),
    glass: new THREE.MeshPhysicalMaterial({ ...shared, color: 0x8fa6c8, roughness: .03, metalness: 0, transparent: true, opacity: .13, envMapIntensity: 2.2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
  };
}

function stage(m, hue) {
  const group = new THREE.Group();
  const lights = [];
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const lit = (strength = 2.2, options = {}) => {
    const material = new THREE.MeshBasicMaterial({ toneMapped: false, ...options });
    lights.push({ material, color: new THREE.Color(hue).multiplyScalar(strength) });
    return material;
  };
  return { group, lights, add, lit, m, hue };
}

const type = (size, weight = 700) => `${weight} ${size}px "Zalando Sans Expanded", "Schibsted Grotesk", sans-serif`;

function rentersPass(m) {
  const s = stage(m, "#ff9a5c");
  const { add, lit, group } = s;
  add(box(4.4, 8.2, 2.8, .05), m.stone, 0, 3.7, 0);
  add(box(4.7, .26, 3.1, .04), m.matte, 0, 7.9, 0);
  const at = (i) => [(i % 5 - 2) * .82, 1.9 + Math.floor(i / 5) * .94];
  const home = 18;
  const dark = [...Array(30).keys()].filter((i) => i !== home);
  const place = (z) => (o, i) => { const [x, y] = at(dark[i]); o.position.set(x, y, z); };
  group.add(copies(box(.6, .74, .08, .02), m.matte, 29, place(1.41)));
  group.add(copies(plane(.48, .62), m.gloss, 29, place(1.455)));
  group.add(copies(box(.72, .06, .16, .02), m.matte, 30, (o, i) => { const [x, y] = at(i); o.position.set(x, y - .4, 1.46); }));
  const [hx, hy] = at(home);
  add(box(.66, .8, .09, .02), m.matte, hx, hy, 1.42);
  const blind = paint(256, 332, (c, w, h) => {
    c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(90,30,0,.34)"; for (let y = 8; y < h; y += 20) c.fillRect(0, y, w, 6);
    c.fillStyle = "rgba(40,10,0,.9)";
    for (const [x, r] of [[92, 27], [168, 23]]) { c.beginPath(); c.arc(x, h - 112, r, 0, 7); c.fill(); c.beginPath(); c.ellipse(x, h, r * 1.75, 82, 0, 0, 7); c.fill(); }
  });
  add(plane(.56, .7), lit(1.5, { map: blind }), hx, hy, 1.475);
  // door, stoop and water tank
  add(box(1, 1.35, .1, .03), m.gloss, 0, .62, 1.42);
  add(box(1.5, .1, .7, .03), m.matte, 0, 1.38, 1.7);
  add(box(1.9, .3, 1.5, .04), m.matte, 0, .02, 1.9);
  const tank = new THREE.Group(); tank.position.set(1.05, 8, -.2); group.add(tank);
  add(disc(.62, 1.1, 28), m.matte, 0, 1.35, 0, tank);
  add(new THREE.ConeGeometry(.72, .5, 28), m.stone, 0, 2.15, 0, tank);
  for (const [x, z] of [[.4, .4], [-.4, .4], [.4, -.4], [-.4, -.4]]) add(box(.07, .85, .07, .01), m.matte, x, .4, z, tank);
  return { ...s, light: [hx + .1, hy - .1, 2.3, 34] };
}

// A cloth over a box: flat on top, folding as it falls, and drawn up at the front.
function drape(half, height, lift) {
  const around = 220, down = 46, positions = [], index = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= around; i++) {
    const a = i / around * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), t = j / down;
    const edge = half / (Math.abs(c) ** 7 + Math.abs(n) ** 7) ** (1 / 7);
    const corner = Math.abs(Math.sin(2 * a)) ** 6;
    const front = Math.exp(-((((a - Math.PI / 2 + Math.PI) % (Math.PI * 2) - Math.PI) / lift) ** 2));
    let r, y;
    if (t < .3) { r = edge * (t / .3); y = height + .02 * Math.sin(a * 5) * t; }
    else {
      const k = (t - .3) / .7;
      const drop = (height - .18) * (1 - .6 * front);
      const fold = Math.sin(a * 26 + 2.2 * Math.sin(a * 3)) * .5 + Math.sin(a * 11 + 2) * .5;
      const soft = Math.min(1, k * 9);
      r = edge + .05 * Math.sin(soft * Math.PI / 2) + k * (.16 + corner * .6) + fold * .21 * k ** .7 * (1 + front * .4);
      y = height - .05 * (1 - Math.cos(soft * Math.PI / 2)) - drop * k + fold * .05 * k;
    }
    positions.push(c * r, y, n * r);
    if (j < down && i < around) { const p = j * (around + 1) + i, q = p + around + 1; index.push(p, p + 1, q, p + 1, q + 1, q); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function veilVoteCardano(m) {
  const s = stage(m, "#7fb0ff");
  const { add, lit } = s;
  add(box(3.3, 4.3, 3.3, .08), m.gloss, 0, 1.95, 0);
  add(box(4.4, .4, 4.4, .05), m.stone, 0, .05, 0);
  const cloth = add(drape(1.78, 4.22, .62), m.silk);
  const glow = lit(2.4);
  for (const [i, w] of [[0, 1.75], [1, 1.05], [2, .38]]) add(box(w, .2, .05, .02), glow, -.9 + w / 2, 1.75 - i * .42, 1.68);
  const ballot = add(box(1.25, 1.7, .03, .01), m.matte, 0, 4.9, 0);
  ballot.rotation.set(.1, .35, .04);
  add(box(1.7, .1, .34, .03), m.metal, 0, 4.26, 0).rotation.y = .35;
  return { ...s, light: [0, 1.6, 3.2, 16], tick(t) { ballot.position.y = 5.05 + Math.sin(t * .8) * .16; cloth.rotation.y = Math.sin(t * .4) * .006; } };
}

function signedNobody(m) {
  const s = stage(m, "#5f86ff");
  const { lit } = s;
  const sheet = new THREE.Group(); sheet.rotation.set(-.13, .12, .07); sheet.position.set(0, 3.1, 0); s.group.add(sheet);
  s.add(box(4.9, 7, .12, .03), m.paper, 0, 0, 0, sheet);
  const r = random(41);
  const lines = [];
  for (let row = 0; row < 9; row++) for (let x = -1.95; x < 1.5;) { const w = Math.min(.3 + r() * .75, 1.95 - x); if (w > .12 && !(row === 8 && x > 0)) lines.push([x + w / 2, 2.55 - row * .36, w]); x += w + .13; }
  s.group.updateMatrixWorld();
  sheet.add(copies(box(1, .11, .05, .02), m.metal, lines.length, (o, i) => { o.position.set(lines[i][0], lines[i][1], .075); o.scale.x = lines[i][2]; }));
  s.add(box(3.7, .82, .16, .03), m.gloss, -.1, -1.55, .1, sheet);
  const seal = paint(512, 512, (c, w) => {
    c.translate(w / 2, w / 2); c.strokeStyle = c.fillStyle = "#fff";
    c.lineWidth = 15; c.beginPath(); c.arc(0, 0, 232, 0, 7); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 150, 0, 7); c.stroke();
    c.font = type(47); c.textAlign = "center"; c.textBaseline = "middle";
    const words = "SENT FROM INSIDE · SENT FROM INSIDE · ";
    [...words].forEach((ch, i) => { c.save(); c.rotate(i / words.length * Math.PI * 2); c.fillText(ch, 0, -191); c.restore(); });
    c.lineWidth = 30; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(-68, 6); c.lineTo(-18, 56); c.lineTo(76, -56); c.stroke();
  });
  const mark = s.add(plane(2, 2), lit(3, { map: seal, transparent: true, depthWrite: false }), 1.15, -.72, .2, sheet);
  mark.rotation.z = -.2; mark.castShadow = false;
  return { ...s, light: [1.2, 2.4, 2.4, 15], tick(t) { sheet.rotation.z = .07 + Math.sin(t * .5) * .008; } };
}

function envelope(s, m, parent, w = 2.9, h = 1.95) {
  const e = new THREE.Group(); parent.add(e);
  s.add(box(w, h, .1, .03), m.paper, 0, 0, 0, e);
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2 + .03, h / 2 - .03), new THREE.Vector2(0, -.16), new THREE.Vector2(w / 2 - .03, h / 2 - .03)]);
  const flap = s.add(new THREE.ExtrudeGeometry(shape, { depth: .025, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 }), m.matte, 0, 0, .05, e);
  flap.rotation.x = -.016;
  s.add(disc(.19, .06, 32), m.gloss, 0, -.02, .13, e).rotation.x = Math.PI / 2;
  return e;
}

function underpaid(m) {
  const s = stage(m, "#ffbe5e");
  const poses = [[-1.9, .9, -.6, .12], [1.5, .8, -.5, -.1], [-.3, 1.2, .1, .05], [-1.3, 2.5, -.25, -.16], [1.25, 2.55, .15, .14], [0, 3.9, -.1, -.07], [-1.7, 4.25, -.7, .2], [1.75, 4.3, -.6, -.19]];
  const pile = poses.map(([x, y, z, r], i) => { const e = envelope(s, m, s.group); e.position.set(x, y, z); e.rotation.set(-.06, (i % 3 - 1) * .09, r); return e; });
  const line = s.lit(3.2);
  s.add(box(7.6, .055, .055, .02), line, 0, 2.72, .62);
  for (const x of [-3.8, 3.8]) s.add(new THREE.SphereGeometry(.12, 24, 16), line, x, 2.72, .62);
  const tag = paint(640, 160, (c, w, h) => { c.fillStyle = "#fff"; c.font = type(92); c.textBaseline = "middle"; c.fillText("average", 0, h / 2); });
  const label = s.add(plane(1.7, .425), s.lit(2.2, { map: tag, transparent: true, depthWrite: false }), 3.5, 3.08, .62); label.castShadow = false;
  return { ...s, light: [0, 2.6, 2.2, 15], tick(t) { pile.forEach((e, i) => { e.position.y = poses[i][1] + Math.sin(t * .6 + i * 1.7) * .035; }); } };
}

function samePrice(m) {
  const s = stage(m, "#ffe02e");
  const counts = [1, 2, 4, 6, 8, 7, 5, 3, 1, 2];
  const slabs = counts.flatMap((n, x) => Array.from({ length: n }, (_, y) => [x, y]));
  const at = (x) => (x - 4.5) * .78;
  s.group.add(copies(box(.64, .7, .5, .03), m.stone, slabs.length, (o, i) => { const [x, y] = slabs[i]; o.position.set(at(x), .5 + y * .77, 0); o.rotation.y = Math.sin(i * 12.9) * .05; }));
  s.group.add(copies(box(.34, .07, .04, .01), m.metal, slabs.length, (o, i) => { const [x, y] = slabs[i]; o.position.set(at(x), .5 + y * .77, .27); }));
  s.add(box(8.6, .26, 1.5, .04), m.matte, 0, 0, 0);
  const cap = s.lit(2.6);
  counts.forEach((n, x) => s.add(box(.66, .09, .52, .02), cap, at(x), .2 + n * .77, 0));
  return { ...s, light: [0, 5.4, 2.6, 14] };
}

function nightPass(m) {
  const s = stage(m, "#7df5c4");
  const card = new THREE.Group(); card.position.y = 3.5; s.group.add(card);
  const shell = m.gloss.clone(); shell.iridescence = 1; shell.iridescenceIOR = 1.7; shell.iridescenceThicknessMinimum = 180; shell.iridescenceThicknessMaximum = 520; shell.roughness = .16;
  s.add(box(3.5, 5.3, .16, .22, 5), shell, 0, 0, 0, card);
  s.group.userData.card = card;
  const face = paint(700, 1060, (c, w, h) => {
    c.strokeStyle = c.fillStyle = "#fff"; c.lineWidth = 5;
    const r = 64; c.beginPath(); c.roundRect(28, 28, w - 56, h - 56, r); c.stroke();
    c.lineWidth = 26; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(w / 2, 410, 150, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(w / 2 - 66, 414); c.lineTo(w / 2 - 16, 464); c.lineTo(w / 2 + 74, 358); c.stroke();
    c.font = type(58); c.textAlign = "center"; c.fillText("current", w / 2, 690);
  });
  const mark = s.add(plane(3.5, 5.3), s.lit(2.5, { map: face, transparent: true, depthWrite: false }), 0, 0, .09, card); mark.castShadow = false;
  // the private lines, blacked out
  card.add(copies(box(1, .24, .05, .02), m.matte, 3, (o, i) => { o.position.set([-.1, .12, -.32][i], -1.28 - i * .4, .09); o.scale.x = [2.4, 2.84, 1.95][i]; }));
  s.add(box(2.3, .3, 1, .05), m.stone, 0, .05, 0);
  return { ...s, light: [0, 4, 2.6, 15], tick(t) { card.position.y = 3.6 + Math.sin(t * .7) * .12; card.rotation.y = Math.sin(t * .35) * .2 - .12; } };
}

function silentGavel(m) {
  const s = stage(m, "#ffd9a0");
  s.add(disc(1.75, .5, 72), m.stone, .6, .9, 0);
  s.add(disc(2.1, .9, 72), m.gloss, .6, .28, 0);
  const band = s.add(new THREE.CylinderGeometry(1.79, 1.79, .07, 96, 1, true), s.lit(2.8), .6, .78, 0); band.castShadow = false;
  const swing = new THREE.Group(); swing.position.set(.6, 1.9, 0); swing.rotation.y = -.85; s.group.add(swing);
  const arm = new THREE.Group(); arm.position.set(5.6, 0, 0); swing.add(arm);
  const profile = [[0, -1.5], [.86, -1.5], [.92, -1.42], [.92, -1.16], [.78, -1.1], [.78, -.94], [.86, -.9], [.86, -.72], [.72, -.62], [.72, .62], [.86, .72], [.86, .9], [.78, .94], [.78, 1.1], [.92, 1.16], [.92, 1.42], [.86, 1.5], [0, 1.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const head = s.add(new THREE.LatheGeometry(profile, 64), m.gloss, -5.6, .75, 0, arm);
  const grip = [[0, 0], [.17, .02], [.2, .3], [.15, 1.2], [.17, 3], [.23, 4.4], [.27, 5], [.2, 5.3], [0, 5.36]].map(([x, y]) => new THREE.Vector2(x, y));
  const handle = s.add(new THREE.LatheGeometry(grip, 32), m.stone, -5, .75, 0, arm); handle.rotation.z = -Math.PI / 2;
  // losing bids, face down on the water
  s.group.add(copies(box(1, .06, 1.45, .03), m.matte, 5, (o, i) => { o.position.set(-3.1 - (i % 2) * 1.15, .12 + (i % 3) * .05, -1.6 + i * .85); o.rotation.y = [.3, -.5, .16, .7, -.2][i]; }));
  const price = paint(512, 300, (c, w, h) => { c.fillStyle = "#fff"; c.font = type(250, 800); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("92", w / 2, h / 2 + 12); });
  const won = new THREE.Group(); won.position.set(-2.7, 1.5, .9); won.rotation.set(-.08, .28, -.03); s.group.add(won);
  s.add(box(2.4, 2.9, .12, .04), m.stone, 0, 0, 0, won);
  s.add(plane(1.8, 1.05), s.lit(3, { map: price, transparent: true, depthWrite: false }), 0, .35, .07, won).castShadow = false;
  let struck = false;
  return {
    ...s, head, light: [-.6, 1.6, 2.8, 15],
    tick(t, ripple) {
      const k = (t % 7) / 7;
      const lift = k < .55 ? smooth(.1, .55, k) : Math.max(0, 1 - ((k - .55) / .045) ** 2);
      const bounce = k > .6 ? Math.abs(Math.sin((k - .6) * 42)) * Math.exp(-(k - .6) * 26) * .1 : 0;
      arm.rotation.z = -(lift * .46 + bounce);
      if (k > .595 && !struck) { struck = true; ripple(.6, 0, 1); }
      if (k < .5) struck = false;
    },
  };
}

function veilVote(m) {
  const s = stage(m, "#b9a4ff");
  const count = 9;
  const open = new Set([1, 3, 4, 7]);
  const glow = s.lit(2.3, { side: THREE.DoubleSide });
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1) - .5) * 2.5;
    const b = new THREE.Group(); b.position.set(Math.sin(a) * 4, 1.9, -Math.cos(a) * 3.1 + 2.1); b.rotation.y = -a * .8; s.group.add(b);
    s.add(box(.98, 3.8, .09, .03), i % 2 ? m.stone : m.gloss, 0, 0, 0, b);
    if (open.has(i)) {
      const tick = new THREE.Shape(); tick.moveTo(-.32, .02); tick.lineTo(-.1, -.2); tick.lineTo(.34, .3); tick.lineTo(.24, .4); tick.lineTo(-.1, .01); tick.lineTo(-.22, .12); tick.closePath();
      const no = new THREE.Shape([[-.28, .2], [-.2, .28], [0, .08], [.2, .28], [.28, .2], [.08, 0], [.28, -.2], [.2, -.28], [0, -.08], [-.2, -.28], [-.28, -.2], [-.08, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
      s.add(new THREE.ShapeGeometry(i === 4 ? no : tick), glow, 0, .7, .055, b).castShadow = false;
      s.add(plane(.8, .05), glow, 0, -.1, .055, b).castShadow = false;
    } else s.add(box(.84, .84, .05, .02), m.matte, 0, .7, .05, b);
  }
  return { ...s, light: [0, 2.6, 2.2, 15] };
}

function escrow(m) {
  const s = stage(m, "#ffb02e");
  const door = new THREE.Group(); door.position.y = 3.3; s.group.add(door);
  const turn = (geometry, material, z) => { const mesh = s.add(geometry, material, 0, 0, z, door); mesh.rotation.x = Math.PI / 2; return mesh; };
  turn(new THREE.TorusGeometry(3.15, .34, 32, 120), m.stone, 0).rotation.x = 0;
  turn(disc(2.9, .5, 96), m.stone, -.05);
  turn(disc(2.2, .16, 96), m.gloss, .28);
  door.add(copies(disc(.13, .2, 20), m.metal, 20, (o, i) => { const a = i / 20 * Math.PI * 2; o.position.set(Math.cos(a) * 2.56, Math.sin(a) * 2.56, .26); o.rotation.x = Math.PI / 2; }));
  const wheel = new THREE.Group(); wheel.position.z = .62; door.add(wheel);
  s.add(new THREE.TorusGeometry(.98, .09, 20, 72), m.metal, 0, 0, .1, wheel);
  for (let i = 0; i < 5; i++) { const spoke = s.add(new THREE.CylinderGeometry(.055, .07, 1.3, 16), m.metal, 0, 0, .1, wheel); spoke.rotation.z = i * Math.PI * 2 / 5; spoke.translateY(.62); }
  s.add(new THREE.SphereGeometry(.24, 32, 20), m.metal, 0, 0, .14, wheel);
  // five stages around the door, with the current one lit
  for (let i = 0; i < 5; i++) {
    const arc = new THREE.RingGeometry(1.72, 1.94, 40, 1, Math.PI / 2 - (i + 1) * Math.PI * 2 / 5 + .06, Math.PI * 2 / 5 - .12);
    s.add(arc, i === 3 ? s.lit(3) : m.metal, 0, 0, .375, door).castShadow = false;
  }
  for (const x of [-1, 1]) s.add(box(.9, 2.2, 1.3, .06), m.matte, x * 3.1, .3, -.1);
  return { ...s, light: [-1.8, 2.6, 2.6, 14], tick(t) { wheel.rotation.z = -smooth(0, 1, (t % 9) / 2.4) * Math.PI * .4 - Math.floor(t / 9) * Math.PI * .4; } };
}

function blackBox(m) {
  const s = stage(m, "#ff4632");
  const core = new THREE.Group(); core.position.y = .2; core.rotation.y = .62; s.group.add(core);
  const w = 4.4;
  s.add(box(w, 3.7, w, .07), m.gloss, 0, 1.7, 0, core);
  const lid = s.add(box(w, .8, w, .07), m.gloss, 0, 4.1, 0, core);
  const glow = s.lit(1.5);
  const inside = s.add(box(w - .22, .5, w - .22, .01), glow, 0, 3.62, 0, core); inside.castShadow = false;
  // three locks on the front; two reports so far
  for (let i = 0; i < 3; i++) {
    const at = (i - 1) * 1.05;
    s.add(new THREE.TorusGeometry(.3, .035, 12, 48), i < 2 ? glow : m.metal, at, 2.15, w / 2 + .01, core).castShadow = false;
    s.add(new THREE.ShapeGeometry(keyhole(.1)), i < 2 ? glow : m.metal, at, 2.24, w / 2 + .012, core).castShadow = false;
  }
  return { ...s, light: [1.4, 3.6, 4.2, 26], tick(t) { lid.position.y = 4.1 + Math.sin(t * .7) * .07; lid.rotation.z = Math.sin(t * .45) * .008; } };
}

function payroll(m) {
  const s = stage(m, "#8dffa3");
  const r = random(7);
  const heights = [[0, 0, 24], [-2.3, -.6, 13], [2.25, -.4, 9], [-1.3, 1.7, 6], [1.5, 1.6, 4]];
  const coins = heights.flatMap(([x, z, n]) => Array.from({ length: n }, (_, i) => [x + (r() - .5) * .07, .2 + i * .235, z + (r() - .5) * .07]));
  const profile = [[0, -.1], [.86, -.1], [.92, -.07], [.92, .07], [.86, .1], [.8, .1], [.77, .07], [0, .07]].map(([x, y]) => new THREE.Vector2(x, y));
  s.group.add(copies(new THREE.LatheGeometry(profile, 56), m.metal, coins.length, (o, i) => { o.position.set(...coins[i]); o.rotation.y = i; }));
  const line = new THREE.Group(); line.position.y = 3.75; s.group.add(line);
  s.add(new THREE.TorusGeometry(1.55, .045, 16, 120), s.lit(3.2), 0, 0, 0, line).rotation.x = Math.PI / 2;
  const field = s.add(new THREE.RingGeometry(.98, 1.52, 96), s.lit(.35, { transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, line); field.rotation.x = Math.PI / 2; field.castShadow = false;
  return { ...s, light: [1.2, 3.9, 2.2, 15], tick(t) { line.position.y = 3.75 + Math.sin(t * .8) * .09; } };
}

function eligibility(m) {
  const s = stage(m, "#9fdcff");
  const w = 1.25, h = 4.2;
  const wall = new THREE.Shape(); wall.moveTo(-3, -.6); wall.lineTo(3, -.6); wall.lineTo(3, 7.2); wall.lineTo(-3, 7.2); wall.closePath();
  const door = new THREE.Path(); door.moveTo(-w, -.7 + .12); door.lineTo(-w, h); door.absarc(0, h, w, Math.PI, 0, true); door.lineTo(w, -.7 + .12); door.closePath(); wall.holes.push(door);
  s.add(new THREE.ExtrudeGeometry(wall, { depth: 1.5, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 3, curveSegments: 48 }), m.stone, 0, 0, -.75);
  const opening = new THREE.Shape(); opening.moveTo(-w, 0); opening.lineTo(-w, h); opening.absarc(0, h, w, Math.PI, 0, true); opening.lineTo(w, 0); opening.closePath();
  const g = new THREE.ShapeGeometry(opening, 48);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w) / (2 * w), p.getY(i) / (h + w));
  const haze = paint(64, 512, (c, cw, ch) => { const f = c.createLinearGradient(0, 0, 0, ch); f.addColorStop(0, "#4a4a4a"); f.addColorStop(.55, "#bbb"); f.addColorStop(1, "#fff"); c.fillStyle = f; c.fillRect(0, 0, cw, ch); });
  s.add(g, s.lit(1.9, { map: haze, side: THREE.DoubleSide }), 0, 0, -.5).castShadow = false;
  // someone on the threshold, seen only as a shape
  const person = new THREE.Group(); person.position.set(.1, 0, .35); s.group.add(person);
  const body = [[0, 0], [.2, 0], [.26, .5], [.3, 1], [.33, 1.35], [.27, 1.52], [.1, 1.6], [0, 1.6]].map(([x, y]) => new THREE.Vector2(x, y));
  s.add(new THREE.LatheGeometry(body, 32), m.matte, 0, .1, 0, person).scale.z = .6;
  s.add(new THREE.SphereGeometry(.17, 32, 24), m.matte, 0, 1.92, 0, person).scale.y = 1.2;
  s.add(box(3, .2, 2.6, .04), m.matte, 0, .02, .6);
  return { ...s, light: [0, 1.8, 2.4, 20] };
}

function nightWard(m) {
  const s = stage(m, "#5cf0e0");
  s.add(disc(2.5, .5, 96), m.stone, 0, .2, 0);
  s.add(disc(2.15, .35, 96), m.gloss, 0, .6, 0);
  const ring = s.add(new THREE.TorusGeometry(2.16, .05, 16, 140), s.lit(3), 0, .8, 0); ring.rotation.x = Math.PI / 2;
  const bell = [[1.95, 0], [1.95, 3.2]]; for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; bell.push([1.95 * Math.cos(a), 3.2 + 1.95 * Math.sin(a)]); }
  const jar = s.add(new THREE.LatheGeometry(bell.map(([x, y]) => new THREE.Vector2(Math.max(x, .001), y)), 96), m.glass, 0, .8, 0); jar.castShadow = false; jar.renderOrder = 5;
  s.add(new THREE.SphereGeometry(.2, 32, 20), m.metal, 0, 6.12, 0);
  const files = new THREE.Group(); files.position.y = .85; s.group.add(files);
  for (let i = 0; i < 7; i++) { const f = s.add(box(1.9, 2.5 + (i % 3) * .3, .09, .03), i % 2 ? m.stone : m.gloss, 0, 1.3 + (i % 3) * .15, (i - 3) * .3, files); f.rotation.x = (i - 3) * .035; }
  const key = s.add(new THREE.ShapeGeometry(keyhole(.26)), s.lit(3), 0, 1.5, 1.02, files); key.castShadow = false; key.rotation.x = .105;
  return { ...s, light: [0, 1.8, 3.2, 15], tick(t) { files.rotation.y = Math.sin(t * .3) * .22; } };
}

function keyhole(r) {
  const k = new THREE.Shape(); k.moveTo(-r * .45, -r * .8); k.lineTo(-r * .8, -r * 3); k.lineTo(r * .8, -r * 3); k.lineTo(r * .45, -r * .8); k.absarc(0, 0, r, -1.06, Math.PI + 1.06, false); k.closePath();
  return k;
}

function rosca(m) {
  const s = stage(m, "#ffcf6b");
  const n = 8, turn = new THREE.Group(); s.group.add(turn);
  const r = random(19);
  const glow = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const h = 4.1 + r() * .8;
    const stone = new THREE.Group(); stone.position.set(Math.sin(a) * 4.1, 0, Math.cos(a) * 4.1); stone.rotation.y = a; turn.add(stone);
    s.add(box(1.5, h, .8, .16, 4), m.stone, 0, h / 2 - .4, 0, stone).rotation.z = (r() - .5) * .05;
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    s.add(box(.1, h - 1.5, .04, .02), material, 0, h / 2 - .2, -.41, stone).castShadow = false;
    s.add(box(.1, h - 1.5, .04, .02), material, 0, h / 2 - .2, .41, stone).castShadow = false;
    glow.push(material);
  }
  s.add(disc(1.5, .3, 72), m.gloss, 0, .05, 0);
  const color = new THREE.Color(s.hue);
  return {
    ...s, light: [0, 2.4, 1.2, 18],
    // the pot moves to the next member each round
    tick(t, ripple, on) {
      const at = t / 3.2;
      for (let i = 0; i < n; i++) { const d = Math.abs(((at - i) % n + n + n / 2) % n - n / 2); glow[i].color.copy(color).multiplyScalar((.03 + 3 * smooth(.75, .2, d)) * on); }
    },
  };
}

export const objects = {
  "renters-pass": rentersPass, "veil-vote-cardano": veilVoteCardano, "signed-nobody": signedNobody, underpaid, "same-price": samePrice,
  nightpass: nightPass, "silent-gavel": silentGavel, veilvote: veilVote, escrow, blackbox: blackBox, payroll, eligibility, nightward: nightWard, rosca,
};
