// The night the hub lives in. Scrolling moves the camera along a line of objects standing in dark water.
import * as THREE from "three";
import { clamp, createStage, damp, lerp, random, smooth } from "./kit.mjs";
import { createHills, createSky, createSurroundings, createWater, RIPPLES } from "./sky.mjs";
import { createMaterials, objects } from "./objects.mjs";

const SPACING = 46;
// The coloured lamps should tint an object, not show up as a hot spot on its polish.
const part = "lights_fragment_begin", before = "getPointLightInfo( pointLight, geometryPosition, directLight );", call = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
const chunk = THREE.ShaderChunk[part], start = chunk.indexOf(before), spot = chunk.indexOf(call, start);
if (start > 0 && spot > 0) THREE.ShaderChunk[part] = chunk.slice(0, spot) + "{ vec3 keepSpecular = reflectedLight.directSpecular;\n#ifdef USE_CLEARCOAT\nvec3 keepCoat = clearcoatSpecularDirect;\n#endif\n" + call + "\nreflectedLight.directSpecular = mix(keepSpecular, reflectedLight.directSpecular, .06);\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect = keepCoat;\n#endif\n}" + chunk.slice(spot + call.length);
const moon = new THREE.Vector3(.2, .2, -1).normalize();
// Where the camera stands for each object: angle around it, distance, height, and the height it looks at.
const views = {
  "renters-pass": [-.42, 17, 2.1, 4.7], "veil-vote-cardano": [.3, 14.5, 2.9, 2.9], "signed-nobody": [.34, 14, 2.2, 3.3],
  underpaid: [-.2, 15.5, 2.6, 2.9], "same-price": [-.46, 16, 3, 3.4], nightpass: [.25, 13.5, 2.4, 3.5],
  "silent-gavel": [-.5, 15.5, 3.9, 2.1], veilvote: [-.1, 17.5, 2.7, 2.3], escrow: [-.42, 14.5, 2.4, 3.2],
  blackbox: [.12, 14.5, 4.6, 2.3], payroll: [.3, 14, 3.4, 2.9], eligibility: [-.34, 15.5, 1.7, 3.3],
  nightward: [.2, 14.5, 3, 3.1], rosca: [.15, 19, 6.2, 1.9],
};

