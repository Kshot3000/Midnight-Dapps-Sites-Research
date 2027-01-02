// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./marbles.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

import("./practice.mjs");

import("./live-job.mjs").then(({ start: open }) => open()).catch((error) => {
  console.warn(error);
  document.getElementById("job-status").textContent = "The part for real jobs could not start. Reload the page, or try another browser.";
});
