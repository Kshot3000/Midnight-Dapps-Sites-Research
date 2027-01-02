// A jar of DUST to play with. Every number comes from dust-model.js, the same
// maths as the planner below. Only the clock is faster: two seconds a day.
import {
  GENERATION_DECAY_RATE, SECONDS_PER_DAY, SPECKS_PER_DUST, STARS_PER_NIGHT,
  capSpecks, formatDust, formatWait, nightStarsForSingleFee, formatNight, secondsToCapFrom, secondsToZero, secondsUntilAffordable,
} from "./dust-model.js?v=6";

const FEE = SPECKS_PER_DUST / 5n; // 0.2 DUST, rounded up from a real fee
const AMOUNTS = [1n, 10n, 100n, 1000n, 10000n];
const DAY = Number(SECONDS_PER_DAY), SPEED = DAY / 2; // simulated seconds for each real one
const GRAINS = 1500;

export function bindJar(doc) {
  const $ = (id) => doc.getElementById(id);
  const canvas = $("jar-canvas"), pen = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let amount = 1, specks = 0n, seconds = 0, held = true, playing = false, seen = false, last = 0, size = [1, 1], jarSize = .6, note = "";
  const stars = () => AMOUNTS[amount] * STARS_PER_NIGHT, cap = () => capSpecks(stars());
  const dust = (value) => formatDust(value - value % (SPECKS_PER_DUST / 100n)); // two places are plenty here

  // Each grain has a place in the jar, and shows once the jar is that full.
  const rows = Array.from({ length: GRAINS }, (_, i) => ({
    rank: (i + Math.random()) / GRAINS, x: Math.random() * 2 - 1, glow: .45 + Math.random() * .55, r: .7 + Math.random() * 1.5, turn: Math.random() * 6.3, t: 0, out: 0,
  }));

  function pass(simulated) { // simulated seconds go by
    const step = BigInt(Math.round(simulated)) * stars() * GENERATION_DECAY_RATE;
    seconds += simulated;
    specks = held ? (specks + step > cap() ? cap() : specks + step) : (specks > step ? specks - step : 0n);
  }
  const finished = () => (held ? specks === cap() : specks === 0n);

  function layout() {
    const [w, h] = size, narrow = w < 560;
    jarSize += ((.5 + amount * .125) - jarSize) * (still.matches ? 1 : .12);
    const jh = h * .84 * jarSize, jw = Math.min(jh * .62, w * .42), jx = w * (narrow ? .74 : .7), base = h * .93;
    return { jx, jw, top: base - jh, base, jh, mx: w * (narrow ? .25 : .27), my: h * (narrow ? .27 : .34), mr: Math.min(w * .19, h * .27) * (.5 + amount * .125) };
  }

  function paint(now) {
    const [w, h] = size, { jx, jw, top, base, jh, mx, my, mr } = layout();
    const full = Number(specks * 10000n / cap()) / 10000, depth = jh * .84;
    pen.clearRect(0, 0, w, h);
    const halo = pen.createRadialGradient(mx, my, mr * .8, mx, my, Math.max(mr, Math.min(mr * 2.3, mx, my)));
    halo.addColorStop(0, held ? "#ff9d3a66" : "#ff9d3a00"); halo.addColorStop(1, "#ff9d3a00");
    pen.fillStyle = halo; pen.fillRect(0, 0, w, h);

    // The moon is the NIGHT. Spend it and only its outline is left.
    pen.beginPath(); pen.arc(mx, my, mr, 0, 7);
    if (held) {
      const lit = pen.createRadialGradient(mx + mr * .5, my - mr * .5, mr * .1, mx, my, mr * 1.1);
      lit.addColorStop(0, "#c79f6c"); lit.addColorStop(.45, "#54402e"); lit.addColorStop(1, "#0d0906");
      pen.fillStyle = lit; pen.fill();
      pen.save(); pen.clip();
      for (const [x, y, r] of [[.38, -.5, .2], [.62, -.08, .13], [.05, -.2, .16], [.3, .3, .24], [-.35, .1, .18], [-.2, -.62, .12], [-.1, .6, .15]]) {
        pen.beginPath(); pen.arc(mx + x * mr, my + y * mr, r * mr, 0, 7); pen.fillStyle = "#1d120870"; pen.fill();
        pen.beginPath(); pen.arc(mx + x * mr - r * mr * .1, my + y * mr + r * mr * .1, r * mr * .92, .2, 2.2); pen.strokeStyle = "#ffe3ad38"; pen.lineWidth = 1.5; pen.stroke();
      }
      pen.restore();
    } else { pen.setLineDash([5, 7]); pen.strokeStyle = "#d3bea2"; pen.lineWidth = 2; pen.stroke(); pen.setLineDash([]); }

    pen.globalCompositeOperation = "lighter";
    // A stream runs from the moon to the jar while it's making DUST.
    if (held && !finished() && !still.matches) for (let i = 0; i < 90; i++) {
      const t = (now / 1500 + i / 90 + (i % 7) * .013) % 1, bend = Math.sin(t * Math.PI), spread = Math.sin(i * 12.9) * 9 * (1 - t);
      pen.fillStyle = `rgba(255,${185 + i % 50},95,${.25 + bend * .6})`;
      pen.beginPath(); pen.arc(mx + mr * .7 + (jx - mx - mr * .7) * t + spread, my - mr * .4 + (top + 4 - my + mr * .4) * t * t - bend * h * .1 + spread, 1.1 + (i % 3) * .5, 0, 7); pen.fill();
    }
    for (const grain of rows) {
      const inside = grain.rank < full;
      grain.t += ((inside ? 1 : 0) - grain.t) * (still.matches ? 1 : inside ? .16 : .07);
      if (grain.t < .02) continue;
      const gx = jx + grain.x * jw * .43, gy = base - jh * .05 - grain.rank * depth, away = inside ? 0 : 1 - grain.t;
      const fromTop = inside ? 1 - grain.t : 0;
      const x = gx + away * away * (held ? w * .32 : 0) * Math.sign(grain.x + .4), y = gy - away * (held ? h * .5 : -jh * .1) - fromTop * (gy - top) * .5;
      const shimmer = still.matches ? 1 : .72 + .28 * Math.sin(now / 420 + grain.turn);
      pen.globalAlpha = Math.min(1, grain.t * 1.4) * grain.glow * shimmer;
      pen.fillStyle = grain.glow > .86 ? "#fff0c4" : "#ffb24a";
      pen.beginPath(); pen.arc(x, y, grain.r, 0, 7); pen.fill();
    }
    pen.globalAlpha = 1;
    const level = base - jh * .05 - full * depth;
    if (full > .004) { const shine = pen.createLinearGradient(0, level - 10, 0, base); shine.addColorStop(0, "#ffc15a00"); shine.addColorStop(.08, "#ffb24a3d"); shine.addColorStop(1, "#d9731c2e"); pen.fillStyle = shine; pen.fillRect(jx - jw * .46, level - 10, jw * .92, base - jh * .03 - level + 10); }
    pen.globalCompositeOperation = "source-over";

    // Glass, with a mark for each day it takes to fill.
    const glass = pen.createLinearGradient(jx - jw / 2, 0, jx + jw / 2, 0);
    for (const [at, color] of [[0, "#ffe3adc0"], [.07, "#ffe3ad20"], [.22, "#ffe3ad33"], [.27, "#ffe3ad08"], [.9, "#ffe3ad14"], [1, "#ffe3adb0"]]) glass.addColorStop(at, color);
    pen.beginPath(); pen.roundRect(jx - jw / 2, top + jh * .07, jw, jh * .93, [jw * .14, jw * .14, jw * .1, jw * .1]); pen.fillStyle = glass; pen.fill(); pen.strokeStyle = "#ffe3ad99"; pen.lineWidth = 1.6; pen.stroke();
    pen.beginPath(); pen.ellipse(jx, top + jh * .03, jw * .47, jh * .022, 0, 0, 7); pen.fillStyle = "#ffe3ad1c"; pen.fill(); pen.stroke();
    pen.beginPath(); pen.moveTo(jx - jw * .47, top + jh * .03); pen.lineTo(jx - jw * .42, top + jh * .075); pen.moveTo(jx + jw * .47, top + jh * .03); pen.lineTo(jx + jw * .42, top + jh * .075); pen.stroke();
    for (let day = 1; day <= 7; day++) {
      const y = base - jh * .05 - depth * day / 7;
      pen.beginPath(); pen.moveTo(jx + jw * (day === 7 ? -.3 : .2), y); pen.lineTo(jx + jw * .42, y); pen.strokeStyle = day === 7 ? "#fff" : "#fff0d8a0"; pen.lineWidth = day === 7 ? 3 : 2; pen.stroke();
    }
    return rows.some((grain) => Math.abs((grain.rank < full ? 1 : 0) - grain.t) > .02) || Math.abs((.5 + amount * .125) - jarSize) > .002;
  }

  function write() {
    const day = Math.floor(seconds / DAY);
    $("jar-day").textContent = `Day ${day}`;
    $("jar-now").textContent = dust(specks);
    $("jar-cap").textContent = `of ${dust(cap())} DUST`;
    $("jar-fees").textContent = `Pays for ${(specks / FEE).toLocaleString("en-US")} transactions at 0.2 each`;
  }
  function say(text) { note = text; $("jar-note").textContent = text; }

  function frame(now) {
    if (!seen) { last = 0; return; }
    const passed = last ? Math.min(now - last, 100) / 1000 : 0;
    last = now;
    if (playing) {
      pass(passed * SPEED);
      write();
      if (finished()) { playing = false; control(); say(held ? "Full. It stops here however long you wait, until you spend some." : "Empty. Get your NIGHT back and it starts again from zero."); }
    }
    const moving = paint(now);
    if (playing || moving) requestAnimationFrame(frame); else last = 0;
  }
  const wake = () => { if (seen && !last) { last = performance.now(); requestAnimationFrame(frame); } };
  function control() { $("jar-play").textContent = playing ? "Pause" : "Let time run"; }

  $("jar-night").addEventListener("input", (event) => {
    amount = Number(event.target.value);
    specks = 0n; seconds = 0; held = true; playing = !still.matches;
    label(); control(); write(); wake();
    say(`${AMOUNTS[amount].toLocaleString("en-US")} NIGHT makes ${dust(stars() * GENERATION_DECAY_RATE * SECONDS_PER_DAY)} DUST a day. A bigger jar, but still about a week to fill.`);
  });
  function label() {
    const text = `${AMOUNTS[amount].toLocaleString("en-US")} NIGHT`;
    $("jar-night-now").textContent = text;
    $("jar-night").setAttribute("aria-valuetext", text);
    $("jar-hold").textContent = held ? "Spend your NIGHT" : "Get your NIGHT back";
  }
  $("jar-play").addEventListener("click", () => {
    if (!playing && finished()) { specks = 0n; seconds = 0; held = true; label(); say("From the start: a new jar, and nothing in it."); }
    playing = !playing; control(); write(); wake();
  });
  $("jar-skip").addEventListener("click", () => {
    pass(DAY); write(); wake();
    say(finished() ? (held ? "Full. It stops here until you spend some." : "Empty. Without NIGHT, no more comes.")
      : held ? `A day later. Full in ${formatWait(secondsToCapFrom(stars(), specks))}.` : `A day later. Empty in ${formatWait(secondsToZero(stars(), specks))}.`);
  });
  for (const button of doc.querySelectorAll("[data-send]")) button.addEventListener("click", () => {
    const count = BigInt(button.dataset.send), fee = FEE * count, what = `${count} transaction${count === 1n ? "" : "s"}`;
    if (specks >= fee) {
      specks -= fee;
      say(`Sent ${what} for ${formatDust(fee)} DUST. ${held ? "You still have all your NIGHT, and the jar fills up again." : ""}`.trim());
    } else {
      const wait = secondsUntilAffordable(stars(), specks, fee, held);
      say(wait !== null ? `Not yet: ${what} cost ${formatDust(fee)} DUST. Wait ${formatWait(wait)}.`
        : held ? `This jar is too small. ${what[0].toUpperCase() + what.slice(1)} cost ${formatDust(fee)} DUST, so you’d need ${formatNight(nightStarsForSingleFee(fee))} NIGHT.` : `Not enough DUST for ${what}, and no NIGHT to make more.`);
    }
    write(); wake();
  });
  $("jar-hold").addEventListener("click", () => {
    held = !held; label(); control();
    if (held) { specks = 0n; seconds = 0; } // new NIGHT starts from empty
    playing = !still.matches && !finished(); control(); write(); wake();
    say(held ? "Your NIGHT is back, and it starts a new jar from empty." : "No NIGHT, no new DUST. What’s in the jar drains away, as fast as it came.");
  });

  function resize() {
    const box = canvas.getBoundingClientRect(), sharp = Math.min(devicePixelRatio || 1, 2);
    if (!box.width) return;
    size = [box.width, box.height];
    canvas.width = Math.round(box.width * sharp); canvas.height = Math.round(box.height * sharp);
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    paint(performance.now());
  }
  jarSize = .5 + amount * .125;
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen && !note && !still.matches) { playing = true; control(); }
    if (seen && !note) say("Registered NIGHT drips DUST into the jar. Each mark is a day.");
    wake();
  }, { threshold: .1 }).observe(canvas);
  label(); control(); write();
  $("jar-controls").disabled = false;
}
