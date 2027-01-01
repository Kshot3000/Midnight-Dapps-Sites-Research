"use strict";

// Catalogue filters
const filters = document.querySelector("#catalogue-filters");
const filterButtons = [...filters.querySelectorAll("[data-filter]")];
const search = document.querySelector("#project-search");
const count = document.querySelector("#result-count");
const emptyState = document.querySelector("#empty-state");
const groups = [...document.querySelectorAll("#catalogue .group")];
const projects = [...document.querySelectorAll("[data-project]")].map((entry) => ({
  entry,
  kinds: entry.dataset.kind.split(" "),
  text: entry.textContent.toLowerCase().replace(/\s+/g, " "),
}));
let selectedKind = "all";

function applyFilters() {
  const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let visible = 0;
  for (const { entry, kinds, text } of projects) {
    entry.hidden = !((selectedKind === "all" || kinds.includes(selectedKind))
      && terms.every((term) => text.includes(term)));
    if (!entry.hidden) visible += 1;
  }
  for (const group of groups) {
    group.hidden = !group.querySelector("[data-project]:not([hidden])");
  }
  emptyState.hidden = visible !== 0;
  count.textContent = `Showing ${visible} of ${projects.length}`;
}

function selectKind(kind) {
  selectedKind = kind;
  for (const button of filterButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === kind));
  }
  applyFilters();
}

for (const button of filterButtons) {
  button.addEventListener("click", () => selectKind(button.dataset.filter));
}
search.addEventListener("input", applyFilters);
document.querySelector("#clear-filters").addEventListener("click", () => {
  search.value = "";
  selectKind("all");
  search.focus();
});
applyFilters();
filters.hidden = false;

// Example viewer. The private values are hidden from screen readers until they are shown.
const viewer = document.querySelector("#viewer-body");
const tabs = document.querySelector("#viewer-tabs");
const reveal = document.querySelector("#reveal");
const secrets = [...viewer.querySelectorAll("[data-secret]")].map((node) => ({ node, value: node.textContent }));

function setRevealed(shown) {
  viewer.classList.toggle("revealed", shown);
  reveal.setAttribute("aria-pressed", String(shown));
  for (const { node, value } of secrets) node.textContent = shown ? value : "Private";
}

for (const tab of tabs.querySelectorAll("button")) {
  tab.addEventListener("click", () => {
    for (const other of tabs.querySelectorAll("button")) {
      const selected = other === tab;
      other.setAttribute("aria-pressed", String(selected));
      document.getElementById(other.getAttribute("aria-controls")).hidden = !selected;
    }
    setRevealed(false);
  });
}
reveal.addEventListener("click", () => setRevealed(reveal.getAttribute("aria-pressed") !== "true"));
setRevealed(false);
tabs.hidden = false;
reveal.hidden = false;

// Tip addresses
const copyFeedback = document.querySelector("#copy-feedback");

for (const button of document.querySelectorAll("[data-copy]")) {
  const address = document.getElementById(button.dataset.copy);
  const walletName = button.closest(".wallet").querySelector("h3").textContent.trim();

  button.addEventListener("click", async () => {
    copyFeedback.textContent = "";
    try {
      await navigator.clipboard.writeText(address.textContent);
      copyFeedback.textContent = `${walletName} address copied.`;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(address);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyFeedback.textContent = `${walletName} address selected. Press Ctrl+C or Command+C to copy.`;
    }
  });

  button.hidden = false;
}

// The night scene. It draws behind the page, and the page works the same without it.
const page = document.documentElement;
const canvas = document.querySelector("#world-canvas");
const catalogue = document.querySelector("#catalogue");
const viewToggle = document.querySelector("#view-toggle");
const motionButton = document.querySelector("#motion");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let asList = false;

// On a wide screen with a graphics chip, the apps are objects you walk past. Phones, searches and filters get the wall of posters.
const wide = matchMedia("(min-width: 48rem)");
function updateLayout() {
  const narrowed = selectedKind !== "all" || search.value.trim() !== "";
  catalogue.classList.toggle("walk", page.classList.contains("has-world") && wide.matches && !asList && !narrowed);
  catalogue.classList.toggle("narrowed", narrowed);
  viewToggle.hidden = !page.classList.contains("has-world") || !wide.matches;
  for (const more of catalogue.querySelectorAll(".app .app-more")) more.open = catalogue.classList.contains("walk");
  viewToggle.setAttribute("aria-pressed", String(asList));
}
viewToggle.addEventListener("click", () => {
  asList = !asList;
  updateLayout();
  catalogue.scrollIntoView({ behavior: "instant" });
});
for (const button of filterButtons) button.addEventListener("click", updateLayout);
search.addEventListener("input", updateLayout);
document.querySelector("#clear-filters").addEventListener("click", updateLayout);
wide.addEventListener("change", updateLayout);
updateLayout();

// One poster shows its notes at a time.
catalogue.addEventListener("click", (event) => {
  const notes = event.target.closest(".app-more summary")?.parentElement;
  if (notes) for (const other of catalogue.querySelectorAll(".app-more[open]")) if (other !== notes) other.open = false;
});

// The header steps aside on the way down and comes back on the way up.
const header = document.querySelector("#site-header");
let lastScroll = scrollY;
addEventListener("scroll", () => {
  if (Math.abs(scrollY - lastScroll) < 8) return;
  header.classList.toggle("away", scrollY > lastScroll && scrollY > innerHeight * .5);
  header.classList.toggle("over", scrollY > innerHeight * .5);
  lastScroll = scrollY;
}, { passive: true });
header.addEventListener("focusin", () => header.classList.remove("away"));

