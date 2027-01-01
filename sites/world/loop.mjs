// Runs a canvas scene politely: only while it is on screen, at a sharpness the device can hold,
// and as still pictures when someone prefers no motion. Knows nothing about three.js, so any page can use it.
//
// size(width, height, ratio) sets the canvas up. draw(dt, time) paints one frame.
export function runScene({ canvas, watch = canvas, size, draw, maxRatio = 1.75, still = false }) {
  let ratio = Math.min(devicePixelRatio || 1, maxRatio);
  let seen = false, running = false, frame = 0, last = 0, time = 0, slow = 0, width = 0, height = 0;

  function fit(force) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // A phone's address bar changes the height while scrolling. Ignore that.
    if (!w || !h || (!force && w === width && Math.abs(h - height) < 120)) return;
    width = w; height = h;
    size(w, h, ratio);
    if (!running) draw(0, time);
  }
  function tick(now) {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    const gap = now - last;
    last = now;
    if (gap < 250) slow += ((gap > 24 ? 1 : 0) - slow) * .03;
    if (slow > .7 && ratio > 1) { slow = 0; ratio = Math.max(1, ratio - .35); fit(true); }
    const dt = Math.min(Math.max(gap, 0) / 1000, .05);   // the first frame can be stamped before it was asked for
    time += dt;
    draw(dt, time);
  }
  function update() {
    const go = seen && !still && !document.hidden;
    if (go === running) return;
    running = go;
    if (go) { last = performance.now(); frame = requestAnimationFrame(tick); } else cancelAnimationFrame(frame);
  }
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; update(); }).observe(watch);
  addEventListener("resize", () => fit());
  document.addEventListener("visibilitychange", update);
  fit(true);
  return {
    get still() { return still; },
    setStill(value) { still = value; update(); if (still) draw(0, time); },
    // For still pictures: paint again after something changed.
    repaint() { if (!running) draw(0, time); },
  };
}

// A round button that pauses and plays the scene. Put it inside the part of the page that holds the scene.
export function motionButton(button, scene) {
  const show = () => { button.ariaLabel = button.title = scene.still ? "Play motion" : "Pause motion"; button.classList.toggle("paused", scene.still); };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  button.addEventListener("click", () => { scene.setStill(!scene.still); show(); });
  calm.addEventListener("change", () => { scene.setStill(calm.matches); show(); });
  button.hidden = false;
  show();
}
