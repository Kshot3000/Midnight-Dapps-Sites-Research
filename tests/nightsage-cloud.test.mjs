import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { createCloudServer } from "../apps/nightsage/cloud/server.mjs";

const accessToken = "test-pilot-token-not-an-actual-secret";
const providerKey = "test-provider-key";
const models = [
  { id: "fixture/dolphin", label: "Dolphin fixture" },
  { id: "fixture/alternate", label: "Alternate fixture" },
];
const credentials = {
  NIGHTSAGE_ACCESS_TOKEN: accessToken,
  NIGHTSAGE_PROVIDER_KEY: providerKey,
};

async function listen(server, t) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return "http://127.0.0.1:" + server.address().port;
}

async function setup(t, respond = (response) => response.end(JSON.stringify({
  choices: [{ message: { content: "Reply from the OpenAI-compatible test server." } }],
}))) {
  const upstreamCalls = [];
  const upstream = await listen(createServer(async (request, response) => {
    const body = await Array.fromAsync(request);
    upstreamCalls.push({
      path: request.url,
      authorization: request.headers.authorization,
      payload: JSON.parse(Buffer.concat(body).toString("utf8")),
    });
    respond(response);
  }), t);
  const origin = await listen(await createCloudServer({
    ...credentials,
    NIGHTSAGE_PROVIDER_URL: upstream + "/v1",
    NIGHTSAGE_MODELS: JSON.stringify(models),
  }), t);
  const get = (path, token) => fetch(origin + path, {
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  const send = (body, token = accessToken) => fetch(origin + "/cloud/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { get, send, upstreamCalls };
}

const request = { model: models[1].id, messages: [{ role: "user", content: "Hello model" }] };

test("Cloud Studio requires distinct secrets and explicit models for a custom provider", async () => {
  await assert.rejects(createCloudServer({}), /ACCESS_TOKEN/);
  await assert.rejects(createCloudServer({ ...credentials, NIGHTSAGE_PROVIDER_KEY: accessToken }), /PROVIDER_KEY/);
  await assert.rejects(createCloudServer({ ...credentials, NIGHTSAGE_PROVIDER_URL: "http://example.test/v1" }), /HTTPS/);
  await assert.rejects(createCloudServer({ ...credentials, NIGHTSAGE_PROVIDER_URL: "https://example.test/v1" }), /NIGHTSAGE_MODELS/);
  await assert.rejects(createCloudServer({ ...credentials, NIGHTSAGE_MODELS: '[{"id":1,"label":"invalid"}]' }), /unique/);
});

test("hosted landing links to both studios and publishes no credentials", async (t) => {
  const { get, upstreamCalls } = await setup(t);
  const landing = await get("/");
  assert.match(await landing.text(), /href="\.\/cloud\/">Cloud Studio/);
  const demo = await get("/studio/");
  assert.match(await demo.text(), /Simulated session/);
  const cloud = await get("/cloud/");
  assert.match(cloud.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal(cloud.headers.get("cache-control"), "no-store");
  assert.match(await cloud.text(), /Hosted inference pilot/);
  for (const path of ["/cloud/cloud.mjs", "/cloud/cloud.css", "/cloud/studio.css"]) {
    const asset = await get(path);
    assert.equal(asset.status, 200);
    const text = await asset.text();
    assert.ok(!text.includes(providerKey) && !text.includes(accessToken));
  }
  assert.equal((await get("/cloud/server.mjs")).status, 404);
  assert.equal((await get("/healthz")).status, 200);
  assert.equal(upstreamCalls.length, 0);
});

test("default provider advertises Dolphin Mistral Venice without making a cloud request", async (t) => {
  const origin = await listen(await createCloudServer(credentials), t);
  const response = await fetch(origin + "/cloud/api/config", { headers: { Authorization: "Bearer " + accessToken } });
  const settings = await response.json();
  assert.equal(settings.provider, "openrouter.ai");
  assert.equal(settings.models[0].id, "cognitivecomputations/dolphin-mistral-24b-venice-edition");
});

test("the allowlisted model gets bounded conversation data and the server-side secret", async (t) => {
  const { get, send, upstreamCalls } = await setup(t);
  assert.equal((await get("/cloud/api/config")).status, 401);
  assert.equal((await send(request, "wrong-pilot-code")).status, 401);
  assert.equal(upstreamCalls.length, 0);
  const settings = await (await get("/cloud/api/config", accessToken)).json();
  assert.deepEqual(settings.models, models);
  assert.ok(!JSON.stringify(settings).includes(providerKey));
  const messages = [
    { role: "user", content: "First", arbitrary: "ignored" },
    { role: "assistant", content: "Answer" },
    { role: "user", content: "Follow up" },
  ];
  const response = await send({ model: models[1].id, messages, max_tokens: 900_000, url: "https://example.test" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { message: "Reply from the OpenAI-compatible test server." });
  const [call] = upstreamCalls;
  assert.equal(call.authorization, "Bearer " + providerKey);
  assert.equal(call.path, "/v1/chat/completions");
  assert.deepEqual(call.payload, {
    model: models[1].id,
    messages: messages.map(({ role, content }) => ({ role, content })),
    max_tokens: 768,
    stream: false,
  });
});

test("invalid models, out-of-order messages and oversized bodies stop before inference", async (t) => {
  const { send, upstreamCalls } = await setup(t);
  assert.equal((await send({ ...request, model: "not-allowlisted" })).status, 400);
  assert.equal((await send({ ...request, messages: [{ role: "assistant", content: "answer" }] })).status, 400);
  assert.equal((await send({ ...request, messages: [{ role: "user", content: " ".repeat(100) }] })).status, 400);
  assert.equal((await send({ ...request, messages: [{ role: "user", content: "x".repeat(140_000) }] })).status, 413);
  assert.equal(upstreamCalls.length, 0);
});

test("provider errors do not expose provider details and the process caps requests", async (t) => {
  const { send, upstreamCalls } = await setup(t, (response) => {
    response.writeHead(401).end("Provider details that should stay upstream.");
  });
  for (let i = 0; i < 12; i++) {
    const response = await send(request);
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /Provider details/);
  }
  assert.equal((await send(request)).status, 429);
  assert.equal(upstreamCalls.length, 12);
});
