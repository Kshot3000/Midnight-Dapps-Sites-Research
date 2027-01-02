import { cleanImage, sampleImage } from "./evidence.mjs";
import { credentials, describeIncident, openSimulation, organizations, verifyCredential } from "./simulation.mjs";

const get = (id) => document.getElementById(id);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const viewLinks = all("[data-view]");
const steps = all("[data-step]");
const indicators = all("[data-step-indicator]");
const protection = Object.fromEntries(all("[data-protection]").map((row) => [row.dataset.protection, row.querySelector("strong")]));
const trustLine = "Verified on your device — zero personal data leaves this browser";

function feedback(element, message, tone = "neutral") {
  element.dataset.tone = tone;
  element.textContent = message;
  element.hidden = !message;
}

function options(select, entries, value) {
  select.replaceChildren(...entries.map(({ id, label }) => new Option(label, id)));
  if (entries.some(({ id }) => id === value)) select.value = value;
}

function showStep(number) {
  for (const step of steps) step.hidden = Number(step.dataset.step) !== number;
  for (const step of indicators) {
    const index = Number(step.dataset.stepIndicator);
    step.classList.toggle("completed", index < number);
    if (index === number) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  }
  steps[number - 1].querySelector("h2").focus();
}

function progressText({ count, threshold, unlocked }) {
  return count + " of " + threshold + " — " + (unlocked ? "threshold reached" : "still sealed");
}

function setMeter(id, { count, threshold }) {
  const meter = get(id);
  meter.max = threshold;
  meter.value = Math.min(count, threshold);
  meter.setAttribute("aria-valuetext", count + " of " + threshold);
}

