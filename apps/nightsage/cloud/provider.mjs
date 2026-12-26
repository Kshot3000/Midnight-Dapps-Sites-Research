export const defaultModel = "cognitivecomputations/dolphin-mistral-24b-venice-edition";
export const limits = { maxPrompt: 4_000, maxContext: 24_000, maxMessages: 19 };
const openRouter = "https://openrouter.ai/api/v1/chat/completions";
const maxReply = 8_000;
const maxReplyTokens = 768;
const maxResponseBytes = 256 * 1024;

function vllmEndpoint(value) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid HTTPS vLLM API base URL ending in /v1.");
  }
  const path = url.pathname.replace(/\/+$/, "");
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || !path.endsWith("/v1")) {
    throw new Error("Use an HTTPS vLLM API base URL ending in /v1, without credentials, a query or a fragment.");
  }
  url.pathname = path + "/chat/completions";
  return url.href;
}

export function createConnection({ provider, baseUrl, model, key }) {
  if (provider !== "openrouter" && provider !== "vllm") throw new Error("Choose an inference provider.");
  model = model.trim();
  key = key.trim();
  if (!/^[\x21-\x7e]{1,512}$/.test(key)) throw new Error("Enter the API key for the selected provider.");
  if (!/^[A-Za-z0-9_.:/-]{1,180}$/.test(model)) throw new Error("Enter a valid model ID from the selected provider.");
  const endpoint = provider === "openrouter" ? openRouter : vllmEndpoint(baseUrl);
  return { provider, endpoint, model, key };
}

async function readReply(body) {
  if (!body) throw new Error("The provider returned no response body.");
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) {
        await reader.cancel();
        throw new Error("The provider response exceeded the chat limit.");
      }
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  let payload;
  try {
    payload = JSON.parse(json + decoder.decode());
  } catch {
    throw new Error("The provider returned an invalid chat response.");
  }
  const choice = payload?.choices?.[0];
  const reply = choice?.message?.content;
  const hitLimit = choice?.finish_reason === "length";
  if (typeof reply !== "string" || !reply.trim()) {
    throw new Error(hitLimit
      ? "The model used the whole reply limit before writing an answer. Reasoning models can do this. Try a shorter question or another model."
      : "The provider returned no text reply.");
  }
  return { text: reply.slice(0, maxReply), cutOff: hitLimit || reply.length > maxReply };
}

function httpError(status) {
  if (status === 401 || status === 403) return "The provider rejected this key. Check the key and account permissions.";
  if (status === 402) return "The provider reports insufficient credits. Check your provider account.";
  if (status === 400 || status === 404) return "The provider rejected the request. Check that the model ID is available and supports chat.";
  if (status === 429) return "The provider reached a rate or usage limit. Check your account or try again later.";
  return "The provider could not complete the request (HTTP " + status + ").";
}

export async function complete(connection, messages, signal, fetcher = fetch) {
  const timeout = AbortSignal.timeout(60_000);
  const deadline = AbortSignal.any([signal, timeout]);
  let response;
  try {
    response = await fetcher(connection.endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + connection.key, "Content-Type": "application/json" },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: deadline,
      body: JSON.stringify({ model: connection.model, messages, max_tokens: maxReplyTokens, stream: false }),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    if (timeout.aborted) throw new Error("The provider timed out.");
    throw new Error(connection.provider === "vllm"
      ? "Could not reach the vLLM endpoint. Check its HTTPS URL and whether it allows this site through CORS."
      : "Could not reach OpenRouter. Check your connection and try again.");
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(httpError(response.status));
  }
  try {
    return await readReply(response.body);
  } catch (error) {
    if (timeout.aborted) throw new Error("The provider timed out.");
    throw error;
  }
}
