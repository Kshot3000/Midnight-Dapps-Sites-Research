// The original SVG remains visible without canvas or JavaScript.
(() => {
  const hero = document.querySelector('.hero');
  const toggle = hero.querySelector('.motion');
  const art = hero.querySelector('.art');
  const sky = hero.querySelector('.sky').getContext('2d');
  const orbit = hero.querySelector('.orbits').getContext('2d');
  if (!sky || !orbit) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stars = Array.from({length: 230}, () => ({
    x: Math.random(), y: Math.random(), size: 0.3 + Math.random(),
    phase: Math.random() * 6.28
  }));
  let width, height, frame, last = 0, time = 0;
  let paused = reduced.matches, visible = true;
  let x = 0, y = 0, targetX = 0, targetY = 0;

  function resize() {
    const scale = Math.min(devicePixelRatio, 1.5);
    width = hero.clientWidth;
    height = hero.clientHeight;
    for (const ctx of [sky, orbit]) {
      const canvas = ctx.canvas;
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }
    // Match the eclipse.svg viewBox and its centered origin.
    orbit.setTransform(orbit.canvas.width / 800, 0, 0, orbit.canvas.height / 700,
      orbit.canvas.width / 2, orbit.canvas.height / 2);
    draw();
  }

  function glow(cx, cy, radius, intensity) {
    const light = orbit.createRadialGradient(cx, cy, 0, cx, cy, radius);
    light.addColorStop(0, 'rgba(216,246,255,' + intensity + ')');
    light.addColorStop(1, 'rgba(36,129,255,0)');
    orbit.fillStyle = light;
    orbit.fillRect(cx-radius, cy-radius, radius*2, radius*2);
  }

  function satellite(rx, ry, angle, phase, size) {
    orbit.save();
    orbit.rotate(angle * Math.PI / 180);
    // The far half of each orbit disappears behind the opaque planet.
    if (Math.sin(phase) < 0) {
      orbit.beginPath();
      orbit.rect(-600,-600,1200,1200);
      orbit.moveTo(183, 0);
      orbit.arc(0, 0, 183, 0, Math.PI*2);
      orbit.clip('evenodd');
    }
    for (let i = 1; i <= 24; i++) {
      const start = phase - i * .018;
      orbit.beginPath();
      orbit.ellipse(0, 0, rx, ry, 0, start, start + .019);
      orbit.strokeStyle = 'rgba(153,211,255,' + (1-i/25) + ')';
      orbit.lineWidth = size * .6;
      orbit.stroke();
    }
    const cx = rx*Math.cos(phase), cy = ry*Math.sin(phase);
    glow(cx, cy, size*8, .85);
    orbit.fillStyle = '#fff';
    orbit.beginPath();
    orbit.arc(cx, cy, size, 0, Math.PI*2);
    orbit.fill();
    orbit.restore();
  }

  function draw() {
    sky.clearRect(0, 0, width, height);
    for (const star of stars) {
      sky.fillStyle = 'rgba(172,210,255,' + (.36+.25*Math.sin(time+star.phase)) + ')';
      sky.fillRect(star.x*width-x*star.size, star.y*height-y*star.size, star.size, star.size);
    }
    // Layered wave lines stay below the copy on narrow screens.
    const depth = Math.min(110, width*.12);
    for (let row=0; row<25; row++) {
      sky.beginPath();
      for (let i=0; i<=120; i++) {
        const u = i/120;
        const wave = .23*Math.sin(u*7+time*.4+row*.067)
          + .15*Math.cos(u*15-time*.32+row*.04);
        sky.lineTo(u*width, height-depth*(.67-row*.031+wave));
      }
      sky.strokeStyle = 'rgba(78,153,255,' + (.22-row*.006) + ')';
      sky.stroke();
    }
    orbit.clearRect(-400,-350,800,700);
    glow(-125,-134,107+18*Math.sin(time*1.5),.38);
    satellite(342,76,-23,time*.42+1,4.5);
    satellite(365,91,-23,time*.29+3.4,3);
    satellite(310,150,-46,time*.34+5.5,3.5);
  }

  function tick(now) {
    if (now-last >= 32) {
      time += Math.min(50, now-last)/1000;
      last = now;
      x += (targetX-x)*.12;
      y += (targetY-y)*.12;
      art.style.translate = x+'px '+y+'px';
      draw();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    toggle.textContent = paused ? 'Play motion' : 'Pause motion';
    document.body.classList.toggle('moving', !paused && !reduced.matches);
    if (!paused && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }

  hero.addEventListener('pointermove', event => {
    if (paused || reduced.matches || event.pointerType !== 'mouse') return;
    const box = hero.getBoundingClientRect();
    targetX = ((event.clientX-box.left)/width-.5)*22;
    targetY = ((event.clientY-box.top)/height-.5)*16;
  });
  hero.addEventListener('pointerleave', () => { targetX = targetY = 0; });
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  reduced.addEventListener('change', () => { paused = reduced.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(hero);
  new ResizeObserver(resize).observe(hero);
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const item = entry.target;
      reveal.unobserve(item);
      if (paused || reduced.matches) continue;
      item.classList.add("arrive");
      item.addEventListener("animationend", () => item.classList.remove("arrive"), {once:true});
    }
  });
  document.querySelectorAll(".steps li, #roadmap li, .rows>div").forEach(item => reveal.observe(item));
  toggle.hidden = false;
  resize();
  sync();
})();
