// The opening: an envelope with a window. The payslip slides in and the flap shuts, and the only part
// that lines up with the window is the answer.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clamp, mix, playOpening, random, smooth } from "../../../sites/world/opening.mjs";

const COBALT = "#1c36c9", INK = "#10195a", MARK = "#ffd84a";
const WIDE = 5.2, TALL = 3.3, SLIT = { x: -2.15, y: -1.2, w: 2.35, h: 1.05 };    // the envelope, and its window from the bottom left

function picture(width, height, draw) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}
const type = (c, text, x, y, size, ink = INK, weight = 600, align = "left") => { c.fillStyle = ink; c.font = `${weight} ${size}px "Familjen Grotesk Variable", sans-serif`; c.textAlign = align; c.textBaseline = "alphabetic"; c.fillText(text, x, y); };
// The wavy print on the inside of a bank envelope
function print(c, w, h, step = 15, line = 5) {
  c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); c.strokeStyle = COBALT; c.lineWidth = line;
  for (let y = -step; y < h + step * 2; y += step) { c.beginPath(); for (let x = 0; x <= w; x += 4) c.lineTo(x, y + Math.sin(x / w * Math.PI * 2 * 9) * step * .72 + Math.sin(x / w * Math.PI * 2 * 2 + y * .02) * step * .5); c.stroke(); }
}

