# NightSage design

NightSage is a private AI session concept for Midnight. The landing site explains the access, pass, processing and receipt design. The Studio walks through those steps in a simulated session with canned responses and a local example receipt.

## Preview

From the repository root, use Node.js 24 and Python 3:

```sh
npm run build:pages
python3 -m http.server 4173 --bind 127.0.0.1 --directory sites/hub
```

- [NightSage site](http://127.0.0.1:4173/nightsage/)
- [Simulated Studio](http://127.0.0.1:4173/nightsage/studio/)

## Screen-by-screen UX

| Screen | User action | Explain before proceeding |
| --- | --- | --- |
| Credential | Load the sample NightPass. | Name the requested eligibility claim and intended service. Show which credential details stay private. |
| Access and pass | Confirm the simulated proof check and pass redemption. | The gateway learns the decision and redemption status. Payment privacy reduces public exposure. Service and timing data can still create links. |
| Model and privacy | Select a sample model and mode. | Tell the user who receives plaintext and what guarantees depend on the backend. |
| Conversation | Send sample text and see a canned reply. | The demo keeps text in memory in the current tab. The selected policy describes the proposed product rather than a verified inference backend. |
| Receipt | End the session, check the terms, save the local JSON example or start over. | End clears the conversation. The receipt contains a model profile, mode, start and end times, random nonce and digest. |

## Proposed data flow

```mermaid
flowchart TD
  Browser["Browser and credential holder"]
  Access["Access and pass gateway"]
  Ledger["Midnight"]
  Device["Device model"]
  Backend["Hosted inference endpoint"]
  Browser -->|"Eligibility proof and challenge"| Access
  Access -->|"Planned shielded redemption"| Ledger
  Browser -->|"Session terms commitment"| Ledger
  Browser -->|"Local mode prompt"| Device
  Browser -->|"Hosted modes prompt"| Backend
```

- **Browser and holder.** Keep credential witnesses and session chat separate. Local mode sends prompt text to a process on the user’s device. In hosted modes the selected backend or provider receives the content needed for inference.
- **Access and pass gateway.** Check a NightPass claim against a fresh, audience-bound challenge. The account-free proposal still needs short-lived access state and anti-replay checks. A real pass flow must define redemption, failure and retry behavior.
- **Midnight.** The proposed layer for access verification, shielded passes and anchoring session terms. A terms commitment is checked against the receipt data the holder chooses to share. It does not prove backend behavior, retention or model execution.
- **Hosted processing.** Anonymized mode strips configured metadata, with prompt text visible to the provider. Private mode proposes a zero-retention backend, subject to verification. Sealed mode encrypts to an approved endpoint that still needs to decrypt for inference. Endpoint isolation and attestation remain design and implementation work.

## Prototype boundary

The Studio uses same-tab memory, local browser APIs and canned output. No wallet, inference provider, payment rail, chain or relay is connected. The local receipt digest is SHA-256 over the UTF-8 JSON serialization of its ordered terms object. The saved receipt labels itself a local example. It has no chain transaction or endorsement from an inference backend.

The Pages build copies the static landing page and Studio into the hub’s publish directory. The app design can be reviewed independently from any NightPass or payment contract work.

An optional [Cloud Studio pilot](../cloud/README.md) uses the same landing page and design on a separately hosted Node service. It sends real model requests when configured and states the provider’s access to prompt text before sending.

Cardano (ADA): addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v

Midnight (shielded): mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
