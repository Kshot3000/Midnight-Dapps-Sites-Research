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
