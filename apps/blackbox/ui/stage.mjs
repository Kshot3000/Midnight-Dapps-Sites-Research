// The stage: three insiders, one box. Every report goes through the same
// simulation as the forms below, and the photos that come out of the box are
// the ones that were encrypted when they went in.
import { openSimulation } from "./simulation.mjs";

const get = (id) => document.getElementById(id);
const stage = get("stage"), said = get("stage-said"), lamps = [...stage.querySelectorAll(".lamp")], photos = get("stage-photos");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, still.matches ? 0 : ms));
const INSIDERS = { Ana: "insider-a", Ben: "insider-b", Cal: "insider-c" };
const BARRELS = { orgId: "meridian", categoryId: "safety", targetId: "inspections" };
const ELSEWHERE = { orgId: "meridian", categoryId: "procurement", targetId: "tenders" };

// One made-up yard, photographed from three places.
function barrels(from) {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 340;
  const c = canvas.getContext("2d");
  c.fillStyle = "#b9d6f2"; c.fillRect(0, 0, 360, 340);
  c.fillStyle = "#566074"; c.fillRect(0, 170, 360, 170);
  c.translate(...[[0, 30], [-60, -30], [-190, -70]][from]);
  c.scale(...[[.85, .85], [1.15, 1.15], [1.45, 1.45]][from]);
  c.strokeStyle = "#28304a"; c.lineWidth = 4;
  for (let x = -40; x < 520; x += 24) { c.beginPath(); c.moveTo(x, 84); c.lineTo(x, 172); c.stroke(); }
  for (const y of [98, 150]) { c.beginPath(); c.moveTo(-60, y); c.lineTo(540, y); c.stroke(); }
  c.fillStyle = "#c6ef2f";
  for (const [x, y, w] of [[225, 262, 95], [290, 276, 70], [165, 274, 46]]) { c.beginPath(); c.ellipse(x, y, w, w * .23, 0, 0, 7); c.fill(); }
  for (const [x, y, color, dark] of [[70, 130, "#ffc53a", "#d99a12"], [170, 142, "#ff6a35", "#c8421a"], [275, 126, "#ffc53a", "#d99a12"]]) {
    c.fillStyle = color; c.fillRect(x, y, 78, 112);
    c.beginPath(); c.ellipse(x + 39, y + 112, 39, 11, 0, 0, 7); c.fill();
    c.fillStyle = dark; for (const band of [34, 74]) c.fillRect(x, y + band, 78, 6);
    c.fillStyle = "#fff4cf"; c.beginPath(); c.ellipse(x + 39, y, 39, 11, 0, 0, 7); c.fill();
  }
  c.fillStyle = "#c6ef2f"; c.fillRect(198, 196, 14, 66);
  return new Promise((done, fail) => canvas.toBlob((blob) => blob ? done(blob) : fail(new Error("no picture")), "image/png"));
}

const pictures = await Promise.all([0, 1, 2].map(barrels));
const LINES = [
  "The stage is dark. Nobody has reported anything.",
  "One report. It could be a grudge, so the box stays shut.",
  "Two people report the same thing. Still shut.",
  "Three of three. The lights make white, and the box will open.",
];
let app, key, on, urls = [], busy = false;

function light() {
  stage.dataset.on = on.join(" ");
  for (const lamp of lamps) {
    const lit = on.includes(lamp.dataset.who);
    lamp.setAttribute("aria-pressed", String(lit));
    lamp.querySelector(".says").textContent = lit ? "has reported" : "press to report";
  }
  get("stage-public").textContent = on.length ? `${on.length} of 3 reports about this, and not who sent them` : "no reports about this";
}

async function setUp() {
  app = await openSimulation(pictures[0]);
  key = app.connectInvestigator("meridian");
  on = [];
  for (const url of urls) URL.revokeObjectURL(url);
  urls = [];
  photos.replaceChildren();
  stage.classList.remove("open");
  said.textContent = LINES[0];
  get("stage-open").hidden = false;
  get("stage-again").hidden = true;
  light();
}

function shake() {
  if (still.matches) return;
  for (const part of stage.querySelectorAll(".box, .edges")) part.animate([0, -9, 8, -6, 4, 0].map((x) => ({ translate: `${x}px 0` })), 380);
}

async function report(who) {
  const evidence = await app.sealEvidence("meridian", pictures[Object.keys(INSIDERS).indexOf(who)]);
  return app.submit(BARRELS, INSIDERS[who], evidence);
}

