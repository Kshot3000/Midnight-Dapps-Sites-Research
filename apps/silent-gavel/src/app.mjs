import lotImage from "../../../sites/hub/ideas/assets/obsidian-study.webp?url";

// The auction room in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./stage.mjs").then(({ openStage }) => openStage(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

const get = (id) => document.getElementById(id);
get("lot-image").src = lotImage;

import("./evening.mjs").then(({ start }) => start()).catch((error) => {
  console.warn(error);
  get("evening-status").textContent = "The practice auction could not start. Reload the page to try again.";
});
import("./live-auction.mjs").then(({ start }) => start()).catch((error) => {
  console.warn(error);
  get("live-status").textContent = "Real auctions could not start. Reload the page to try again.";
});
