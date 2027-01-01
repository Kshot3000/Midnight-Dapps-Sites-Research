// The opening: an auction room. The curtain parts on the lot, bidders raise sealed paddles,
// and when the gavel falls only the winning one turns around.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { motionButton, runScene } from "../../../sites/world/loop.mjs";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const DARK = 0x1a0508, FONT = '"Bodoni Moda Variable", Georgia, serif';

function picture(width, height, draw) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

// Half a curtain. Opening it gathers the cloth, so the folds get deeper and closer together.
function curtain(side, material) {
  const across = 150, down = 10, tall = 17, full = 15;
  const geometry = new THREE.PlaneGeometry(1, 1, across, down), at = geometry.attributes.position;
  if (side < 0) { const order = geometry.index.array; for (let i = 0; i < order.length; i += 3) [order[i], order[i + 1]] = [order[i + 1], order[i]]; }   // mirrored, so turn the faces back to the room
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = mesh.castShadow = true; mesh.frustumCulled = false;
  let was = -1;
  mesh.userData.open = (open, sway) => {
    const now = open + sway * .0001;
    if (now === was) return;
    was = now;
    for (let j = 0, n = 0; j <= down; j++) {
      const v = j / down, y = (1 - v) * tall - .02;
      for (let i = 0; i <= across; i++, n++) {
        const u = i / across;                                   // 0 in the middle of the stage, 1 at the far edge
        const gather = mix(1, .24, open), hem = Math.sin(v * Math.PI * .5) * open * 1.1;
        const x = full * (1 - gather) - hem * (1 - u) + u * full * gather - .12;
        const fold = u * full * 4.4;
        const z = (Math.sin(fold) * .5 + Math.sin(fold * .5 + 1.3) * .28) * mix(.46, .66, open) * (.55 + v * .45) + Math.sin(u * 9 + sway) * .05 * v;
        at.setXYZ(n, side * x, y, z);
      }
    }
    at.needsUpdate = true; geometry.computeVertexNormals();
  };
  return mesh;
}

