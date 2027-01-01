// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./urn.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

import("./agora.mjs");
// The real vote is a second part of the page, with a contract of its own.
import("./live-vote.mjs").then(({ start }) => start()).catch((error) => {
  console.warn("The real vote did not start.", error);
  document.getElementById("group-status").textContent = "This part needs a newer browser. The practice vote above still works.";
});
