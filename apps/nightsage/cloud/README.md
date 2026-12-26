# NightSage Cloud Studio

Cloud Studio is a free GitHub Pages chat interface. Customers bring their own OpenRouter key or their own hosted vLLM endpoint and key. The browser sends requests directly to that provider, which accounts for usage and may charge the customer. NightSage has no model account, inference relay, shared credentials or sign-in.

| Provider | What to enter |
| --- | --- |
| OpenRouter | Your [OpenRouter API key](https://openrouter.ai/keys). [Dolphin Mistral 24B Venice Edition](https://openrouter.ai/cognitivecomputations/dolphin-mistral-24b-venice-edition), listed as Venice: Uncensored, is the preset. You can enter any chat model ID available to your account. |
| Hosted vLLM | Your trusted HTTPS API base URL ending in `/v1`, its API key and the exact chat model ID served. |

Use a dedicated provider key with a spending limit or scope where your provider supports it. NightSage holds it in memory for the current tab and discards it on disconnect or navigation. Each request sends the key and recent relevant chat over HTTPS to the named provider. That provider can read the conversation and applies its own processing and retention policy. Clearing the tab does not delete data already received by the provider.

## Long replies

Each reply is limited to 768 tokens to keep the cost of one message small. When a reply reaches the limit, the chat marks it as cut off and offers **Continue reply**, which sends one more message, so the provider may charge for it. The notice relies on the provider reporting `finish_reason: "length"`, as OpenRouter and vLLM do.

## Make a vLLM endpoint browser-accessible

Allow the exact origin shown in the Cloud Studio setup form through CORS. For the published site this is `https://midnight.kshot.tech`. The older `https://kshot3000.github.io` address redirects there, so allowing only that one blocks the chat. The API must allow `POST` and the `Authorization` and `Content-Type` headers. If a reverse proxy handles CORS, let the browser's `OPTIONS` preflight through and enforce authentication on the actual chat request. Use HTTPS and make the API accessible to the customer’s browser.

Protect the GPU service behind a restricted reverse proxy. vLLM's `--api-key` only authenticates some routes. See the [vLLM server configuration](https://docs.vllm.ai/en/latest/api/vllm/entrypoints/common/cli_args/) and [security guidance](https://docs.vllm.ai/en/latest/usage/security.html#api-key-authentication-limitations).

## Preview

Run `npm run build:pages`, then serve `sites/hub` with a static HTTP server. Cloud Studio is at `/nightsage/cloud/` relative to that directory. The simulated NightPass and receipt flow remains available at `/nightsage/studio/`.

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
