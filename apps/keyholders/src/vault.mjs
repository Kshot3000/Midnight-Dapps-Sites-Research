// The opening: the moon is a vault with three keyholes. The first key changes nothing. When the
// second one turns, the door swings open. The third keyholder was never needed.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, random, smooth } from "../../../sites/world/opening.mjs";

const BLUE = 0x0000fe, R = 4, EDGE = .86, RIM = Math.sin(EDGE) * R, FACE = Math.cos(EDGE) * R;
const CRATERS = [[-.95, 1.05, .34], [1.15, .75, .3], [.15, 1.32, .2], [-1.2, -.35, .3], [1.3, -.5, .24], [-.55, -1.2, .36], [.75, -1.15, .22], [.02, .1, .17], [-.5, .1, .09], [.48, .22, .1], [0, -.56, .1], [-1.5, .5, .2], [.62, 1.2, .1], [-1.9, -.9, .4], [2.1, .3, .4]];
const KEYS = [{ color: 0xffd21f, x: -1.15, y: .95 }, { color: 0xff4d3d, x: 1.25, y: .9 }, { color: 0x2fe39a, x: .05, y: -1.45 }];

// A turned shape around the z axis, from [radius, z] points, pocked with craters on the outside
function turned(points, pocked) {
  const geometry = new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(Math.max(r, .0001), z)), 180).rotateX(Math.PI / 2);
  if (pocked) {
    const at = geometry.attributes.position, p = new THREE.Vector3(), q = new THREE.Vector3();
    const dents = CRATERS.map(([yaw, pitch, size]) => ({ size, to: new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)) }));
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i); if (Math.abs(p.length() - R) > .001) continue; q.copy(p).normalize(); let push = 0;
      for (const { size, to } of dents) { const d = q.angleTo(to) / size; if (d < 1.25) push += size * (d < 1 ? -.42 * (1 - d ** 4) + .07 * d ** 6 : .07 * (1 - (d - 1) / .25)); }
      p.addScaledVector(q, push); at.setXYZ(i, p.x, p.y, p.z);
    }
  }
  geometry.computeVertexNormals();
  // The outside has to face out, or the moon stands in its own shadow
  const normal = geometry.attributes.normal, middle = Math.floor(points.length / 2); let out = 0; for (const axis of ["X", "Y", "Z"]) out += normal["get" + axis](middle) * geometry.attributes.position["get" + axis](middle);
  if (pocked && out < 0) { const index = geometry.index.array; for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; geometry.computeVertexNormals(); }
  return geometry;
}
const arc = (from, to, steps) => [...Array(steps + 1).keys()].map((i) => { const a = mix(from, to, i / steps); return [Math.sin(a) * R, Math.cos(a) * R]; });

