// Isolated-world relay between the page guard (inpage.js) and the extension.
// It decides nothing. If the extension cannot be reached, requests are refused.
(() => {
  "use strict";
  let secret = null;
  const deliver = (verdict) => document.dispatchEvent(new CustomEvent(secret + "<", { detail: JSON.stringify(verdict) }));
  const waiting = new Set();
  const settle = (verdict) => {
    if (!waiting.delete(verdict.id)) return;
    deliver(verdict);
  };
  const unreachable = (id) => settle({ id, allow: false, code: "InternalError", reason: "Moonshroud was updated or restarted. Reload this page and try again." });

  const onMessage = (event) => {
    let message;
    try { message = JSON.parse(event.detail); } catch { return; }
    const ancestors = location.ancestorOrigins;
    message.top = ancestors && ancestors.length ? ancestors[ancestors.length - 1] : null;
    if (message.kind === "request") waiting.add(message.id);
    let reply;
    try { reply = chrome.runtime.sendMessage(message); } catch { unreachable(message.id); return; }
    reply.then((answer) => {
      if (message.kind !== "request") return;
      if (!answer) unreachable(message.id);
      else if (!answer.pending) settle({ ...answer, id: message.id });
    }, () => { if (message.kind === "request") unreachable(message.id); });
  };

  const onKey = (event) => {
    if (secret || typeof event.detail !== "string") return;
    secret = event.detail;
    document.removeEventListener("moonshroud:key", onKey);
    document.addEventListener(secret + ">", onMessage);
    document.dispatchEvent(new CustomEvent(secret + "!"));
  };
  document.addEventListener("moonshroud:key", onKey);
  document.dispatchEvent(new CustomEvent("moonshroud:ask"));

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message.kind === "verdict") { settle(message.verdict); respond(true); }
    if (message.kind === "where") respond(location.origin);
    if (message.kind === "still-waiting") respond(waiting.has(message.id));
  });
})();
