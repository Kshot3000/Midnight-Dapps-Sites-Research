// Ties a three.js scene to a tall #hero section: reads how far someone has scrolled, switches the words,
// eases the movement and adds the pause button. Knows nothing about three.js itself.
import { motionButton, runScene } from "./loop.mjs";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export function random(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

// parts: [[end, name], ...], the name hero.dataset.part carries until the scroll passes `end` (0 to 1).
// draw({ shown, dt, time, calm, tall, pointer }) moves things. The scene is painted right after it.
export function playOpening({ hero, renderer, scene, camera, parts, draw, small }) {
  const canvas = renderer.domElement, frame = hero.querySelector(".frame");
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
  let progress = 0, shown = 0, player;

  function size(width, height, ratio) {
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix();
  }
  function paint(dt, time) {
    const calm = player?.still ?? true, ease = calm ? 1 : 1 - Math.exp(-5 * dt);
    shown = calm ? progress : mix(shown, progress, 1 - Math.exp(-6 * dt));
    pointer.x = mix(pointer.x, calm ? 0 : pointer.toX, ease); pointer.y = mix(pointer.y, calm ? 0 : pointer.toY, ease);
    draw({ shown, dt, time, calm, tall: camera.aspect < 1, pointer });
    renderer.render(scene, camera);
  }
  function follow() {
    progress = clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - frame.offsetHeight));
    hero.dataset.part = parts.find(([end]) => progress < end)?.[1] ?? parts.at(-1)[1];
    player?.repaint();
  }
  follow();
  shown = progress;
  player = runScene({ canvas, watch: frame, size, draw: paint, maxRatio: small ? 1.5 : 1.75, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  addEventListener("scroll", follow, { passive: true });
  addEventListener("pointermove", (event) => { if (event.pointerType !== "touch") { pointer.toX = event.clientX / innerWidth * 2 - 1; pointer.toY = 1 - event.clientY / innerHeight * 2; } }, { passive: true });
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); document.documentElement.classList.remove("has-3d"); });
  motionButton(hero.querySelector(".motion"), player);
  hero.classList.add("ready");
}
