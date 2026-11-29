import { projects, runExample } from "./projects.mjs?v=2";

const get = (id) => document.getElementById(id);
const list = get("projects");
const projectSelect = get("project-select");
const scenarioSelect = get("scenario");
const results = get("scenario-result");
const anchors = new Map();
let activeProject;

for (const project of projects) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = "#" + project.slug;
  link.textContent = project.name;
  item.append(link);
  list.append(item);
  anchors.set(project.slug, link);
  projectSelect.add(new Option(project.name, project.slug));
}

function showInputs() {
  const scenario = activeProject.examples[scenarioSelect.selectedIndex];
  get("scenario-input").textContent = JSON.stringify(scenario.input, null, 2);
  results.replaceChildren();
  delete results.dataset.accepted;
}

function setLink(id, link) {
  const element = get(id);
  element.hidden = !link;
  if (link) {
    element.href = link.href;
    element.textContent = link.label;
  }
}

function showProject(focus = false) {
  const slug = location.hash.slice(1);
  const project = projects.find((entry) => entry.slug === slug) ??
    projects.find((entry) => entry.slug === "silent-gavel");

  if (project === activeProject) return;
  if (activeProject) anchors.get(activeProject.slug).removeAttribute("aria-current");
  activeProject = project;
  anchors.get(project.slug).setAttribute("aria-current", "location");
  projectSelect.value = project.slug;
  const resource = project.simulatorGuide ?? project.link;
  get("project-status").textContent = project.simulatorGuide ? "Contract simulator" : project.link ? "Existing work" : "Synthetic starter";
  get("project-title").textContent = project.name;
  get("project-summary").textContent = project.summary;
  get("next-step").textContent = project.next;

  get("existing").hidden = !resource;
  get("starter").hidden = !project.examples;
  setLink("existing-link", resource);
  setLink("evidence-link", project.evidence);

  if (project.examples) {
    get("public-label").textContent = project.simulatorGuide ? "Simulated ledger output" : "Proposed public output";
    get("private-label").textContent = project.simulatorGuide ? "Off-ledger data" : "Proposed private data";
    get("public-output").textContent = project.publicOutput;
    get("private-plan").textContent = project.privatePlan;
    scenarioSelect.replaceChildren(...project.examples.map((scenario) => new Option(scenario.label)));
    showInputs();
  }

  if (focus) get("project").focus();
}

projectSelect.addEventListener("change", () => {
  location.hash = projectSelect.value;
});

scenarioSelect.addEventListener("change", showInputs);
get("scenario-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const outcome = runExample(activeProject, scenarioSelect.selectedIndex);
  const label = document.createElement("strong");
  label.textContent = outcome.accepted ? "Scenario passed" : "Scenario stopped";
  results.dataset.accepted = String(outcome.accepted);
  results.replaceChildren(label, document.createTextNode(outcome.message));
});

window.addEventListener("hashchange", () => {
  if (location.hash !== "#project") showProject(true);
});
showProject();
get("workbench").hidden = false;