async function start() {
  if (!window.isSecureContext || !globalThis.crypto?.subtle) {
    throw new Error("Open BlackBox over HTTPS or localhost to use local encryption.");
  }

  const app = await openSimulation(await sampleImage());
  let credentialId;
  let incident;
  let sealed;
  let preparing = false;
  let investigator;
  let watched = [];
  let currentView = "report";
  let caseVersion = 0;
  let imageUrls = [];

  const credential = get("credential");
  const org = get("organization");
  const category = get("category");
  const target = get("target");
  const fileField = get("image-file");
  const watchField = get("incident-watch");

  options(credential, credentials);
  options(org, organizations);
  options(get("key-organization"), organizations);

  function populateTargets() {
    const selectedOrg = organizations.find(({ id }) => id === org.value);
    options(target, selectedOrg.categories.find(({ id }) => id === category.value).targets);
  }

  function populateCategories() {
    options(category, organizations.find(({ id }) => id === org.value).categories);
    populateTargets();
  }

  function resetProtection() {
    sealed = undefined;
    protection.metadata.textContent = "Waiting for image";
    protection.encryption.textContent = "Waiting for image";
    get("to-submit").disabled = true;
    feedback(get("evidence-result"), "");
  }

  function resetCredential() {
    credentialId = undefined;
    get("credential-next").hidden = true;
    feedback(get("credential-result"), "");
  }

  function clearDecrypted() {
    caseVersion += 1;
    for (const url of imageUrls) URL.revokeObjectURL(url);
    imageUrls = [];
    get("decrypted-images").replaceChildren();
    get("decrypt").disabled = false;
    feedback(get("decrypt-result"), "");
  }

  function currentIncident() {
    return watched[Number(watchField.value)];
  }

  function describeTitle(route) {
    const { category, target } = describeIncident(route);
    return category.label + " · " + target.label;
  }

  function renderCase() {
    clearDecrypted();
    const record = currentIncident();
    get("watched-case").hidden = !record;
    if (!record) return;
    get("case-state").dataset.state = record.unlocked ? "unlocked" : "locked";
    get("case-title").textContent = record.unlocked ? "Threshold reached" : "Locked below threshold";
    get("case-progress").textContent = progressText(record);
    setMeter("case-meter", record);
    get("case-note").textContent = record.unlocked
      ? "This simulated threshold reflects corroboration. It does not establish whether an allegation is true."
      : "This incident’s sample evidence remains sealed while it is below its threshold.";
    get("open-evidence").hidden = !record.unlocked;
  }

  function renderWatch() {
    const previous = watchField.selectedOptions[0]?.textContent;
    watched = app.watch(investigator);
    options(watchField, watched.map((route, index) => ({ id: String(index), label: describeTitle(route) })));
    const selected = Array.from(watchField.options).find((option) => option.textContent === previous);
    if (selected) watchField.value = selected.value;
    get("watch-empty").hidden = watched.length !== 0;
    renderCase();
  }

  function renderMonitor() {
    const { activeOrganizations, thresholdsReached, sponsor } = app.monitor();
    get("monitor-orgs").textContent = activeOrganizations;
    get("monitor-thresholds").textContent = thresholdsReached;
    get("monitor-sponsor").textContent = sponsor;
  }

  function showView(view, focus = false) {
    if (view !== "investigate") clearDecrypted();
    currentView = view;
    for (const link of viewLinks) {
      const active = link.dataset.view === view;
      get(link.dataset.view).hidden = !active;
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (view === "monitor") renderMonitor();
    if (view === "investigate" && investigator) renderWatch();
    if (focus) {
      const heading = view === "report" ? "[data-step]:not([hidden]) h2" : "h2";
      get(view).querySelector(heading).focus({ preventScroll: true });
    }
  }

  function readHash() {
    const hash = location.hash.slice(1);
    return viewLinks.some((link) => link.dataset.view === hash) ? hash : undefined;
  }

  window.addEventListener("hashchange", () => {
    const view = readHash();
    if (view) get("bench").open = true;
    if (view) showView(view, true);
  });

  credential.addEventListener("change", resetCredential);
  get("credential-form").addEventListener("submit", (event) => {
    event.preventDefault();
    resetCredential();
    try {
      verifyCredential(credential.value);
      credentialId = credential.value;
      feedback(get("credential-result"), "Simulated credential accepted.\n" + trustLine, "success");
      get("credential-next").hidden = false;
    } catch (error) {
      feedback(get("credential-result"), "Non-member rejected. " + error.message, "error");
    }
  });

  get("to-incident").addEventListener("click", () => {
    org.value = verifyCredential(credentialId).orgId;
    populateCategories();
    feedback(get("incident-result"), "");
    showStep(2);
  });

  org.addEventListener("change", populateCategories);
  category.addEventListener("change", populateTargets);
  get("incident-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const selection = { orgId: org.value, categoryId: category.value, targetId: target.value };
    if (verifyCredential(credentialId).orgId !== selection.orgId) {
      feedback(get("incident-result"), "Non-member rejected. Use a sample credential issued by this organization.", "error");
      return;
    }
    describeIncident(selection);
    incident = selection;
    fileField.value = "";
    get("seal-file").disabled = true;
    resetProtection();
    showStep(3);
  });

  fileField.addEventListener("change", () => {
    resetProtection();
    get("seal-file").disabled = !fileField.files.length;
    if (fileField.files.length) feedback(get("evidence-result"), "Image loaded in this tab. Scrub and encrypt it before continuing.");
  });

  async function prepareEvidence(file) {
    if (preparing) return;
    preparing = true;
    resetProtection();
    const back = get("evidence-title").parentElement.querySelector("[data-back]");
    const controls = [fileField, get("sample"), get("seal-file"), back];
    controls.forEach((control) => { control.disabled = true; });
    try {
      protection.metadata.textContent = file ? "Re-encoding…" : "Creating sample…";
      const scrubbed = file ? await cleanImage(file) : await sampleImage();
      protection.metadata.textContent = file ? "Re-encoded as PNG" : "Sample generated here";
      fileField.value = "";
      protection.encryption.textContent = "Encrypting…";
      sealed = await app.sealEvidence(incident.orgId, scrubbed);
      protection.encryption.textContent = "Encrypted on this device";
      feedback(get("evidence-result"), "Encrypted image ready in this tab.", "success");
      get("to-submit").disabled = false;
    } catch (error) {
      resetProtection();
      feedback(get("evidence-result"), error.message, "error");
    } finally {
      controls.forEach((control) => { control.disabled = false; });
      get("seal-file").disabled = !fileField.files.length;
      preparing = false;
    }
  }

  get("sample").addEventListener("click", () => prepareEvidence());
  get("evidence-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const [file] = fileField.files;
    if (file) prepareEvidence(file);
  });

  get("to-submit").addEventListener("click", () => {
    const { org } = describeIncident(incident);
    get("review-org").textContent = org.label;
    get("review-incident").textContent = describeTitle(incident);
    get("submit-report").disabled = false;
    get("restart-report").hidden = true;
    feedback(get("submit-result"), "");
    showStep(4);
  });

  get("submit-report").addEventListener("click", () => {
    try {
      const receipt = app.submit(incident, credentialId, sealed);
      sealed = undefined;
      get("receipt-reference").value = receipt.reference;
      get("receipt-progress").textContent = progressText(receipt);
      get("receipt").dataset.state = receipt.unlocked ? "unlocked" : "locked";
      setMeter("receipt-meter", receipt);
      get("review").hidden = true;
      get("receipt").hidden = false;
      get("receipt-title").focus();
    } catch (error) {
      const title = error.code === "DUPLICATE" ? "Duplicate report rejected."
        : error.code === "NON_MEMBER" ? "Non-member rejected." : "Submission stopped.";
      feedback(get("submit-result"), title + " " + error.message, "error");
      get("submit-report").disabled = true;
      get("restart-report").hidden = false;
    }
  });

  function startAnotherReport() {
    resetCredential();
    resetProtection();
    incident = undefined;
    get("receipt").hidden = true;
    get("review").hidden = false;
    get("receipt-reference").value = "";
    get("copy-result").textContent = "";
    showStep(1);
  }
  get("new-report").addEventListener("click", startAnotherReport);
  get("restart-report").addEventListener("click", startAnotherReport);

  get("copy-receipt").addEventListener("click", async () => {
    const reference = get("receipt-reference");
    try {
      await navigator.clipboard.writeText(reference.value);
      get("copy-result").textContent = "Receipt reference copied.";
    } catch {
      reference.select();
      get("copy-result").textContent = "Receipt reference selected for copying.";
    }
  });

  for (const button of all("[data-back]")) {
    button.addEventListener("click", () => showStep(Number(button.dataset.back)));
  }

  get("key-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const scope = get("key-organization");
    investigator = app.connectInvestigator(scope.value);
    get("key-scope").textContent = "Sample key connected for " + scope.selectedOptions[0].textContent + ".";
    get("key-form").hidden = true;
    get("watch").hidden = false;
    renderWatch();
    get("disconnect-key").focus();
  });

  get("disconnect-key").addEventListener("click", () => {
    app.disconnectInvestigator(investigator);
    investigator = undefined;
    clearDecrypted();
    get("watch").hidden = true;
    get("key-form").hidden = false;
    get("key-organization").focus();
  });

  watchField.addEventListener("change", renderCase);

  get("decrypt").addEventListener("click", async () => {
    clearDecrypted();
    const version = caseVersion;
    get("decrypt").disabled = true;
    feedback(get("decrypt-result"), "Decrypting sample evidence on this device.");
    try {
      const images = await app.decrypt(investigator, currentIncident());
      if (currentView !== "investigate" || version !== caseVersion) return;
      imageUrls = images.map((image) => URL.createObjectURL(image));
      const nodes = imageUrls.map((url, index) => {
        const img = document.createElement("img");
        img.src = url;
        img.alt = "Decrypted simulated evidence " + (index + 1);
        return img;
      });
      get("decrypted-images").replaceChildren(...nodes);
      feedback(get("decrypt-result"), "Sample evidence decrypted on this device.", "success");
    } catch (error) {
      if (version === caseVersion) feedback(get("decrypt-result"), error.message, "error");
    } finally {
      if (version === caseVersion) get("decrypt").disabled = false;
    }
  });

  populateCategories();
  if (readHash()) get("bench").open = true;
  showView(readHash() ?? "report");
  get("demo-interface").hidden = false;
}

start().catch((error) => {
  feedback(get("startup"), "Simulation could not start. " + error.message, "error");
});