export async function openStage(hero) {
  const canvas = hero.querySelector(".scene"), frame = hero.querySelector(".frame");
  await document.fonts.load(`700 40px "Bodoni Moda Variable"`);
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .3, 90);
  scene.background = new THREE.Color(DARK); scene.fog = new THREE.Fog(DARK, 16, 44);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .16; studio.dispose();
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };

  scene.add(new THREE.HemisphereLight(0xffb199, 0x2a0509, .5));
  const spot = new THREE.SpotLight(0xffe2bd, 900, 60, .2, .55, 1.7); spot.position.set(-7, 15, 17);
  spot.castShadow = true; spot.shadow.mapSize.setScalar(small ? 1024 : 2048); spot.shadow.bias = -.0004; spot.shadow.normalBias = .03; spot.shadow.camera.near = 4;
  scene.add(spot, spot.target);
  const rim = new THREE.SpotLight(0xff7a5c, 0, 40, .5, .8, 1.6); rim.position.set(8, 9, -9); rim.target.position.set(1, 2.6, -2.4); scene.add(rim, rim.target);
  const desk = new THREE.PointLight(0xffc98f, 26, 11, 1.7); scene.add(desk);

  const velvet = new THREE.MeshPhysicalMaterial({ color: 0x8f111b, roughness: .82, sheen: 1, sheenColor: 0xff5a4e, sheenRoughness: .42, side: THREE.DoubleSide, envMapIntensity: .4 });
  const halves = [-1, 1].map((side) => curtain(side, velvet)); scene.add(...halves);
  const wood = new THREE.MeshPhysicalMaterial({ color: 0x4a1c10, roughness: .38, clearcoat: .7, clearcoatRoughness: .25, envMapIntensity: 2.4 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a44d, roughness: .26, metalness: 1, envMapIntensity: 7 });
  put(new THREE.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a130d, roughness: .5, envMapIntensity: .8 }), 0, 0, -8).castShadow = false;
  put(new THREE.PlaneGeometry(60, 26), new THREE.MeshStandardMaterial({ color: 0x2b0a0d, roughness: 1 }), 0, 10, -8).castShadow = false;

  // The lot: a piece of obsidian on a plinth
  const lot = new THREE.Group(); scene.add(lot);
  put(new THREE.CylinderGeometry(1.15, 1.25, .2, 48), wood, 0, .1, 0, lot); put(new THREE.CylinderGeometry(.82, .9, 1.5, 48), velvet, 0, .95, 0, lot); put(new THREE.CylinderGeometry(1.02, 1.02, .16, 48), wood, 0, 1.76, 0, lot); put(new THREE.TorusGeometry(1.02, .035, 10, 64).rotateX(Math.PI / 2), brass, 0, 1.76, 0, lot);
  const r = random(7), rock = new THREE.IcosahedronGeometry(1, 2), spots = rock.attributes.position, seen = new Map();
  for (let i = 0; i < spots.count; i++) {
    const key = [spots.getX(i), spots.getY(i), spots.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!seen.has(key)) seen.set(key, .76 + r() * .38);
    const s = seen.get(key); spots.setXYZ(i, spots.getX(i) * s * .86, spots.getY(i) * s * 1.3, spots.getZ(i) * s * .8);
  }
  rock.computeVertexNormals();
  const stone = put(rock, new THREE.MeshPhysicalMaterial({ color: 0x0c0a14, roughness: .1, metalness: .25, clearcoat: 1, clearcoatRoughness: .06, flatShading: true, iridescence: .7, iridescenceIOR: 1.6, envMapIntensity: 9 }), 0, 3.02, 0, lot);
  const card = put(new RoundedBoxGeometry(.9, .5, .03, 2, .01), new THREE.MeshStandardMaterial({ roughness: .8, map: picture(450, 250, (c) => { c.fillStyle = "#f4ead8"; c.fillRect(0, 0, 450, 250); c.fillStyle = "#3a0d12"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 128px ${FONT}`; c.fillText("Lot 1", 225, 132); }) }), 0, 1.16, 1, lot); card.rotation.x = -.12;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.35, 2.5, 15, 40, 1, true).translate(0, -7.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 } },
    vertexShader: "varying float d, e; void main() { d = -position.y / 15.; vec4 p = modelViewMatrix * vec4(position, 1.); e = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * p; }",
    fragmentShader: "uniform float on; varying float d, e; void main() { gl_FragColor = vec4(1., .78, .55, on * .17 * pow(e, 1.6) * (1. - d * .75)); }" })); scene.add(beam);
  const specks = new Float32Array(150 * 3); for (let i = 0; i < 150; i++) specks.set([(r() - .5) * 15, r() * 9, r() * 9 - 2], i * 3);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(specks, 3)), new THREE.PointsMaterial({ color: 0xffcf9a, size: .035, transparent: true, opacity: .5, depthWrite: false })); scene.add(dust);

  // The auctioneer's desk and the gavel
  const table = new THREE.Group(); scene.add(table);
  put(new RoundedBoxGeometry(5, 1.2, 2, 4, .09), wood, .9, -.6, 0, table); put(new RoundedBoxGeometry(5.1, .1, 2.1, 3, .04), brass, .9, -.24, 0, table);
  put(new THREE.CylinderGeometry(.58, .64, .2, 48), wood, 0, .1, .1, table); put(new THREE.TorusGeometry(.6, .03, 10, 56).rotateX(Math.PI / 2), brass, 0, .1, .1, table);
  const pivot = new THREE.Group(); pivot.position.set(1.75, .42, .1); table.add(pivot);
  const gavel = new THREE.Group(); gavel.position.set(-1.75, 0, 0); pivot.add(gavel);
  const turned = (points) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 44);
  put(turned([[.001, -.62], [.3, -.62], [.36, -.56], [.36, -.42], [.31, -.38], [.31, -.33], [.27, -.28], [.29, 0], [.27, .28], [.31, .33], [.31, .38], [.36, .42], [.36, .56], [.3, .62], [.001, .62]]), wood, 0, .3, 0, gavel);
  for (const y of [-.35, .35]) put(new THREE.TorusGeometry(.318, .028, 10, 48).rotateX(Math.PI / 2), brass, 0, .3 + y, 0, gavel);
  put(turned([[.001, 0], [.075, 0], [.07, .5], [.09, 1.2], [.13, 1.75], [.1, 1.95], [.12, 2.05], [.001, 2.13]]).rotateZ(-Math.PI / 2), wood, .24, .3, 0, gavel);

  // Paddles: sealed in front, and only one has a number worth reading
  const shape = new THREE.Shape(); shape.absarc(0, 0, .47, 0, Math.PI * 2);
  const disc = new THREE.ExtrudeGeometry(shape, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, curveSegments: 40 }).translate(0, 0, -.025);
  const plate = new THREE.CircleGeometry(.46, 44), cream = new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: .7 });
  const face = (draw) => new THREE.MeshStandardMaterial({ roughness: .65, map: picture(512, 512, (c) => { c.fillStyle = "#f4ead8"; c.fillRect(0, 0, 512, 512); c.strokeStyle = "#7c131c"; c.lineWidth = 12; c.beginPath(); c.arc(256, 256, 226, 0, 7); c.stroke(); draw(c); }) });
  const sealed = face((c) => { c.fillStyle = "#7c131c"; c.beginPath(); for (let a = 0; a < 6.29; a += .05) { const q = 118 + Math.sin(a * 11) * 5 + Math.sin(a * 5 + 1) * 6; c.lineTo(256 + Math.cos(a) * q, 256 + Math.sin(a) * q); } c.fill(); c.strokeStyle = "#a92630"; c.lineWidth = 9; c.beginPath(); c.arc(256, 256, 84, 0, 7); c.stroke(); c.fillStyle = "#4e0910"; c.beginPath(); c.arc(256, 238, 25, 0, 7); c.fill(); c.beginPath(); c.moveTo(244, 250); c.lineTo(268, 250); c.lineTo(278, 306); c.lineTo(234, 306); c.fill(); });
  const won = face((c) => { c.fillStyle = "#200407"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `800 250px ${FONT}`; c.fillText("92", 256, 262); });
  const count = small ? 9 : 12, winner = small ? 5 : 7;
  const paddles = Array.from({ length: count }, (_, i) => {
    const group = new THREE.Group(); scene.add(group);
    put(disc, cream, 0, 0, 0, group); put(plate, sealed, 0, 0, .043, group).castShadow = false; const back = put(plate, i === winner ? won : sealed, 0, 0, -.043, group); back.rotation.y = Math.PI; back.castShadow = false;
    put(new THREE.CylinderGeometry(.05, .065, 1.9, 14), wood, 0, -1.4, 0, group);
    const row = i % 2;
    return { group, x: (i / (count - 1) - .5) * 2, row, top: .15 + r() * .55 + row * .55, tilt: (r() - .5) * .3, up: .28 + r() * .2, phase: r() * 7, win: i === winner };
  });

  const pointer = { x: .5, y: .12, sx: .5, sy: .12 }, hit = new THREE.Vector3();
  let progress = 0, shown = 0, player;
  function size(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function draw(dt, time) {
    const calm = player?.still ?? true, tall = camera.aspect < 1;
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    const open = smooth(.07, .34, shown), end = smooth(.56, .7, shown), fall = smooth(.755, .775, shown);
    const shake = calm ? 0 : Math.exp(-Math.max(0, shown - .775) * 60) * (shown > .775 ? 1 : 0);
    const far = tall ? 25 : mix(13.6, 12.4, open), height = tall ? 5.5 : 2.75;
    camera.position.set(calm ? 0 : Math.sin(time * .2) * .2, height + Math.sin(time * 70) * shake * .05, far);
    camera.lookAt(0, height + (tall ? 0 : .1), 0); camera.updateMatrixWorld();

    halves[0].userData.open(open, calm ? 0 : time * .7); halves[1].userData.open(open, calm ? 0 : time * .7 + 2);

    // The spotlight follows you over the curtain, then finds the lot, then the winner
    const ease = calm ? 1 : 1 - Math.exp(-4 * dt);
    pointer.sx = mix(pointer.sx, calm ? .5 : pointer.x, ease); pointer.sy = mix(pointer.sy, calm ? .12 : pointer.y, ease);
    hit.set(pointer.sx, pointer.sy, .5).unproject(camera).sub(camera.position); hit.multiplyScalar(-camera.position.z / hit.z).add(camera.position);
    const place = tall ? 0 : 1.1, champion = paddles[winner];
    spot.target.position.copy(hit).lerp(lot.position, smooth(.1, .3, shown)); spot.target.position.y = mix(hit.y, tall ? 3.2 : 2.4, smooth(.1, .3, shown));
    spot.target.position.lerp(champion.group.position, smooth(.775, .82, shown));
    spot.angle = mix(tall ? .24 : .17, .17, open) * mix(1, .6, smooth(.775, .82, shown)); spot.intensity = mix(1150, 900, open) * mix(1, .8, smooth(.775, .82, shown));
    lot.position.set(place, tall ? .8 : 0, -2.4); lot.scale.setScalar(tall ? 1.25 : 1.06); stone.rotation.y = time * .25 + shown * 5; stone.position.y = 3.02 + (calm ? 0 : Math.sin(time * .8) * .04);
    beam.position.set(place - 2.2, 15, -1); beam.rotation.z = .16; beam.rotation.x = .09; beam.material.uniforms.on.value = open * (1 - smooth(.775, .82, shown) * .8); rim.intensity = open * 260;
    dust.position.y = (time * .05) % 1; dust.material.opacity = .15 + open * .4;

    // The gavel waits, lifts and falls
    table.position.set(tall ? .55 : 2.05, tall ? .6 : .66, 5); table.scale.setScalar(tall ? .9 : .8);
    desk.position.set(table.position.x - 1.4, table.position.y + 2.4, 7.6);
    pivot.rotation.z = -(.07 + smooth(.64, .74, shown) * .78 * (1 - fall * fall) + (calm ? 0 : Math.sin(time * .9) * .008)); pivot.rotation.y = -.35;

    const spread = tall ? 2.05 : 3.35, shift = tall ? -.1 : -1.05;
    for (const p of paddles) {
      const raise = smooth(p.up, p.up + .09, shown), drop = p.win ? 0 : smooth(.78, .86, shown), turn = p.win ? smooth(.79, .87, shown) : 0;
      const base = tall ? 1.7 : .7, wave = calm ? 0 : Math.sin(time * 1.3 + p.phase);
      p.group.visible = raise > 0 && drop < 1;
      p.group.position.set(mix(shift + p.x * spread, tall ? -.7 : -.75, turn), base - 2.4 + raise * (2.4 + p.top) + wave * .035 - drop * 3.2 + turn * (tall ? 1.1 : .72), mix((tall ? 3.3 : 5.1) - p.row * .9, 6.6, turn));
      p.group.rotation.set(0, turn * Math.PI + wave * .1 * (1 - turn), p.tilt * (1 - turn) + wave * .03); p.group.scale.setScalar(mix(1, tall ? 2.1 : 1.25, turn));
    }
    renderer.render(scene, camera);
  }
  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - frame.offsetHeight));
    hero.dataset.part = progress < .07 ? "words" : progress < .36 ? "" : progress < .64 ? "sealed" : progress < .84 ? "" : "sold";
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