const once = (work) => async (...given) => {
  if (busy) return;
  busy = true;
  try { await work(...given); } finally { busy = false; }
};

for (const lamp of lamps) {
  lamp.addEventListener("click", once(async () => {
    const { who } = lamp.dataset;
    try {
      const { count } = await report(who);
      on.push(who);
      light();
      said.textContent = LINES[count];
    } catch (error) {
      if (error.code !== "DUPLICATE") throw error;
      said.textContent = `${who} has reported this already. The count stays at ${on.length}.`;
      shake();
    }
  }));
}

get("stage-open").addEventListener("click", once(async () => {
  let images;
  try {
    images = await app.decrypt(key, BARRELS);
  } catch (error) {
    if (error.code !== "LOCKED") throw error;
    shake();
    said.textContent = on.length ? `Shut. The investigator’s key does nothing at ${on.length} of 3.` : "Shut, and empty. Someone has to report it first.";
    return;
  }
  urls = images.map((image) => URL.createObjectURL(image));
  photos.replaceChildren(...urls.map((url, i) => {
    const photo = document.createElement("img");
    photo.src = url;
    photo.alt = `Photo ${i + 1} of the leaking barrels`;
    return photo;
  }));
  await Promise.all([...photos.children].map((photo) => photo.decode().catch(() => {})));
  stage.classList.add("open");
  said.textContent = "Open. The investigator sees all three photos at the same moment.";
  get("stage-open").hidden = true;
  get("stage-again").hidden = false;
  get("stage-again").focus({ preventScroll: true });
}));
get("stage-again").addEventListener("click", once(async () => { await setUp(); lamps[0].focus({ preventScroll: true }); }));

// --- Cheats. Each one gets a box of its own. ---

const tricks = {
  async twice(box) {
    await box.send(BARRELS, "insider-a");
    return { lit: 1, code: "DUPLICATE", run: () => box.send(BARRELS, "insider-a"), says: "Turned away. Ana counts once, however many reports she sends." };
  },
  async outsider(box) {
    return { lit: 0, code: "NON_MEMBER", run: () => box.send(BARRELS, "non-member"), says: "Turned away. They aren't on the company's list of insiders." };
  },
  async rival(box) {
    await box.send(BARRELS, "insider-a");
    return { lit: 1, code: "NON_MEMBER", run: () => box.send(BARRELS, "insider-d"), says: "Turned away. A Cinder Logistics credential counts for Cinder Logistics only." };
  },
  async empty(box) {
    return { lit: 0, code: "NO_EVIDENCE", run: () => box.app.submit(BARRELS, "insider-b", {}), says: "Turned away. There is no report without sealed evidence." };
  },
  async key(box) {
    for (const who of Object.values(INSIDERS)) await box.send(BARRELS, who);
    return { lit: 3, code: "KEY_SCOPE", run: () => box.app.decrypt(box.app.connectInvestigator("cinder"), BARRELS), says: "Shut. That key only fits boxes at its own company." };
  },
  async split(box) {
    await box.send(BARRELS, "insider-a");
    await box.send(BARRELS, "insider-b");
    await box.send(ELSEWHERE, "insider-c");
    return { lit: 2, code: "LOCKED", run: () => box.app.decrypt(box.app.connectInvestigator("meridian"), BARRELS), says: "Shut. Reports only add up when they are about the same thing." };
  },
};

for (const card of document.querySelectorAll("[data-trick]")) {
  const button = card.querySelector("button"), outcome = card.querySelector(".outcome");
  button.disabled = false;
  button.addEventListener("click", async () => {
    button.disabled = true;
    card.dataset.state = "trying";
    outcome.textContent = "";
    let held = false, says;
    try {
      const fresh = await openSimulation(pictures[0]);
      const box = { app: fresh, send: async (route, who) => fresh.submit(route, who, await fresh.sealEvidence(route.orgId, pictures[1])) };
      const cheat = await tricks[card.dataset.trick](box);
      card.dataset.lit = cheat.lit;
      await wait(650);
      try { await cheat.run(); } catch (error) { held = error.code === cheat.code; }
      says = cheat.says;
    } catch (error) { console.error(error); }
    card.dataset.state = held ? "held" : "broke";
    outcome.textContent = held ? says : "That should have been refused. Please tell us.";
    button.disabled = false;
  });
}

await setUp();
for (const control of [...lamps, get("stage-open")]) control.disabled = false;
