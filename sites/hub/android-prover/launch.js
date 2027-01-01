const feedback = document.getElementById("copy-status");
let clearFeedback;

if (navigator.clipboard?.writeText) {
  for (const button of document.querySelectorAll("[data-copy]")) {
    const source = document.getElementById(button.dataset.copy);
    button.hidden = false;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(source.textContent.trim());
        feedback.textContent = source.id === "endpoint" ? "Server URL copied." : "Donation address copied.";
      } catch {
        feedback.textContent = "Clipboard unavailable. Select the text to copy it.";
      }
      clearTimeout(clearFeedback);
      clearFeedback = setTimeout(() => { feedback.textContent = ""; }, 4500);
    });
  }
}

// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./scene.js?v=1").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}
