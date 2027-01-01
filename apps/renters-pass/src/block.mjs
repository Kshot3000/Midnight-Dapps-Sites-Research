// The opening: a small clay apartment house. Scroll, and the day ends, the lights come on behind the blinds,
// and the last window, yours, opens when you decide to.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { motionButton, runScene } from "../../../sites/world/loop.mjs";

const C = { ink: 0x12303f, sky: 0xcbe6f1, dusk: 0xffab8a, house: 0xf29b8e, dark: 0xd9776a, door: 0x0f6b5c, lamp: 0xffd166, glass: 0x29495a, white: 0xffffff, leaf: 0x3f9b78, leaf2: 0x67b58d, grass: 0x9dd0ad, road: 0x6d8793, pave: 0xe6eff2 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

const W = 6.4, H = 8.1, D = 4.8, FRONT = D / 2, ROOM = 1.3, PANE = { w: 1.16, h: 1.34 }, SLATS = 13;
const floors = [3.15, 5, 6.85], columns = [-2.02, 0, 2.02], HOME = { x: 0, y: floors[1] };

// People behind a blind: shapes, never faces.
function windowPicture(kind) {
  const canvas = document.createElement("canvas"); canvas.width = 232; canvas.height = 268;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, 232, 268); c.fillStyle = "#8a5a3c";
  const person = (x, y, s) => { c.beginPath(); c.arc(x, y, 24 * s, 0, 7); c.fill(); c.beginPath(); c.ellipse(x, y + 92 * s, 40 * s, 66 * s, 0, 0, 7); c.fill(); };
  if (kind === 0) person(120, 140, 1.1);
  if (kind === 1) { person(78, 130, 1.1); person(160, 158, .95); }
  if (kind === 2) { c.fillRect(150, 200, 46, 68); for (const a of [-.7, -.25, .2, .65]) { c.save(); c.translate(173, 205); c.rotate(a); c.beginPath(); c.ellipse(0, -48, 13, 50, 0, 0, 7); c.fill(); c.restore(); } person(70, 168, .9); }
  if (kind === 3) { person(60, 150, 1); person(122, 190, .7); person(180, 140, 1.05); }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function build(scene) {
  const clay = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: .92, ...more });
  const paint = Object.fromEntries(Object.entries(C).map(([name, color]) => [name, clay(color)]));
  const put = (geometry, material, x, y, z, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const box = (w, h, d, round = .08) => new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2.1, h / 2.1, d / 2.1));

  // The plot of land, cut out like a slice of cake
  put(box(14, .9, 12.4, .3), paint.pave, .2, -.46, .8);
  put(box(13.6, .1, 2.9, .04), paint.road, .2, .0, 5.4);
  for (let i = 0; i < 6; i++) put(box(1.1, .04, .14, .02), paint.white, -5.2 + i * 2.2, .05, 5.4);
  put(box(2.9, .14, 7.4, .07), paint.grass, 5.3, .02, -.4); put(box(2.3, .14, 7.4, .07), paint.grass, -5.3, .02, -.4);

  // The house: a solid back, and a front wall with one real room in it
  put(new THREE.BoxGeometry(W, H, D - ROOM), paint.house, 0, H / 2, -ROOM / 2);
  const wall = new THREE.Shape([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]].map((p) => new THREE.Vector2(...p)));
  const hole = new THREE.Path([[-PANE.w / 2, -PANE.h / 2], [-PANE.w / 2, PANE.h / 2], [PANE.w / 2, PANE.h / 2], [PANE.w / 2, -PANE.h / 2]].map(([x, y]) => new THREE.Vector2(HOME.x + x, HOME.y + y)));
  wall.holes.push(hole);
  const inside = clay(0xffe9c9);
  const front = put(new THREE.ExtrudeGeometry(wall, { depth: ROOM, bevelEnabled: false }), [paint.house, inside], 0, 0, FRONT - ROOM);
  front.castShadow = false;
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(.03, H, ROOM), paint.house, s * (W / 2 + .012), H / 2, FRONT - ROOM / 2);
  put(box(W + .5, .36, D + .5, .1), paint.white, 0, H + .05, 0);
  put(box(W + .16, .3, D + .16, .08), paint.white, 0, 2.12, 0);
  for (const [w, d, x, z] of [[W + .1, .2, 0, D / 2 - .05], [W + .1, .2, 0, -D / 2 + .05], [.2, D, W / 2 - .05, 0], [.2, D, -W / 2 + .05, 0]]) put(box(w, .5, d, .06), paint.house, x, H + .42, z);
  // On the roof
  put(box(1.5, 1.2, 1.4), paint.dark, 1.7, H + .8, -1); put(box(1.7, .14, 1.6), paint.white, 1.7, H + 1.45, -1);
  put(new THREE.CylinderGeometry(.62, .62, .95, 28), clay(0xb98a5f), -1.6, H + 1.1, -.9); put(new THREE.ConeGeometry(.74, .5, 28), paint.door, -1.6, H + 1.82, -.9);
  for (const [x, z] of [[-2, -.5], [-1.2, -.5], [-2, -1.3], [-1.2, -1.3]]) put(new THREE.CylinderGeometry(.04, .04, .6, 8), paint.ink, x, H + .4, z);

  // Ground floor: the door, and a shop under a striped awning
  put(box(1.34, 1.9, .16), paint.white, 1.75, .95, FRONT + .03); put(box(1.02, 1.7, .16), paint.door, 1.75, .87, FRONT + .1);
  put(new THREE.SphereGeometry(.07, 16, 12), paint.lamp, 2.1, .85, FRONT + .2); put(box(1.7, .16, .7), paint.pave, 1.75, .1, FRONT + .35);
  put(box(3.5, 1.35, .12), paint.white, -1.1, .98, FRONT + .03);
  const shop = put(new THREE.PlaneGeometry(3.24, 1.1), new THREE.MeshBasicMaterial(), -1.1, .98, FRONT + .1); shop.castShadow = shop.receiveShadow = false;
  for (const x of [-1.9, -.3]) put(box(.08, 1.1, .06, .02), paint.white, x, .98, FRONT + .12);
  for (let i = 0; i < 9; i++) { const strip = put(box(.4, .07, .95, .03), i % 2 ? paint.white : paint.lamp, -2.7 + i * .4, 1.74, FRONT + .42); strip.rotation.x = .42; }
  const bulb = put(new THREE.SphereGeometry(.13, 18, 14), new THREE.MeshBasicMaterial(), 1.75, 2.02, FRONT + .32); bulb.castShadow = false;

  // Windows
  const pictures = [0, 1, 2, 3].map(windowPicture), r = random(11), windows = [];
  const spots = [...floors.flatMap((y) => columns.map((x) => ({ x, y, side: false }))), ...floors.flatMap((y) => [-1.05, 1.05].map((z) => ({ x: z, y, side: true })))];
  const bars = new THREE.InstancedMesh(box(PANE.w, .018, .088, .008), clay(0xf6fafb), spots.length * SLATS);
  bars.castShadow = true; bars.receiveShadow = true; bars.frustumCulled = false; scene.add(bars);
  spots.forEach((spot, i) => {
    const home = !spot.side && spot.x === HOME.x && spot.y === HOME.y, group = new THREE.Group();
    if (spot.side) { group.position.set(-W / 2, spot.y, spot.x); group.rotation.y = -Math.PI / 2; } else group.position.set(spot.x, spot.y, FRONT);
    scene.add(group);
    const t = .1;
    for (const s of [-1, 1]) { put(box(t, PANE.h + t * 2, .2, .03), paint.white, s * (PANE.w / 2 + t / 2), 0, .03, group); put(box(PANE.w + t * 2, t, .2, .03), paint.white, 0, s * (PANE.h / 2 + t / 2), .03, group); }
    put(box(PANE.w + .42, .1, .36, .04), paint.white, 0, -PANE.h / 2 - .12, .1, group);
    const glow = home ? null : put(new THREE.PlaneGeometry(PANE.w, PANE.h), new THREE.MeshBasicMaterial({ map: pictures[Math.floor(r() * 4)] }), 0, 0, .012, group);
    if (glow) glow.castShadow = glow.receiveShadow = false;
    if (!home && r() > .45) { // a window box
      put(box(1.05, .2, .24, .05), paint.door, 0, -PANE.h / 2 + .0, .24, group);
      for (let k = 0; k < 5; k++) put(new THREE.IcosahedronGeometry(.12 + r() * .04, 2), k % 2 ? paint.lamp : paint.leaf2, -.4 + k * .2, -PANE.h / 2 + .16, .25, group);
    }
    group.updateMatrixWorld();
    windows.push({ group, glow, home, on: home ? .6 : i === 7 ? 0 : .14 + r() * .32, closed: .0 });
  });

  // Your room
  const room = new THREE.Group(); room.position.set(HOME.x, HOME.y - PANE.h / 2, FRONT - ROOM); scene.add(room);
  const skin = clay(0xa9714b), hair = clay(0x2b1c17), shirt = clay(0x0f6b5c);
  put(new THREE.PlaneGeometry(PANE.w, PANE.h), clay(0xffd9a0), 0, PANE.h / 2, .005, room).castShadow = false;
  put(box(.4, .32, .03, .02), paint.white, -.27, .95, .03, room); put(box(.32, .24, .03, .02), paint.sky, -.27, .95, .04, room);
  const person = new THREE.Group(); person.position.set(.1, 0, .72); room.add(person);
  put(new THREE.CapsuleGeometry(.17, .32, 8, 20), shirt, 0, .28, 0, person);
  const head = new THREE.Group(); head.position.set(0, .74, 0); person.add(head);
  put(new THREE.SphereGeometry(.145, 24, 18), skin, 0, 0, 0, head); put(new THREE.SphereGeometry(.157, 24, 16, 0, 7, 0, 1.7).rotateX(-.45), hair, 0, .012, -.012, head); put(new THREE.SphereGeometry(.075, 16, 12), hair, 0, .17, -.03, head);
  for (const s of [-1, 1]) put(new THREE.SphereGeometry(.016, 10, 8), hair, s * .05, .0, .14, head);
  const smile = put(new THREE.TorusGeometry(.04, .008, 8, 16, Math.PI).rotateZ(Math.PI), hair, 0, -.035, .139, head); smile.castShadow = false;
  const arm = new THREE.Group(); arm.position.set(.16, .5, .03); person.add(arm);
  put(new THREE.CapsuleGeometry(.05, .22, 6, 12), shirt, 0, .13, 0, arm); put(new THREE.SphereGeometry(.058, 14, 10), skin, 0, .31, 0, arm);
  const cardboard = clay(0xd3a36c); put(box(.34, .26, .3, .02), cardboard, -.36, .13, .62, room); put(box(.28, .22, .26, .02), cardboard, -.35, .37, .6, room);
  const cat = new THREE.Group(); cat.position.set(-.3, 0, 1.12); room.add(cat);
  put(new THREE.SphereGeometry(.1, 18, 14).scale(.9, 1.15, .8), paint.ink, 0, .1, 0, cat); put(new THREE.SphereGeometry(.075, 18, 14), paint.ink, 0, .25, .02, cat);
  for (const s of [-1, 1]) { put(new THREE.ConeGeometry(.03, .07, 8), paint.ink, s * .042, .325, .02, cat); put(new THREE.SphereGeometry(.012, 8, 8), paint.lamp, s * .028, .26, .09, cat); }
  const lit = new THREE.PointLight(0xffc873, 0, 3.4, 1.4); lit.position.set(0, PANE.h - .2, .95); room.add(lit);

  // The street
  for (const [x, z, s] of [[5.6, 1.9, 1.15], [5.1, -2.4, 1.4], [-4.5, -3.9, 1.1], [-5.1, 2.2, .8]]) {
    const tree = new THREE.Group(); tree.position.set(x, .05, z); tree.scale.setScalar(s); scene.add(tree);
    put(new THREE.CylinderGeometry(.09, .13, 1.2, 12), clay(0x8a6247), 0, .6, 0, tree);
    for (const [a, b, c, q, m] of [[0, 1.75, 0, .78, paint.leaf], [.42, 1.45, .25, .5, paint.leaf2], [-.4, 1.5, .2, .48, paint.leaf], [.05, 2.25, -.1, .5, paint.leaf2]]) put(new THREE.IcosahedronGeometry(q, 3), m, a, b, c, tree);
  }
  put(new THREE.CylinderGeometry(.05, .07, 2.7, 12), paint.ink, 3.5, 1.35, 3.55); put(box(.34, .12, .34), paint.ink, 3.5, 2.95, 3.55);
  const street = put(new THREE.SphereGeometry(.17, 18, 14), new THREE.MeshBasicMaterial(), 3.5, 2.78, 3.55); street.castShadow = false;
  const post = new THREE.PointLight(0xffc873, 0, 9, 1.3); post.position.set(3.5, 2.6, 3.9); scene.add(post);

  // The moving van
  const van = new THREE.Group(); scene.add(van);
  put(box(2.5, 1.45, 1.3, .14), paint.white, .35, 1.05, 0, van); put(box(.95, 1, 1.24, .2), paint.door, -1.32, .8, 0, van); put(box(.4, .42, 1.1, .08), paint.glass, -1.62, 1, 0, van);
  put(box(2.3, .28, 1.33, .04), paint.lamp, .35, .8, 0, van);
  const wheels = [-1.15, 1].flatMap((x) => [-.55, .55].map((z) => put(new THREE.CylinderGeometry(.3, .3, .22, 24).rotateX(Math.PI / 2), paint.ink, x, .3, z, van)));
  const beam = put(new THREE.SphereGeometry(.1, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff0c0 }), -1.78, .6, .4, van); beam.castShadow = false;

  // Clouds, stars and the moon
  const fluff = clay(C.white, { transparent: true }), clouds = [[-9.5, 9.6, -7, 1.1], [7.4, 11.3, -8, 1.3], [-2, 13.6, -10, 1], [10.6, 5.4, -3, .8]].map(([x, y, z, s]) => {
    const cloud = new THREE.Group(); cloud.position.set(x, y, z); cloud.scale.setScalar(s); scene.add(cloud);
    for (const [a, b, q] of [[-1, 0, .6], [-.3, .35, .85], [.55, .18, .7], [1.2, -.05, .48], [.1, -.1, .7]]) put(new THREE.IcosahedronGeometry(q, 3), fluff, a, b, 0, cloud).castShadow = false;
    return { cloud, x };
  });
  const night = new THREE.Group(); scene.add(night);
  const points = new Float32Array(260 * 3); for (let i = 0; i < 260; i++) points.set([(r() - .5) * 90, r() * 50 - 8, -28 - r() * 12], i * 3);
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(points, 3)), new THREE.PointsMaterial({ color: 0xfff1cf, size: .16, transparent: true, opacity: 0 })); night.add(stars);
  const moon = put(new THREE.SphereGeometry(1.3, 36, 24), new THREE.MeshBasicMaterial({ color: 0xfff1cf }), 7, 8, -16, night); moon.castShadow = false;
  return { windows, bars, shop, bulb, street, post, lit, person, head, arm, cat, van, wheels, beam, fluff, clouds, stars, moon };
}

