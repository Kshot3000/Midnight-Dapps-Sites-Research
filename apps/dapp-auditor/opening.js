// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./scene.js?v=11").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}