export async function createWorld(canvas, { stops, still = false }) {
  await Promise.all([document.fonts.load('700 40px "Zalando Sans Expanded"')]).catch(() => {});
  const small = matchMedia("(max-width: 63.99rem), (pointer: coarse)").matches;
  const scene = new THREE.Scene();
  const fog = new THREE.Color(.015, .03, .066);
  scene.fog = new THREE.FogExp2(fog, .0095);
  const camera = new THREE.PerspectiveCamera(34, 1, .3, 2000);

  const { sky, uniforms: air } = createSky(moon);
  const hills = createHills(random(23));
  const water = createWater(small ? [384, 512] : [960, 600], moon);
  const wet = water.material.uniforms;
  scene.add(sky, hills, water);

  const moonlight = new THREE.DirectionalLight(new THREE.Color(.72, .82, 1), 3.4);
  const fill = new THREE.DirectionalLight(new THREE.Color(.5, .62, 1), 1.5);
  const lamps = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 26, 1.7));
  scene.add(moonlight, moonlight.target, fill, fill.target, ...lamps);

  const pointer = new THREE.Vector2(0, 0), eased = new THREE.Vector2(0, 0);
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  let ripple = 0, lastRipple = new THREE.Vector3(1e3, 0, 0);
  const drop = (x, z, strength) => { wet.ripples.value[ripple].set(x, z, wet.time.value, strength); ripple = (ripple + 1) % RIPPLES; };

  const stage = createStage(canvas, { scene, camera, small, update, bloom: small ? [.42, .6, .95] : [.5, .72, .95] });
  const materials = createMaterials(createSurroundings(stage.renderer));

  let x = -14;
  const exhibits = stops.map((name, i) => {
    const made = objects[name](materials);
    made.group.position.set(x, 0, -i * SPACING);
    // Put the next one behind and to the right of this one, clear of the words.
    const [angle, distance] = views[name];
    x += Math.sin(angle) * distance + Math.tan(.19 - angle) * (Math.cos(angle) * distance + SPACING);
    made.group.updateMatrixWorld(true);
    scene.add(made.group);
    // From far away only the light is seen.
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), color: made.hue, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    spark.position.copy(made.group.position).add(new THREE.Vector3(made.light[0], made.light[1] + .2, made.light[2]));
    scene.add(spark);
    return { ...made, spark, on: 0, view: views[name], home: made.group.position, hue: new THREE.Color(made.hue) };
  });

  const from = pose(), to = pose(), now = pose();
  function pose() { return { eye: new THREE.Vector3(), look: new THREE.Vector3() }; }
  function at(k, out) {
    const tall = camera.aspect < .9;
    if (k < 0) {
      out.eye.set(-4, tall ? 21 : 19, 78);
      out.look.set(out.eye.x + (tall ? 15 : -7), tall ? 16 : 27, -60);
    } else if (k >= exhibits.length) {
      const last = exhibits.at(-1).home;
      out.eye.set(last.x + 3, 15, last.z - 26);
      out.look.copy(out.eye).addScaledVector(moon, 100); out.look.y += 2;
    } else {
      const { view: [angle, distance, height, aim], home } = exhibits[k];
      const d = distance * (tall ? 1.16 : 1);
      out.eye.set(home.x + Math.sin(angle) * d, height * (tall ? 1.15 : 1), home.z + Math.cos(angle) * d);
      out.look.set(home.x, aim, home.z);
    }
  }
  let goal = -1, place = -1, pulse = 0, shade = 0, shadeGoal = 0, shift = 0;

  function update(dt, time) {
    place = still ? goal : damp(place, goal, 3.6, dt);
    const k = Math.floor(place), f = place - k, t = smooth(.12, .88, f);
    at(k, from); at(k + 1, to);
    now.eye.lerpVectors(from.eye, to.eye, t);
    now.look.lerpVectors(from.look, to.look, smooth(0, .8, t));
    // Swing wide, so the camera passes beside an object and not through it.
    const arc = Math.sin(t * Math.PI);
    if (k >= 0 && k < exhibits.length) { const side = to.eye.x >= exhibits[k].home.x ? 1 : -1; now.eye.x += side * arc * 9; now.eye.y += arc * 2.2; }
    eased.x = damp(eased.x, pointer.x, 2.5, dt); eased.y = damp(eased.y, pointer.y, 2.5, dt);
    camera.position.copy(now.eye);
    camera.position.x += eased.x * .9; camera.position.y = Math.max(.7, camera.position.y + eased.y * .45 + (still ? 0 : Math.sin(time * .35) * .07));
    camera.lookAt(now.look);
    if (!still) camera.rotateZ(-eased.x * .006);

    // Leave room for the words: left of the object on wide screens, under it on tall ones.
    const fov = lerp(34, 46, smooth(.95, .6, camera.aspect));
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const inside = smooth(-1, -.1, place) * (1 - smooth(exhibits.length - .9, exhibits.length, place));
    const w = canvas.clientWidth, h = canvas.clientHeight;
    shift = inside;
    if (w && h) { if (camera.aspect < .9) camera.setViewOffset(w, h, 0, h * .262 * shift, w, h); else camera.setViewOffset(w, h, -w * .205 * shift, 0, w, h); }

    air.time.value = wet.time.value = time;
    sky.position.copy(camera.position); hills.position.set(camera.position.x, 0, camera.position.z);
    water.position.set(camera.position.x, 0, camera.position.z);
    const trip = clamp((place + 1) / (exhibits.length + 1));
    air.size.value = lerp(lerp(camera.aspect < .9 ? .094 : .118, .07, smooth(0, .1, trip)), .2, smooth(.92, 1, trip));
    air.phase.value = lerp(-1.05, -.15, trip);

    const near = clamp(Math.round(place), 0, exhibits.length - 1);
    moonlight.target.position.copy(exhibits[near].home); moonlight.position.copy(exhibits[near].home).addScaledVector(moon, 60).add(new THREE.Vector3(0, 14, 0));
    fill.target.position.copy(exhibits[near].home); fill.position.copy(camera.position).add(new THREE.Vector3(-14, 9, 0));

    exhibits.forEach((e, i) => {
      const away = Math.abs(place - i);
      const distance = camera.position.distanceTo(e.home);
      e.group.visible = distance < (small ? 75 : 130) && e.home.z < camera.position.z + 16;
      const on = smooth(1.15, .35, away);
      e.on = still ? on : damp(e.on, on, 3, dt);
      const level = .12 + e.on * (.88 + Math.sin(time * 1.3 + i) * .04) + pulse * .4 * e.on;
      for (const { material, color } of e.lights) material.color.copy(color).multiplyScalar(level);
      const far = smooth(28, 60, distance);
      e.spark.visible = far > 0 && e.home.z < camera.position.z;
      e.spark.material.opacity = far * .9;
      e.spark.scale.setScalar(1.5 + distance * .021);
      if (e.group.visible) e.tick?.(still ? i * 2 + 1 : time, (x, z, s) => { if (e.on > .4) drop(e.home.x + x, e.home.z + z, s); }, level);
    });
    lamps.forEach((lamp, i) => {
      const e = exhibits[clamp(Math.floor(place) + i, 0, exhibits.length - 1)];
      lamp.color.copy(e.hue);
      lamp.position.set(e.light[0], e.light[1], e.light[2]).add(e.home);
      lamp.intensity = e.on * e.light[3] * 1.5;
    });
    shade = still ? shadeGoal : damp(shade, shadeGoal, 4, dt);
    pulse = damp(pulse, 0, 2, dt);
    stage.finish.uniforms.exposure.value = 1.12 * (1 - shade);
  }

  function touch(x, y, press = false) {
    pointer.set(x * 2 - 1, 1 - y * 2);
    if (still) return;
    ray.setFromCamera(pointer, camera);
    if (!ray.ray.intersectPlane(ground, hit) || hit.distanceTo(camera.position) > 90) return;
    if (press || hit.distanceTo(lastRipple) > 1.5) { drop(hit.x, hit.z, press ? 1 : .3); lastRipple.copy(hit); }
  }

  return {
    stage, camera, exhibits,
    // -1 is the opening view, 0 to n-1 are the objects, n is the sky.
    go(value, jump = false) { goal = clamp(value, -1, exhibits.length); if (jump) place = goal; },
    dim(value) { shadeGoal = value; },
    setStill(value) { still = value; },
    flash() { pulse = 1; },
    touch,
    settle(seconds = 3) { place = goal; shade = shadeGoal; for (const e of exhibits) e.on = 0; for (let i = 0; i < 30; i++) update(seconds / 30, i * seconds / 30); },
  };
}

let dotMap;
function dot() {
  if (dotMap) return dotMap;
  const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }), g = c.getContext("2d");
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, "#fff"); f.addColorStop(.09, "rgba(255,255,255,.95)"); f.addColorStop(.2, "rgba(255,255,255,.22)"); f.addColorStop(.5, "rgba(255,255,255,.05)"); f.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  return dotMap = new THREE.CanvasTexture(c);
}
