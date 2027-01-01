// The opening: a wall of the very same can. Scroll, and the cans sort themselves by what people paid.
// Drawn like a comic: ink outlines and printed dots, no soft light.
import * as THREE from "three";
import { motionButton, runScene } from "../../../sites/world/loop.mjs";

const LABEL = 0xffd800, INK = 0x111111, FONT = '"Archivo Variable", system-ui, sans-serif';
const COUNTS = [2, 4, 6, 9, 10, 8, 6, 4, 3, 3, 1], YOURS = 9, STEP = 1.16, CAN = 1.13;
const SHELF = { columns: 7, rows: 8, across: 1.14, up: 1.82 };
const TOTAL = COUNTS.reduce((a, b) => a + b);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

function picture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}
const wide = (c, size, weight = 850) => { c.font = `${weight} ${size}px ${FONT}`; if ("fontStretch" in c) c.fontStretch = "condensed"; };

// The label goes round the can twice. The price on it is always covered.
function canLabel(yours) {
  return picture(2048, 660, (c) => {
    for (const x of [0, 1024]) {
      c.save(); c.translate(x, 0);
      c.fillStyle = yours ? "#e4002b" : "#fff"; c.fillRect(0, 0, 1024, 660);
      c.fillStyle = "#111"; c.fillRect(0, 418, 1024, 242);
      c.textAlign = "center"; c.textBaseline = "alphabetic";
      c.fillStyle = yours ? "#fff" : "#111"; wide(c, 232); c.fillText(yours ? "Yours" : "Same", 512, 295, 540);
      c.fillStyle = "#ffd800"; c.fillRect(312, 462, 400, 142);
      c.fillStyle = "#111"; wide(c, 104, 800); c.textAlign = "left"; c.fillText("$", 340, 570);
      c.fillRect(414, 505, 264, 58);
      c.restore();
    }
  });
}

const DOTS = /* glsl */`
  uniform vec3 color; uniform sampler2D map; uniform float useMap, dot;
  varying vec2 vUv; varying vec3 vNormal2;
  void main() {
    vec3 paint = useMap > .5 ? texture2D(map, vUv).rgb : color;
    float light = dot2(normalize(vNormal2));
    vec2 cell = mat2(.7071, -.7071, .7071, .7071) * gl_FragCoord.xy / dot;
    float spot = length(fract(cell) - .5);
    float size = clamp((.5 - light) * .95, 0., .62);
    float ink = 1. - smoothstep(size - .09, size + .09, spot);
    if (size < .04) ink = 0.;
    gl_FragColor = vec4(mix(paint, paint * .2, ink * .85), 1.);
  }`.replace("void main", "float dot2(vec3 n) { return n.x * -.5 + n.y * .45 + n.z * .74; }\n  void main");
const VERTEX = /* glsl */`
  uniform float grow; varying vec2 vUv; varying vec3 vNormal2;
  void main() {
    vUv = uv;
    mat4 place = modelMatrix;
    #ifdef USE_INSTANCING
      place = modelMatrix * instanceMatrix;
    #endif
    vNormal2 = mat3(place) * normal;
    gl_Position = projectionMatrix * viewMatrix * place * vec4(position + normal * grow, 1.);
  }`;
const dot = { value: 7 };
const comic = ({ color = 0xffffff, map = null }) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: DOTS, uniforms: { color: { value: new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace) }, map: { value: map }, useMap: { value: map ? 1 : 0 }, dot, grow: { value: 0 } } });
const outline = (grow) => new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: VERTEX, fragmentShader: "void main() { gl_FragColor = vec4(.067, .067, .067, 1.); }", uniforms: { grow: { value: grow } } });

