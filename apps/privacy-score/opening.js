// The scene in the opening is an extra. The page works the same without it.
// Its windows are the directory's own entries, so a changed score moves its blind too.
if (document.documentElement.classList.contains("has-3d")) {
  Promise.all([import("./scene.js?v=5"), import("./src/directory.mjs"), import("./src/score.mjs")]).then(([{ openScene }, { DIRECTORY }, { scoreDirectory }]) =>
    openScene(document.getElementById("hero"), scoreDirectory(DIRECTORY).map(({ entry, result }) => ({ name: entry.name, score: result.score, grade: result.grade })))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}
