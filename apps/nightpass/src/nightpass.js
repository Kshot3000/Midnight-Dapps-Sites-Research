
// The white room in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./foil.mjs").then(({ openFoil }) => openFoil(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}
import("./night.mjs");
// The real guest list is a second part of the page, with a contract of its own.
import("./live-list.mjs").then(({ start }) => start()).catch((error) => {
  console.warn("The real guest list did not start.", error);
  document.getElementById("list-status").textContent = "This part needs a newer browser. The practice doors above still work.";
});
