// NightSage's opening: a paper-cup phone. A question, strung in letter beads, runs straight from your cup
// to your AI's cup. The answer runs back. Then the string comes off your cup and the answer drops away.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, smooth } from "../opening.mjs";

const SAGE = 0xa8c798, L = 11, FLOOR = -3.3, BEAD = .84, STEP = .9, SEGMENTS = 150, SIDES = 10;
const QUESTION = "IS IT NORMAL?", ANSWER = "VERY";

function canvasMap(width, height, draw) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  draw(canvas.getContext("2d"), width, height);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
const letterMap = (letter) => canvasMap(128, 128, (c) => {
  c.fillStyle = "#fffdf4"; c.fillRect(0, 0, 128, 128); c.fillStyle = "#14261a";
  c.font = "84px 'Bagel Fat One', sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(letter, 64, 94);
});
// The print wraps around the cup. The name runs along it, so it reads level when the cup lies on its side.
const cupMap = (base, band, name, flip) => canvasMap(2048, 1024, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  c.fillStyle = band; for (let i = 0; i < 24; i++) c.fillRect(i * w / 24, 0, w / 48, h * .2);
  c.fillRect(0, h * .2, w, h * .03); c.fillRect(0, h * .9, w, h * .035);
  c.fillStyle = band; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `${name.length > 4 ? 158 : 270}px 'Bagel Fat One', sans-serif`;
  for (const x of [.02, .27, .52, .77, 1.02]) { c.save(); c.translate(w * x, h * .56); c.rotate(flip ? Math.PI / 2 : -Math.PI / 2); c.fillText(name, 0, 0); c.restore(); }
});

