// The opening: a ballot box cut like the picture on a banknote. Every shade is a set of ink lines
// that swell in the dark and thin out in the light. Ballots lock on their way in; only the totals come out.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { motionButton, runScene } from "../../../sites/world/loop.mjs";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const print = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
const INK = print(0x14382b), SHEET = print(0xf7fbf8), GOLD = print(0xf3e3ab), FONT = '"Libre Franklin Variable", system-ui, sans-serif';
const light = { value: new THREE.Vector3(-.5, .7, .6).normalize() };

const PLACE = /* glsl */`
  mat4 place = modelMatrix;
  #ifdef USE_INSTANCING
    place = modelMatrix * instanceMatrix;
  #endif
`;
function engraved(paper = SHEET, { lines = 15, round = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ink: { value: INK }, paper: { value: paper }, light, lines: { value: lines }, round: { value: round ? 1 : 0 } },
    vertexShader: `varying vec3 at, facing, flat1; void main() { ${PLACE}
      at = position; flat1 = normal; facing = mat3(place) * normal; gl_Position = projectionMatrix * viewMatrix * place * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`
      uniform vec3 ink, paper, light; uniform float lines, round; varying vec3 at, facing, flat1;
      void main() {
        vec3 n = normalize(facing), side = abs(flat1);
        float shade = .5 - .5 * dot(n, light);
        shade = clamp(pow(shade, .85) * 1.15 + .02, 0., 1.);
        float along = side.y > .6 && round < .5 ? at.z : at.y;
        float other = side.x > .6 ? at.z : at.x;
        float amount = smoothstep(.08, .8, shade) * .92;
        float drawn = 0.;
        float w = amount;
        float s1 = fwidth(along * lines);
        float d1 = abs(fract(along * lines + .06 * sin(other * 3.)) - .5) * 2.;
        drawn = mix(1. - smoothstep(w - s1 * 1.6, w + s1 * 1.6, d1), w, smoothstep(.3, .75, s1)) * step(.04, w);
        float cross = smoothstep(.42, .8, shade) * .6, diag = (at.x + at.y + at.z) * lines * .8;
        float s2 = fwidth(diag), d2 = abs(fract(diag) - .5) * 2.;
        drawn = max(drawn, mix(1. - smoothstep(cross - s2 * 1.6, cross + s2 * 1.6, d2), cross, smoothstep(.3, .75, s2)) * step(.04, cross));
        gl_FragColor = vec4(mix(paper, ink, clamp(drawn, 0., 1.)), 1.);
      }`,
  });
}
const contour = (grow) => new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ink: { value: INK }, grow: { value: grow } },
  vertexShader: `uniform float grow; void main() { ${PLACE} vec4 p = viewMatrix * place * vec4(position, 1.); vec3 n = normalize(mat3(viewMatrix) * mat3(place) * normal); p.xyz += n * grow * clamp(-p.z / 16., .5, 2.); gl_Position = projectionMatrix * p; }`,
  fragmentShader: "uniform vec3 ink; void main() { gl_FragColor = vec4(ink, 1.); }" });

function picture(width, height, draw) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas); texture.anisotropy = 8;
  return texture;
}
// Four ballots side by side: a yes, a no, an abstain, and a locked one that could be any of them.
const ballots = () => picture(2048, 712, (c) => {
  for (let k = 0; k < 4; k++) {
    c.save(); c.translate(k * 512, 0); c.beginPath(); c.rect(0, 0, 512, 712); c.clip();
    c.fillStyle = "#f7fbf8"; c.fillRect(0, 0, 512, 712); c.strokeStyle = c.fillStyle = "#14382b";
    if (k < 3) {
      c.lineWidth = 7; c.strokeRect(26, 26, 460, 660);
      c.font = `800 62px ${FONT}`; c.fillText("Ballot", 62, 122); c.fillRect(62, 148, 388, 7);
      ["Yes", "No", "Abstain"].forEach((text, i) => {
        const y = 200 + i * 155; c.font = `700 64px ${FONT}`; c.fillText(text, 62, y + 78); c.lineWidth = 7; c.strokeRect(344, y, 106, 106);
        if (i === k) { c.strokeStyle = "#b81f2a"; c.lineWidth = 19; c.lineCap = "round"; c.beginPath(); c.moveTo(360, y + 14); c.lineTo(436, y + 94); c.moveTo(438, y + 10); c.lineTo(356, y + 96); c.stroke(); c.strokeStyle = "#14382b"; c.lineCap = "butt"; }
      });
    } else {
      c.fillRect(0, 0, 512, 712); c.strokeStyle = "#8fc0a4"; c.lineWidth = 2.6;
      for (let j = 0; j < 34; j++) { c.beginPath(); for (let a = 0; a <= 360; a += 2) { const t = a * Math.PI / 180, r = 150 + 92 * Math.cos(9 * t + j * .36) * Math.cos(j * .09), x = 256 + r * Math.cos(t), y = 356 + r * 1.28 * Math.sin(t); a ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
      c.lineWidth = 7; c.strokeRect(26, 26, 460, 660);
      c.fillStyle = "#14382b"; c.beginPath(); c.arc(256, 356, 62, 0, 7); c.fill(); c.fillStyle = "#dcebe0"; c.beginPath(); c.roundRect(222, 346, 68, 52, 7); c.fill(); c.strokeStyle = "#dcebe0"; c.lineWidth = 11; c.beginPath(); c.arc(256, 344, 22, Math.PI, 0); c.stroke();
    }
    c.restore();
  }
});

export async function openEngraving(hero) {
  const canvas = hero.querySelector(".scene"), frame = hero.querySelector(".frame");
  await document.fonts.load(`800 40px "Libre Franklin Variable"`);
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0xdcebe0, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;      // printed colours, mixed as they are
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .5, 120);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene, edge = .035) => {
    const group = new THREE.Group(); group.position.set(x, y, z); parent.add(group);
    group.add(new THREE.Mesh(geometry, material)); if (edge) group.add(new THREE.Mesh(geometry, contour(edge)));
    return group;
  };
  const box = (w, h, d, r = .05) => new RoundedBoxGeometry(w, h, d, 3, r);

  // Guilloche: the turning rosette behind, as on a banknote
  const strands = small ? 26 : 40, turns = 720, at = [];
  for (let k = 0; k < strands; k++) for (let i = 0; i < turns; i++) at.push(i / turns, k / strands, 0, (i + 1) / turns, k / strands, 0);
  const rosette = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, ink: { value: print(0x2c6e54) }, open: { value: 0 } },
    vertexShader: /* glsl */`uniform float time, open; varying float fade;
      void main() { float a = position.x * 6.28318, k = position.y * 6.28318;
        float r = 3.7 + open * 1.3 + .95 * cos(12. * a + k + time * .11) + .62 * cos(7. * a - 2. * k - time * .07) + .5 * sin(k);
        fade = .5 + .5 * cos(k); a += time * .012;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(a) * r, sin(a) * r, 0., 1.); }`,
    fragmentShader: "uniform vec3 ink; varying float fade; void main() { gl_FragColor = vec4(ink, .2 + .22 * fade); }",
  }));
  rosette.position.set(0, 3.3, -4.5); rosette.frustumCulled = false; scene.add(rosette);

  // The plinth
  const stone = engraved(SHEET, { lines: 13 });
  put(box(6.6, .36, 5.2), stone, 0, -.18, 0); put(box(7.6, .4, 6.2), stone, 0, -.56, 0); put(box(8.8, .46, 7.4), stone, 0, -.99, 0);

  // The box: four walls on hinges, and a lid with a slot
  const S = { w: 4.4, h: 3.1, d: 3.1, t: .2 }, wood = engraved(SHEET, { lines: 17 }), iron = engraved(print(0xd5e6da), { lines: 26 }), brass = engraved(GOLD, { lines: 30, round: true });
  const hinge = (x, z) => { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); return g; };
  const front = hinge(0, S.d / 2), back = hinge(0, -S.d / 2), left = hinge(-S.w / 2, 0), right = hinge(S.w / 2, 0);
  for (const [wall, w, d] of [[front, S.w, S.t], [back, S.w, S.t], [left, S.t, S.d - S.t], [right, S.t, S.d - S.t]]) put(box(w, S.h, d), wood, 0, S.h / 2, 0, wall);
  for (const [wall, sign] of [[front, 1], [back, -1]]) {
    for (const x of [-1, 1]) put(box(.34, S.h + .02, .1, .03), iron, x * (S.w / 2 - .16), S.h / 2, sign * .12, wall);
    for (const y of [.18, S.h - .18]) put(box(S.w, .3, .1, .03), iron, 0, y, sign * .13, wall);
    for (const x of [-1, 1]) for (const y of [.18, 1.1, 2.0, S.h - .18]) put(new THREE.SphereGeometry(.07, 16, 12), brass, x * (S.w / 2 - .16), y, sign * .19, wall, .02);
  }
  const lid = new THREE.Group(); scene.add(lid);
  put(box(S.w + .34, .34, S.d + .34, .09), wood, 0, .17, 0, lid); put(box(2.5, .16, .72, .06), iron, 0, .41, 0, lid);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(2, .02, .2), new THREE.MeshBasicMaterial({ color: INK })); slot.position.set(0, .495, 0); lid.add(slot);

  // Three locks. Any two keys open the box.
  const keyShape = mergeGeometries([new THREE.TorusGeometry(.2, .06, 12, 28).translate(0, 0, 1.15), new THREE.CylinderGeometry(.045, .045, .95, 14).rotateX(Math.PI / 2).translate(0, 0, .5), new THREE.BoxGeometry(.06, .24, .09).translate(0, -.13, .1), new THREE.BoxGeometry(.06, .18, .09).translate(0, -.1, .27)].map((g) => g.index ? g.toNonIndexed() : g)).scale(1, 1, 1);
  const fittings = new THREE.Group(); front.add(fittings);
  const locks = [-1.15, 0, 1.15].map((x) => {
    put(new THREE.CylinderGeometry(.36, .36, .12, 36).rotateX(Math.PI / 2), brass, x, 1.62, .15, fittings);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(.085, 20), new THREE.MeshBasicMaterial({ color: INK })); hole.position.set(x, 1.67, .215); fittings.add(hole);
    const stem = new THREE.Mesh(new THREE.PlaneGeometry(.08, .22), hole.material); stem.position.set(x, 1.55, .215); fittings.add(stem);
    const key = put(keyShape, brass, x, 1.62, .2, fittings, .025); return key;
  });

  // What is inside: everybody's ADA, added up
  const coin = new THREE.CylinderGeometry(.6, .6, .15, small ? 36 : 52), heights = [21, 15, 7], many = heights.reduce((a, b) => a + b);
  const coins = [new THREE.InstancedMesh(coin, engraved(GOLD, { lines: 46 }), many), new THREE.InstancedMesh(coin, contour(.02), many)];
  for (const mesh of coins) { mesh.frustumCulled = false; scene.add(mesh); }
  const signs = ["Yes", "No", "Abstain"].map((text, i) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .42), new THREE.MeshBasicMaterial({ transparent: true, map: picture(520, 168, (c) => { c.fillStyle = "#14382b"; c.beginPath(); c.roundRect(0, 0, 520, 168, 18); c.fill(); c.fillStyle = "#f7fbf8"; c.font = `800 104px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 260, 90); }) }));
    sign.position.set((i - 1) * 1.45, .24, 1.05); sign.rotation.x = -.25; scene.add(sign); return sign;
  });

  // Ballots on their way in
  const count = small ? 15 : 19, sheet = new THREE.PlaneGeometry(1.08, 1.5, 6, 10);
  const state = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3); sheet.setAttribute("state", state);   // which vote, how locked, bend
  const papers = new THREE.InstancedMesh(sheet, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: ballots() }, light, ink: { value: INK } },
    vertexShader: /* glsl */`attribute vec3 state; varying vec2 vUv; varying vec3 about, facing;
      void main() { ${PLACE} vUv = uv; about = state; vec3 p = position; float b = state.z; p.z += b * (p.y * p.y * .35 + p.x * p.y * .18); facing = normalize(mat3(place) * vec3(0., -b * p.y * .7, 1.)); gl_Position = projectionMatrix * viewMatrix * place * vec4(p, 1.); }`,
    fragmentShader: /* glsl */`uniform sampler2D map; uniform vec3 light, ink; varying vec2 vUv; varying vec3 about, facing;
      void main() { bool behind = !gl_FrontFacing; vec2 uv = vUv; float locked = step(1. - about.y * 1.02, uv.y); if (behind) uv.x = 1. - uv.x;
        vec3 c = texture2D(map, vec2((mix(about.x, 3., locked) + clamp(uv.x, .004, .996)) / 4., uv.y)).rgb;
        if (behind && locked < .5) c = vec3(.93, .965, .94);
        float edge = abs(1. - about.y * 1.02 - uv.y); if (about.y > .01 && about.y < .98 && edge < .012) c = vec3(.72, .12, .165);
        vec3 n = normalize(facing) * (behind ? -1. : 1.); float shade = .5 - .5 * dot(n, light);
        float line = (uv.x + uv.y) * 46., s = fwidth(line), w = smoothstep(.35, 1., shade) * .6;
        c = mix(c, ink, (1. - smoothstep(w - s * 1.5, w + s * 1.5, abs(fract(line) - .5) * 2.)) * step(.05, w) * .8);
        gl_FragColor = vec4(c, 1.); }` }), count);
  papers.frustumCulled = false; scene.add(papers);
  const spline = (points) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal");
  const river = { wide: spline([[13, 10, -12], [7.5, 8.2, -3], [3.6, 5.5, 2.6], [-.9, 5.1, 2.2], [-1.3, 6, .5], [0, 5.6, 0], [0, 4.4, 0], [0, 2.2, 0]]), tall: spline([[7.4, 3.6, -3], [5, 4.3, 0], [2.5, 4.7, 1.6], [.4, 4.9, 1.2], [-.5, 5.3, .3], [0, 5, 0], [0, 4, 0], [0, 2.2, 0]]) };

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }, o = new THREE.Object3D(), from = new THREE.Vector3(), aim = new THREE.Vector3(), part = new THREE.Vector3();
  const views = {
    wide: [[[-7.4, 5.8, 17.6], [-3.7, 3.5, 0]], [[3.2, 5.2, 16], [-2.5, 3.7, 0]], [[-.6, 5.8, 17.5], [-3.5, 2.2, 0]]],
    tall: [[[-6, 9, 28], [0, 7.5, 0]], [[3.4, 5.9, 22], [0, 2.8, 0]], [[0, 7, 27], [0, 1.1, 0]]],
  };
  let progress = 0, shown = 0, player;
  function size(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function draw(dt, time) {
    const calm = player?.still ?? true, tall = camera.aspect < 1;
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    const [a, b, c] = views[tall ? "tall" : "wide"], first = smooth(.05, .36, shown), second = smooth(.52, .82, shown);
    from.fromArray(a[0]).lerp(part.fromArray(b[0]), first).lerp(part.fromArray(c[0]), second);
    aim.fromArray(a[1]).lerp(part.fromArray(b[1]), first).lerp(part.fromArray(c[1]), second);
    const ease = calm ? 1 : 1 - Math.exp(-4 * dt);
    pointer.sx = mix(pointer.sx, calm ? 0 : pointer.x, ease); pointer.sy = mix(pointer.sy, calm ? 0 : pointer.y, ease);
    camera.position.copy(from); camera.position.x += pointer.sx * .7; camera.position.y += pointer.sy * .3; camera.lookAt(aim);
    // The light follows the pointer, and every line swells or thins with it.
    light.value.set(-.55 + pointer.sx * 1.1 + (calm ? 0 : Math.sin(time * .3) * .18), .72 + pointer.sy * .35, .62).normalize();
    rosette.position.x = tall ? 0 : mix(2.4, 0, first); rosette.position.y = tall ? mix(1.4, 3.3, first) : 3.3; rosette.scale.setScalar(tall ? mix(.72, 1, first) : 1);
    rosette.material.uniforms.time.value = time + shown * 30; rosette.material.uniforms.open.value = second;

    const turn = [smooth(.56, .63, shown), 0, smooth(.6, .67, shown)], push = [smooth(.46, .56, shown), 0, smooth(.5, .6, shown)];
    locks.forEach((key, i) => { key.position.z = mix(2.4, .22, push[i]) + (i === 1 ? 1.2 * smooth(.5, .62, shown) : 0) + (calm ? 0 : Math.sin(time * 1.4 + i) * .07 * (1 - push[i])); key.rotation.z = turn[i] * Math.PI / 2; const there = smooth(.3, .4, shown); key.scale.setScalar(Math.max(.001, there)); key.visible = there > .001 && (i !== 1 || shown < .68); });

    const open = smooth(.68, .84, shown), fall = open * open * (Math.PI / 2 + .06);
    front.rotation.x = fall; fittings.visible = open < .9; back.rotation.x = -fall; left.rotation.z = fall; right.rotation.z = -fall;
    lid.position.set(0, S.h + smooth(.66, .86, shown) * 9, 0); lid.rotation.set(0, open * .5, open * .25); lid.visible = shown < .87;

    let index = 0;
    heights.forEach((high, pile) => { for (let i = 0; i < high; i++) {
      const up = smooth(.66 + i * .008, .74 + i * .008, shown);
      o.position.set((pile - 1) * 1.45 + Math.sin(i * 2.3 + pile) * .035, .09 + i * .165 + (1 - up) * (i > 15 ? -3 : 0), Math.cos(i * 1.7) * .035); o.rotation.set(0, i, 0); o.scale.setScalar(up || .001); o.updateMatrix();
      for (const mesh of coins) mesh.setMatrixAt(index, o.matrix); index++;
    } });
    for (const mesh of coins) { mesh.instanceMatrix.needsUpdate = true; mesh.visible = shown > .6; }
    signs.forEach((sign) => { const on = smooth(.84, .92, shown); sign.material.opacity = on; sign.visible = on > 0; sign.position.z = 1.05 + on * .15; });

    const curve = river[tall ? "tall" : "wide"], last = smooth(.36, .56, shown);
    for (let i = 0; i < count; i++) {
      const u = (i / count + time * .022 + shown * .9) % 1, on = u >= last && shown < .6 ? 1 : 0;
      curve.getPoint(u, o.position);
      const settle = smooth(.72, .86, u), sway = Math.sin(time * .9 + i * 1.7);
      o.position.y += sway * .09 * (1 - settle);
      o.rotation.set((-.25 + Math.sin(i * 3.1 + time * .5) * .22) * (1 - settle), (Math.sin(i * 1.9 + u * 7) * .55 - .1) * (1 - settle), (Math.sin(i * 2.7) * .35 + sway * .05) * (1 - settle));
      o.scale.setScalar(on * mix(1, .92, settle) * smooth(0, .06, u)); o.updateMatrix(); papers.setMatrixAt(i, o.matrix);
      state.setXYZ(i, [0, 1, 0, 2, 1, 0, 1][i % 7], smooth(.42, .58, u), (.45 + sway * .2) * (1 - settle));
    }
    papers.instanceMatrix.needsUpdate = state.needsUpdate = true;
    renderer.render(scene, camera);
  }
  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - frame.offsetHeight));
    hero.dataset.part = progress < .09 ? "words" : progress < .2 ? "" : progress < .42 ? "locked" : progress < .48 ? "" : progress < .68 ? "keys" : progress < .82 ? "" : "totals";
    player?.repaint();
  }
  follow();
  shown = progress;
  player = runScene({ canvas, watch: frame, size, draw, maxRatio: 2, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  addEventListener("scroll", follow, { passive: true });
  addEventListener("pointermove", (event) => { if (event.pointerType !== "touch") { pointer.x = event.clientX / innerWidth * 2 - 1; pointer.y = 1 - event.clientY / innerHeight * 2; } }, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); document.documentElement.classList.remove("has-3d"); });
  motionButton(hero.querySelector(".motion"), player);
  hero.classList.add("ready");
}
