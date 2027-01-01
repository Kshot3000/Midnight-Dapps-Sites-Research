// The opening: three clay jars around a table. Every round each one throws in coins, and the big pot
// empties itself into one of them. After three rounds everybody has had it once.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clamp, mix, playOpening, random, smooth } from "../../../sites/world/opening.mjs";

const LILAC = 0xcdb9ff, ORANGE = 0xee5a22, GREEN = 0x1f8a53, SUN = 0xffbf2b, PINK = 0xee5aa5, PLUM = 0x2b1245;
const ROUNDS = [[.07, .36, 1], [.38, .63, 2], [.65, .9, 0]];       // when each round runs, and whose turn it is
const COINS = 5, SEAT = 2.75, TAU = Math.PI * 2;

const lathe = (points, parts = 72) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(60), parts);
const arc = (from, to, high, t, out) => { out.lerpVectors(from, to, t); out.y += Math.sin(t * Math.PI) * high; return out; };

export async function openScene(hero) {
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, r = random(5);
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27, 1, 2, 80);
  scene.background = new THREE.Color(LILAC); scene.fog = new THREE.Fog(LILAC, 26, 46);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .7; studio.dispose();
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.2); sun.position.set(-6, 11, 5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 6;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 34 }); scene.add(sun);

  const glaze = (color, roughness = .22) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 1, clearcoatRoughness: .12, side: THREE.DoubleSide });
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const floor = put(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: LILAC, roughness: 1, envMapIntensity: .8 }), 0, -3.2, 0); floor.castShadow = false;

  // The table, painted like a big plate
  const art = document.createElement("canvas"); art.width = art.height = small ? 1024 : 2048;
  { const c = art.getContext("2d"), k = art.width / 2048; c.scale(k, k); c.translate(1024, 1024);
    const disc = (radius, color) => { c.fillStyle = color; c.beginPath(); c.arc(0, 0, radius, 0, TAU); c.fill(); };
    const around = (count, draw) => { for (let i = 0; i < count; i++) { c.save(); c.rotate(i / count * TAU); draw(i); c.restore(); } };
    const petal = (from, to, wide, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(0, -from); c.quadraticCurveTo(wide, -(from + to) / 2, 0, -to); c.quadraticCurveTo(-wide, -(from + to) / 2, 0, -from); c.fill(); };
    disc(1024, "#fff3e4"); disc(1000, "#1f8a53"); around(48, () => { c.fillStyle = "#fff3e4"; c.beginPath(); c.arc(0, -950, 24, 0, TAU); c.fill(); }); disc(902, "#fff3e4");
    around(36, (i) => petal(660, 880, 74, i % 3 === 0 ? "#ee5a22" : i % 3 === 1 ? "#ffbf2b" : "#ee5aa5")); around(36, () => { c.fillStyle = "#2b1245"; c.beginPath(); c.arc(0, -652, 13, 0, TAU); c.fill(); });
    disc(618, "#2b1245"); disc(596, "#fff3e4"); around(18, (i) => petal(300, 580, 104, i % 2 ? "#1f8a53" : "#8d68e0")); around(18, () => { c.save(); c.rotate(TAU / 36); petal(430, 570, 46, "#ffbf2b"); c.restore(); }); disc(312, "#2b1245"); disc(290, "#ee5a22"); }
  const plate = new THREE.CanvasTexture(art); plate.colorSpace = THREE.SRGBColorSpace; plate.anisotropy = 8;
  put(new THREE.CylinderGeometry(4.3, 4.12, .3, 120), [glaze(ORANGE), new THREE.MeshPhysicalMaterial({ map: plate, roughness: .3, clearcoat: .8, clearcoatRoughness: .2 }), glaze(ORANGE)], 0, -.15, 0);
  put(lathe([[.5, -.3], [.55, -1], [.34, -1.8], [.6, -2.8], [1.5, -3.2]]), glaze(ORANGE));

  // The shared pot
  const pot = new THREE.Group(); scene.add(pot);
  put(lathe([[.001, .02], [.5, .02], [.95, .4], [1.06, .85], [.82, 1.35], [.72, 1.5], [.86, 1.68], [.8, 1.7], [.66, 1.52], [.74, 1.35], [.9, .85], [.5, .2], [.001, .16]]), glaze(ORANGE), 0, 0, 0, pot);
  put(new THREE.TorusGeometry(1.055, .05, 12, 72).rotateX(Math.PI / 2), glaze(PLUM), 0, .9, 0, pot); put(new THREE.TorusGeometry(.98, .035, 12, 72).rotateX(Math.PI / 2), glaze(0xfff3e4), 0, 1.1, 0, pot);
  for (const side of [-1, 1]) put(new THREE.TorusGeometry(.26, .075, 14, 32), glaze(PLUM), side * 1.06, 1.16, 0, pot);
  const heap = put(new THREE.SphereGeometry(.72, 40, 16, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffb629, metalness: 1, roughness: .3, bumpScale: 1 }), 0, 1.2, 0, pot);

  // The three savers, each a different jar
  const shapes = [
    [[.001, 0], [.42, 0], [.66, .35], [.7, .8], [.5, 1.3], [.36, 1.55], [.48, 1.75], [.42, 1.76], [.3, 1.55], [.4, 1.2], [.55, .8], [.001, .2]],
    [[.001, 0], [.55, 0], [.62, .2], [.6, 1.1], [.58, 1.4], [.66, 1.5], [.6, 1.52], [.5, 1.4], [.5, .3], [.001, .2]],
    [[.001, 0], [.35, 0], [.62, .25], [.78, .65], [.62, 1.05], [.52, 1.15], [.62, 1.3], [.55, 1.31], [.44, 1.14], [.6, .65], [.001, .2]],
  ], tops = [1.75, 1.5, 1.3], eyesAt = [[.68, .95, .72], [.63, .95, .63], [.74, .8, .785]];
  const dark = new THREE.MeshPhysicalMaterial({ color: 0x1a0a2c, roughness: .15, clearcoat: 1 }), gleam = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const savers = [GREEN, SUN, PINK].map((color, i) => {
    const jar = new THREE.Group(), a = i / 3 * TAU + Math.PI / 2; scene.add(jar); put(lathe(shapes[i]), glaze(color), 0, 0, 0, jar);
    const look = new THREE.Group(); jar.add(look); const [out, up, lip] = eyesAt[i];
    const eyes = [-1, 1].map((side) => { const eye = new THREE.Group(); eye.rotation.y = side * .26; look.add(eye); const ball = put(new THREE.SphereGeometry(.088, 24, 16), dark, 0, up, out - .03, eye); ball.scale.set(.85, 1.25, .5); const spark = put(new THREE.SphereGeometry(.024, 10, 8), gleam, -.025, up + .045, out + .018, eye); spark.castShadow = false; return eye; });
    const smile = put(new THREE.TorusGeometry(.095, .02, 10, 24, Math.PI).rotateZ(Math.PI), dark, 0, up - .13, lip - .004, look); smile.castShadow = false;
    const gift = put(new THREE.SphereGeometry(.4, 32, 12, 0, TAU, 0, Math.PI / 2), heap.material, 0, tops[i] - .2, 0, jar); gift.scale.setScalar(.001);
    return { jar, look, eyes, gift, top: tops[i], at: new THREE.Vector3(Math.cos(a) * SEAT, 0, Math.sin(a) * SEAT), hop: r() * 6 };
  });

  const coin = new THREE.CylinderGeometry(.17, .17, .05, 32), gold = new THREE.MeshStandardMaterial({ color: 0xffb629, metalness: 1, roughness: .22, envMapIntensity: 1.6 });
  const coins = Array.from({ length: COINS * 3 }, (_, i) => ({ mesh: put(coin, gold), who: i % 3, order: Math.floor(i / 3), spin: r() * 6, off: new THREE.Vector3((r() - .5) * .5, 0, (r() - .5) * .5) }));
  const from = new THREE.Vector3(), to = new THREE.Vector3(), mouth = new THREE.Vector3(), home = new THREE.Vector3();

  function draw({ shown, time, calm, tall, pointer }) {
    let index = ROUNDS.findIndex(([, end]) => shown < end); if (index < 0) index = 2;
    const [start, end, lucky] = ROUNDS[index], t = clamp((shown - start) / (end - start)), winner = savers[lucky];
    const go = smooth(.42, .56, t) * (1 - smooth(.86, 1, t)), tip = smooth(.54, .64, t) * (1 - smooth(.8, .88, t));
    // The pot walks over to whoever's turn it is and leans in
    home.copy(winner.at).multiplyScalar(.36); pot.position.set(0, 0, 0).lerp(home, go); pot.position.y = tip * .95 + Math.abs(Math.sin(go * Math.PI * 3)) * .12 * (1 - tip);
    const lean = Math.atan2(winner.at.x, winner.at.z); pot.rotation.set(0, 0, 0); pot.rotateOnAxis(from.set(Math.cos(lean), 0, -Math.sin(lean)), tip * 1.25);
    heap.scale.setScalar(Math.max(.001, smooth(.05, .36, t) * (1 - smooth(.56, .78, t))));
    mouth.copy(winner.at).multiplyScalar(.66); mouth.y = 2.05;

    const turn = (calm ? 0 : Math.sin(time * .16) * .1) + mix(-.35, 0, smooth(0, .1, shown));
    const swing = mix(0, 1, smooth(.34, .44, shown)) * -TAU / 3 + smooth(.6, .7, shown) * -TAU / 3 * 1 + smooth(.9, 1, shown) * .5;
    const view = Math.PI / 2 + .42 + turn - swing + pointer.x * .18;
    sun.position.set(Math.cos(view + .75) * 8, 11, Math.sin(view + .75) * 8);      // the light stays over your left shoulder
    savers.forEach((one, i) => {
      const throwing = smooth(.02, .1, t) * (1 - smooth(.3, .38, t)) * (shown > start ? 1 : 0), won = i === lucky ? smooth(.6, .82, t) : 0;
      const had = ROUNDS.some(([, , who], n) => who === i && n < index) ? 1 : won;
      const beat = calm ? 0 : Math.abs(Math.sin(time * 2.2 + one.hop)) * .035, leap = Math.abs(Math.sin(smooth(.02, .36, t) * Math.PI * 4)) * .17 * throwing + Math.abs(Math.sin(won * Math.PI * 3)) * .3 * (won < 1 ? 1 : 0);
      one.jar.position.set(one.at.x, beat + leap, one.at.z); const squash = 1 - Math.cos(leap * 12) * .02; one.jar.scale.set(1 / squash, squash, 1 / squash);
      one.look.rotation.y = Math.PI / 2 - view + clamp(Math.sin(Math.atan2(-one.at.z, -one.at.x) - view) * -.45, -.45, .45); const blink = !calm && (time * .35 + one.hop) % 1 > .965 ? .1 : 1; one.eyes.forEach((eye) => { eye.children[0].scale.y = 1.25 * blink; eye.children[1].visible = blink === 1; });
      one.gift.scale.set(Math.max(.001, had), Math.max(.001, had * .8), Math.max(.001, had));
    });
    for (const { mesh, who, order, spin, off } of coins) {
      const late = order * .028 + who * .012, fly = clamp((t - .05 - late) / .17), pour = clamp((t - .6 - late * .9) / .1), giver = savers[who];
      mesh.visible = (fly > 0 && fly < 1) || (pour > 0 && pour < 1); if (!mesh.visible) continue;
      if (pour > 0) { to.copy(winner.at); to.y = winner.top; arc(from.copy(mouth).addScaledVector(off, .6), to.addScaledVector(off, .3), .25, pour, mesh.position); }
      else { from.copy(giver.at); from.y = giver.top; to.set(off.x, 1.5, off.z); arc(from, to, 1.5 + order * .08, fly, mesh.position); }
      mesh.rotation.set(spin + (fly + pour) * 9, spin * 2, (fly + pour) * 5);
    }

    const near = smooth(.06, .2, shown) * (1 - smooth(.9, 1, shown) * .4), far = tall ? mix(42, 38, near) : mix(18.5, 15.8, near), up = mix(tall ? .66 : .5, tall ? .74 : .62, smooth(.9, 1, shown)) + pointer.y * .05;
    const fit = tall ? clamp(.47 / camera.aspect, .95, 1.25) : clamp(1.6 / camera.aspect, 1, 1.4), reach = far * fit; scene.fog.near = reach + 8; scene.fog.far = reach + 30;
    camera.position.set(Math.cos(view) * Math.cos(up) * reach, Math.sin(up) * reach, Math.sin(view) * Math.cos(up) * reach); camera.lookAt(0, .5, 0);
    // Slide the picture over so the words have room
    const broad = 1000 * camera.aspect; camera.setViewOffset(broad, 1000, tall ? 0 : mix(-400, -300, near), tall ? mix(-225, -110, smooth(.02, .12, shown)) : mix(20, -20, near), broad, 1000);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.055, "words"], [.07, ""], [.24, "pay"], [.28, ""], [.62, "take"], [.72, ""], [1, "even"]] });
}
