// The opening: an adding machine on a green desk. Sealed envelopes pour in, and one number comes out.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { motionButton, runScene } from "../../../sites/world/loop.mjs";

const GREEN = 0x143325, CREAM = 0xf2e6c8, MANILA = "#e9bd72", RED = 0xb3261e;
const TYPE = '"Courier Prime", "Courier New", monospace';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

const PEOPLE = 24, LINE = .235;            // one printed line for each envelope
const SLOT = { y: 2.34, z: -.42 }, PRINTER = { y: 2.34, z: -1.32 };
const TAPE = { width: 2.1, length: 8.5, steps: 110, head: .75 };
const starts = (i) => .13 + i / PEOPLE * .5, FLIGHT = .1;

function picture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Both sides of an envelope: the window with the barred pay, and the sealed flap.
function envelopePicture(you) {
  return picture(1024, 1280, (c, w) => {
    const h = 640, paper = you ? "#fff3d6" : MANILA, fold = you ? "#f5dba3" : "#dcaa5b";
    c.fillStyle = paper; c.fillRect(0, 0, w, h * 2);
    c.fillStyle = "#fffefa"; c.beginPath(); c.roundRect(80, 330, 500, 190, 14); c.fill();
    c.fillStyle = you ? "#b3261e" : "#143325"; c.fillRect(120, 395, 360, 54);
    c.fillStyle = fold; c.fillRect(80, 90, 250, 22); c.fillRect(80, 132, 180, 22);
    if (you) { c.fillStyle = "#b3261e"; c.font = `700 150px ${TYPE}`; c.textAlign = "right"; c.fillText("You", 950, 520); }
    c.translate(0, h);
    c.fillStyle = fold; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w / 2 + 40, 385); c.quadraticCurveTo(w / 2, 415, w / 2 - 40, 385); c.fill();
    c.strokeStyle = "rgb(0 0 0 / .18)"; c.lineWidth = 5; c.stroke();
  });
}
function envelopeShape() {
  const shape = new THREE.BoxGeometry(1.6, 1, .03), uv = shape.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    if (face === 4) uv.setY(i, .5 + uv.getY(i) / 2);
    else if (face === 5) uv.setY(i, uv.getY(i) / 2);
    else uv.setXY(i, .01, .52);
  }
  return shape;
}

function tapePicture() {
  const unit = 480;
  return picture(TAPE.width * unit, TAPE.length * unit, (c, w, h) => {
    c.fillStyle = "#fffefa"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#14251c"; c.textBaseline = "middle";
    c.font = `700 ${.17 * unit}px ${TYPE}`; c.textAlign = "center";
    c.fillText("PAY, ADDED UP", w / 2, .42 * unit);
    for (let i = 0; i < PEOPLE; i++) {
      const y = (TAPE.head + (i + .5) * LINE) * unit;
      c.font = `400 ${.15 * unit}px ${TYPE}`; c.textAlign = "left";
      c.fillStyle = "#4b5f53"; c.fillText(String(i + 1).padStart(2, "0"), .2 * unit, y);
      c.fillStyle = i === PEOPLE - 1 ? "#b3261e" : "#14251c"; c.fillRect(.95 * unit, y - .066 * unit, .95 * unit, .125 * unit);
    }
    const end = TAPE.head + PEOPLE * LINE;
    c.fillStyle = "#14251c"; c.fillRect(.2 * unit, (end + .1) * unit, w - .4 * unit, .022 * unit);
    c.textAlign = "center"; c.font = `400 ${.2 * unit}px ${TYPE}`; c.fillText("Average", w / 2, (end + .36) * unit);
    c.font = `700 ${.47 * unit}px ${TYPE}`; c.fillText("$68,430", w / 2, (end + .78) * unit);
  });
}