export async function openScene(hero) {
  await Promise.all([600, 700].map((weight) => document.fonts.load(`${weight} 60px "Familjen Grotesk Variable"`)));
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, r = random(23);
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 4, 70);
  scene.background = new THREE.Color(COBALT);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .62; studio.dispose();
  const lamp = new THREE.DirectionalLight(0xffffff, 2.1); lamp.position.set(-5, 7, 11); lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(small ? 1024 : 2048); lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .02; Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 30 }); scene.add(lamp);

  // Behind everything: security print that bends away from the pointer
  const tint = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { time: { value: 0 }, at: { value: new THREE.Vector2() }, turn: { value: 0 } },
    vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float time, turn; uniform vec2 at; varying vec2 p;
      void main() {
        vec2 q = p; vec2 d = q - at; q += d * 1.5 * exp(-dot(d, d) * .035);
        float wave = sin(q.x * .62 + time * .18) * 1.1 + sin(q.x * .21 - time * .1 + turn * 4.) * 1.6;
        float line = abs(fract((q.y + wave) * .85) - .5), soft = fwidth((q.y + wave) * .85);
        float ink = smoothstep(.17 + soft, .17 - soft, line);
        gl_FragColor = vec4(mix(vec3(.0123, .037, .584), vec3(.021, .062, .72), ink), 1.);
        #include <colorspace_fragment>
      }` });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), tint); back.position.z = -16; scene.add(back);

  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const paper = (map, side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: .82, side });
  const spread = (geometry) => { const at = geometry.attributes.position, uv = geometry.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / WIDE + .5, at.getY(i) / TALL + .5); return geometry; };
  const inside = picture(1024, 650, (c, w, h) => print(c, w, h));
  const outside = picture(1560, 990, (c, w, h) => {
    c.fillStyle = "#fbfbfd"; c.fillRect(0, 0, w, h);
    c.strokeStyle = COBALT; c.lineWidth = 9; c.strokeRect(w - 330, 84, 230, 270); c.fillStyle = "#dfe5ff"; c.fillRect(w - 312, 102, 194, 234);
    c.fillStyle = COBALT; c.beginPath(); c.arc(w - 215, 205, 62, 0, 7); c.fill(); c.fillStyle = "#dfe5ff"; c.beginPath(); c.arc(w - 190, 190, 54, 0, 7); c.fill(); type(c, "Testnet", w - 215, 318, 38, COBALT, 700, "center");
    c.strokeStyle = INK; c.lineWidth = 6; c.globalAlpha = .75; for (const ring of [104, 78]) { c.beginPath(); c.arc(w - 420, 250, ring, 0, 7); c.stroke(); } for (let i = 0; i < 4; i++) { c.beginPath(); for (let x = 0; x < 260; x += 6) c.lineTo(w - 790 + x, 200 + i * 32 + Math.sin(x * .05) * 9); c.stroke(); } c.globalAlpha = 1;
    type(c, "To the landlord", 110, 168, 62, INK, 700);
  });

  // The envelope: a back, a front with a window cut in it, and a flap that folds away behind
  const envelope = new THREE.Group(); scene.add(envelope);
  const outline = (shape) => { const a = WIDE / 2, b = TALL / 2, c = .1; shape.moveTo(-a + c, -b); shape.lineTo(a - c, -b); shape.quadraticCurveTo(a, -b, a, -b + c); shape.lineTo(a, b); shape.lineTo(-a, b); shape.lineTo(-a, -b + c); shape.quadraticCurveTo(-a, -b, -a + c, -b); return shape; };
  const sheet = spread(new THREE.ShapeGeometry(outline(new THREE.Shape()))), rear = put(sheet, paper(inside), 0, 0, -.05, envelope), cover = put(sheet, paper(null), 0, 0, -.055, envelope); cover.rotation.y = Math.PI; rear.castShadow = false;
  const cut = outline(new THREE.Shape()), pane = new THREE.Path(), { x, y, w, h } = SLIT, round = .14;
  pane.moveTo(x + round, y); pane.lineTo(x + w - round, y); pane.quadraticCurveTo(x + w, y, x + w, y + round); pane.lineTo(x + w, y + h - round); pane.quadraticCurveTo(x + w, y + h, x + w - round, y + h); pane.lineTo(x + round, y + h); pane.quadraticCurveTo(x, y + h, x, y + h - round); pane.lineTo(x, y + round); pane.quadraticCurveTo(x, y, x + round, y); cut.holes.push(pane);
  const front = spread(new THREE.ExtrudeGeometry(cut, { depth: .012, bevelEnabled: false, curveSegments: 10 })); put(front, [paper(outside), paper(null)], 0, 0, .05, envelope);
  const film = put(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .1, roughness: .05, clearcoat: 1, envMapIntensity: 2.5 }), x + w / 2, y + h / 2, .052, envelope); film.castShadow = film.receiveShadow = false;
  const hinge = new THREE.Group(); hinge.position.set(0, TALL / 2, -.05); envelope.add(hinge);
  const lid = new THREE.Shape(); lid.moveTo(-WIDE / 2, 0); lid.lineTo(WIDE / 2, 0); lid.lineTo(.42, 1.78); lid.quadraticCurveTo(0, 2, -.42, 1.78); lid.lineTo(-WIDE / 2, 0);
  const lining = spread(new THREE.ShapeGeometry(lid)); inside.wrapS = inside.wrapT = THREE.RepeatWrapping; const facing = put(lining, paper(inside), 0, 0, 0, hinge), plain = new THREE.MeshStandardMaterial({ color: 0xe3e7f7, roughness: .85 }); put(lining, new THREE.MeshStandardMaterial({ color: 0xf3f4fa, roughness: .85, side: THREE.BackSide }), 0, 0, -.006, hinge);

  facing.userData.print = facing.material;

  // The payslip. Its figures sit where the window isn't.
  const SW = WIDE - .36, SH = TALL - .2, px = 1500 / SW;
  const slip = new THREE.PlaneGeometry(SW, SH, 40, 20), flat = slip.attributes.position.clone();
  const words = picture(1500, Math.round(SH * px), (c, width, height) => {
    c.fillStyle = "#fffef8"; c.fillRect(0, 0, width, height); c.fillStyle = COBALT; c.fillRect(0, 0, width, 24);
    const left = 80, right = width - 80;
    type(c, "Payslip", left, 150, 104, INK, 700); type(c, "Alice", right, 150, 64, INK, 600, "right");
    [["Salary", "85,000"], ["Time in the job", "30 months"]].forEach(([name, value], i) => { const at = 268 + i * 106; c.fillStyle = "#cbd3f2"; c.fillRect(left, at + 30, right - left, 4); type(c, name, left, at, 62); type(c, value, right, at, 70, INK, 700, "right"); });
    const wx = (x + SW / 2) * px, wy = (SH / 2 - y - h) * px, ww = w * px, wh = h * px;
    c.fillStyle = MARK; c.fillRect(wx - 26, wy - 18, ww + 52, wh + 36); type(c, "Over 50,000?", wx + 44, wy + 92, 66, INK, 600); type(c, "Yes", wx + 40, wy + wh - 42, 190, INK, 700);
    for (let i = 0; i < 3; i++) { c.fillStyle = "#dfe5ff"; c.fillRect(wx + ww + 90, wy + 30 + i * 84, [560, 470, 300][i], 34); }
  });
  const pay = put(slip, paper(words, THREE.DoubleSide), 0, 0, 0, envelope);

  // Everybody else's post, drifting by
  const many = small ? 36 : 64, post = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.08), paper(picture(512, 326, (c, width, height) => { print(c, width, height, 13, 4); c.fillStyle = "#fff"; c.fillRect(0, 0, width, height); c.strokeStyle = "#aab6ee"; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(width / 2, height * .58); c.lineTo(width, 0); c.stroke(); c.fillStyle = COBALT; c.beginPath(); c.arc(width / 2, height * .56, 22, 0, 7); c.fill(); }), THREE.DoubleSide), many);
  post.frustumCulled = false; scene.add(post);
  const mail = Array.from({ length: many }, (_, i) => ({ turn: i / many * Math.PI * 2 * 5, far: 7 + r() * 7, high: (r() - .5) * 17, tilt: r() * 6, speed: .5 + r() * .7 })), dummy = new THREE.Object3D();

  function draw({ shown, time, calm, tall, pointer }) {
    const slide = smooth(.1, .36, shown), shut = smooth(.4, .56, shown), near = smooth(.62, .86, shown), drift = calm ? 0 : time;
    pay.position.set(0, mix(2.45, -.02, slide), 0);
    const bend = .34, at = slip.attributes.position;
    for (let i = 0; i < at.count; i++) { const u = flat.getX(i), v = flat.getY(i); at.setZ(i, (Math.sin(u * 1.1 + drift * 1.3 + .6) * .5 + Math.sin(v * 1.5 - drift + 1) * .35) * bend * smooth(.05, 1.5, v + pay.position.y - TALL / 2)); }   // flat where the envelope holds it
    at.needsUpdate = true; slip.computeVertexNormals();
    hinge.rotation.x = -.18 - shut * (Math.PI - .2); facing.material = shut > .5 ? plain : facing.userData.print;

    envelope.position.set(tall ? 0 : mix(mix(2.45, 2.1, slide), 1.35, near), tall ? mix(-3.5, -1, slide) : mix(-1.25, mix(-.1, -.25, near), slide), 0);
    envelope.position.y += calm ? 0 : Math.sin(time * .9) * .05;
    const spin = smooth(.55, .78, shown);
    envelope.rotation.set(mix(-.1, .02, near) - pointer.y * .12, mix(-.38, tall ? 0 : -.12, slide) + spin * Math.PI * 2 + pointer.x * .22, mix(.07, -.045, near) + (calm ? 0 : Math.sin(time * .6) * .015));
    mail.forEach((one, i) => { const a = one.turn + drift * .05 * one.speed + shown * 2.6 * one.speed; dummy.position.set(Math.cos(a) * one.far * (tall ? .7 : 1.15), ((one.high + shown * 7 * one.speed + 30) % 17) - 8.5, Math.sin(a) * one.far * .55 - 7.2); dummy.rotation.set(one.tilt + drift * .22 * one.speed + shown * 5, one.tilt * 2 + drift * .17, one.tilt * 3); const { x: px, y: py } = dummy.position; dummy.scale.setScalar(tall ? smooth(2.6, .4, py) : Math.max(smooth(-1.5, .8, px), smooth(-3.4, -5.4, py))); dummy.updateMatrix(); post.setMatrixAt(i, dummy.matrix); });
    post.instanceMatrix.needsUpdate = true;
    tint.uniforms.time.value = drift; tint.uniforms.turn.value = shown; tint.uniforms.at.value.set(pointer.x * 15, pointer.y * 8.5);

    const far = (tall ? mix(28, 24.5, near) : mix(16.5, 12.6, near)) * (tall ? clamp(.47 / camera.aspect, .95, 1.25) : clamp(1.6 / camera.aspect, 1, 1.4));
    camera.position.set(pointer.x * .4, pointer.y * .25, far); camera.lookAt(0, tall ? mix(1.2, .8, near) : 0, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.06, "words"], [.22, ""], [.55, "slip"], [.68, ""], [1, "window"]] });
}
