// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./circle.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

import("./table.mjs");
// The circles with test money are a second part of the page, with a contract of their own.
import("./live-circle.mjs").then(({ start }) => start()).catch((error) => {
  console.warn("The real circle did not start.", error);
  document.getElementById("circle-status").textContent = "This part needs a newer browser. The practice table above still works.";
});