export async function openBlock(hero) {
  const canvas = hero.querySelector(".scene"), frame = hero.querySelector(".frame");
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 1, 160);
  scene.background = new THREE.Color(C.sky);
  const air = new THREE.HemisphereLight(0xffffff, 0xf3cfc0, 2.1), sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 12, bottom: -8, near: 1, far: 50 });
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
  scene.add(air, sun);
  const s = build(scene);

  const day = new THREE.Color(C.sky), dusk = new THREE.Color(C.dusk), dark = new THREE.Color(C.ink), off = new THREE.Color(C.glass), tint = new THREE.Color(), warm = new THREE.Color(C.lamp);
  const o = new THREE.Object3D(), slat = new THREE.Matrix4(), aim = new THREE.Vector3();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let progress = 0, shown = 0, player;
  function size(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  // yaw, pitch, distance, and the point looked at
  const views = {
    wide: [[-.62, .33, 35, -5.5, 4.1, 0], [-.3, .17, 27, -3.1, 4.9, 1], [.16, .05, 9.6, -1.5, HOME.y + .02, FRONT]],
    tall: [[-.55, .3, 58, -.4, 8.9, 0], [-.3, .17, 36, 0, 3.5, 1], [.12, .05, 11.5, 0, HOME.y - .25, FRONT]],
  };
  function draw(dt, time) {
    const calm = player?.still ?? true;
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    s.clouds[1].cloud.visible = camera.aspect >= 1;
    const [a, b, c] = views[camera.aspect < 1 ? "tall" : "wide"], first = smooth(.06, .4, shown), second = smooth(.5, .8, shown);
    const view = a.map((v, i) => mix(mix(v, b[i], first), c[i], second));
    const ease = calm ? 1 : 1 - Math.exp(-3 * dt);
    pointer.sx = mix(pointer.sx, calm ? 0 : pointer.x, ease); pointer.sy = mix(pointer.sy, calm ? 0 : pointer.y, ease);
    const yaw = view[0] + pointer.sx * .12, pitch = view[1] - pointer.sy * .05;
    aim.set(view[3], view[4], view[5]);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(view[2]).add(aim);
    camera.lookAt(aim);

    // From noon to night
    const evening = smooth(.08, .24, shown), night = smooth(.2, .42, shown);
    scene.background.copy(day).lerp(dusk, evening).lerp(dark, night);
    air.intensity = mix(mix(2.1, 1.7, evening), .62, night); air.color.set(0xffffff).lerp(tint.set(0x8fb6d8), night); air.groundColor.set(0xf3cfc0).lerp(tint.set(0x35576a), night);
    sun.color.set(0xfff0d8).lerp(tint.set(0xff9a5c), evening).lerp(tint.set(0x9cc4ea), night); sun.intensity = mix(mix(2.4, 2.6, evening), .75, night);
    sun.position.set(mix(-9, 9, evening), mix(15, 7, evening) + night * 6, 12);
    s.stars.material.opacity = night; s.moon.visible = night > .01; s.moon.position.y = mix(-4, 12.6, night); s.fluff.opacity = 1 - night * .82;
    s.clouds.forEach(({ cloud, x }, i) => { cloud.position.x = x + Math.sin(time * .07 + i * 2) * 1.3 + shown * 3; });
    s.shop.material.color.copy(off).lerp(warm, smooth(.12, .2, shown));
    s.bulb.material.color.set(0xfff6e0).lerp(warm, night); s.street.material.color.copy(s.bulb.material.color); s.post.intensity = night * 26;

    // The van brings somebody home
    const ride = smooth(.2, .52, shown), before = s.van.position.x;
    s.van.position.set(mix(17, 1.2, ride), .05 + (calm ? 0 : Math.abs(Math.sin(time * 9)) * .02 * Math.sin(ride * Math.PI)), 5); s.van.visible = ride > 0;
    for (const wheel of s.wheels) wheel.rotation.z -= (s.van.position.x - before) / -.3;
    s.beam.visible = ride < 1;

    let index = 0;
    const open = smooth(.78, .93, shown);
    s.windows.forEach((w) => {
      const lit = smooth(w.on, w.on + .02, shown);
      if (w.glow) w.glow.material.color.copy(off).lerp(tint.copy(warm).multiplyScalar(1 + night * .25), lit);
      const up = w.home ? open : 0, tilt = mix(.62, .08, up);
      for (let k = 0; k < SLATS; k++) {
        const gap = mix(PANE.h / SLATS, .026, up);
        o.position.set(0, PANE.h / 2 - .035 - k * gap, .085); o.rotation.set(tilt, 0, 0); o.scale.set(.97, 1, 1); o.updateMatrix();
        s.bars.setMatrixAt(index++, slat.multiplyMatrices(w.group.matrixWorld, o.matrix));
      }
    });
    s.bars.instanceMatrix.needsUpdate = true;
    s.lit.intensity = smooth(.6, .62, shown) * 2.6;
    const hello = smooth(.86, .95, shown);
    s.person.position.y = -.02 + (calm ? 0 : Math.sin(time * 2.1) * .008); s.person.rotation.y = mix(-.9, .12, hello);
    s.arm.rotation.z = mix(-2.9, -.45 + (calm ? 0 : Math.sin(time * 7) * .28), hello); s.head.rotation.z = (calm ? .06 : Math.sin(time * 1.7) * .07) * hello;
    s.cat.rotation.y = calm ? .2 : Math.sin(time * .6) * .5;
    renderer.render(scene, camera);
  }
  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - frame.offsetHeight));
    hero.dataset.part = progress < .09 ? "words" : progress < .3 ? "" : progress < .62 ? "blinds" : progress < .8 ? "" : "open";
    player?.repaint();
  }
  follow();
  shown = progress;
  player = runScene({ canvas, watch: frame, size, draw, maxRatio: small ? 1.5 : 1.75, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  addEventListener("scroll", follow, { passive: true });
  addEventListener("pointermove", (event) => { if (event.pointerType !== "touch") { pointer.x = event.clientX / innerWidth * 2 - 1; pointer.y = 1 - event.clientY / innerHeight * 2; } }, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); document.documentElement.classList.remove("has-3d"); });
  motionButton(hero.querySelector(".motion"), player);
  hero.classList.add("ready");
}
