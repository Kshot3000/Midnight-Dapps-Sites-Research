import { createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const defaults = [{
  id: "cognitivecomputations/dolphin-mistral-24b-venice-edition",
  label: "Dolphin Mistral 24B · Venice",
}];
const maxPrompt = 4_000;
const maxReply = 8_000;
const maxContext = 24_000;
const maxMessages = 19;
const upstreamTimeout = 45_000;

const assets = [
  ["/", "../../../sites/nightsage/index.html", "text/html"],
  ["/nightsage.css", "../../../sites/nightsage/nightsage.css", "text/css"],
  ["/studio/", "../design/index.html", "text/html"],
  ["/studio/studio.css", "../design/studio.css", "text/css"],
  ["/studio/studio.mjs", "../design/studio.mjs", "text/javascript"],
  ["/cloud/", "./index.html", "text/html"],
  ["/cloud/studio.css", "../design/studio.css", "text/css"],
  ["/cloud/cloud.css", "./cloud.css", "text/css"],
  ["/cloud/cloud.mjs", "./cloud.mjs", "text/javascript"],
];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const hash = (value) => createHash("sha256").update(value).digest();
const tokenPattern = /^[\x21-\x7e]{1,512}$/;

function config(env) {
  const accessToken = env.NIGHTSAGE_ACCESS_TOKEN ?? "";
  const apiKey = env.NIGHTSAGE_PROVIDER_KEY ?? "";
  if (accessToken.length < 32 || !tokenPattern.test(accessToken)) {
    throw new Error("NIGHTSAGE_ACCESS_TOKEN must contain 32–512 non-space ASCII characters.");
  }
  if (!tokenPattern.test(apiKey) || apiKey === accessToken) {
    throw new Error("Set NIGHTSAGE_PROVIDER_KEY separately from the pilot access code.");
  }

  const upstream = new URL(env.NIGHTSAGE_PROVIDER_URL ?? "https://openrouter.ai/api/v1");
  const loopback = ["127.0.0.1", "[::1]", "localhost"].includes(upstream.hostname);
  if ((upstream.protocol !== "https:" && !(upstream.protocol === "http:" && loopback)) ||
      upstream.username || upstream.password || upstream.search || upstream.hash) {
    throw new Error("NIGHTSAGE_PROVIDER_URL must be an HTTPS API base URL or a local loopback HTTP URL.");
  }
  const endpoint = new URL(upstream.href.replace(/\/+$/, "") + "/chat/completions");
  if (upstream.hostname !== "openrouter.ai" && !env.NIGHTSAGE_MODELS) {
    throw new Error("Set NIGHTSAGE_MODELS to the model IDs served by your custom provider.");
  }
  const models = env.NIGHTSAGE_MODELS ? JSON.parse(env.NIGHTSAGE_MODELS) : defaults;
  if (!Array.isArray(models) || !models.length || models.length > 12 ||
      models.some((model) => !model || typeof model.id !== "string" || !/^[A-Za-z0-9_.:/-]{1,180}$/.test(model.id) ||
        typeof model.label !== "string" || !model.label.trim() || model.label.length > 80) ||
      new Set(models.map(({ id }) => id)).size !== models.length) {
    throw new Error("NIGHTSAGE_MODELS must list up to twelve unique {id, label} records.");
  }
  return {
    accessHash: hash("Bearer " + accessToken),
    apiKey,
    endpoint,
    models: models.map(({ id, label }) => ({ id, label })),
  };
}

function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function readJson(stream, byteLimit, status) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > byteLimit) throw new HttpError(status, "Message payload is too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(status === 413 ? 400 : status, "The message payload is not valid JSON.");
  }
}

function chatInput(body, models) {
  if (!models.some(({ id }) => id === body?.model)) {
    throw new HttpError(400, "Select a configured model.");
  }
  const { messages, model } = body;
  if (!Array.isArray(messages) || !messages.length || messages.length > maxMessages || messages.length % 2 !== 1) {
    throw new HttpError(400, "Send a conversation ending in a user message.");
  }
  let size = 0;
  const clean = messages.map((entry, index) => {
    const role = index % 2 === 0 ? "user" : "assistant";
    const limit = role === "user" ? maxPrompt : maxReply;
    if (entry?.role !== role || typeof entry.content !== "string" ||
        !entry.content.trim() || entry.content.length > limit) {
      throw new HttpError(400, "Conversation messages exceed the limit or are out of order.");
    }
    size += entry.content.length;
    return { role, content: entry.content };
  });
  if (size > maxContext) throw new HttpError(400, "Conversation context exceeds the limit.");
  return { model, messages: clean, max_tokens: 768, stream: false };
}

