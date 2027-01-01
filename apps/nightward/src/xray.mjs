// The opening: an X-ray room at night. The body stays in there. Outside, in the corridor,
// there is only a shut door and a lit sign, and the sign says yes or no.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, mix, playOpening, smooth } from "../../../sites/world/opening.mjs";

const NIGHT = 0x050d14, WALL = 7.2, DOOR = 15.2, TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function sign(text, small, color) {
  const canvas = document.createElement("canvas"); canvas.width = 1024; canvas.height = 420;
  const c = canvas.getContext("2d"); c.fillStyle = color; c.fillRect(0, 0, 1024, 420); c.fillStyle = "#04121a"; c.textAlign = "center"; c.textBaseline = "alphabetic";
  c.font = '800 270px "Sometype Mono Variable", monospace'; c.letterSpacing = "-18px"; c.fillText(text, 512, 262); c.letterSpacing = "-3px"; c.font = '700 76px "Sometype Mono Variable", monospace'; c.fillText(small, 512, 366);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

export async function openScene(hero) {
  await Promise.all([700, 800].map((weight) => document.fonts.load(`${weight} 90px "Sometype Mono Variable"`)));
  const small = matchMedia("(max-width: 860px), (pointer: coarse)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas: hero.querySelector(".scene"), antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .3, 80); scene.background = new THREE.Color(NIGHT);

  // X-ray light: edges glow, what faces you lets the light through, and everything adds up
  const shared = { scan: { value: 9 }, power: { value: 1 } }, body = new THREE.Group(); scene.add(body);
  const ray = (color, edge, fill, sharp = 1.6) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { ...shared, color: { value: new THREE.Color(color) }, edge: { value: edge }, fill: { value: fill }, sharp: { value: sharp } },
    vertexShader: "varying vec3 n, v, w; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform vec3 color; uniform float edge, fill, sharp, scan, power; varying vec3 n, v, w;
      void main() {
        float rim = pow(1. - abs(dot(normalize(n), normalize(v))), sharp);
        float band = exp(-pow((w.y - scan) * 3.2, 2.));
        float fade = smoothstep(-4.4, -2.6, w.y) * smoothstep(4.6, 3.1, w.y);
        gl_FragColor = vec4(color * (rim * edge + fill) * (1. + band * 2.6) * fade * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const bone = ray(0x8fdcff, .3, .035, 1.5), soft = ray(0x3c9fd0, .3, .012, 2.6), lung = ray(0x2f8fc4, .14, .03, 1.2), muscle = ray(0xff2a14, .42, .1, 1);
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = body) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  const tube = (points, radius, material = bone, parts = 44) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), parts, radius, 10), material);

  // Spine, twelve pairs of ribs, breastbone, collarbones, shoulders and arms
  const block = new THREE.CylinderGeometry(.2, .215, .2, 20), spur = new RoundedBoxGeometry(.07, .12, .34, 2, .03), wing = new RoundedBoxGeometry(.62, .09, .09, 2, .04);
  for (let i = 0; i < 26; i++) { const y = 4 - i * .295, size = mix(.74, 1.3, i / 25), z = -.62 + Math.sin(i * .2) * .12; for (const [shape, back] of [[block, 0], [spur, -.3], [wing, -.14]]) add(shape, bone, 0, y, z + back * size).scale.set(size, 1, size); }
  for (let i = 0; i < 12; i++) {
    const y = 2.35 - i * .305, t = i / 11, w = [.82, 1.12, 1.34, 1.48, 1.57, 1.62, 1.64, 1.62, 1.55, 1.42, 1.2, .9][i], deep = mix(.55, .92, Math.sin(t * Math.PI * .8)), drop = mix(.3, .95, t);
    for (const side of [-1, 1]) {
      const way = [V(side * .16, y, -.68), V(side * w * .55, y + .08, -.92), V(side * w * .93, y - drop * .22, -.55), V(side * w, y - drop * .5, .05)];
      if (i < 10) way.push(V(side * w * .82, y - drop * .82, deep * .72)); if (i < 7) way.push(V(side * w * .46, y - drop * .98, deep), V(side * .2, y - drop * .72, deep * 1.02)); else if (i < 10) way.push(V(side * w * .52, y - drop * .86, deep * .96));
      const rib = tube(way, .062); rib.geometry.scale(1, 1.02, 1);
    }
  }
  add(new RoundedBoxGeometry(.36, .5, .1, 3, .05), bone, 0, 2.02, .66); add(new RoundedBoxGeometry(.26, 1.35, .09, 3, .045), bone, 0, 1.08, .86).rotation.x = -.1;
  const blade = new THREE.Shape(); blade.moveTo(-.42, .5); blade.quadraticCurveTo(.2, .7, .5, .42); blade.quadraticCurveTo(.1, -.2, -.12, -.95); blade.quadraticCurveTo(-.5, -.3, -.42, .5);
  for (const side of [-1, 1]) {
    tube([V(side * .2, 2.28, .58), V(side * .7, 2.42, .62), V(side * 1.25, 2.55, .3), V(side * 1.78, 2.5, -.05)], .082);
    const shoulder = add(new THREE.ExtrudeGeometry(blade, { depth: .05, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, curveSegments: 20 }), ray(0x8fdcff, .16, .02), side * 1.3, 1.75, -1.05); shoulder.scale.x = side;
    tube([V(side * 2.02, 2.28, -.1), V(side * 2.14, 1.4, -.05), V(side * 2.22, .2, 0), V(side * 2.3, -.75, .02)], .125); add(new THREE.SphereGeometry(.27, 28, 20), bone, side * 1.95, 2.3, -.1);
    add(new THREE.SphereGeometry(.2, 24, 16), bone, side * 2.3, -.82, .02).scale.set(1.3, .8, 1); tube([V(side * 2.22, -.95, .05), V(side * 2.3, -2.2, .25), V(side * 2.28, -3.6, .4)], .075); tube([V(side * 2.42, -.95, .0), V(side * 2.56, -2.2, .15), V(side * 2.56, -3.6, .4)], .085);
    const air = add(new THREE.SphereGeometry(1, 40, 28), lung, side * .82, .95, 0); air.scale.set(.66, 1.45, .68); air.rotation.z = side * .1;
  }
  const skin = new THREE.LatheGeometry(new THREE.SplineCurve([[.62, 4.6], [.6, 3.5], [.95, 3.05], [2.1, 2.7], [2.15, 2.1], [1.95, 1], [1.85, -.4], [1.72, -1.8], [1.85, -3.4], [1.95, -4.6]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(60), 72); add(skin, soft).scale.z = .62;
  const beat = new THREE.SphereGeometry(.5, 40, 30); for (let i = 0, at = beat.attributes.position; i < at.count; i++) { const y = at.getY(i), pinch = y < 0 ? 1 + y * .9 : 1; at.setXYZ(i, at.getX(i) * pinch - Math.max(0, -y) * .42, y * 1.22, at.getZ(i) * pinch * .85); } beat.computeVertexNormals();
  const heart = add(beat, muscle, .24, .78, .28); heart.rotation.z = .12;

  // The wall between the room and the corridor, the door, and its sign
  const paint = (color, roughness = .6) => new THREE.MeshStandardMaterial({ color, roughness });
  const put = (geometry, material, x, y, z, parent = scene) => add(geometry, material, x, y, z, parent);
  const solid = put(new THREE.BoxGeometry(.9, 30, 16), paint(0x0c2230, .9), WALL, 0, 0); solid.renderOrder = 2;
  const hall = new THREE.Group(); hall.position.x = DOOR; scene.add(hall);
  put(new THREE.PlaneGeometry(26, 16), paint(0x14394a, .55), 0, 8, -2, hall); put(new THREE.PlaneGeometry(26, 3.1), paint(0x0b2735, .25), 0, -1.5, -1.99, hall); put(new THREE.BoxGeometry(26, .08, .06), paint(0x3c7d93, .4), 0, .06, -1.97, hall);
  put(new THREE.PlaneGeometry(26, 14).rotateX(-Math.PI / 2), paint(0x0a1f2a, .22), 0, -3.02, 5, hall);
  const frame = paint(0x071820, .5), leaf = paint(0x1f5d70, .45); put(new THREE.BoxGeometry(3.3, 5.2, .2), frame, 0, -.42, -1.92, hall); put(new RoundedBoxGeometry(2.8, 4.86, .12, 3, .03), leaf, 0, -.56, -1.78, hall);
  put(new THREE.TorusGeometry(.5, .07, 14, 56), paint(0x9fb9c4, .25), 0, .62, -1.7, hall); const port = put(new THREE.CircleGeometry(.48, 48), new THREE.MeshBasicMaterial({ color: 0x0b2b3a }), 0, .62, -1.7, hall);
  put(new RoundedBoxGeometry(.1, .8, .1, 2, .04), paint(0xb9ced6, .2), 1.1, -.72, -1.6, hall); put(new THREE.BoxGeometry(2.6, .5, .02), paint(0x9fb9c4, .3), 0, -2.64, -1.7, hall);
  const yes = sign("YES", "consent is live", "#6bf5ae"), no = sign("NO", "consent was taken back", "#ff7a6b"), off = new THREE.MeshBasicMaterial({ color: 0x0c2a2a });
  const lamp = new THREE.Group(); lamp.position.set(0, 3.25, -1.5); hall.add(lamp); put(new RoundedBoxGeometry(3.5, 1.56, .55, 3, .08), frame, 0, 0, 0, lamp); const face = put(new THREE.PlaneGeometry(3.28, 1.345), yes, 0, 0, .285, lamp);
  const light = new THREE.PointLight(0x6bf5ae, 60, 18, 1.5); light.position.set(0, .3, 1.5); lamp.add(light); const low = new THREE.PointLight(0x6bf5ae, 14, 9, 1.8); low.position.set(0, -4.4, 2.4); lamp.add(low);
  scene.add(new THREE.HemisphereLight(0x9fe6ff, 0x061018, .55)); const room = new THREE.PointLight(0x8fe6ff, 30, 14, 1.6); room.position.set(3.5, 1, 5); scene.add(room);
  const halo = put(new THREE.PlaneGeometry(9, 6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tone: { value: new THREE.Color() }, on: { value: 0 } }, vertexShader: "varying vec2 p; void main() { p = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform vec3 tone; uniform float on; varying vec2 p; void main() { gl_FragColor = vec4(tone * on * pow(max(0., 1. - length(p * vec2(1.9, 2.1))), 2.4) * .5, 1.); }" }), 0, 0, .35, lamp);
  const green = new THREE.Color(0x3fe58f), red = new THREE.Color(0xff5a48), tone = new THREE.Color();

  function draw({ shown, time, calm, tall, pointer }) {
    const move = smooth(.16, .44, shown), taken = shown > .7, flick = shown > .69 && shown < .73 ? (Math.floor(shown * 400) % 2) : 1, warm = smooth(.4, .5, shown);
    body.rotation.y = -.42 + shown * 2.2 + (calm ? 0 : Math.sin(time * .35) * .22) + pointer.x * .3; body.rotation.x = -pointer.y * .06;
    const pulse = calm ? 0 : Math.pow(Math.max(0, Math.sin(time * 5.6)), 6) * .09; heart.scale.setScalar(1 + pulse);
    shared.scan.value = calm ? 3 : 4.6 - (time * .22 % 1) * 9.2; shared.power.value = 1 - smooth(.3, .42, shown) * .6; body.visible = shown < .46;
    face.material = warm < .25 || !flick ? off : taken ? no : yes; const lit = face.material === off ? .06 : 1;
    tone.copy(taken ? red : green); light.color.copy(tone); low.color.copy(tone); light.intensity = 70 * lit; low.intensity = 16 * lit; halo.material.uniforms.tone.value.copy(tone); halo.material.uniforms.on.value = lit; port.material.color.setRGB(.01, .05, .075);

    const fit = tall ? clamp(.47 / camera.aspect, .95, 1.25) : clamp(1.6 / camera.aspect, 1, 1.35), near = smooth(.66, .95, shown);
    const far = (tall ? mix(mix(20, 19, move), 17, near) : mix(mix(13.5, 14.5, Math.sin(move * Math.PI)), 12, near)) * fit;
    const x = mix(tall ? 0 : -2.15, DOOR - (tall ? 0 : 2.3), move), y = tall ? mix(mix(4.1, 2.2, smooth(.03, .1, shown)), 2.1, move) : mix(.55, .95, move);
    camera.position.set(x + pointer.x * .35, y + pointer.y * .2, far); camera.lookAt(x, y, 0);
  }
  playOpening({ hero, renderer, scene, camera, small, draw, parts: [[.06, "words"], [.38, ""], [.66, "door"], [.7, ""], [1, "back"]] });
}