export async function openScene(hero) {
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 3, 140); scene.background = new THREE.Color(BLUE);
  const studio = new THREE.PMREMGenerator(renderer); scene.environment = studio.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .14; studio.dispose();
  const fill = new THREE.HemisphereLight(0x8c93ff, 0x2a2cff, 1.1); scene.add(fill);
  const sun = new THREE.DirectionalLight(0xfffaf0, 3.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 60 }); scene.add(sun);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const rock = new THREE.MeshStandardMaterial({ color: 0xf4f4ff, roughness: .95 }), ink = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: .35, clearcoat: .5 }), metal = new THREE.MeshStandardMaterial({ color: 0xd5d8ff, roughness: .3, metalness: .6 });

  // Stars
  const rand = random(5), sky = new Float32Array(3 * 420); for (let i = 0; i < 420; i++) { const a = rand() * 6.283, b = Math.acos(rand() * 2 - 1); sky.set([Math.sin(b) * Math.cos(a) * 70, Math.cos(b) * 70, Math.sin(b) * Math.sin(a) * 70], i * 3); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(sky, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: small ? 2 : 2.6, sizeAttenuation: false, transparent: true, opacity: .75 })); scene.add(stars);

  // The moon, hollow behind its door
  const moon = new THREE.Group(); scene.add(moon);
  put(turned([...arc(EDGE, Math.PI, 110)], true), rock, 0, 0, 0, moon); put(turned([[RIM, FACE], [RIM - .32, FACE - .02], [RIM - .32, FACE - .5]]), ink, 0, 0, 0, moon).material.side = THREE.DoubleSide;
  const inside = new THREE.MeshStandardMaterial({ color: 0xffd21f, emissive: 0xffb300, emissiveIntensity: .35, roughness: .8, side: THREE.DoubleSide }); put(turned([[RIM - .33, FACE - .4], [RIM - .33, -.6], [RIM - .9, -1.2], [0, -1.2]]), inside, 0, 0, 0, moon).castShadow = false;
  const lamp = new THREE.PointLight(0xffe08a, 0, 14, 1.4); lamp.position.set(0, .5, 2.6); moon.add(lamp);
  const text = document.createElement("canvas"); text.width = 512; text.height = 660; { const c = text.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, 512, 660); c.fillStyle = "#0000fe"; c.font = '600 92px "Outfit Variable", sans-serif'; c.fillText("Contract", 52, 138); c.fillStyle = "#0a0a0a"; [400, 360, 408, 300, 380, 220].forEach((w, i) => c.fillRect(52, 212 + i * 54, w, 16)); c.fillStyle = "#0000fe"; c.beginPath(); c.arc(408, 560, 50, 0, 7); c.fill(); }
  const print = new THREE.CanvasTexture(text); print.colorSpace = THREE.SRGBColorSpace; print.anisotropy = 8; const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7 });
  const page = new THREE.Group(); moon.add(page); put(new RoundedBoxGeometry(2.3, 2.96, .14, 2, .05), white, 0, 0, 0, page); put(new THREE.PlaneGeometry(2.2, 2.84), new THREE.MeshStandardMaterial({ map: print, roughness: .7 }), 0, 0, .075, page);

  // The door and its hinge
  const hinge = new THREE.Group(); hinge.position.set(RIM - .1, 0, FACE); moon.add(hinge); const door = new THREE.Group(); door.position.set(-RIM + .1, 0, -FACE); hinge.add(door);
  put(turned(arc(0, EDGE - .012, 70), true), rock, 0, 0, 0, door); put(turned([[RIM - .05, FACE + .02], [RIM - .4, FACE - .04], [RIM - .4, FACE - .42], [0, FACE - .42]]), ink, 0, 0, 0, door);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .2; put(new THREE.CylinderGeometry(.16, .16, .34, 20).rotateZ(a + Math.PI / 2), metal, Math.cos(a) * (RIM - .36), Math.sin(a) * (RIM - .36), FACE - .24, door); } put(new THREE.CylinderGeometry(.14, .14, 1.9, 20), metal, .05, 0, .1, hinge);

  const ring = new THREE.TorusGeometry(.62, .17, 18, 48), shaft = new THREE.CylinderGeometry(.13, .13, 2.3, 20).rotateX(Math.PI / 2), tooth = new RoundedBoxGeometry(.2, .46, .24, 2, .05), collar = new THREE.TorusGeometry(.42, .1, 16, 40);
  const keys = KEYS.map(({ color, x, y }, i) => {
    const z = Math.sqrt(R * R - x * x - y * y), paint = new THREE.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: .7, clearcoatRoughness: .2, emissive: color, emissiveIntensity: .22 }), normal = new THREE.Vector3(x, y, z).normalize().multiplyScalar(.35).add(new THREE.Vector3(0, 0, 1)).normalize();
    const mount = new THREE.Group(); mount.position.set(x, y, z - .06); mount.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal); door.add(mount);
    put(new THREE.CylinderGeometry(.44, .5, .3, 40).rotateX(Math.PI / 2), ink, 0, 0, .06, mount); const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: .4 }); put(collar, glow, 0, 0, .2, mount);
    const key = new THREE.Group(); mount.add(key); const turn = new THREE.Group(); key.add(turn); put(ring, paint, 0, 0, 2.55, turn).rotation.y = Math.PI / 2; put(shaft, paint, 0, 0, .8, turn); for (const s of [-.2, .16]) put(tooth, paint, 0, -.28, s, turn);
    return { key, turn, glow, i };
  });

  function draw({ shown, time, calm, tall, pointer }) {
    const go = [smooth(.14, .26, shown), 0, smooth(.48, .6, shown)], twist = [smooth(.27, .34, shown), 0, smooth(.61, .68, shown)], open = smooth(.69, .86, shown);
    for (const { key, turn, glow, i } of keys) {
      const float = calm ? 0 : Math.sin(time * 1.1 + i * 2.1) * .14, away = 1 - go[i];
      key.position.set((i - 1) * .7 * away, away * (i === 2 ? -.5 : .5) + float * away, away * (2.3 + (i === 1 ? open * 3.2 : 0)) + .15); key.rotation.set(away * .18 * (i === 2 ? 1 : -1) + float * away * .3, away * (i - 1) * .2, 0); turn.rotation.z = -twist[i] * Math.PI / 2; glow.emissiveIntensity = twist[i] * 1.3;
    }
    const signed = (twist[0] + twist[2]) / 2; hinge.rotation.y = open * 1.95 + (calm ? 0 : Math.sin(time * .8) * .015 * open);
    page.position.set(0, calm ? 0 : Math.sin(time * 1.2) * .07, mix(.9, 2.5, open)); page.rotation.set(0, mix(-.9, -.42, open) + (calm ? 0 : Math.sin(time * .7) * .06), 0); lamp.intensity = open * 26; inside.emissiveIntensity = .3 + open * .5;
    // From a thin crescent to a full moon, as the signatures come in
    const light = mix(2.05, -.35, signed); sun.position.set(Math.sin(light) * 22, 7, Math.cos(light) * 22); fill.intensity = mix(.95, 1.25, signed);
    const half = Math.tan(THREE.MathUtils.degToRad(10)), rise = smooth(.08, .2, shown), turn = mix(tall ? -.5 : -.62, tall ? -.5 : -.56, open) + pointer.x * .09;
    const far = tall ? mix(5.6, 5.3, rise) / half / camera.aspect : mix(37, 34, rise) * Math.max(1, 1.55 / camera.aspect), x = mix(1.3, 1, open), y = tall ? mix(mix(7.4, 1.6, smooth(.03, .13, shown)), 1.2, rise) : .1;
    camera.position.set(x + Math.sin(turn) * far, y + far * (.07 + pointer.y * .04), 1.6 + Math.cos(turn) * far); camera.lookAt(x, y, 1.6); if (!tall) camera.translateX(-far * half * camera.aspect * mix(.46, .31, smooth(.08, .8, shown))); stars.rotation.y = calm ? 0 : time * .004;
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.07, "words"], [.16, ""], [.42, "one"], [.5, ""], [1, "two"]] });
}
