# NightSage Cloud Studio

Cloud Studio is a hosted inference pilot. It serves the NightSage site, the simulated Studio at `/studio/`, and provider-backed chat at `/cloud/`. Both routes share the NightSage design. The existing GitHub Pages deployment continues to build the simulated Studio.

The default model is [Dolphin Mistral 24B Venice Edition](https://openrouter.ai/cognitivecomputations/dolphin-mistral-24b-venice-edition), served through OpenRouter’s chat completions API. OpenRouter lists it as **Venice: Uncensored**. Provider availability, content policies, model behavior and billing depend on the selected service. Operators can instead point the relay at their own [OpenAI-compatible vLLM endpoint](https://docs.vllm.ai/en/latest/serving/online_serving/openai_compatible_server/) and choose the model IDs it serves.

## Run the pilot

Use Node.js 24. Set the following values in the host’s secret or environment configuration. Generate the access code with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and distribute it only to pilot participants.

| Variable | Value |
| --- | --- |
| `NIGHTSAGE_PROVIDER_KEY` | OpenRouter API key by default, or the key for your own inference endpoint. Server secret. |
| `NIGHTSAGE_ACCESS_TOKEN` | Separate pilot access code, at least 32 non-space ASCII characters. |
| `NIGHTSAGE_PROVIDER_URL` | Optional API base URL, default `https://openrouter.ai/api/v1`. For a self-hosted deployment, set the HTTPS API base, typically ending in `/v1`. |
| `NIGHTSAGE_MODELS` | Optional JSON array of `{"id":"provider-model-id","label":"Display label"}` records. Required for custom providers. Only configured IDs can be used. |
| `PORT` / `HOST` | Local defaults `4176` and `127.0.0.1`. Set `HOST=0.0.0.0` on a remote host and use its assigned `PORT`. |

Start from the repository root.

```sh
node apps/nightsage/cloud/server.mjs
```

Open [Cloud Studio locally](http://127.0.0.1:4176/cloud/). With a remote Node host, configure HTTPS at the host’s proxy, use the same start command and use `/healthz` as a health check. The included `apps/nightsage/cloud/Dockerfile` can also be built with the repository root as its context.

For a custom vLLM deployment, keep the GPU service behind a private network or reverse proxy that restricts access to NightSage. vLLM’s model API key does not protect every server endpoint. Set `NIGHTSAGE_MODELS` to the server’s actual served model name. The relay accepts text chat and does not forward tool calls or arbitrary provider options.

## Access and data handling

The browser uses an access code for this pilot. It keeps the code and conversation in memory and sends the most recent bounded conversation context to the relay with each chat message. The relay authenticates each request, keeps the provider key server-side and forwards the text over the configured provider connection. It does not write transcripts to disk.

Hosted providers can read submitted prompts and responses. Their retention and logging policies apply. Clearing or disconnecting removes content from the tab. Data already received by a provider is governed by that provider. NightPass verification, shielded payment and Midnight receipts remain separate work. The hosted pilot does not claim zero retention, end-to-end encrypted inference or anything on-chain.

The single-process pilot limits output to 768 tokens, accepts up to two concurrent requests and caps requests at twelve per minute. A provider can charge for work even if a response is interrupted. Configure the provider account’s own usage limit for the pilot. Each scaled instance gets its own process limits.

## Test

`npm test` runs the integration tests with an in-process HTTP mock of the provider. It exercises authorization, model selection, conversation forwarding, error handling and the request limit without using cloud credits.

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
