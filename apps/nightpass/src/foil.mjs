// The opening: a pass made of holographic foil in a white room. It opens the door that asked,
// and the same answer is worth nothing at the copycat's door next to it.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { motionButton, runScene } from "../../../sites/world/loop.mjs";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const ROOM = 0xe9ebf0, INK = "#0d0d12", FONT = '"Anybody Variable", system-ui, sans-serif';

function picture(width, height, draw, data = false) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas); texture.anisotropy = 8; if (!data) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const heavy = (c, size, weight = 850, stretch = "expanded") => { c.font = `${weight} ${size}px ${FONT}`; if ("fontStretch" in c) c.fontStretch = stretch; };

// Foil splits light by angle: the colour comes from where you stand, where the light is, and the pattern pressed into it.
function foil(print, pattern) {
  return new THREE.ShaderMaterial({ uniforms: { print: { value: print }, grooves: { value: pattern }, lamp: { value: new THREE.Vector3(3, 6, 8) }, time: { value: 0 }, grey: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 world, n, t; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); world = w.xyz; n = normalize(mat3(modelMatrix) * normal); t = normalize(mat3(modelMatrix) * vec3(1., 0., 0.)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D print, grooves; uniform vec3 lamp; uniform float time, grey; varying vec2 vUv; varying vec3 world, n, t;
      vec3 spectrum(float x) { return clamp(.56 + .5 * cos(6.28318 * (x + vec3(0., .33, .67))), 0., 1.); }
      void main() {
        vec3 v = normalize(cameraPosition - world), l = normalize(lamp - world), h = normalize(v + l), nn = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec4 g = texture2D(grooves, vUv);
        float angle = g.r * 6.28318; vec3 b = normalize(cross(nn, t)), along = cos(angle) * t + sin(angle) * b;
        float bend = dot(along, v + l);                                    // the grating
        float hue = bend * (.55 + g.g * .35) + dot(nn, h) * .8 + g.b * .2;
        vec3 silver = vec3(.8, .82, .87) * (.62 + .5 * max(dot(nn, h), 0.));
        float bright = .5 + .5 * sin(bend * 5. + g.r * 6.28);
        vec3 c = mix(silver, mix(vec3(.93), spectrum(hue) * 1.06, .78), .34 + .46 * bright);
        c += pow(max(dot(nn, h), 0.), 90.) * .9 + pow(1. - max(dot(nn, v), 0.), 3.) * .35;
        vec4 ink = texture2D(print, vUv);
        c = mix(c, ink.rgb, ink.a);
        float flat1 = dot(c, vec3(.33)); c = mix(c, vec3(flat1 * .62 + .12), grey);
        gl_FragColor = vec4(c, 1.); }` });
}
// Groove direction, spacing and offset: a moon with rays round it, and fine waves everywhere else.
const grooves = (w, h, cx, cy, radius) => picture(w, h, (c) => {
  const image = c.createImageData(w, h), d = image.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) / radius, a = Math.atan2(dy, dx) / (Math.PI * 2) + .5, bite = Math.hypot(dx - radius * .42, dy + radius * .16) / radius;
    const moon = r < 1 && bite > .84, ray = Math.floor(a * 36) % 2, i = (y * w + x) * 4;
    const wave = .5 + .5 * Math.sin((x + Math.sin(y * 9 / h) * w * .12) * 30 / w);
    d[i] = (moon ? (r * 1.2) % 1 : r < 1 ? (.25 + a) % 1 : ray ? a : (a + .25) % 1) * 255; d[i + 1] = (moon ? 1 : r < 1 ? .1 : wave) * 255; d[i + 2] = (moon ? .9 : r < 1 ? .2 : ray * .5) * 255; d[i + 3] = 255;
  }
  c.putImageData(image, 0, 0);
}, true);
const passFront = () => picture(840, 1260, (c, w) => {
  c.fillStyle = INK; c.textBaseline = "alphabetic"; heavy(c, 104); c.fillText("Night", 62, 142, 560); c.fillText("Pass", 62, 240, 560);
  // Everything about you is covered
  c.beginPath(); c.roundRect(62, 850, 236, 290, 16); c.fill();
  c.fillRect(338, 862, 430, 46); c.fillRect(338, 938, 330, 46); c.fillRect(338, 1014, 386, 46); c.fillRect(338, 1090, 240, 46);
  c.globalAlpha = 1; c.fillStyle = "#e9ebf0"; c.beginPath(); c.arc(180, 956, 52, 0, 7); c.fill(); c.beginPath(); c.ellipse(180, 1112, 88, 82, 0, Math.PI, 0); c.fill(); c.fillStyle = INK; c.fillRect(112, 936, 136, 34);
  c.fillStyle = INK; for (let i = 0; i < 24; i++) { c.beginPath(); c.moveTo(66 + i * 30, 1186); c.lineTo(82 + i * 30, 1198); c.lineTo(66 + i * 30, 1210); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); }
});

export async function openFoil(hero) {
  const canvas = hero.querySelector(".scene"), frame = hero.querySelector(".frame");
  await document.fonts.load(`850 40px "Anybody Variable"`);
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .3, 120);
  scene.background = new THREE.Color(ROOM); scene.fog = new THREE.Fog(ROOM, 26, 62);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9dce6, 2.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.75); sun.position.set(-7, 15, 12); sun.target.position.set(5, 0, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 20, top: 14, bottom: -12, near: 1, far: 50 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 6; scene.add(sun, sun.target);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75 }), black = new THREE.MeshStandardMaterial({ color: 0x0d0d12, roughness: .45 });
  put(new THREE.PlaneGeometry(220, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf1f2f6, roughness: .9 })).castShadow = false;

  // Two doors in a row. They look the same on purpose; only the name over them differs.
  const DOORS = [0, 15], doors = DOORS.map((x, i) => {
    const door = new THREE.Group(); door.position.set(x, 0, -4); scene.add(door);
    for (const s of [-1, 1]) put(new RoundedBoxGeometry(.7, 7, 1.5, 3, .06), white, s * 2.25, 3.5, 0, door);
    put(new RoundedBoxGeometry(5.2, 1.5, 1.5, 3, .06), white, 0, 7.5, 0, door);
    const name = ["members.example", "members-login.example"][i];
    put(new RoundedBoxGeometry(4.7, .86, .12, 3, .05), black, 0, 7.5, .78, door);
    put(new THREE.PlaneGeometry(4.5, .7), new THREE.MeshBasicMaterial({ map: picture(1350, 210, (c) => { c.fillStyle = INK; c.fillRect(0, 0, 1350, 210); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; heavy(c, 118, 700, "normal"); c.fillText(name, 675, 112, 1270); }) }), 0, 7.5, .845, door).castShadow = false;
    const beyond = put(new THREE.PlaneGeometry(3.9, 6.9), new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: "varying vec2 p; void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `uniform float time; varying vec2 p; void main() { vec2 q = p - vec2(.5, .42); float d = length(q * vec2(.62, 1.)); float a = atan(q.y, q.x); vec3 c = .62 + .42 * cos(6.283 * (d * 1.3 - time * .05 + .06 * sin(a * 9.) + vec3(0., .33, .67))); gl_FragColor = vec4(mix(vec3(1.), c, smoothstep(.02, .5, d)), 1.); }` }), 0, 3.45, -.5, door); beyond.castShadow = beyond.receiveShadow = false; beyond.visible = i === 0;
    if (i === 1) put(new THREE.BoxGeometry(3.9, 7, .1), black, 0, 3.5, -.6, door);
    const leaves = [-1, 1].map((s) => put(new RoundedBoxGeometry(1.94, 6.8, .3, 3, .03), black, s * .97, 3.42, 0, door));
    const post = new THREE.Group(); post.position.set(3.35, 0, 1.6); door.add(post);
    put(new RoundedBoxGeometry(.9, 2.5, .6, 4, .08), white, 0, 1.25, 0, post);
    const glass = put(new THREE.CircleGeometry(.33, 40), new THREE.MeshBasicMaterial({ color: 0x0d0d12 }), 0, 2, .31, post); glass.castShadow = false;
    const sign = ["yes", "no"].map((kind) => { const m = put(new THREE.PlaneGeometry(.44, .44), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, map: picture(160, 160, (c) => { c.strokeStyle = "#fff"; c.lineWidth = 24; c.lineCap = c.lineJoin = "round"; c.beginPath(); if (kind === "yes") { c.moveTo(34, 84); c.lineTo(68, 118); c.lineTo(128, 48); } else { c.moveTo(42, 42); c.lineTo(118, 118); c.moveTo(118, 42); c.lineTo(42, 118); } c.stroke(); }) }), 0, 2, .32, post); m.castShadow = m.receiveShadow = false; return m; });
    return { door, leaves, glass, sign, beyond, post, x };
  });
  const glow = new THREE.PointLight(0xffd9f5, 0, 16, 1.4); glow.position.set(0, 3.4, -3); scene.add(glow);

  // The pass, and the answer it gives
  const card = new THREE.Group(); scene.add(card);
  const shape = new THREE.Shape(), W = 3, H = 4.5, R = .24; shape.moveTo(-W / 2 + R, -H / 2); shape.lineTo(W / 2 - R, -H / 2); shape.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R); shape.lineTo(W / 2, H / 2 - R); shape.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2); shape.lineTo(-W / 2 + R, H / 2); shape.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R); shape.lineTo(-W / 2, -H / 2 + R); shape.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
  put(new THREE.ExtrudeGeometry(shape, { depth: .07, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, curveSegments: 12 }).translate(0, 0, -.035), new THREE.MeshStandardMaterial({ color: 0xc9cdd8, roughness: .25, metalness: .6 }), 0, 0, 0, card);
  const sheet = new THREE.ShapeGeometry(shape, 12), uv = sheet.attributes.uv, at = sheet.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / W + .5, at.getY(i) / H + .5);
  const face = foil(passFront(), grooves(560, 840, 280, 350, 168)), rear = foil(picture(8, 8, () => {}), face.uniforms.grooves.value);
  put(sheet, face, 0, 0, .05, card).castShadow = false; const back = put(sheet, rear, 0, 0, -.05, card); back.rotation.y = Math.PI; back.castShadow = false;
  const coinShape = new THREE.CylinderGeometry(.46, .46, .1, 48).rotateX(Math.PI / 2), tick = picture(256, 256, (c) => { c.strokeStyle = INK; c.lineWidth = 34; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(74, 134); c.lineTo(112, 172); c.lineTo(184, 92); c.stroke(); });
  const answers = [0, 1].map(() => { const coin = new THREE.Group(); scene.add(coin); put(coinShape, new THREE.MeshStandardMaterial({ color: 0xc9cdd8, roughness: .25, metalness: .6 }), 0, 0, 0, coin); const skin = foil(tick, grooves(256, 256, 128, 128, 300)); put(new THREE.CircleGeometry(.45, 48), skin, 0, 0, .056, coin).castShadow = false; return { coin, skin }; });

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }, from = new THREE.Vector3(), aim = new THREE.Vector3(), part = new THREE.Vector3(), red = new THREE.Color(0xe3202c), green = new THREE.Color(0x0a8f4d), dark = new THREE.Color(0x0d0d12), spot = new THREE.Vector3(), target = new THREE.Vector3();
  let progress = 0, shown = 0, player;
  function size(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const views = {
    wide: [[[-1.6, 4.3, 13.5], [-1.9, 3.95, 0]], [[-.6, 4.1, 18], [-2.6, 4, -4]], [[13.6, 4.1, 17.6], [12.3, 4, -4]]],
    tall: [[[0, 5.6, 21], [0, 5.9, 0]], [[.6, 5.4, 30], [.5, 5.4, -4]], [[15.6, 5.4, 30], [15.5, 5.4, -4]]],
  };
  function draw(dt, time) {
    const calm = player?.still ?? true, tall = camera.aspect < 1;
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    const [a, b, c] = views[tall ? "tall" : "wide"], first = smooth(.06, .28, shown), second = smooth(.56, .74, shown);
    from.fromArray(a[0]).lerp(part.fromArray(b[0]), first).lerp(part.fromArray(c[0]), second);
    aim.fromArray(a[1]).lerp(part.fromArray(b[1]), first).lerp(part.fromArray(c[1]), second);
    const ease = calm ? 1 : 1 - Math.exp(-4 * dt);
    pointer.sx = mix(pointer.sx, calm ? 0 : pointer.x, ease); pointer.sy = mix(pointer.sy, calm ? 0 : pointer.y, ease);
    camera.position.copy(from); camera.position.x += pointer.sx * .5 * first; camera.lookAt(aim);

    const idle = calm ? .35 : time;
    // The pass: close to you, then in front of the door, then over to the copycat
    const near = tall ? [0, 2.35, 2] : [1.05, 3.95, 2.2], scale = tall ? .74 : 1;
    const walk = smooth(.6, .74, shown), stand = tall ? [.1, 2.3, 1] : [-.6, 2.5, 1];
    card.position.set(mix(near[0], stand[0], first) + walk * 15, mix(near[1], stand[1], first) + Math.sin(idle * .9) * .07, mix(near[2], stand[2], first));
    card.rotation.set(mix(-.06, -.04, first) - pointer.sy * .22 + Math.sin(idle * .6) * .05, mix(-.38, .42, first) + pointer.sx * .5 + Math.sin(idle * .45) * .16 + walk * Math.PI * 2, mix(-.1, .04, first));
    card.scale.setScalar(mix(scale, .72, first));
    face.uniforms.lamp.value.set(4 + pointer.sx * 6 + card.position.x, 7 + pointer.sy * 4, 9);
    for (const skin of [rear, ...answers.map((x) => x.skin)]) skin.uniforms.lamp.value.copy(face.uniforms.lamp.value);

    doors.forEach(({ door }, i) => { door.position.y = i ? 0 : mix(-9.5, 0, smooth(.06, .25, shown)); door.visible = i ? shown > .5 : shown > .06; });
    answers.forEach(({ coin, skin }, i) => {
      const go = i ? smooth(.76, .86, shown) : smooth(.3, .4, shown), { x } = doors[i], bounce = i ? smooth(.87, .97, shown) : 0;
      spot.copy(card.position); spot.y += .4; spot.z += .25; target.set(x + 3.35, 2, -4 + 1.6 + .42);
      coin.visible = go > .001; coin.position.lerpVectors(spot, target, go); coin.position.y += Math.sin(go * Math.PI) * 1.5; coin.position.z += Math.sin(go * Math.PI) * 1.2;
      if (bounce) { coin.position.x += bounce * .35; coin.position.y = mix(2, .48, bounce * bounce) + Math.abs(Math.sin(bounce * Math.PI * 2)) * .35 * (1 - bounce); coin.position.z += bounce * 1.5; }
      coin.rotation.set(bounce * -1.1, Math.sin(go * Math.PI) * -.7, bounce * -.5); coin.scale.setScalar(Math.min(1, go * 6) * (i ? 1 : 1 - smooth(.4, .43, shown)) || .001);
      skin.uniforms.grey.value = i ? smooth(.84, .88, shown) : 0;
    });
    const yes = smooth(.4, .43, shown), no = smooth(.86, .88, shown), open = smooth(.43, .55, shown);
    doors[0].glass.material.color.copy(dark).lerp(green, yes); doors[0].sign[0].material.opacity = yes;
    doors[1].glass.material.color.copy(dark).lerp(red, no); doors[1].sign[1].material.opacity = no;
    doors[0].leaves.forEach((leaf, i) => { const s = i ? 1 : -1; leaf.position.x = s * (.97 + open * 1.72); leaf.position.z = -.12 * open; leaf.scale.x = 1 - open * .18; });
    doors[1].leaves.forEach((leaf, i) => { leaf.position.x = (i ? 1 : -1) * .97 + (calm ? 0 : Math.sin(time * 60) * .02 * no * (1 - smooth(.88, .91, shown))); });
    doors[0].beyond.material.uniforms.time.value = time; glow.intensity = open * 90;
    renderer.render(scene, camera);
  }
  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - frame.offsetHeight));
    hero.dataset.part = progress < .07 ? "words" : progress < .28 ? "" : progress < .58 ? "door" : progress < .76 ? "" : "copycat";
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