export async function openScene(hero) {
  await document.fonts.load("84px 'Bagel Fat One'", "ABC").catch(() => {});
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(22, 1, 1, 160); scene.background = new THREE.Color(SAGE);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fb57d, 1.7));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.6), lamp = sun.shadow.camera; sun.castShadow = true; scene.add(sun, sun.target);
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.normalBias = .03; sun.shadow.bias = -.0004;
  Object.assign(lamp, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
  const add = (geometry, material, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const floor = add(new THREE.PlaneGeometry(160, 120).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x1d3a22, opacity: .3 })); floor.position.y = FLOOR; floor.castShadow = false;

  // A cup stands on its base at the origin, then lies down so the base faces the other cup.
  const outside = [[1.03, 0], [1.5, 3.3]], rim = new THREE.TorusGeometry(1.5, .085, 14, 72).rotateX(Math.PI / 2).translate(0, 3.3, 0);
  const inside = [[1.47, 3.3], [1.02, .1], [0, .1]], profile = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 72);
  const cream = new THREE.MeshStandardMaterial({ color: 0xfffbee, roughness: .75 }), lining = new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: .85, side: THREE.DoubleSide });
  function cup(base, band, name, side) {
    const group = new THREE.Group(), body = new THREE.Group(); scene.add(group); group.add(body); body.rotation.z = -side * Math.PI / 2;
    add(profile(outside), new THREE.MeshStandardMaterial({ map: cupMap(base, band, name, side < 0), roughness: .55 }), body);
    add(profile(inside), lining, body); add(rim, cream, body); add(new THREE.CircleGeometry(1.02, 48).rotateX(Math.PI / 2).translate(0, .01, 0), cream, body);
    return group;
  }
  const you = cup("#ef4b2c", "#fffbee", "YOU", -1), ai = cup("#2b4de0", "#fffbee", "YOUR AI", 1);

  // The string is one tube whose points are moved every frame.
  const twist = canvasMap(64, 64, (c) => { c.fillStyle = "#fffdf4"; c.fillRect(0, 0, 64, 64); c.strokeStyle = "#ef4b2c"; c.lineWidth = 17; for (const x of [-64, 0, 64]) { c.beginPath(); c.moveTo(x - 8, 72); c.lineTo(x + 72, -8); c.stroke(); } });
  twist.wrapS = twist.wrapT = THREE.RepeatWrapping; twist.repeat.set(70, 1);
  const rope = new THREE.BufferGeometry(), count = (SEGMENTS + 1) * (SIDES + 1), at = new Float32Array(count * 3), facing = new Float32Array(count * 3), uv = new Float32Array(count * 2), index = [];
  for (let i = 0; i <= SEGMENTS; i++) for (let j = 0; j <= SIDES; j++) { const k = i * (SIDES + 1) + j; uv[k * 2] = i / SEGMENTS; uv[k * 2 + 1] = j / SIDES; if (i < SEGMENTS && j < SIDES) index.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1); }
  rope.setIndex(index); rope.setAttribute("position", new THREE.BufferAttribute(at, 3)); rope.setAttribute("normal", new THREE.BufferAttribute(facing, 3)); rope.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  add(rope, new THREE.MeshStandardMaterial({ map: twist, roughness: .9, side: THREE.DoubleSide })).frustumCulled = false;

  const shape = new RoundedBoxGeometry(BEAD, BEAD, BEAD, 4, .17), ball = new THREE.SphereGeometry(.3, 28, 20), glaze = { roughness: .32 };
  const faces = Object.fromEntries([...new Set(QUESTION + ANSWER)].filter((l) => l !== " ").map((l) => [l, new THREE.MeshStandardMaterial({ map: letterMap(l), ...glaze })]));
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb81f, ...glaze });
  const string = (words) => [...words].map((letter, i) => { const mesh = letter === " " ? add(ball, gold) : add(shape, faces[letter]); return { mesh, offset: (i - (words.length - 1) / 2) * STEP, tilt: Math.sin(i * 12.9) * .09 }; });
  const question = string(QUESTION), answer = string(ANSWER);

  const p = new THREE.Vector3(), q = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), look = new THREE.Vector3();
  let hum = 0, loose = 0, now = 0;
  // Where the string is at x = -L (your cup) to L (your AI's cup)
  function line(x, out) {
    const u = (x + L) / (2 * L), bow = 1 - (2 * u - 1) ** 2;
    out.set(x, -.85 * bow + Math.sin(x * 2.6 - now * 16) * .07 * hum * Math.min(1, bow * 3), 0);
    if (loose > 0) {
      // Let go at your end, it swings down from your AI's cup and lies on the floor.
      const reach = (1 - u) * 2 * L, drop = -FLOOR - .1, hang = Math.min(reach, drop), flat = Math.max(0, reach - drop), fall = smooth(0, .75, loose * 1.25 - u * .25);
      out.set(mix(x, L - .15 - flat * .6, fall), mix(out.y, -hang, fall * fall), Math.sin(flat * .75) * .8 * fall * Math.min(1, flat / 2));
    }
    return out;
  }
  function pull() {
    for (let i = 0; i <= SEGMENTS; i++) {
      const x = mix(-L - .2, L + .2, i / SEGMENTS); line(x, p); line(x + .02, along).sub(p).normalize();
      side.set(0, 0, 1).addScaledVector(along, -along.z).normalize(); up.crossVectors(side, along);
      for (let j = 0; j <= SIDES; j++) { const a = j / SIDES * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (i * (SIDES + 1) + j) * 3; for (let d = 0; d < 3; d++) { const n = side.getComponent(d) * c + up.getComponent(d) * s; facing[k + d] = n; at[k + d] = p.getComponent(d) + n * .11; } }
    }
    rope.attributes.position.needsUpdate = rope.attributes.normal.needsUpdate = true;
  }
  // Beads come out of one cup's base and go into the other's.
  function slide(beads, middle, gone = 0) {
    beads.forEach(({ mesh, offset, tilt }, i) => {
      const x = middle + offset, size = smooth(-L - .1, -L + .6, x) * (1 - smooth(L - .6, L + .1, x)); mesh.visible = size > .01 && gone < 1; if (!mesh.visible) return;
      const held = loose; loose = 0; line(x, p); line(x + .05, q); loose = held;
      mesh.position.copy(p); mesh.rotation.set(tilt, 0, Math.atan2(q.y - p.y, .05)); mesh.scale.setScalar(size);
      if (gone > 0) {
        const t = clamp(gone * 1.5 - i * .1) , ground = FLOOR + BEAD / 2, land = .45, high = p.y - ground;
        mesh.position.y = ground + (t < land ? high * (1 - (t / land) ** 2) : Math.abs(Math.sin((t - land) / (1 - land) * Math.PI * 2)) * .7 * (1 - t));
        mesh.position.x += (i - 1.2) * .5 * t; mesh.position.z += (i % 2 ? .9 : -.5) * t; mesh.rotation.z += (i % 2 ? 1 : -1) * Math.PI / 2 * smooth(0, land, t) * (i % 3 ? 1 : 2); mesh.rotation.y = tilt * 5 * t;
      }
    });
  }

  function draw({ shown, time, calm, tall, pointer }) {
    now = calm ? 0 : time;
    const half = (QUESTION.length * STEP) / 2, there = smooth(.07, .44, shown), into = smooth(.58, .67, shown), back = smooth(.64, .8, shown);
    const asked = mix(mix(-L - half - .4, L - half - .5, there), L + half + 1, into), replied = mix(L + 2.5, -L + 2.7, back);
    loose = smooth(.85, .97, shown); hum = (1 - loose) * (.35 + .65 * Math.max(smooth(.07, .12, shown) * (1 - smooth(.4, .46, shown)), smooth(.64, .67, shown) * (1 - smooth(.78, .82, shown)))) * (calm ? 0 : 1);
    pull(); slide(question, asked); slide(answer, replied, smooth(.86, 1, shown));
    const sway = calm ? 0 : Math.sin(time * 1.1) * .05;
    you.position.set(-L - loose * .35, sway * .6, 0); you.rotation.set(0, 0, sway * .5 + loose * .1); ai.position.set(L, -sway * .4, 0); ai.rotation.set(0, 0, -sway * .4);

    // Your cup, then along with the question, then your AI's cup, then home with the answer
    const start = 1 - smooth(.02, .12, shown), end = smooth(.66, .82, shown), far = smooth(.34, .46, shown) * (1 - end);
    const ride = mix(-L + .5, L - 4.2, smooth(.06, .46, shown)), x = mix(mix(ride, -L - .3, start), -L + .9, end);
    const wide = tall ? mix(mix(mix(8.6, 7.6, start), 11, far), 8.4, end) : mix(mix(17.5, 15, start), 16, end), drop = mix(mix(-.5, -.2, start), -1.3, end);
    const tan = Math.tan(THREE.MathUtils.degToRad(11)), distance = tall ? wide / 2 / tan / camera.aspect : Math.max(wide / 2 / tan / camera.aspect, 8.4 / 2 / tan);
    const turn = mix(mix(-.16, .5, start), -.3, far) + pointer.x * .1 + end * .3, lift = mix(.2, .28, end) + pointer.y * .05;
    look.set(x, drop, 0); camera.position.set(x + Math.sin(turn) * Math.cos(lift) * distance, drop + Math.sin(lift) * distance, Math.cos(turn) * Math.cos(lift) * distance); camera.lookAt(look);
    const view = distance * tan * 2; if (tall) camera.translateY(view * mix(.07, .26, start)); else { camera.translateX(-view * camera.aspect * mix(.06, .2, Math.max(start, end))); camera.translateY(view * mix(.1, .02, Math.max(start, end))); }
    sun.position.set(x - 5, 13, 8); sun.target.position.set(x, -1, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.06, "words"], [.11, ""], [.42, "line"], [.47, ""], [.66, "reader"], [.82, ""], [1, "forget"]] });
}
