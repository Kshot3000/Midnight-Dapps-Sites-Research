const feedback = document.getElementById("copy-status");
let clearFeedback;

if (navigator.clipboard?.writeText) {
  document.querySelectorAll("[data-copy]").forEach((button) => {
    const source = document.getElementById(button.dataset.copy);
    button.hidden = false;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(source.textContent.trim());
        feedback.textContent = source.id === "endpoint" ? "Server URL copied." : "Donation address copied.";
      } catch {
        feedback.textContent = "Clipboard unavailable. Select the text to copy it.";
      }
      clearTimeout(clearFeedback);
      clearFeedback = setTimeout(() => { feedback.textContent = ""; }, 4500);
    });
  });
}

const canvas = document.getElementById("field-canvas");
const drawing = canvas.getContext("2d");
const motionControl = document.getElementById("motion-control");
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
let motion = !motionPreference.matches;

function setMotion(active) {
  motion = active;
  document.documentElement.classList.toggle("motion-on", motion);
  motionControl.textContent = motion ? "Pause motion" : "Play motion";
  document.dispatchEvent(new Event("prover-motion"));
}

motionControl.hidden = false;
motionControl.addEventListener("click", () => setMotion(!motion));
motionPreference.addEventListener("change", (event) => setMotion(!event.matches));
setMotion(motion);

if (drawing) {
  const modes = document.querySelector(".field-modes");
  const equation = document.getElementById("field-equation");
  const caption = document.getElementById("field-caption");
  const defaultCaption = caption.textContent;
  const plots = {
    curve: { equation: equation.textContent, caption: defaultCaption, draw: drawCurve },
    lattice: {
      equation: "m(2, 0) + n(1, 1)",
      caption: "This lattice contains every integer combination of two basis vectors. The highlighted steps follow those vectors.",
      draw: drawLattice,
    },
  };
  let plot = plots.curve;
  let visible = false;
  let frame;
  let elapsed = 0;
  let previousTime;
  let width;
  let height;

  function stroke(segment, color, weight = 1) {
    drawing.strokeStyle = color;
    drawing.lineWidth = weight;
    drawing.stroke(segment);
  }

  function point(x, y, radius, color, halo = false) {
    drawing.beginPath();
    drawing.arc(x, y, radius, 0, 2 * Math.PI);
    drawing.fillStyle = color;
    drawing.shadowColor = color;
    drawing.shadowBlur = halo ? 13 : 0;
    drawing.fill();
    drawing.shadowBlur = 0;
  }

  function drawCurve(time) {
    const originX = width * .43;
    const originY = height * .5;
    const scaleX = width / 5.7;
    const scaleY = height / 6.4;
    const xAt = (x) => originX + x * scaleX;
    const yAt = (y) => originY - y * scaleY;
    const polynomial = (x) => x ** 3 - x + 1;
    const grid = new Path2D();
    for (let i = -4; i <= 4; i += .5) {
      grid.moveTo(xAt(i), 0);
      grid.lineTo(xAt(i), height);
      grid.moveTo(0, yAt(i));
      grid.lineTo(width, yAt(i));
    }
    stroke(grid, "#a8b9ff24");
    const axes = new Path2D();
    axes.moveTo(0, originY);
    axes.lineTo(width, originY);
    axes.moveTo(originX, 0);
    axes.lineTo(originX, height);
    stroke(axes, "#a8b9ff64");

    const curve = new Path2D();
    const start = -1.324717957;
    const end = 2.45;
    curve.moveTo(xAt(end), yAt(Math.sqrt(polynomial(end))));
    for (let x = end; x > start; x -= .018) {
      curve.lineTo(xAt(x), yAt(Math.sqrt(polynomial(x))));
    }
    curve.lineTo(xAt(start), originY);
    for (let x = start + .01; x <= end; x += .018) {
      curve.lineTo(xAt(x), yAt(-Math.sqrt(polynomial(x))));
    }
    stroke(curve, "#8a8cf536", 8);
    stroke(curve, "#a2fff3", 1.8);
    const x = .35 + 1.2 * Math.sin(time / 2100);
    const y = Math.sqrt(polynomial(x));
    point(xAt(x), yAt(y), 4.5, "#ffd099", true);
    point(xAt(x), yAt(-y), 3.5, "#baaaff", true);
  }

  function drawLattice(time) {
    const unit = Math.min(width / 13.5, height / 9);
    const xAt = (m, n) => width / 2 + (2 * m + n) * unit;
    const yAt = (n) => height / 2 - n * unit;
    const lines = new Path2D();
    for (let n = -7; n <= 7; n++) {
      lines.moveTo(0, yAt(n));
      lines.lineTo(width, yAt(n));
    }
    const limit = Math.ceil(width / (2 * unit)) + 5;
    for (let m = -limit; m <= limit; m++) {
      lines.moveTo(xAt(m, -8), yAt(-8));
      lines.lineTo(xAt(m, 8), yAt(8));
    }
    stroke(lines, "#9c9afe38");
    for (let n = -7; n <= 7; n++) {
      if (yAt(n) < 0 || yAt(n) > height) continue;
      for (let m = -limit; m <= limit; m++) {
        const x = xAt(m, n);
        if (x >= 0 && x <= width) point(x, yAt(n), 2, "#91e5eaae");
      }
    }
    const path = [[-2, -2], [-1, -2], [-1, -1], [0, -1], [0, 0], [0, 1], [1, 1], [1, 2]];
    const count = Math.floor(time / 510) % path.length;
    const trace = new Path2D();
    trace.moveTo(xAt(...path[0]), yAt(path[0][1]));
    for (const [m, n] of path.slice(0, count + 1)) trace.lineTo(xAt(m, n), yAt(n));
    stroke(trace, "#86fff0", 2);
    const [m, n] = path[count];
    point(xAt(m, n), yAt(n), 5, "#ffd099", true);
  }

  function paint() {
    drawing.clearRect(0, 0, width, height);
    plot.draw(elapsed);
  }

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    drawing.setTransform(scale, 0, 0, scale, 0, 0);
    paint();
  }

  function animate(now) {
    if (previousTime !== undefined) elapsed += now - previousTime;
    previousTime = now;
    paint();
    frame = requestAnimationFrame(animate);
  }

  function syncAnimation() {
    cancelAnimationFrame(frame);
    previousTime = undefined;
    if (motion && visible && !document.hidden) frame = requestAnimationFrame(animate);
  }

  canvas.hidden = false;
  modes.hidden = false;
  for (const button of modes.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      plot = plots[button.dataset.structure];
      elapsed = plot === plots.lattice ? 2550 : 0;
      for (const option of modes.querySelectorAll("button")) option.setAttribute("aria-pressed", option === button);
      equation.textContent = plot.equation;
      caption.textContent = plot.caption;
      paint();
    });
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  }).observe(canvas);
  document.addEventListener("prover-motion", syncAnimation);
  document.addEventListener("visibilitychange", syncAnimation);
  resize();
}
