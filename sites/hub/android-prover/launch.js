const feedback = document.getElementById("copy-status");
let clearFeedback;

if (navigator.clipboard?.writeText) {
  document.querySelectorAll("[data-copy]").forEach((button) => {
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
  });
}
