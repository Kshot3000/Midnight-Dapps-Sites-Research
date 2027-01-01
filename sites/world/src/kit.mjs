// Shared plumbing for the 3D scenes: renderer, glow, quality steps and small builders.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

// Film curve, a little grain to stop banding in the dark sky, and a soft vignette.
const grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, exposure: { value: 1 }, grain: { value: .026 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, exposure, grain; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){
      vec2 c = vUv-.5; vec2 shift = c*dot(c,c)*.006;
      vec3 col = vec3(texture2D(tDiffuse, vUv+shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv-shift).b);
      col *= exposure * (1.-dot(c,c)*.5);
      col = pow(aces(col), vec3(1./2.2));
      col += (hash(gl_FragCoord.xy+fract(time)*61.)-.5)*grain;
      gl_FragColor = vec4(col, 1.);
    }`,
};

export function createStage(canvas, { scene, camera, small, bloom = [.55, .7, .9], update, onLower }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
  const composer = new EffectComposer(renderer, target);
  const glow = new UnrealBloomPass(new THREE.Vector2(4, 4), ...bloom);
  const finish = new ShaderPass(grade);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(glow);
  composer.addPass(finish);

  let ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);
  let running = false;
  let last = 0;
  let frame = 0;
  let slow = 0;
  let clock = 0;

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function draw(dt) {
    clock += dt;
    update(dt, clock);
    finish.uniforms.time.value = clock;
    composer.render(dt);
  }
  function tick(now) {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    const gap = now - last;
    last = now;
    // Give up sharpness first, then glow, when a device can't keep up.
    slow = gap > 250 ? slow : lerp(slow, gap > 24 ? 1 : 0, .03);
    if (slow > .7) {
      slow = 0;
      if (ratio > 1) { ratio = Math.max(1, ratio - .35); resize(); }
      else if (glow.enabled) { glow.enabled = false; onLower?.(); }
    }
    draw(Math.min(gap / 1000, .05));
  }
  return {
    renderer, resize, draw, finish, glow,
    start() { if (!running) { running = true; last = performance.now(); frame = requestAnimationFrame(tick); } },
    stop() { running = false; cancelAnimationFrame(frame); },
  };
}

// Text or drawings as a texture. draw(context, width, height) paints on a clear canvas.
export function paint(width, height, draw) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

export function random(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

// Many copies of one shape in one draw. place(object, i) sets each copy's transform.
export function copies(geometry, material, count, place) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    place(o, i);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
