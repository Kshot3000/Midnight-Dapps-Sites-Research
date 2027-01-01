// BlackBox's opening: a black box on a dark stage. Each report is a light of its own colour. One or two
// leave the box shut. Where all three meet, the light turns white and the box opens.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mix, playOpening, smooth } from "../opening.mjs";

const SIDE = 3.2, T = .14, LIGHTS = [{ color: 0xff2a1a, from: [-7, 15, 6], roam: [-4.6, 2.4] }, { color: 0x1dff5a, from: [8, 15, 5], roam: [4.4, 2.8] }, { color: 0x2a48ff, from: [1.5, 17, 11], roam: [.6, -4.6] }];

// The same leaking drums, seen from three places
function photo(view) {
  const canvas = document.createElement("canvas"); canvas.width = 420; canvas.height = 500; const c = canvas.getContext("2d");
  c.fillStyle = "#fbfaf5"; c.fillRect(0, 0, 420, 500); c.save(); c.beginPath(); c.rect(28, 28, 364, 364); c.clip(); c.fillStyle = "#31434f"; c.fillRect(0, 0, 420, 400); c.fillStyle = "#8fa3a6"; c.fillRect(0, 0, 420, 190);
  c.translate(210, 260); c.scale(view.zoom, view.zoom); c.rotate(view.tilt); c.translate(view.x, view.y);
  c.fillStyle = "#1d2a33"; for (let x = -400; x < 400; x += 34) c.fillRect(x, -130, 4, 120); c.fillRect(-400, -112, 800, 4); c.fillStyle = "#4f5b52"; c.fillRect(-500, 0, 1000, 400);
  for (const [x, y, color] of [[-120, 10, "#d8a21c"], [-30, 26, "#c9541f"], [66, 8, "#d8a21c"]]) { c.fillStyle = color; c.fillRect(x, y - 104, 74, 110); c.beginPath(); c.ellipse(x + 37, y + 6, 37, 12, 0, 0, 7); c.fill(); c.fillStyle = "#0003"; for (const r of [-74, -38]) c.fillRect(x, y + r, 74, 7); c.fillStyle = "#fff5"; c.beginPath(); c.ellipse(x + 37, y - 104, 37, 12, 0, 0, 7); c.fill(); }
  c.fillStyle = "#a6e22e"; c.fillRect(0, 0, 12, 34); c.beginPath(); c.ellipse(12, 62, 92, 20, 0, 0, 7); c.ellipse(70, 84, 76, 15, 0, 0, 7); c.fill(); c.restore();
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
}

