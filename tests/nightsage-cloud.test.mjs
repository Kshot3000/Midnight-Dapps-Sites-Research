import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { sceneHash } from "../sites/world/build-tools.mjs";
import { complete, createConnection, defaultModel } from "../apps/nightsage/cloud/provider.mjs";
import { buildIdeaPages } from "../scripts/build-idea-pages.mjs";

const credentials = { provider: "openrouter", model: defaultModel, key: "customer-openrouter-test-key" };
const vllm = { provider: "vllm", baseUrl: "https://gpu.example.test/team/v1/", model: "team/dolphin", key: "customer-vllm-test-key" };
const messages = [{ role: "user", content: "Hello" }];
const signal = () => new AbortController().signal;

test("OpenRouter uses a fixed endpoint and the customer-selected chat model", () => {
  const connection = createConnection({ ...credentials, baseUrl: "https://other.example.test/v1" });
  assert.equal(connection.endpoint, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(connection.model, defaultModel);
  assert.equal(createConnection({ ...credentials, model: "owner/model:free" }).model, "owner/model:free");
  assert.throws(() => createConnection({ ...credentials, key: "" }), /API key/);
  assert.throws(() => createConnection({ ...credentials, model: "two words" }), /model ID/);
});

test("vLLM accepts trusted HTTPS API bases and rejects ambiguous URLs", () => {
  const connection = createConnection(vllm);
  assert.equal(connection.endpoint, "https://gpu.example.test/team/v1/chat/completions");
  assert.equal(connection.model, "team/dolphin");
  for (const baseUrl of [
    "http://gpu.example.test/v1",
    "https://gpu.example.test/",
    "https://gpu.example.test/v1/chat/completions",
    "https://gpu.example.test/v1?key=secret",
    "https://gpu.example.test/v1#fragment",
    "https://user:password@gpu.example.test/v1",
  ]) assert.throws(() => createConnection({ ...vllm, baseUrl }), /HTTPS vLLM/);
});

test("chat uses only the named provider, with no cookies, credential forwarding or redirects", async () => {
  for (const input of [credentials, vllm]) {
    const connection = createConnection(input);
    const reply = await complete(connection, messages, signal(), async (url, options) => {
      assert.equal(url, connection.endpoint);
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Authorization, "Bearer " + input.key);
      assert.equal(options.credentials, "omit");
      assert.equal(options.cache, "no-store");
      assert.equal(options.redirect, "error");
      assert.equal(options.referrerPolicy, "no-referrer");
      assert.deepEqual(JSON.parse(options.body), { model: input.model, messages, max_tokens: 768, stream: false });
      return Response.json({ choices: [{ message: { content: "<b>Plain text</b>" } }] });
    });
    assert.deepEqual(reply, { text: "<b>Plain text</b>", cutOff: false });
  }
});

test("provider auth, account, rate, and vLLM network errors get useful messages", async () => {
  const connection = createConnection(credentials);
  for (const [status, error] of [[401, /rejected this key/], [402, /insufficient credits/], [429, /usage limit/]]) {
    await assert.rejects(complete(connection, messages, signal(), async () => new Response("sensitive provider error", { status })), error);
  }
  await assert.rejects(complete(createConnection(vllm), messages, signal(), async () => {
    throw new TypeError("Network error");
  }), /allows this site through CORS/);
});

test("chat rejects malformed or excessive provider responses", async () => {
  const connection = createConnection(credentials);
  const send = (body) => complete(connection, messages, signal(), async () => new Response(body));
  await assert.rejects(send("not JSON"), /invalid chat response/);
  await assert.rejects(send("{}"), /no text reply/);
  await assert.rejects(send("x".repeat(257 * 1024)), /exceeded/);
});

test("a reply that hits the length limit is reported as cut off", async () => {
  const connection = createConnection(credentials);
  const reply = (content, finish_reason) => complete(connection, messages, signal(), async () =>
    Response.json({ choices: [{ message: { content }, finish_reason }] }));
  assert.deepEqual(await reply("Half an ans", "length"), { text: "Half an ans", cutOff: true });
  assert.deepEqual(await reply("Whole answer.", "stop"), { text: "Whole answer.", cutOff: false });
  assert.deepEqual(await reply("x".repeat(8_001), "stop"), { text: "x".repeat(8_000), cutOff: true });
  await assert.rejects(reply(null, "length"), /whole reply limit before writing an answer/);
  await assert.rejects(reply("", "stop"), /no text reply/);
});

test("the Pages build publishes both studios and all Cloud Studio assets", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "nightsage-pages-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await buildIdeaPages(directory);
  const read = (file) => readFile(join(directory, "nightsage", file), "utf8");
  assert.match(await read("index.html"), /href="\.\/cloud\/">Cloud Studio/);
  assert.match(await read("studio/index.html"), /Simulated session/);
  assert.match(await read("cloud/index.html"), /Bring your own provider/);
  assert.match(await read("cloud/cloud.mjs"), /from "\.\/provider\.mjs\?v=\d+"/);
  assert.match(await read("cloud/provider.mjs"), /chat\/completions/);
  assert.match(await read("cloud/cloud.css"), /#provider-form input/);
  assert.match(await read("studio/studio.css"), /\.studio/);
});

test("NightSage ships its 3D opening, built from the current sources, with everything its pages load", async () => {
  const at = (file) => new URL("../sites/nightsage/" + file, import.meta.url);
  const page = await readFile(at("index.html"), "utf8");
  for (const file of ["nightsage.css", "check-3d.js", "opening.js", "icon.svg"]) {
    assert.ok(page.includes(`"./${file}`), file);
    await readFile(at(file));
  }
  for (const css of ["../sites/nightsage/nightsage.css", "../apps/nightsage/design/studio.css"]) {
    const fonts = [...(await readFile(new URL(css, import.meta.url), "utf8")).matchAll(/fonts\/([\w-]+\.woff2)/g)];
    assert.equal(fonts.length, 2, css);
    for (const [, font] of fonts) await readFile(at("fonts/" + font));
  }
  const scene = await readFile(at("scene.js"), "utf8");
  assert.ok(scene.slice(0, 160).includes(`(${sceneHash("beads")})`), "Run npm ci && node build-tools.mjs in sites/world");
});