export async function openCans(hero) {
  const canvas = hero.querySelector(".scene"), stage = hero.querySelector(".stage");
  await document.fonts.load(`850 40px "Archivo Variable"`);
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(LABEL, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the colours are mixed as they are printed
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .5, 120);

  // The wall behind takes one flat shadow.
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(-6, 15, 13); sun.target.position.set(0, 7, 0); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  scene.add(sun, sun.target);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: new THREE.Color().setHex(0xf0b400, THREE.LinearSRGBColorSpace), opacity: 1 }));
  wall.position.set(0, 7, -.85); wall.receiveShadow = true; scene.add(wall);

  // Cans
  const ring = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), small ? 28 : 40);
  const tin = ring([[.001, -.5], [.4, -.5], [.47, -.545], [.49, -.53], [.49, -.47], [.455, -.44], [.455, .44], [.49, .47], [.49, .53], [.47, .545], [.43, .5], [.001, .5]]);
  const sleeve = new THREE.CylinderGeometry(.468, .468, .84, small ? 28 : 40, 1, true).rotateY(-Math.PI / 2);
  const hull = ring([[.001, -.545], [.49, -.545], [.49, .545], [.001, .545]]);
  const layers = [[tin, comic({ color: 0xf1eee6 }), TOTAL], [hull, outline(.035), TOTAL], [sleeve, comic({ map: canLabel(false) }), TOTAL - 1], [sleeve, comic({ map: canLabel(true) }), 1]]
    .map(([shape, paint, count]) => { const mesh = new THREE.InstancedMesh(shape, paint, count); mesh.frustumCulled = false; scene.add(mesh); return mesh; });
  layers[0].castShadow = true;

  // A shelf board with its row of price tags
  const boxes = new THREE.BoxGeometry(1, 1, 1);
  function board(width, tags, gap) {
    const group = new THREE.Group();
    const part = (w, h, d, x, y, z, paint) => {
      const mesh = new THREE.Mesh(boxes, paint); mesh.scale.set(w, h, d); mesh.position.set(x, y, z); mesh.castShadow = true;
      const line = new THREE.Mesh(boxes, outline(0)); line.scale.set(w + .07, h + .07, d + .07); line.position.copy(mesh.position);
      group.add(mesh, line);
    };
    part(width, .13, 1.15, 0, -.065, 0, comic({ color: 0xffffff }));
    part(width, .36, .06, 0, -.17, .6, comic({ color: 0xe4002b }));
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(width, .36), new THREE.MeshBasicMaterial({ transparent: true, map: picture(2048, Math.round(2048 * .36 / width), (c, w, h) => {
      const unit = w / width;
      tags.forEach((text, i) => {
        const x = w / 2 + (i - (tags.length - 1) / 2) * gap * unit, half = gap * .41 * unit;
        c.fillStyle = "#fff"; c.fillRect(x - half, h * .12, half * 2, h * .76);
        c.fillStyle = "#111";
        if (text) { wide(c, h * .68, 800); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, h * .54, half * 1.9); } else c.fillRect(x - half * .6, h * .36, half * 1.2, h * .28);
      });
    }) }));
    strip.position.set(0, -.17, .635); group.add(strip);
    scene.add(group);
    return group;
  }
  const shelves = Array.from({ length: SHELF.rows }, () => board(SHELF.columns * SHELF.across + .3, Array(SHELF.columns).fill(""), SHELF.across));
  const chart = board(COUNTS.length * STEP + .3, COUNTS.map((_, i) => `$${(4 + i / 10).toFixed(2)}${i === COUNTS.length - 1 ? "+" : ""}`), STEP);

  // Where each can starts and where it ends. Yours is the last one, on top of a dear column.
  const r = random(29), ends = COUNTS.flatMap((count, bar) => Array.from({ length: count }, (_, high) => ({ bar, high })));
  const mine = ends.findLastIndex(({ bar }) => bar === YOURS);
  const places = Array.from({ length: TOTAL }, (_, i) => [i % SHELF.columns, Math.floor(i / SHELF.columns)]);
  const special = small ? 3 + 6 * SHELF.columns : 2 + 4 * SHELF.columns;
  const order = places.map((_, i) => i).filter((i) => i !== special).sort(() => r() - .5);
  const cans = ends.map((end, i) => {
    const [column, row] = places[i === mine ? special : order.pop()];
    const leave = i === mine ? .34 : .2 + r() * .2, land = i === mine ? .84 : .5 + end.high * .026 + r() * .03;
    return { start: new THREE.Vector3((column - (SHELF.columns - 1) / 2) * SHELF.across, row * SHELF.up + .55, 0), end: new THREE.Vector3((end.bar - (COUNTS.length - 1) / 2) * STEP, 1 + .55 + end.high * CAN, 0), leave, land,
      out: 2 + r() * 5, wander: (r() - .4) * 6, rise: (r() - .5) * 4, spin: [Math.round((r() - .5) * 4) * Math.PI * 2, Math.round((r() - .5) * 3) * Math.PI * 2], turn: (r() - .5) * .5, phase: r() * 60, near: 0, mine: i === mine };
  });
  cans.push(...cans.splice(mine, 1));

  const pointer = new THREE.Vector2(9, 9), ray = new THREE.Raycaster(), near = new THREE.Vector3(), o = new THREE.Object3D();
  const from = new THREE.Vector3(), aim = new THREE.Vector3(), part = new THREE.Vector3();
  let progress = 0, shown = 0, player;
  function size(w, h, ratio) {
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    dot.value = (w < 700 ? 5 : 6) * ratio;
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function draw(dt, time) {
    const calm = player?.still ?? true, tall = camera.aspect < 1;
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    const first = smooth(.08, .42, shown), second = smooth(.46, .8, shown);
    // How far back the chart needs us, whatever the shape of the window
    const back = Math.max(15.2, (COUNTS.length * STEP + 1.2) / camera.aspect) / (2 * Math.tan(Math.PI / 12));
    const views = tall
      ? [[[-4, 17, 33], [0, 15.9, 0]], [[2, 9, 30], [0, 7.5, 0]], [[0, 8, back], [0, 8.4, 0]]]
      : [[[-10, 9.4, 17.5], [-4, 7.9, 0]], [[1, 7, 21], [-3.6, 7.4, 0]], [[-2, 7.2, back], [-.6, 6.9, 0]]];
    from.fromArray(views[0][0]).lerp(part.fromArray(views[1][0]), first).lerp(part.fromArray(views[2][0]), second);
    aim.fromArray(views[0][1]).lerp(part.fromArray(views[1][1]), first).lerp(part.fromArray(views[2][1]), second);
    camera.position.copy(from);
    if (!calm) { camera.position.x += Math.sin(time * .3) * .35; camera.position.y += Math.sin(time * .41) * .15; }
    camera.lookAt(aim); camera.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);

    shelves.forEach((shelf, row) => { const gone = smooth(.2 + row * .012, .46 + row * .012, shown); shelf.position.set(0, row * SHELF.up - gone * gone * 24, 0); shelf.rotation.z = gone * (row % 2 ? .3 : -.3); shelf.visible = gone < 1; });
    chart.position.y = mix(-9, 1, smooth(.36, .52, shown)); chart.visible = shown > .36;

    let index = 0;
    cans.forEach((can, i) => {
      const u = smooth(can.leave, can.land, shown), arc = Math.sin(u * Math.PI);
      o.position.lerpVectors(can.start, can.end, u);
      ray.ray.closestPointToPoint(o.position, near);
      const close = calm ? 0 : clamp(1 - near.distanceTo(o.position) / 1.5);
      can.near = mix(can.near, close, calm ? 1 : 1 - Math.exp(-9 * dt));
      const idle = calm ? 0 : Math.max(0, Math.sin(time * 1.1 + can.phase)) ** 40 * (1 - arc);
      o.position.x += arc * can.wander; o.position.y += arc * can.rise + idle * .16; o.position.z += arc * can.out + can.near * .75;
      o.rotation.set(can.spin[0] * u, can.turn * (1 - u) + can.spin[1] * u + can.near * .5 + (calm ? 0 : Math.sin(time * 2 + can.phase) * idle * .5), 0);
      const bounce = clamp((shown - can.land) / .035), squash = bounce > 0 && bounce < 1 ? Math.sin(bounce * Math.PI) * .12 : 0;
      o.scale.set(1 + squash, 1 - squash, 1 + squash).multiplyScalar(can.mine ? 1 + arc * .25 : 1);
      o.updateMatrix();
      layers[0].setMatrixAt(i, o.matrix); layers[1].setMatrixAt(i, o.matrix);
      if (can.mine) layers[3].setMatrixAt(0, o.matrix); else layers[2].setMatrixAt(index++, o.matrix);
    });
    for (const mesh of layers) mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - stage.offsetHeight));
    hero.dataset.part = progress < .1 ? "words" : progress < .24 ? "" : progress < .48 ? "same" : progress < .78 ? "" : "sorted";
    player?.repaint();
  }
  follow();
  shown = progress;
  player = runScene({ canvas, watch: stage, size, draw, maxRatio: small ? 2 : 1.75, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  addEventListener("scroll", follow, { passive: true });
  addEventListener("pointermove", (event) => { if (event.pointerType !== "touch") pointer.set(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2); }, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); document.documentElement.classList.remove("has-3d"); });
  motionButton(hero.querySelector(".motion"), player);
  hero.classList.add("ready");
}
