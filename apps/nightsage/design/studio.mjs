const get = (id) => document.getElementById(id);
const panels = [...document.querySelectorAll("[data-stage]")];
const steps = [...document.querySelectorAll(".side li")];
const tier = get("tier");
const model = get("model");
const prompt = get("prompt");
const messages = get("messages");
const download = get("download");

const boundaries = {
  Anonymized: "Planned boundary: the relay removes selected metadata, and the provider still receives readable prompt text.",
  Private: "Planned boundary: the hosted backend receives readable prompts. Zero retention depends on the deployed backend policy.",
  Local: "Planned boundary: model processing stays on your device. Access and receipt traffic are separate from prompts.",
  Sealed: "Planned boundary: encryption terminates at the intended inference endpoint, which decrypts for computation.",
};
const canned = [
  "A session receipt records the model profile, selected mode and session times. It leaves out your prompts and replies.",
  "Local mode would run prompts on your own hardware. This demo uses sample replies for every mode.",
  "The access gateway would check a credential claim. You choose the processing mode separately before starting a chat.",
];
let stage = 0;
let reply = 0;
let terms = null;
let receipt = null;

function showStage(index) {
  stage = index;
  panels.forEach((panel, i) => { panel.hidden = i !== index; });
  steps.forEach((step, i) => {
    if (i === index) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  });
  panels[index].querySelector("h1").focus();
}

function showBoundary() {
  get("tier-note").textContent = boundaries[tier.value];
}

function addMessage(label, text, kind) {
  const message = document.createElement("p");
  message.className = "message " + kind;
  const sender = document.createElement("strong");
  sender.textContent = label;
  message.append(sender, document.createTextNode(text));
  messages.append(message);
  messages.scrollTop = messages.scrollHeight;
}

get("connect").addEventListener("click", () => {
  if (stage === 0) showStage(1);
});
get("verify").addEventListener("click", () => {
  if (stage === 1) showStage(2);
});
tier.addEventListener("change", showBoundary);

get("config").addEventListener("submit", (event) => {
  event.preventDefault();
  if (stage !== 2) return;
  terms = { model: model.value, mode: tier.value, startedAt: new Date().toISOString() };
  get("session-mode").textContent = terms.model + " · " + terms.mode + " mode";
  get("chat-boundary").textContent = boundaries[terms.mode];
  addMessage("NightSage · canned reply", "This is a simulated session. Try asking what your receipt contains.", "assistant");
  showStage(3);
});

get("sample").addEventListener("click", () => {
  prompt.value = "What is in my receipt?";
  prompt.focus();
});

get("chat").addEventListener("submit", (event) => {
  event.preventDefault();
  if (stage !== 3) return;
  const input = prompt.value.trim();
  if (!input) {
    prompt.focus();
    return;
  }
  addMessage("You", input, "user");
  addMessage("NightSage · canned reply", canned[reply % canned.length], "assistant");
  reply += 1;
  prompt.value = "";
  prompt.focus();
});

get("end").addEventListener("click", async () => {
  if (stage !== 3) return;
  const snapshot = {
    ...terms,
    endedAt: new Date().toISOString(),
    nonce: Array.from(crypto.getRandomValues(new Uint8Array(16)),
      (byte) => byte.toString(16).padStart(2, "0")).join(""),
  };
  terms = snapshot;
  prompt.value = "";
  messages.replaceChildren();
  get("receipt-model").textContent = snapshot.model;
  get("receipt-tier").textContent = snapshot.mode;
  get("receipt-time").textContent = snapshot.startedAt;
  get("receipt-digest").textContent = "Calculating…";
  showStage(4);

  try {
    const data = new TextEncoder().encode(JSON.stringify(snapshot));
    const hash = await crypto.subtle.digest("SHA-256", data);
    if (terms !== snapshot) return;
    const digest = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
    receipt = { kind: "nightsage-local-example", algorithm: "SHA-256", terms: snapshot, digest };
    get("receipt-digest").textContent = digest;
    download.disabled = false;
  } catch {
    if (terms === snapshot) get("receipt-digest").textContent = "Digest unavailable. Open this demo on HTTPS or localhost.";
  }
});

download.addEventListener("click", () => {
  if (!receipt) return;
  const blob = new Blob([JSON.stringify(receipt, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "nightsage-demo-receipt.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

get("restart").addEventListener("click", () => {
  terms = null;
  receipt = null;
  reply = 0;
  download.disabled = true;
  get("config").reset();
  showBoundary();
  showStage(0);
});

showBoundary();
get("studio").hidden = false;