async function openWorld() {
  const { createWorld } = await import("./world.js?v=1");
  const stops = [...document.querySelectorAll(".app[data-project]")];
  let still = calm.matches;
  const world = await createWorld(canvas, { stops: stops.map((stop) => stop.dataset.project), still });
  const { stage } = world;
  for (const [i, stop] of stops.entries()) stop.style.setProperty("--hue", `#${world.exhibits[i].hue.getHexString()}`);

  const rail = document.createElement("nav");
  rail.className = "rail";
  rail.setAttribute("aria-label", "Jump to an app");
  const marks = stops.map((stop) => {
    const link = document.createElement("a");
    const title = stop.querySelector("h4");
    link.href = `#${title.id}`;
    link.append(Object.assign(document.createElement("span"), { textContent: title.textContent }));
    link.style.setProperty("--hue", stop.style.getPropertyValue("--hue"));
    rail.append(link);
    return link;
  });
  catalogue.append(rail);

  const head = catalogue.querySelector(".section-head");
  const after = catalogue.querySelectorAll(".group")[1];
  const reveals = document.querySelector("#reveals");
  const support = document.querySelector("#support");
  const downloads = document.querySelector("#downloads");
  let shown = null;
  let first = true;

  // Turn the scroll position into a place along the walk.
  function place() {
    const middle = innerHeight / 2;
    const center = (node) => { const r = node.getBoundingClientRect(); return r.top + r.height / 2 - middle; };
    if (support.getBoundingClientRect().top < innerHeight) return { at: stops.length, dim: 0 };
    if (!catalogue.classList.contains("walk")) return { at: -1, dim: catalogue.getBoundingClientRect().top < middle ? .72 : reveals.getBoundingClientRect().top < middle ? .35 : 0 };
    const points = [[center(head), -1], ...stops.map((stop, i) => [center(stop), i]), [after.getBoundingClientRect().top - middle, stops.length]];
    if (points[0][0] > 0) return { at: -1, dim: reveals.getBoundingClientRect().top < middle * .8 ? .45 : 0 };
    for (let i = 1; i < points.length; i++) {
      if (points[i][0] <= 0) continue;
      const [a, from] = points[i - 1], [b, to] = points[i];
      return { at: from + (to - from) * (-a / (b - a)), dim: i === 1 ? .45 * Math.max(0, 1 + a / (b - a) * 1.6) : 0 };
    }
    return { at: stops.length, dim: .66 };
  }
  const covered = () => downloads.getBoundingClientRect().top <= 0 && support.getBoundingClientRect().top > innerHeight;

  let fade = 0;
  function follow() {
    const { at, dim } = place();
    world.dim(dim);
    const here = Math.round(at);
    const walking = at > -.6 && at < stops.length - .4 && catalogue.classList.contains("walk");
    rail.classList.toggle("on", walking);
    page.classList.toggle("walking", walking);
    marks.forEach((mark, i) => { if (i === here && walking) mark.setAttribute("aria-current", "true"); else mark.removeAttribute("aria-current"); });
    if (still) {
      // Without motion, cut from one still picture to the next.
      const key = here + "/" + dim;
      if (shown === key) return;
      shown = key;
      world.go(here, true);
      canvas.style.opacity = 0;
      clearTimeout(fade);
      fade = setTimeout(() => { world.settle(); stage.draw(0); canvas.style.opacity = 1; }, first ? 0 : 160);
    } else {
      world.go(at, first);
      if (covered() || document.hidden) stage.stop(); else stage.start();
    }
    first = false;
  }
  function setStill(value) {
    still = value;
    shown = null;
    canvas.style.opacity = 1;
    world.setStill(still);
    motionButton.setAttribute("aria-pressed", String(still));
    motionButton.ariaLabel = motionButton.title = still ? "Play motion" : "Pause motion";
    if (still) stage.stop();
    follow();
  }

  let width = 0;
  function resize() {
    // Phones change the height every time the address bar moves. Only redraw for a real change.
    const height = canvas.clientHeight;
    if (canvas.clientWidth === width && Math.abs(height - resize.height) < 120) return;
    width = canvas.clientWidth;
    resize.height = height;
    stage.resize();
    shown = null;
    follow();
  }
  stage.resize();
  addEventListener("resize", resize);
  addEventListener("scroll", follow, { passive: true });
  document.addEventListener("visibilitychange", follow);
  addEventListener("pointermove", (event) => { if (event.pointerType === "mouse") world.touch(event.clientX / innerWidth, event.clientY / innerHeight); }, { passive: true });
  addEventListener("pointerdown", (event) => world.touch(event.clientX / innerWidth, event.clientY / innerHeight, true), { passive: true });
  reveal.addEventListener("click", () => world.flash());
  calm.addEventListener("change", () => setStill(calm.matches));
  motionButton.addEventListener("click", () => setStill(!still));
  for (const node of [viewToggle, search, ...filterButtons, document.querySelector("#clear-filters")]) {
    node.addEventListener(node === search ? "input" : "click", () => requestAnimationFrame(follow));
  }
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); stage.stop(); closeWorld(); });
  motionButton.hidden = false;
  setStill(still);
  page.classList.add("world-ready");
}

function closeWorld() {
  page.classList.remove("has-world", "world-ready", "walking");
  motionButton.hidden = true;
  updateLayout();
}

if (page.classList.contains("has-world")) {
  const begin = () => openWorld().catch((error) => { console.warn("The 3D scene could not start.", error); closeWorld(); });
  if (document.readyState === "complete") begin(); else addEventListener("load", begin);
}
