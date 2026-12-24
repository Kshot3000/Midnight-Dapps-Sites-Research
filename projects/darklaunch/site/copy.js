const feedback = document.querySelector('[role="status"]');
if (navigator.clipboard?.writeText) {
  for (const label of document.querySelectorAll('dt')) {
    const address = label.nextElementSibling.textContent;
    const name = label.textContent;
    const button = document.createElement('button');
    button.textContent = 'Copy';
    button.setAttribute('aria-label', 'Copy ' + name + ' address');
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(address);
        feedback.textContent = name + ' address copied.';
      } catch {
        feedback.textContent = 'Select the ' + name + ' address and copy it manually.';
      }
    });
    label.append(button);
  }
}