export async function openScene(hero) {
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 3, 140); scene.background = new THREE.Color(0x060607);
  scene.add(new THREE.HemisphereLight(0xbfc8ff, 0x0a0a10, .32));
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  put(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8c8c92, roughness: .85 })).castShadow = false;
  scene.fog = new THREE.Fog(0x060607, 40, 62);

  const beams = LIGHTS.map(({ color, from, roam }) => {
    const light = new THREE.SpotLight(color, 0, 0, .2, .35, 0); light.position.set(...from); light.castShadow = true; light.shadow.mapSize.setScalar(small ? 512 : 1024); light.shadow.camera.near = 4; light.shadow.camera.far = 40; light.shadow.bias = -.0006; light.shadow.normalBias = .03; light.shadow.radius = 3; scene.add(light, light.target);
    const length = 21, cone = new THREE.CylinderGeometry(.12, Math.tan(.19) * length, length, 64, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2), shades = [], at = cone.attributes.position; for (let i = 0; i < at.count; i++) { const s = at.getZ(i) < -1 || at.getZ(i) > 1 ? .02 : .5; shades.push(s, s, s); }
    cone.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3)); const haze = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); haze.position.set(...from); scene.add(haze);
    return { light, haze, roam };
  });

  // The box: a floor, four walls hinged on it, and a lid on the back wall
  const shell = new THREE.MeshStandardMaterial({ color: 0x2b2b30, roughness: .42, metalness: .25, emissive: 0x14141b }), lining = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: .8 }), trim = new THREE.MeshStandardMaterial({ color: 0x09090a, roughness: .5 });
  const box = new THREE.Group(); scene.add(box); put(new RoundedBoxGeometry(SIDE, T, SIDE, 3, .04), shell, 0, T / 2, 0, box); put(new THREE.BoxGeometry(SIDE - .3, .02, SIDE - .3), lining, 0, T + .01, 0, box);
  const edges = new THREE.EdgesGeometry(new THREE.PlaneGeometry(SIDE - .05, SIDE - .05)).translate(0, 0, T / 2 + .006), rim = new THREE.LineBasicMaterial({ color: 0x5b5b68 });
  const panel = (parent, seam) => { put(new RoundedBoxGeometry(SIDE, SIDE, T, 3, .05), shell, 0, SIDE / 2, 0, parent); const line = new THREE.LineSegments(edges, rim); line.position.y = SIDE / 2; parent.add(line); put(new THREE.BoxGeometry(SIDE - .34, SIDE - .34, .02), lining, 0, SIDE / 2, -T / 2 - .008, parent); if (seam) for (const y of [.32, SIDE - .32]) for (const x of [-1, 1]) put(new THREE.CylinderGeometry(.07, .07, .04, 20).rotateX(Math.PI / 2), trim, x * (SIDE / 2 - .32), y, T / 2 + .01, parent); };
  const walls = [0, 1, 2, 3].map((i) => { const arm = new THREE.Group(), hinge = new THREE.Group(); arm.rotation.y = i * Math.PI / 2; hinge.position.set(0, T, SIDE / 2 - T / 2); arm.add(hinge); box.add(arm); panel(hinge, true); return hinge; });
  const lid = new THREE.Group(); lid.position.set(0, SIDE, 0); lid.rotation.x = -Math.PI / 2; walls[2].add(lid); panel(lid, false); const slot = put(new THREE.BoxGeometry(1.5, .16, .04), trim, 0, SIDE / 2, T / 2 + .005, lid); slot.castShadow = false;
  for (let i = 0; i < 3; i++) { const lamp = put(new THREE.CylinderGeometry(.13, .13, .07, 28).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x131316, emissive: 0xffffff, emissiveIntensity: 0, roughness: .4 }), (i - 1) * .5, SIDE * .5, T / 2 + .03, walls[0]); beams[i].lamp = lamp; }

  const views = [{ zoom: .95, tilt: -.05, x: 0, y: 20 }, { zoom: 1.35, tilt: .05, x: 40, y: -10 }, { zoom: 1.7, tilt: -.02, x: -40, y: -30 }], card = new RoundedBoxGeometry(1.5, 1.79, .05, 2, .02), paper = new THREE.MeshStandardMaterial({ color: 0xfbfaf5, roughness: .7 });
  const photos = views.map((view) => { const group = new THREE.Group(); box.add(group); put(card, paper, 0, 0, 0, group); put(new THREE.PlaneGeometry(1.48, 1.77), new THREE.MeshStandardMaterial({ map: photo(view), roughness: .55, emissive: 0xffffff, emissiveIntensity: .35, emissiveMap: photo(view) }), 0, 0, .028, group).castShadow = false; return group; });

  const way = new THREE.Vector3();
  function draw({ shown, time, calm, tall, pointer }) {
    const open = smooth(.68, .86, shown), starts = [.12, .34, .55];
    beams.forEach(({ light, haze, roam, lamp }, i) => {
      const on = smooth(starts[i], starts[i] + .1, shown), t = calm ? 0 : time;
      way.set(mix(roam[0] + Math.sin(t * .5 + i * 2) * 1.1, 0, on), mix(0, SIDE * .35, on), mix(roam[1] + Math.cos(t * .42 + i) * .9, 0, on)); light.target.position.copy(way); haze.lookAt(way);
      // Before it is their turn, the others dim
      const dim = mix(1, .16, smooth(.1, .16, shown) * (1 - on)); light.intensity = 6.5 * dim; haze.material.opacity = .3 * dim; lamp.material.emissiveIntensity = on * 2.4;
    });
    walls.forEach((wall, i) => { const t = smooth(i === 2 ? .1 : .18 + i * .05, i === 2 ? .7 : .85 + i * .05, open); wall.rotation.x = t * Math.PI / 2; }); lid.rotation.x = -Math.PI / 2 * (1 - smooth(0, .6, open));
    photos.forEach((p, i) => { const up = smooth(.35, 1, open), side = i - 1; p.visible = open > .02; p.position.set(side * mix(.1, 1.62, up), mix(1.1, 2.15 - Math.abs(side) * .12, up) + (calm ? 0 : Math.sin(time * 1.1 + i * 1.8) * .06 * up), mix(side * .2, .5 - Math.abs(side) * .25, up)); p.rotation.set(-.06, -side * .28 * up, -side * .09 * up); });
    const half = Math.tan(THREE.MathUtils.degToRad(10)), rise = smooth(.08, .2, shown), turn = mix(.5, tall ? .06 : .14, smooth(.1, .75, shown)) + pointer.x * .1;
    const far = tall ? mix(mix(5.2, 4.1, rise), 3.5, open) / half / camera.aspect : mix(mix(38, 30, rise), 31, open) * Math.max(1, 1.5 / camera.aspect), y = tall ? mix(mix(6.5, 2.6, smooth(.03, .13, shown)), 2.2, open) : mix(2.3, 1.7, rise), lift = mix(.3, .2, open) + pointer.y * .03;
    camera.position.set(Math.sin(turn) * Math.cos(lift) * far, y + Math.sin(lift) * far, Math.cos(turn) * Math.cos(lift) * far); camera.lookAt(0, y, 0); if (!tall) camera.translateX(-far * half * camera.aspect * mix(.42, .36, open)); scene.fog.near = far + 4; scene.fog.far = far + 24;
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.07, "words"], [.13, ""], [.31, "one"], [.36, ""], [.52, "two"], [.58, ""], [1, "open"]] });
}
