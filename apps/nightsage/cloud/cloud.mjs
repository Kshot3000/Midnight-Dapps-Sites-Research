import { complete, createConnection, defaultModel, limits } from "./provider.mjs";

const get = (id) => document.getElementById(id);
const settings = get("provider-form");
const provider = get("provider-choice");
const key = get("provider-key");
const endpoint = get("endpoint");
const model = get("cloud-model");
const prompt = get("cloud-prompt");
const chatPanel = get("chat-panel");
const send = get("send");
const log = get("cloud-messages");
const status = get("status");
let session;

function showStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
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

function contextFor(history, input) {
  const messages = [{ role: "user", content: input }];
  let length = input.length;
  for (let i = history.length - 2; i >= 0 && messages.length + 2 <= limits.maxMessages; i -= 2) {
    const user = history[i];
    const answer = history[i + 1];
    length += user.content.length + answer.content.length;
    if (length > limits.maxContext) break;
    messages.unshift(user, answer);
  }
  return messages;
}

function clearChat() {
  if (session) {
    session.request?.abort();
    session.request = null;
    session.history = [];
  }
  log.replaceChildren();
  prompt.value = "";
  send.disabled = false;
  prompt.disabled = false;
}

function disconnect() {
  clearChat();
  session = null;
  key.value = "";
  chatPanel.hidden = true;
  settings.hidden = false;
}

function configureProvider() {
  const isVllm = provider.value === "vllm";
  key.value = "";
  endpoint.required = isVllm;
  get("endpoint-fields").hidden = !isVllm;
  model.value = isVllm ? "" : defaultModel;
  get("model-help").textContent = isVllm
    ? "Use the exact model name configured on your vLLM server."
    : "Dolphin Mistral 24B Venice Edition is the preset. You can enter any available OpenRouter chat model ID.";
  const help = get("key-help");
  if (isVllm) {
    help.textContent = "Use the key issued for your hosted vLLM endpoint.";
  } else {
    const link = document.createElement("a");
    link.href = "https://openrouter.ai/keys";
    link.textContent = "Create a dedicated OpenRouter key";
    help.replaceChildren(link, " with your own credit limit.");
  }
}

provider.addEventListener("change", () => {
  configureProvider();
  showStatus("");
});
settings.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const connection = createConnection({ provider: provider.value, baseUrl: endpoint.value, model: model.value, key: key.value });
    const providerLabel = connection.provider === "openrouter" ? "OpenRouter" : "Hosted vLLM";
    session = { connection, history: [], request: null };
    get("provider").textContent = providerLabel + " · " + connection.model + " · Requests go to " + connection.endpoint;
    key.value = "";
    settings.hidden = true;
    chatPanel.hidden = false;
    showStatus("Send a message to start the session.");
    prompt.focus();
  } catch (error) {
    showStatus(error.message, true);
  }
});

get("clear").addEventListener("click", () => {
  clearChat();
  showStatus("Chat cleared from this tab.");
  prompt.focus();
});
get("disconnect").addEventListener("click", () => {
  disconnect();
  showStatus("Disconnected.");
  key.focus();
});
window.addEventListener("pagehide", () => {
  disconnect();
  showStatus("");
});

get("cloud-chat").addEventListener("submit", async (event) => {
  event.preventDefault();
  const current = session;
  const input = prompt.value.trim();
  if (!current || current.request || !input) return;
  const request = new AbortController();
  current.request = request;
  const messages = contextFor(current.history, input);
  const stillActive = () => session === current && current.request === request;
  send.disabled = true;
  prompt.disabled = true;
  showStatus("Waiting for the model…");
  try {
    const reply = await complete(current.connection, messages, request.signal);
    if (!stillActive()) return;
    current.history = [...messages, { role: "assistant", content: reply }];
    addMessage("user", input, "You");
    addMessage("assistant", reply, current.connection.model);
    prompt.value = "";
    showStatus("Reply received.");
  } catch (error) {
    if (stillActive()) showStatus(error.message, true);
  } finally {
    if (stillActive()) {
      current.request = null;
      send.disabled = false;
      prompt.disabled = false;
      prompt.focus();
    }
  }
});

get("page-origin").textContent = window.location.origin;
prompt.maxLength = limits.maxPrompt;
configureProvider();
settings.hidden = false;