function buildMachine() {
  const machine = new THREE.Group();
  const enamel = new THREE.MeshPhysicalMaterial({ color: CREAM, roughness: .42, clearcoat: .6, clearcoatRoughness: .25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b4531, roughness: .5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x07120c, roughness: .9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xd8d4c6, roughness: .28, metalness: .9 });
  const red = new THREE.MeshPhysicalMaterial({ color: RED, roughness: .35, clearcoat: .8 });
  const add = (geometry, material, x, y, z, parent = machine) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  // The case, seen from the side and pulled out to its width.
  const side = new THREE.Shape([[2.3, .22], [2.3, .68], [.42, 1.36], [.1, 2.06], [-.05, 2.16], [-1.75, 2.16], [-2.05, 1.9], [-2.05, .22]].map(([z, y]) => new THREE.Vector2(z, y)));
  const shell = new THREE.ExtrudeGeometry(side, { depth: 3.7, bevelEnabled: true, bevelSize: .16, bevelThickness: .16, bevelSegments: 6 }).translate(0, 0, -1.85).rotateY(-Math.PI / 2);
  add(shell, enamel, 0, 0, 0);
  add(new RoundedBoxGeometry(4.2, .2, 4.5, 4, .08), dark, 0, .1, .12);
  // Where the envelopes go in
  add(new RoundedBoxGeometry(2.3, .16, .5, 4, .06), dark, 0, SLOT.y, SLOT.z);
  add(new THREE.BoxGeometry(1.9, .02, .2), black, 0, SLOT.y + .085, SLOT.z);
  // Where the paper comes out
  add(new RoundedBoxGeometry(2.6, .14, .34, 4, .06), metal, 0, PRINTER.y, PRINTER.z);
  for (const s of [-1, 1]) add(new RoundedBoxGeometry(.14, .75, .5, 4, .06), dark, s * 1.42, 2.55, -1.75);
  add(new THREE.CylinderGeometry(.33, .33, 2.5, 40).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfffefa, roughness: .9 }), 0, 2.68, -1.8);
  add(new THREE.CylinderGeometry(.07, .07, 3.1, 16).rotateZ(Math.PI / 2), metal, 0, 2.68, -1.8);

  // The keys
  const slope = Math.atan(.68 / 1.88), board = new THREE.Group();
  board.position.set(0, 1.18, 1.43); board.rotation.x = slope; machine.add(board);
  add(new RoundedBoxGeometry(3.5, .1, 1.72, 4, .05), dark, 0, 0, 0, board);
  const cap = new THREE.CylinderGeometry(.165, .2, .2, 28), top = new THREE.CircleGeometry(.155, 28).rotateX(-Math.PI / 2);
  const signs = "789−456+123÷0·%=", keys = [];
  [...signs].forEach((sign, i) => {
    const column = i % 4, row = Math.floor(i / 4), loud = column === 3;
    const key = new THREE.Group();
    key.position.set(-1.28 + column * .5 + (loud ? .1 : 0), .12, -.62 + row * .415);
    board.add(key);
    add(cap, loud ? dark : enamel, 0, 0, 0, key).material = loud ? new THREE.MeshStandardMaterial({ color: 0x2f7352, roughness: .45 }) : enamel;
    const face = add(top, new THREE.MeshStandardMaterial({ roughness: .5, map: picture(128, 128, (c) => {
      c.fillStyle = loud ? "#2f7352" : "#f2e6c8"; c.fillRect(0, 0, 128, 128);
      c.fillStyle = loud ? "#fffefa" : "#143325"; c.font = `800 84px "Libre Franklin Variable", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(sign, 64, 70);
    }) }), 0, .101, 0, key);
    face.castShadow = false;
    keys.push(key);
  });
  const total = new THREE.Group(); total.position.set(1.15, .12, 0); board.add(total);
  add(new RoundedBoxGeometry(.72, .22, 1.45, 5, .09), red, 0, .02, 0, total);

  // The counter on the front
  const count = { shown: -1, canvas: document.createElement("canvas") };
  count.canvas.width = 640; count.canvas.height = 150;
  count.texture = new THREE.CanvasTexture(count.canvas); count.texture.colorSpace = THREE.SRGBColorSpace; count.texture.anisotropy = 8;
  const face = new THREE.Group(); face.position.set(0, 1.77, .425); face.rotation.x = -Math.atan(.32 / .7); machine.add(face);
  add(new RoundedBoxGeometry(2.5, .5, .1, 4, .05), dark, 0, 0, 0, face);
  const glass = add(new THREE.PlaneGeometry(2.3, .37), new THREE.MeshBasicMaterial({ map: count.texture }), 0, 0, .052, face);
  glass.castShadow = glass.receiveShadow = false;
  count.show = (value) => {
    if (value === count.shown) return;
    count.shown = value;
    const c = count.canvas.getContext("2d");
    c.fillStyle = "#07120c"; c.fillRect(0, 0, 640, 104 + 46);
    c.fillStyle = MANILA; c.textBaseline = "middle"; c.textAlign = "left"; c.font = `700 66px ${TYPE}`; c.fillText("Envelopes", 28, 82);
    c.textAlign = "right"; c.font = `700 112px ${TYPE}`; c.fillText(String(value).padStart(2, "0"), 612, 88);
    count.texture.needsUpdate = true;
  };

  // The crank
  const crank = new THREE.Group(); crank.position.set(2.05, 1.35, -.5); machine.add(crank);
  add(new THREE.CylinderGeometry(.24, .24, .2, 32).rotateZ(Math.PI / 2), metal, .05, 0, 0, crank);
  add(new RoundedBoxGeometry(.1, 1.6, .17, 3, .04), metal, .17, .72, 0, crank);
  add(new THREE.CapsuleGeometry(.14, .42, 8, 20).rotateZ(Math.PI / 2), red, .5, 1.45, 0, crank);
  return { machine, keys, total, crank, count };
}

export async function openMachine(hero) {
  const canvas = hero.querySelector(".scene"), stage = hero.querySelector(".stage");
  await Promise.all([document.fonts.load('400 40px "Courier Prime"'), document.fonts.load('700 40px "Courier Prime"', "$"), document.fonts.load('800 40px "Libre Franklin Variable"')]);
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(GREEN, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  const studio = new THREE.PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
  studio.dispose();
  const lamp = new THREE.DirectionalLight(0xfff1d6, 2.7);
  lamp.position.set(-5, 11, 7); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 8, bottom: -6, near: 1, far: 28 });
  lamp.shadow.bias = -.0005; lamp.shadow.normalBias = .025; lamp.shadow.radius = 4;
  scene.add(lamp);

  // The desk: ledger rules that fade into the page's own green.
  const rules = picture(1024, 1024, (c, w) => {
    c.strokeStyle = "#2a5f47"; c.lineWidth = 2;
    for (let i = 0; i <= 32; i++) { c.beginPath(); c.moveTo(0, i * 32); c.lineTo(w, i * 32); c.stroke(); }
    for (const x of [300, 308, 716]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, w); c.stroke(); }
    const fade = c.createRadialGradient(w / 2, w / 2, 90, w / 2, w / 2, w / 2);
    fade.addColorStop(0, "#000"); fade.addColorStop(1, "transparent");
    c.globalCompositeOperation = "destination-in"; c.fillStyle = fade; c.fillRect(0, 0, w, w);
  });
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: rules, transparent: true, depthWrite: false }));
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x04100a, opacity: .6 }));
  shade.position.y = .005; shade.receiveShadow = true; scene.add(desk, shade);

  const { machine, keys, total, crank, count } = buildMachine();
  scene.add(machine);

  const shape = envelopeShape(), paper = (you) => new THREE.MeshStandardMaterial({ map: envelopePicture(you), roughness: .85 });
  const others = new THREE.InstancedMesh(shape, paper(false), PEOPLE - 1), yours = new THREE.Mesh(shape, paper(true));
  for (const mesh of [others, yours]) { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); }

  const strip = new THREE.PlaneGeometry(TAPE.width, 1, 1, TAPE.steps), slip = new THREE.Mesh(strip, new THREE.MeshStandardMaterial({ map: tapePicture(), side: THREE.DoubleSide, roughness: .95 }));
  slip.castShadow = slip.receiveShadow = true; slip.frustumCulled = false; scene.add(slip);
  function feed(length) {
    const at = strip.attributes.position, uv = strip.attributes.uv, step = length / TAPE.steps;
    let y = PRINTER.y, z = PRINTER.z, angle = -.06;
    for (let i = TAPE.steps; i >= 0; i--) {                // from the printer to the free end, which curls
      const s = (TAPE.steps - i) * step, left = length - s;
      for (const k of [0, 1]) { at.setXYZ(i * 2 + k, (k - .5) * TAPE.width, y, z); uv.setXY(i * 2 + k, k, 1 - left / TAPE.length); }
      angle += (.75 * Math.exp(-left / .9) + .09 * smooth(3.4, 5, s)) * step;
      y += Math.cos(angle) * step; z += Math.sin(angle) * step;
    }
    at.needsUpdate = uv.needsUpdate = true;
    strip.computeVertexNormals();
  }

  const r = random(41);
  const people = Array.from({ length: PEOPLE }, (_, i) => {
    const high = r();
    return { high, round: i * 2.39996, wide: 1.5 + high * 1.5 + r() * .5, spin: new THREE.Vector3(r() - .5, r() - .5, r() - .5).multiplyScalar(1.5), phase: r() * 7, push: new THREE.Vector3(), hop: r() };
  });

  const pointer = new THREE.Vector2(9, 9), ray = new THREE.Raycaster(), near = new THREE.Vector3(), away = new THREE.Vector3();
  const o = new THREE.Object3D(), turned = new THREE.Quaternion(), upright = new THREE.Quaternion(), euler = new THREE.Euler();
  let progress = 0, shown = 0, player, fed = -1;

  function size(w, h, ratio) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const views = (tall) => tall
    ? [[[-5, 7, 25], [.1, 6.2, 0]], [[3.6, 7, 19], [.2, 2.7, 0]], [[1, 4.1, 9], [0, 2.6, -1.4]]]
    : [[[-5.4, 4.6, 15], [-3.5, 3.1, 0]], [[3.6, 6.8, 12.6], [-1.9, 3, 0]], [[.4, 4.3, 6.9], [-1.6, 3.2, -1.4]]];
  const from = new THREE.Vector3(), aim = new THREE.Vector3();
  function between(out, which, a, b, c, first, second) { out.fromArray(a[which]).lerp(away.fromArray(b[which]), first).lerp(away.fromArray(c[which]), second); }

  function draw(dt, time) {
    const calm = player?.still ?? true;
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    const [a, b, c] = views(camera.aspect < 1), first = smooth(.04, .3, shown), second = smooth(.64, .86, shown);
    between(from, 0, a, b, c, first, second); between(aim, 1, a, b, c, first, second);
    camera.position.copy(from);
    if (!calm) { camera.position.x += Math.sin(time * .25) * .25 * (1 - second); camera.position.y += Math.sin(time * .33) * .08; }
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);

    const tall = camera.aspect < 1, lift = tall ? mix(1.5, 3, first) : 3, low = tall ? mix(.4, 0, first) : 0;
    let taken = 0, pull = 0, pressed = -1, tape = TAPE.head;
    people.forEach((p, i) => {
      const u = (shown - starts(i)) / FLIGHT, you = i === PEOPLE - 1;
      const go = smooth(0, .62, u), drop = smooth(.6, 1, u);
      const round = p.round + time * .16 + shown * 5;
      // The funnel. Yours waits closest to you.
      if (you) o.position.set(mix(tall ? .6 : .9, tall ? 1.1 : 2, first), mix(tall ? 3 : 3.7, 3.3, first) + Math.sin(time * .9) * .09, mix(2.4, 1.2, first));
      else o.position.set(Math.cos(round) * p.wide, 3.5 + p.high * lift - low + Math.sin(time * .7 + p.phase) * .16, Math.sin(round) * p.wide * .85 - .4);
      if (calm) p.push.setScalar(0);
      else {
        ray.ray.closestPointToPoint(o.position, near); away.copy(o.position).sub(near);
        const far = away.length();
        away.multiplyScalar(far < 1.3 ? (1.3 - far) / Math.max(.2, far) : 0).multiplyScalar(1 - go);
        p.push.lerp(away, 1 - Math.exp(-5 * dt));
      }
      o.position.add(p.push);
      if (you) euler.set(-.12, .1 + Math.sin(time * .6) * .12, .1);
      else euler.set(p.spin.x * 1.1 + Math.sin(time * .5 + p.phase) * .25, -round + 1.2 + p.spin.y, p.spin.z + Math.sin(time * .4 + p.phase) * .2);
      turned.setFromEuler(euler);
      o.quaternion.copy(turned).slerp(upright, go);
      o.position.x = mix(o.position.x, 0, go);
      o.position.y = mix(mix(o.position.y, SLOT.y + 1.1, go) + Math.sin(go * Math.PI) * .5, 1.05, drop);
      o.position.z = mix(o.position.z, SLOT.z, go);
      o.scale.setScalar(u >= 1 ? 0 : you ? mix(1.25, 1.05, go) : 1.05);
      o.updateMatrix();
      if (you) { yours.visible = u < 1; yours.matrixAutoUpdate = false; yours.matrix.copy(o.matrix); } else others.setMatrixAt(i, o.matrix);
      if (u >= .9) taken++;
      const bump = clamp((u - .75) / .7); // the machine takes it: crank, key, line
      if (bump > 0 && bump < 1) { pull = Math.max(pull, Math.sin(bump * Math.PI)); if (bump < .6) pressed = Math.floor(p.hop * keys.length); }
      tape += smooth(.95, 1.35, u) * LINE;
    });
    others.instanceMatrix.needsUpdate = true;
    const ending = smooth(.76, .9, shown);
    tape += ending * 1.72;
    if (Math.abs(tape - fed) > .0005) { feed(tape); fed = tape; }
    count.show(taken);
    crank.rotation.x = -.35 + pull * 1.15 + Math.sin(ending * Math.PI) * 1.2;
    keys.forEach((key, i) => { key.position.y = mix(key.position.y, i === pressed ? .05 : .12, calm ? 1 : 1 - Math.exp(-22 * dt)); });
    total.position.y = .12 - Math.sin(smooth(.72, .8, shown) * Math.PI) * .09;
    machine.scale.set(1 + pull * .006, 1 - pull * .012, 1);
    renderer.render(scene, camera);
  }

  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - stage.offsetHeight));
    hero.dataset.part = progress < .11 ? "words" : progress < .24 ? "" : progress < .62 ? "sealed" : progress < .8 ? "" : "average";
    player?.repaint();
  }
  follow();
  shown = progress;
  player = runScene({ canvas, watch: stage, size, draw, maxRatio: small ? 1.5 : 1.75, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  addEventListener("scroll", follow, { passive: true });
  addEventListener("pointermove", (event) => { if (event.pointerType !== "touch") pointer.set(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2); }, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); document.documentElement.classList.remove("has-3d"); });
  motionButton(hero.querySelector(".motion"), player);
  hero.classList.add("ready");
}
