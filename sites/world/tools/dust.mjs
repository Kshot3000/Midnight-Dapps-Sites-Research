// The DUST planner's opening: a black moon is NIGHT. Gold dust rises off it, fills a jar, and is spent,
// while the moon itself never gets any smaller.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clamp, mix, playOpening, random, smooth } from "../opening.mjs";

const DARK = 0x0d0906, GOLD = 0xffc15a, TALL = 4.2, WIDE = 1.28, TAU = Math.PI * 2;

export async function openScene(hero) {
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches, r = random(77);
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .5, 80); scene.background = new THREE.Color(DARK);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .12; studio.dispose();
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  const rim = new THREE.DirectionalLight(0xffc98a, 5); rim.position.set(6, 5, -5); const fill = new THREE.DirectionalLight(0xff9d5c, .5); fill.position.set(-6, 1, 5); scene.add(rim, fill);

  // The moon, with low craters
  const ball = new THREE.SphereGeometry(1.9, small ? 120 : 200, small ? 80 : 140), at = ball.attributes.position, p = new THREE.Vector3(), pits = Array.from({ length: 70 }, () => { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u); return { to: new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)), wide: .06 + Math.pow(r(), 3) * .34 }; });
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).normalize(); let high = Math.sin(p.x * 5 + p.y * 3) * .006 + Math.sin(p.z * 7 - p.y * 4) * .005;
    for (const { to, wide } of pits) { const d = p.distanceTo(to) / wide; if (d < 1.35) high += d < 1 ? -wide * .13 * (1 - d * d) + wide * .035 * d * d : wide * .035 * (1 - (d - 1) / .35); }
    p.multiplyScalar(1.9 * (1 + high)); at.setXYZ(i, p.x, p.y, p.z);
  }
  ball.computeVertexNormals();
  const moon = put(ball, new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: .62, metalness: .25, envMapIntensity: 1.6 }));
  const halo = put(new THREE.PlaneGeometry(13, 13), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "varying vec2 q; void main() { q = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 q; void main() { float d = length(q) * 2.; gl_FragColor = vec4(vec3(1., .5, .18) * pow(max(0., 1. - d), 2.6) * .5, 1.); }" }), 0, 0, -2.4);

  // The jar, with a mark for each day
  const jar = new THREE.Group(); scene.add(jar);
  const wall = new THREE.SplineCurve([[.001, 0], [WIDE - .12, 0], [WIDE + .06, .14], [WIDE + .06, TALL - .25], [WIDE - .1, TALL + .1], [WIDE - .12, TALL + .34], [WIDE + .02, TALL + .4]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(80);
  const glass = put(new THREE.LatheGeometry(wall, 80), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 } },
    vertexShader: "varying vec3 n, v; varying float h; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -m.xyz; h = position.y; gl_Position = projectionMatrix * m; }",
    fragmentShader: "uniform float on; varying vec3 n, v; varying float h; void main() { vec3 N = normalize(n); float rim = pow(1. - abs(dot(N, normalize(v))), 3.); float streak = smoothstep(.06, .0, abs(N.x + .62)) * .35 + smoothstep(.03, .0, abs(N.x - .74)) * .5; gl_FragColor = vec4(vec3(1., .84, .62) * (rim * .9 + streak * .5 + .012) * on, 1.); }" }), 0, 0, 0, jar); glass.renderOrder = 3;
  const ink = new THREE.MeshBasicMaterial({ color: 0xffdfae, transparent: true }), marks = [];
  for (let i = 1; i <= 7; i++) marks.push(put(new THREE.TorusGeometry(WIDE + .07, i === 7 ? .016 : .009, 6, 40, i === 7 ? 1.5 : .62).rotateZ(-.1).rotateX(Math.PI / 2), ink, 0, .1 + (TALL - .6) * i / 7, 0, jar));
  for (const mark of marks) mark.rotation.y = -1.2;

  // The dust. Each grain knows its orbit round the moon, its place in the jar, and when it leaves.
  const grains = small ? 24000 : 60000, orbit = new Float32Array(grains * 4), bed = new Float32Array(grains * 4);
  for (let i = 0; i < grains; i++) {
    const wild = r() < .22; orbit.set([r() * TAU, wild ? 1.95 + Math.pow(r(), 2) * 2.2 : 2.5 + Math.pow(r(), .7) * 1.7, wild ? (r() - .5) * 2.6 : (r() - .5) * .16, r()], i * 4);
    const a = r() * TAU, d = Math.sqrt(r()) * (WIDE - .1), h = r(); bed.set([Math.cos(a) * d, h, Math.sin(a) * d, r()], i * 4);
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(grains * 3), 3)); geometry.setAttribute("orbit", new THREE.BufferAttribute(orbit, 4)); geometry.setAttribute("bed", new THREE.BufferAttribute(bed, 4));
  const uniforms = { time: { value: 0 }, full: { value: 0 }, spent: { value: 0 }, moon: { value: new THREE.Vector3() }, jar: { value: new THREE.Vector3() }, size: { value: 1 }, away: { value: new THREE.Vector3() }, scale: { value: 1 } };
  const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: `attribute vec4 orbit, bed; uniform float time, full, spent, size, scale; uniform vec3 moon, jar, away; varying float glow; varying vec3 tint;
      void main() {
        float turn = orbit.x + time * .55 / pow(orbit.y, 1.5) * 2.2, tip = .34;
        vec3 ring = vec3(cos(turn) * orbit.y, orbit.z + sin(time * .5 + orbit.w * 40.) * .04, sin(turn) * orbit.y);
        ring.xy = mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * ring.xy; ring = moon + ring * scale;
        // the bottom of the jar fills first, and the top is spent first
        float go = clamp((full * 1.35 - bed.y) / .35 + (bed.w - .5) * .25, 0., 1.); go = go * go * (3. - 2. * go);
        vec3 rest = jar + vec3(bed.x, .1 + bed.y * ${(TALL - .6).toFixed(2)} + sin(bed.x * 3. + bed.z * 2.) * .05, bed.z) * scale;
        vec3 over = jar + vec3(bed.x * .35, ${(TALL + 1.5).toFixed(2)}, bed.z * .35) * scale;
        vec3 one = mix(ring, over, go), two = mix(over, rest, go); vec3 at = mix(one, two, go);
        float out_ = clamp((spent * 1.3 - (1. - bed.y)) / .3 + (bed.w - .5) * .2, 0., 1.);
        vec3 gone = vec3(rest.x, rest.y, rest.z) + away * out_ + vec3(sin(out_ * 5. + bed.w * 6.) * .35, out_ * (1.2 + bed.w * 1.1) + sin(out_ * 3.1) * .8, cos(out_ * 4. + bed.w * 9.) * .4);
        at = mix(at, gone, step(.0001, out_));
        float twinkle = pow(.5 + .5 * sin(time * (1.5 + orbit.w * 3.) + orbit.x * 30.), 6.);
        float still = smoothstep(.9, 1., go) * (1. - step(.0001, out_));
        glow = mix(.5, .34, still) * (.55 + twinkle * 1.5) * (1. - smoothstep(.55, 1., out_)); tint = mix(vec3(1., .46, .12), vec3(1., .86, .55), fract(bed.w * 7.));
        vec4 m = modelViewMatrix * vec4(at, 1.); gl_Position = projectionMatrix * m; gl_PointSize = size * (.55 + bed.w * bed.w * 1.5) * (1. + twinkle * .5) / -m.z;
      }`,
    fragmentShader: "varying float glow; varying vec3 tint; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(tint * glow * pow(1. - d, 1.4) * 1.5, 1.); }" }));
  dust.frustumCulled = false; scene.add(dust);
  const warm = new THREE.PointLight(GOLD, 0, 12, 1.6); scene.add(warm);

  function draw({ shown, time, calm, tall, pointer }) {
    const pour = smooth(.12, .56, shown), spend = smooth(.66, .97, shown), near = smooth(.08, .3, shown), scale = tall ? .78 : 1;
    moon.position.set(tall ? mix(.1, -.75, near) : mix(2.5, .75, near), tall ? mix(-1.9, .95, near) : mix(-.15, 1.15, near), mix(0, -1.6, near)); moon.scale.setScalar(scale * mix(1.05, .82, near)); moon.rotation.set(.2, .6 + shown * 1.2 + (calm ? 0 : time * .05), .1); halo.position.copy(moon.position).add(p.set(.5, .3, -2));
    jar.position.set(tall ? .55 : 3.55, mix(-9, tall ? -3.55 : -2.45, near), 0); jar.scale.setScalar(scale); glass.material.uniforms.on.value = near; ink.opacity = near * .9;
    uniforms.time.value = calm ? 8 : time + 8; uniforms.full.value = pour; uniforms.spent.value = spend * .62; uniforms.moon.value.copy(moon.position); uniforms.jar.value.copy(jar.position); uniforms.scale.value = scale * mix(1.05, .9, near) ; uniforms.away.value.set(tall ? -1.4 : -5.5, 1.6, 1.5);
    warm.position.copy(jar.position).y += 2.4; warm.position.z += 1.6; warm.intensity = 30 * pour;
    const far = 14.5 * (tall ? clamp(.5 / camera.aspect, .95, 1.25) : clamp(1.6 / camera.aspect, 1, 1.4)) * (tall ? 1.05 : 1);
    camera.position.set(pointer.x * .7, .3 + pointer.y * .4, far); camera.lookAt(0, tall ? .2 : 0, 0); uniforms.size.value = renderer.domElement.height * (small ? .032 : .028);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.07, "words"], [.26, ""], [.6, "make"], [.7, ""], [1, "spend"]] });
}