async function complete(response, settings, input) {
  const timeout = AbortSignal.timeout(upstreamTimeout);
  const disconnected = new AbortController();
  response.once("close", () => {
    if (!response.writableEnded) disconnected.abort();
  });
  try {
    const reply = await fetch(settings.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + settings.apiKey },
      body: JSON.stringify(input),
      redirect: "error",
      signal: AbortSignal.any([timeout, disconnected.signal]),
    });
    if (!reply.ok || !reply.body) {
      await reply.body?.cancel();
      throw new HttpError(502, "The model provider could not complete this request.");
    }
    const payload = await readJson(reply.body, 256 * 1024, 502);
    const text = payload?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim() || text.length > maxReply) {
      throw new HttpError(502, "The provider returned no usable text reply.");
    }
    return text;
  } catch (error) {
    if (timeout.aborted) throw new HttpError(504, "The model provider timed out.");
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, "The model provider could not be reached.");
  }
}

export async function createCloudServer(env = process.env) {
  const settings = config(env);
  const staticFiles = new Map(await Promise.all(assets.map(async ([url, file, type]) => {
    let text = await readFile(new URL(file, import.meta.url), "utf8");
    if (url === "/") {
      text = text
        .replace("<!-- NightSage cloud entry -->", '<a href="./cloud/">Cloud Studio</a>')
        .replace('href="../">Midnight Dapps project hub', 'href="https://kshot3000.github.io/Midnight-Dapps-Sites-Research/">Midnight Dapps project hub');
    }
    return [url, { text, type }];
  })));
  const calls = [];
  let active = 0;
  return createServer({ headersTimeout: 10_000, requestTimeout: 20_000 }, async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Content-Security-Policy", "default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const route = request.url.split("?", 1)[0];
    try {
      if (request.method === "GET" || request.method === "HEAD") {
        if (route === "/cloud" || route === "/studio") {
          response.writeHead(308, { Location: route + "/" }).end();
          return;
        }
        const asset = staticFiles.get(route);
        if (asset) {
          response.writeHead(200, { "Content-Type": asset.type + "; charset=utf-8" });
          response.end(request.method === "HEAD" ? undefined : asset.text);
          return;
        }
        if (route === "/healthz") {
          response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
          response.end(request.method === "HEAD" ? undefined : "ok\n");
          return;
        }
      }

      const getConfig = route === "/cloud/api/config" && request.method === "GET";
      const sendChat = route === "/cloud/api/chat" && request.method === "POST";
      if (!getConfig && !sendChat) throw new HttpError(404, "Route not found.");
      if (!timingSafeEqual(settings.accessHash, hash(request.headers.authorization ?? ""))) {
        throw new HttpError(401, "Enter the NightSage pilot access code.");
      }
      if (getConfig) {
        json(response, 200, { provider: settings.endpoint.host, models: settings.models, maxPrompt, maxContext, maxMessages });
        return;
      }
      if (request.headers["content-type"]?.split(";", 1)[0].trim() !== "application/json") {
        throw new HttpError(415, "Send a JSON request.");
      }
      const input = chatInput(await readJson(request.iterator({ destroyOnReturn: false }), 128 * 1024, 413), settings.models);
      const now = Date.now();
      while (calls.length && calls[0] <= now - 60_000) calls.shift();
      if (active >= 2 || calls.length >= 12) {
        throw new HttpError(429, "The pilot is busy or has reached its request limit. Try again later.");
      }
      calls.push(now);
      active++;
      try {
        const message = await complete(response, settings, input);
        if (!response.destroyed) json(response, 200, { message });
      } finally {
        active--;
      }
    } catch (error) {
      if (response.destroyed) return;
      if (!request.complete) response.setHeader("Connection", "close");
      if (error instanceof HttpError) json(response, error.status, { error: error.message });
      else json(response, 500, { error: "The NightSage relay could not complete this request." });
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT ?? 4176);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("PORT must be an integer from 1 to 65535.");
  const host = process.env.HOST ?? "127.0.0.1";
  const server = await createCloudServer();
  server.listen(port, host, () => process.stdout.write("NightSage cloud pilot listening on " + host + ":" + port + "\n"));
}
