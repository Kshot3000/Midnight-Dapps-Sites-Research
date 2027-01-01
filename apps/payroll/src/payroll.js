// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./envelope.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

import("./post.mjs");
