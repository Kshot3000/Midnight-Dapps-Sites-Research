const get = (id) => document.getElementById(id);
const access = get("access-form");
const code = get("access-code");
const model = get("cloud-model");
const prompt = get("cloud-prompt");
const log = get("cloud-messages");
const status = get("status");
let session;

function showStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

async function api(route, token, options = {}) {
  const response = await fetch("./api/" + route, {
    ...options,
    headers: { Authorization: "Bearer " + token, ...(options.body ? { "Content-Type": "application/json" } : {}) },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "The relay could not complete this request.");
  return payload;
}

function addMessage(role, content, label) {
  const item = document.createElement("p");
  item.className = "message " + role;
  const sender = document.createElement("strong");
  sender.textContent = label;
  item.append(sender, document.createTextNode(content));
  log.append(item);
  log.scrollTop = log.scrollHeight;
}

function contextFor(current, input) {
  const messages = [{ role: "user", content: input }];
  let length = input.length;
  for (let i = current.history.length - 2; i >= 0 && messages.length + 2 <= current.config.maxMessages; i -= 2) {
    const user = current.history[i];
    const answer = current.history[i + 1];
    length += user.content.length + answer.content.length;
    if (length > current.config.maxContext) break;
    messages.unshift(user, answer);
  }
  return messages;
}

function clearChat() {
  session?.request?.abort();
  if (session) {
    session.request = null;
    session.history = [];
  }
  log.replaceChildren();
  prompt.value = "";
  get("send").disabled = false;
  prompt.disabled = false;
  model.disabled = false;
}

access.addEventListener("submit", async (event) => {
  event.preventDefault();
  const token = code.value.trim();
  const button = get("connect");
  if (button.disabled) return;
  button.disabled = true;
  showStatus("Connecting…");
  try {
    const config = await api("config", token, { signal: AbortSignal.timeout(10_000) });
    session = { token, config, history: [], request: null };
    model.replaceChildren(...config.models.map(({ label, id }) => new Option(label, id)));
    prompt.maxLength = config.maxPrompt;
    get("provider").textContent = "Prompts and recent chat go to " + config.provider + ". Processing is hosted.";
    code.value = "";
    access.hidden = true;
    get("chat-panel").hidden = false;
    showStatus("Connected. Choose a cloud model or start a chat.");
    prompt.focus();
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
});

model.addEventListener("change", () => {
  clearChat();
  showStatus("New chat. Prompts will go to the newly selected model.");
});
get("clear").addEventListener("click", () => {
  clearChat();
  showStatus("Chat cleared from this tab.");
  prompt.focus();
});
get("disconnect").addEventListener("click", () => {
  clearChat();
  session = null;
  get("chat-panel").hidden = true;
  access.hidden = false;
  showStatus("Disconnected.");
  code.focus();
});

get("cloud-chat").addEventListener("submit", async (event) => {
  event.preventDefault();
  const current = session;
  const input = prompt.value.trim();
  if (!current || current.request || !input) return;
  const request = new AbortController();
  current.request = request;
  const selectedModel = model.value;
  const label = model.selectedOptions[0].textContent;
  const messages = contextFor(current, input);
  const stillActive = () => session === current && current.request === request;
  model.disabled = true;
  get("send").disabled = true;
  prompt.disabled = true;
  showStatus("Waiting for " + label + "…");
  try {
    const result = await api("chat", current.token, {
      method: "POST",
      signal: request.signal,
      body: JSON.stringify({ model: selectedModel, messages }),
    });
    if (!stillActive()) return;
    current.history = [...messages, { role: "assistant", content: result.message }];
    addMessage("user", input, "You");
    addMessage("assistant", result.message, label);
    prompt.value = "";
    showStatus("Reply received.");
  } catch (error) {
    if (stillActive()) showStatus(error.message, true);
  } finally {
    if (stillActive()) {
      current.request = null;
      model.disabled = false;
      get("send").disabled = false;
      prompt.disabled = false;
      prompt.focus();
    }
  }
});
