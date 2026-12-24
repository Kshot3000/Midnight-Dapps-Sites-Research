const atmosphere = document.getElementById("floating-curves");
const sky = atmosphere.getContext("2d");

if (sky) {
  const turn = 2 * Math.PI;
  const orbits = [
    { x: .24, y: .31, scale: .185, angle: -.49, phase: 0, color: "#82fff2" },
    { x: .82, y: .26, scale: .31, angle: -.64, phase: 2, color: "#96aaff" },
    { x: .96, y: .74, scale: .22, angle: .42, phase: 3.6, color: "#82fff2" },
    { x: .76, y: .66, scale: .105, angle: .62, phase: 4.7, color: "#b8adff" },
    { x: .06, y: .86, scale: .21, angle: -.33, phase: 5.5, color: "#ffd094" },
  ];
  let width, height, density;
  let frame, lastPaint;
  let elapsed = 0;

  // The compact component of y² = x³ − x in the interval [−1, 0].
  function curvePoint(angle) {
    const x = -(1 + Math.cos(angle)) / 2;
    const y = Math.sign(Math.sin(angle)) * Math.sqrt(Math.max(0, x ** 3 - x));
    return [2 * (x + .5), y * 1.6];
  }

  const oval = new Path2D();
  oval.moveTo(...curvePoint(0));
  for (let step = 1; step <= 128; step++) oval.lineTo(...curvePoint(turn * step / 128));
  oval.closePath();

  function paint() {
    const time = elapsed / 1000;
    const size = Math.min(width * 1.25, height * 1.65);
    sky.setTransform(density, 0, 0, density, 0, 0);
    sky.clearRect(0, 0, width, height);
    for (const orbit of orbits) {
      const drift = time * .13 + orbit.phase;
      const radius = size * orbit.scale;
      sky.save();
      sky.translate(width * orbit.x + Math.sin(drift) * size * .031, height * orbit.y + Math.cos(drift * .8) * size * .037);
      sky.rotate(orbit.angle + Math.sin(drift * .6) * .18);
      sky.scale(radius, radius * (.46 + .13 * Math.cos(drift)));
      sky.strokeStyle = orbit.color;
      sky.globalAlpha = .075;
      sky.lineWidth = 8 / radius;
      sky.stroke(oval);
      sky.globalAlpha = .3;
      sky.lineWidth = 1.15 / radius;
      sky.stroke(oval);
      sky.save();
      sky.scale(1.06, 1.11);
      sky.globalAlpha = .12;
      sky.stroke(oval);
      sky.restore();

      const angle = time * .42 + orbit.phase;
      const trail = new Path2D();
      trail.moveTo(...curvePoint(angle - .38));
      for (let step = 1; step <= 12; step++) trail.lineTo(...curvePoint(angle - .38 + step * .38 / 12));
      sky.globalAlpha = .63;
      sky.lineWidth = 2.1 / radius;
      sky.lineCap = "round";
      sky.stroke(trail);
      const [x, y] = curvePoint(angle);
      sky.globalAlpha = .84;
      sky.fillStyle = orbit.color;
      sky.beginPath();
      sky.ellipse(x, y, 2.6 / radius, 4 / radius, 0, 0, turn);
      sky.fill();
      sky.restore();
    }
  }

  function resizeAtmosphere() {
    density = Math.min(devicePixelRatio || 1, 1.5);
    width = atmosphere.clientWidth;
    height = atmosphere.clientHeight;
    atmosphere.width = Math.round(width * density);
    atmosphere.height = Math.round(height * density);
    if (width && height) paint();
  }

  function animateAtmosphere(now) {
    frame = requestAnimationFrame(animateAtmosphere);
    if (lastPaint !== undefined && now - lastPaint < 31) return;
    if (lastPaint !== undefined) elapsed += now - lastPaint;
    lastPaint = now;
    paint();
  }

  function syncAtmosphere() {
    cancelAnimationFrame(frame);
    lastPaint = undefined;
    if (document.documentElement.classList.contains("motion-on") && !document.hidden) {
      frame = requestAnimationFrame(animateAtmosphere);
    }
  }

  atmosphere.hidden = false;
  new ResizeObserver(resizeAtmosphere).observe(atmosphere);
  document.addEventListener("prover-motion", syncAtmosphere);
  document.addEventListener("visibilitychange", syncAtmosphere);
  resizeAtmosphere();
  syncAtmosphere();
}
