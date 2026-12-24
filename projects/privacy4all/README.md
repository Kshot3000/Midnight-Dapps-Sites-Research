# Privacy4All — Privacy 4 All

Builder hub for the **Midnight blockchain** — open-source privacy apps, tools
and guides, built and maintained by kshot (@kshot9000).

**Live hub:** https://kshot3000.github.io/Privacy4All/

The hub carries an Open Graph / Twitter social card (`og-image.png`, 1200×630)
so shared links preview with the hub's name and tagline instead of a blank box.
The layout is small-screen safe (the project and tool grids never force a
column wider than the viewport, down to 320px phones) and honours
`prefers-reduced-motion` by turning off smooth scrolling for visitors who
ask for reduced motion. The page declares its canonical URL (the live hub
above), a `theme-color` matching the page background so mobile browser
chrome tints to the hub's dark theme, and a dark `color-scheme` (in both
the head meta and the stylesheet) so form controls and scrollbars render
dark instead of being auto-darkened or left light. The head also carries
JSON-LD structured data — a `WebSite` node for the hub, authored by a
`Person` node for kshot whose `sameAs` links are his X and GitHub
profiles — so search engines can attribute the hub to its builder, and
`sitemap.xml` lists the hub plus all six guides so crawlers are pointed at
every public page the site serves, not just the front door.

> Tagging the Midnight team: @midnightntwrk (GitHub) · @MidnightNtwrk (X) —
> this is an independent community builder hub for the Midnight ecosystem
> (23 catalogued projects, 4 live flagship sites). Team feedback and
> corrections welcome.

## What is Midnight?

Midnight is a privacy-first blockchain and Cardano partner chain built around
**programmable privacy**: a public state for what must be verifiable, a private
state for what must stay yours, and zero-knowledge proofs (generated mostly on
the user's own device) to connect the two. Its pattern is **selective
disclosure** — prove a fact ("over 18", "paid in full") without revealing the
underlying data. Smart contracts are written in **Compact**. NIGHT is the
network token (held on Cardano); holding NIGHT generates **DUST**, the
renewable resource that pays for shielded transactions.

- Official site: https://midnight.network/
- Developer docs: https://docs.midnight.network/
- This builder repo: https://github.com/Kshot3000/Privacy4All

## Flagship projects (live)

| Project | Status | What it is |
|---|---|---|
| [Night Messenger](https://kshot3000.github.io/Night-Messenger-/) | ✅ live | Free private DMs on Midnight with selective disclosure (web + Android). ([source](https://github.com/Kshot3000/Night-Messenger-)) |
| [PlutusShield](https://kshot3000.github.io/PlutusShield/) | ✅ live | Cardano Preview + Midnight Preprod DeFi/smart-contract insurance — Aiken validators, Compact policy registry, SDK, oracle relay. Testnet only, unaudited. ([source](https://github.com/Kshot3000/PlutusShield)) |
| [PRISM — CIP-113 Studio](https://kshot3000.github.io/Grok-CIP-113/) | ✅ live | Programmable-token design/research studio with a Midnight DApp Connector (v4), CIP-30 read-only wallet connect and live Koios explorer. Design/research only — no minting or signing. ([source](https://github.com/Kshot3000/Grok-CIP-113)) |
| [NightDream](https://nightdream.xyz/) | ✅ live | Analytics desk with a Midnight/NIGHT desk and DUST calculator, plus Cardano charts, DEX liquidity and portfolios. Real live data only. ([source](https://github.com/Kshot3000/nightdream.xyz)) |

## Full catalogue

| Repo | What it does |
|---|---|
| [nocturne](https://github.com/Kshot3000/nocturne) | Private messaging & email on Midnight |
| [ShieldPass](https://github.com/Kshot3000/ShieldPass) | ZK compliance gate for Midnight dApps — prove KYC / sanctions / country / age without revealing them; testnet MVP on Preprod, Midnight Buildathon, not audited |
| [Midnight-GrokBot-Agent](https://github.com/Kshot3000/Midnight-GrokBot-Agent) | Midnight build lab — Compact starters, Lace kit, agent escrow |
| [Cardano-Midnight-Qwen-Builder](https://github.com/Kshot3000/Cardano-Midnight-Qwen-Builder) | Agent escrow, network monitors, privacy dashboards; fleet showcase hub |
| [midnight-bank](https://github.com/Kshot3000/midnight-bank) | ZK banking example — private transfers, encrypted balances (fork, upstream work) |
| [midnight-contracts](https://github.com/Kshot3000/midnight-contracts) | Midnight example contracts, Compact / MeshJS (fork) |
| [midnight-apps](https://github.com/Kshot3000/midnight-apps) | Starter dApps on Midnight Network (fork) |
| [midnight-awesome-dapps](https://github.com/Kshot3000/midnight-awesome-dapps) | Awesome list of Midnight Network dApps (fork) |
| [midnight-rwa](https://github.com/Kshot3000/midnight-rwa) | Real-world assets on Midnight, Brick Towers example (fork) |
| [midnight-seabattle](https://github.com/Kshot3000/midnight-seabattle) | ZK Sea Battle game on Midnight, Brick Towers example (fork) |
| [midnight-faucet-api](https://github.com/Kshot3000/midnight-faucet-api) | API behind the Midnight testnet faucet, open-sourced from midnight-faucet (fork) |
| [midnight-docs](https://github.com/Kshot3000/midnight-docs) | Source for the official Midnight developer docs site, Docusaurus (fork) |
| [compact](https://github.com/Kshot3000/compact) | The Compact programming language Midnight contracts are written in (fork) |
| [compact-testbed](https://github.com/Kshot3000/compact-testbed) | Compact contract testbed for Midnight Network (fork) |
| [midnight-node](https://github.com/Kshot3000/midnight-node) | The Midnight node software — rational privacy on chain (fork) |
| [midnight-sdk](https://github.com/Kshot3000/midnight-sdk) | Midnight SDK for building dApps against the network (fork) |
| [example-zkloan](https://github.com/Kshot3000/example-zkloan) | Example dApp for zero-knowledge loans on Midnight (fork) |
| [vaxzk](https://github.com/Kshot3000/vaxzk) | Vaccine certificates with ZK status proofs — no personal data exposed (fork) |
| [Cardano4all](https://github.com/Kshot3000/Cardano4all) | Sister hub: building for the Cardano blockchain ([live](https://kshot3000.github.io/Cardano4all/)) |

## Tools on the hub (local only, no wallet needed)

The hub carries 101 tools; a **find-a-tool search** at the top of the tools
section narrows the list as you type — every word must match a tool's title
or first line, and clearing the search restores all 101.

- **Paste-and-protect redactor** — finds and masks email addresses, Cardano
  addresses and US phone numbers in text you paste. Runs entirely in your
  browser; nothing is sent anywhere.
- **Selective-disclosure planner** — sorts what a service asks for into
  *share it / prove it instead / keep it private*, the Midnight way.
- **NIGHT → DUST capacity estimator** — exact BigInt maths on the
  5 DUST-per-NIGHT capacity model used by the NightDream Midnight desk.
  A ceiling estimate, not a generation promise.
- **What does this dApp see?** — tick the permissions a dApp asks for
  (balance, history, viewing key, blind signing…) and get a plain-language
  exposure rating for each, with the Midnight alternative: prove it
  instead of showing it. Never connects a wallet or signs anything.
- **Prove it, don't show it — ZK claim simulator** — pick a claim (age,
  balance, income, membership length), enter a private value and a
  threshold, and see exactly what a verifier learns from a zero-knowledge
  proof (the claim, and whether it holds) and what stays hidden. Honestly
  labelled a teaching simulation, not a cryptographic proof: the exact
  BigInt comparison runs locally in your browser.
- **Compact snippet library** — five privacy patterns (public counter,
  hash commitment, selective disclosure, threshold proof, private vote),
  each showing what stays private, what goes on the public ledger and
  what is deliberately disclosed with `disclose()`. Honestly labelled
  simplified teaching patterns, not production contracts — Compact is
  still evolving, so check the current docs and compile before real use.
- **How DUST works — lifecycle explainer** — step through hold →
  generate → spend → regenerate with your own numbers, on the same exact
  BigInt 5× ceiling model: how many shielded transactions a capacity
  covers, what is left, and what regenerates while you keep holding.
  Honestly labelled a teaching model of amounts and order only — it
  states no generation rate or time, because the real rate depends on
  Midnight network parameters.
- **Commit now, reveal later — hash commitments** — type a secret and
  get a real SHA-256 commitment computed locally in your browser with
  the Web Crypto API: publish the hash now, reveal the secret later,
  and anyone can recompute and confirm it matches — the pattern behind
  sealed bids, votes and predictions, and tool 6's commit-to-a-secret
  snippet. Nothing leaves the page. Honestly labelled with its limits:
  a short or guessable secret can be brute-forced from its hash (real
  systems add a long random salt), and the digest format is a teaching
  format, not Compact's on-chain persistent hash.
- **What can an observer see? — public vs shielded** — pick an action
  (a public-chain transfer, a shielded Midnight transfer, a proof with
  one disclosed claim, a shielded contract call) and see it from a
  stranger reading the ledger: what they can see, what they cannot, and
  what still leaks anyway. Honestly labelled a simplified teaching
  model of ledger visibility only — it does not model network-level
  metadata (timing, IP addresses) as solved, and every scenario names
  its residual leaks.
- **Share a view, not your wallet — viewing-key scope simulator** —
  pick a disclosure scope (a single transaction, one counterparty, one
  time window, or full history) for when an accountant, auditor or
  counterparty legitimately needs to check shielded activity, and see
  what a viewer at that scope can see, cannot see, and the risks to
  weigh — including the two rules that hold at every scope: viewing is
  read-only (it never grants spending or signing), and a disclosure
  once seen cannot be un-seen. Honestly labelled a simplified teaching
  model of scoped disclosure in principle — exact capabilities depend
  on the wallet and contract, so check the current docs before
  granting a real one. No key is entered or generated on the page.
- **Make it unguessable — secret strength & salt for commitments** —
  tool 8's honest limit made measurable: check a commitment secret's
  strength (character pool, best-case entropy bits, and how long an
  offline guessing attack at a labelled assumed rate of 10 billion
  guesses a second would take on average), then generate the standard
  fix — a 16-byte (128-bit) random salt from Web Crypto
  `getRandomValues`, with the exact combined `secret|salt` format to
  commit in tool 8 and reveal together later. Honestly labelled a
  rough teaching estimate, not a security audit: it assumes uniformly
  random characters, and human-chosen secrets are far more
  predictable — so its numbers are a ceiling on safety, never a
  guarantee. Everything runs locally; nothing is sent anywhere.
- **Prove you're on the list — Merkle inclusion proofs** — paste a
  list (an allowlist, a voter roll, a set of eligible wallets), get
  its Merkle root, and build a real inclusion proof for any one
  entry: the sibling hashes along its path, replayed and re-verified
  against the root on the same page, so a verifier can confirm
  membership without ever seeing the rest of the list. Real SHA-256
  via Web Crypto, leaves domain-separated from internal nodes, odd
  nodes promoted unchanged rather than duplicated, duplicates
  rejected as proof-ambiguous. Honestly labelled: a Merkle proof is
  not zero-knowledge — it reveals the entry, its position and the
  rough size of the list, and guessable entries can be
  dictionary-checked against their leaf hashes (tool 11's lesson).
  The hashed-message format is a teaching format, not a specific
  chain's tree format; nothing connects to a chain or a wallet.
- **Split a secret — XOR secret sharing** — split a throwaway secret
  into 2–8 shares: the secret's bytes are XORed with fresh random
  bytes from Web Crypto, so any share on its own is random bytes that
  reveals nothing about the secret's content, and only the complete
  set rebuilds it, character for character — real secret sharing
  computed locally, the one-time-pad argument, not a simulation.
  Combine validates the set strictly (exactly one of each share, one
  split, one length) rather than guessing at partial sets. Honestly
  labelled all-of-n: losing one share loses the secret — threshold
  (k-of-n) sharing such as Shamir's is named as the real-systems
  answer there and implemented by the next tool — and a share's
  length leaks the secret's length. Never paste a real seed phrase
  into any web page, including this one.
- **Spend it once, stay private — notes & nullifiers** — create a
  shielded note and only its commitment hash is published; spend it
  and a second, domain-separated hash — its nullifier — is published
  instead. A pretend in-page ledger enforces the one mechanical rule
  (a nullifier may appear only once, ever), so a second spend of the
  same note is blocked as a double-spend and a never-created note is
  rejected as unknown — while the two hashes alone cannot be linked
  without the secret. Real SHA-256 via Web Crypto, pure local logic,
  inputs never mutated. Honestly labelled a simplified teaching
  model, not how a real Midnight note is constructed: real notes use
  random secrets nobody can guess plus a zero-knowledge existence /
  ownership proof, a human-chosen secret here can be
  dictionary-checked against both hashes, and a leaked secret links
  its commitment and nullifier after the fact.
- **Split with a safety net — Shamir k-of-n sharing** — the threshold
  scheme the XOR tool names: split a throwaway secret into n shares
  (threshold k from 2, up to 8 shares) where any k rebuild it exactly
  and k−1 reveal nothing about its content. Real Shamir sharing over
  GF(256) — each secret byte is a polynomial's constant term, the
  other coefficients are fresh Web Crypto random bytes, shares are
  points on it, and rebuilding is Lagrange interpolation at zero,
  all computed locally. Combine validates strictly (at least k
  distinct shares, one split, one length). Honestly labelled a
  teaching implementation, not an audited library: there is no
  checksum, so with exactly k shares one wrong or mistyped share
  rebuilds a wrong secret silently, and a share's length leaks the
  secret's length. Never paste a real seed phrase into any web page,
  including this one.
- **Seal it so only they can read it — password-encrypted messages** —
  the reversible counterpart to the hash tools: seal a throwaway
  message with a password and it is encrypted for real, locally,
  with AES-GCM — the password stretched by PBKDF2-HMAC-SHA-256
  (210,000 rounds, fresh random 16-byte salt and 12-byte IV per
  seal) into a 256-bit key, in a versioned `p4a-sealed-v1` format.
  The sealed text is safe to share on its own; only the password
  opens it, and because GCM is authenticated, a wrong password or
  one changed character fails outright instead of returning
  gibberish. Honestly labelled a teaching implementation, not an
  audited encryption product: its safety is exactly the password's
  safety (PBKDF2 slows offline guessing but cannot save a weak
  password), the sealed length reveals the message's approximate
  length, and anyone with both the sealed text and the password
  can read it — so share them by different channels. Never paste a
  real seed phrase into any web page, including this one.
- **Sign it — prove it came from you, without sharing your key** —
  the public counterpart to sealing: the message stays public, but
  anyone can check that whoever holds one private key endorsed
  exactly these words, and that not one character changed since.
  Generates a real ECDSA key pair locally on the P-256 curve (the
  curve behind passkeys/WebAuthn; Bitcoin and Ethereum use its
  sibling secp256k1, which Web Crypto does not offer) and signs
  with ECDSA over SHA-256, in a versioned `p4a-sig-v1` format;
  keys are handled as hex (91-byte SPKI public key, 138-byte
  PKCS#8 private key). Verification is strict about the
  distinction that matters: a matching signature is true, a
  well-formed mismatch is false, malformed input is null.
  Honestly labelled a teaching implementation, not an audited
  wallet: a signature does not hide the message, does not prove
  a legal name or real-world identity, and does not prove when
  the signing happened; the private key IS the identity — anyone
  holding it can sign as you, with no recovery — and keys exist
  only in the page, so reloading loses them. Never paste a real
  wallet's private key into any web page, including this one.
- **Agree on a secret nobody saw — key agreement (ECDH)** — how
  two people who have never met get a secret they both know and
  nobody else does, over a channel everyone can read: each side
  generates an ECDH key pair on P-256 locally, only the public
  keys are exchanged, and each side mixes its own private key
  with the other's public key — both land on exactly the same
  32-byte shared secret, a value that is never exchanged and
  cannot be worked out from the public keys alone. The page
  practises both sides (your agreement, then the other side's,
  which must match exactly) and derives a SHA-256 fingerprint of
  the secret that is safe to compare out loud. Honestly labelled
  a teaching implementation, not an audited messaging app: real
  systems never use the raw secret directly (it goes through a
  key-derivation function first), agreement alone does not prove
  who the other public key belongs to (a man-in-the-middle who
  swaps both public keys reads everything — hence fingerprint
  comparison), and the secret is displayed here for practice
  only — a real app never shows it. Never paste a real wallet's
  private key into any web page, including this one.
- **Stretch one secret into proper keys — key derivation (HKDF)** —
  the step the key-agreement tool's warning points at: the raw
  shared secret is never a key to use directly, so this derives
  separate 32-byte keys from it, locally and for real, with HKDF
  (RFC 5869) over SHA-256. The purpose label is mixed in as
  HKDF's info string (messaging / storage / backup), so each
  purpose gets an unrelated key — leaking one reveals nothing
  about the others or the secret — and an optional 16-byte salt
  separates sessions the same way. The salt is not a secret:
  both sides must simply pick the same purpose and the same
  salt, and may exchange the salt openly. A check form re-derives
  and compares, keeping the site's strict distinction: an exact
  match is true, a well-formed mismatch is false, malformed
  input is null; the test suite cross-checks the derivation
  against Node's independent `hkdfSync`. Honestly labelled a
  teaching implementation, not an audited key-management
  product: derivation does not strengthen a weak input — a
  guessable secret derives guessable keys — because HKDF
  assumes high-entropy input, which is why there is deliberately
  no password stretching here. Never paste a real seed phrase
  or production secret into any web page, including this one.
- **Use the key — lock a message with the key you both derived** —
  where the chain lands: the 32-byte key the HKDF tool derives
  imports directly as a real AES-GCM key and locks a message
  locally, in a versioned `p4a-keysealed-v1` line carrying only
  a fresh random IV and the ciphertext. No password, no
  stretching and no salt — the derived key is already
  high-entropy key material, which is the contrast with the
  password-sealing tool, whose sealed text has to carry a salt
  because it starts from a human password. The GCM tag means a
  wrong key fails outright, exactly like a tampered or
  truncated message; there is no fallback. Honestly labelled a
  teaching implementation, not an audited messaging app: real
  messengers add ratcheting, message numbering and key erasure,
  the key itself is the whole secret (whoever it leaks to reads
  everything locked with it), and locked length leaks the
  message's approximate length. Never paste a real wallet key
  or a production session key into any web page, including
  this one — practise with throwaway keys from the agreement
  and derivation tools.
- **Know it's really from them — sign it, then seal it** —
  closes the gap tool 20 names: a session-key seal proves the
  key, not the person, and anyone holding the key can seal a
  message in anyone's name. Here the sender signs the message
  with the signing tool's ECDSA key first, and the signature
  rides inside the AES-GCM seal next to the message, as a
  small versioned JSON envelope (`p4a-signed-v1`) in a
  `p4a-authsealed-v1` line. The opener opens the seal, then
  verifies the signature against the sender's public key — and
  the two answers stay separate: a message that opens but was
  signed by a different key comes back with its text and
  `verified === false`, never silently trusted and never
  hidden. Honestly labelled a teaching implementation, not an
  audited messaging app: the signature proves the signing key,
  not a legal name, and it only means anything if the public
  key really is the sender's, which has to be established
  outside this page. Never paste a real wallet's private key
  into any web page, including this one.
- **One key per message — the ratchet** — builds the fix
  tool 20 names for its one-key-for-everything warning: a
  symmetric hash-chain ratchet. A chain state
  (`p4a-chain-v1:<position>:<chain key>`) starts from a
  tool-19 session key at position 0; each step runs
  HKDF-SHA-256 twice with separate info strings — one output
  is that message's own key, sealing through tool 20's exact
  `p4a-keysealed-v1` line, the other is the next chain key —
  and HKDF's one-wayness means an earlier message key cannot
  be recomputed from a later state, so overwriting an old
  state erases its messages for good: forward secrecy for the
  past. Honestly labelled a teaching implementation, not an
  audited messaging app: the chain protects the past only —
  a leaked current state opens everything after it until
  both sides agree fresh keys — messages open strictly in
  order, each direction needs its own chain, a chain is
  capped at a labelled 1,000,000 messages rather than
  running unbounded, and a failed open advances nothing.
  Never paste a real wallet key or a production session
  key into any web page, including this one.
- **Heal the chain — a fresh agreement restarts the
  ratchet** — builds the recovery tool 22 names for a
  leaked chain state: a simplified version of the
  asymmetric ratchet real messengers run automatically.
  Both holders of a direction's chain make fresh tool-18
  agreement pairs, swap the public keys openly, and mix
  the fresh ECDH secret with the current chain key
  through HKDF — the secret as the input, the chain key
  as the salt, under its own `privacy4all-heal-v1` label —
  landing on a new `p4a-chain-v1` chain at position 0
  that someone holding only the leaked state cannot
  follow, because following takes a fresh private key
  they never had. Honestly labelled a teaching
  implementation, not an audited messaging app: healing
  protects only what comes after it, it does not unlock
  the past or help while a leak is still live, both
  sides must heal from exactly the same current state
  or their healed chains diverge and seals fail closed,
  and real messengers run this step on every reply.
  Never paste a real wallet key or a production session
  key into any web page, including this one.
- **Hide the length — pad it to one size before
  sealing** — builds the fix tools 13, 15, 16 and 20 all
  name for their shared leak: a sealed text's length
  tracks the message's length. Before sealing, the
  message's UTF-8 bytes are padded to exactly one of
  four labelled bucket sizes (256 / 1,024 / 4,096 /
  16,384 bytes) — an 8-byte header (`P4AP` magic plus
  the true byte length) in front, fresh Web Crypto
  random bytes behind — and the whole block is sealed
  with AES-GCM under a tool-19 session key in the
  `p4a-paddedseal-v1` format, so the tag covers the
  filler too and two messages in one bucket seal to
  exactly the same length. Honestly labelled a teaching
  implementation, not an audited messaging app: padding
  hides length only inside a bucket (which bucket still
  shows), timing and frequency are untouched, and real
  messengers pad inside a ratcheted protocol with cover
  traffic on top. Never paste a real wallet key or a
  production session key into any web page, including
  this one.
- **Out of order, still private — skipped message
  keys** — builds the store tool 22 names as its
  missing piece, the way Signal's protocol answers
  out-of-order delivery. Seals carry their position on
  the outside (`p4a-oooseal-v1` — tool 20's exact
  AES-GCM seal under that position's ratchet key,
  numbered); when a message arrives ahead of the
  chain, the receiver steps the chain forward and
  banks the skipped positions' message keys in a
  small store (`p4a-skipped-v1`), and a late message
  opens from its banked key — which is erased the
  moment it is used, so it opens exactly once and a
  replay gets nothing. The store is capped at 32 keys,
  and one open will not step the chain more positions
  than the store could hold the skipped keys for,
  rather than warehousing keys for messages that may
  never arrive; a mismatched state/store pair
  is refused outright, and a failed open consumes
  nothing. Honestly labelled a teaching implementation,
  not an audited messaging app: a banked key pauses
  forward secrecy for its position until its message
  arrives, the position number is visible metadata,
  and tool 23's heal remains the answer to a leak.
  Never paste a real wallet key or a production session
  key into any web page, including this one.
- **For their key only — a sealed box anyone can close,
  only they can open** — the case every earlier seal
  leaves out: sending something private to someone who
  is not there, where all you have is their published
  public key. The sender makes a fresh, one-message
  ECDH pair (tool 18), agrees it with the recipient's
  public key, stretches the result once with HKDF —
  the one-message public key itself as the salt, so
  the key is bound to this box alone — and seals with
  tool 20's AES-GCM in a versioned `p4a-box-v1` line
  whose ephemeral public key rides on the outside in
  plain view, because it is not a secret. The recipient
  mixes it with their private key, lands on the same
  secret and opens; anyone else lands on a different
  secret and the seal refuses. The one-message private
  key is never stored, shown or sent. Honestly
  labelled a teaching implementation, not an audited
  messaging app: a box proves nothing about who sent
  it (the public key is public — tool 21 is the answer
  when the sender matters), there is no ratchet, so a
  private key copied later opens every box ever closed
  to it, and a swapped public key closes every box to
  the swapper instead. Never paste a real wallet key
  or a production private key into any web page,
  including this one.
- **A box that names its sender — sign it, then close
  it in the box** — tool 26's missing half, built from
  tools 17, 21 and 26: the sender signs the message
  with their tool-17 signing key, the signature rides
  inside the box in tool 21's `p4a-signed-v1` envelope
  (inside, so only the recipient ever sees it), and
  the envelope is closed like a tool-26 box in its own
  `p4a-authbox-v1` format, with its own HKDF label
  (`privacy4all-authbox-v1 key`) so signed and plain
  boxes derive unrelated keys and neither can be
  relabelled into the other. Opening returns the
  message and the verdict separately: a box that opens
  but was signed by a different key comes back with
  its text intact and `verified === false`. Honestly
  labelled a teaching implementation, not an audited
  messaging app: the signature proves the signing key,
  not a legal name; both public keys have to really be
  theirs; there is still no ratchet, so a recipient
  private key copied later opens every signed box; and
  a copied box line opens again — nothing inside
  proves when it was signed. Never paste a real wallet
  key or a production private key into any web page,
  including this one.
- **Is that really their key? — the safety number** —
  the check that runs before trust, closing the
  warning every tool from 17 on ends with: a signature
  or a box proves the key, and a swapped public key
  makes every later check pass against the swapper.
  Both public keys are sorted and hashed together
  under the `privacy4all-safetynumber-v1` label with
  real SHA-256, and the digest's first 60 hex
  characters become twelve five-digit groups — the
  same number on both sides, in either key order,
  built from public keys alone, so it is safe to read
  aloud. A companion checker returns `true`, `false`,
  or `null` for a malformed number, so "no match" and
  "cannot be checked" never blur. Honestly labelled a
  teaching implementation, not an audited identity
  system: the number proves the keys, not a legal
  name; it must be re-compared whenever a key
  changes; the digit format is this page's own
  teaching format, not any messenger's published
  safety-number format; and a 60-digit number is a
  truncated hash. Public keys only — never paste a
  real wallet key or any private key into any web
  page, including this one.
- **A fresh destination for every payment — one-time
  destinations** — the stealth-addressing pattern,
  built from tool 18's agreement: a reused address
  links every payment to its owner for any watcher,
  so the sender makes a fresh one-payment agreement
  pair, mixes its private half with the recipient's
  published public key, and hashes the shared secret
  under the `privacy4all-onetime-v1` label — that
  digest is the destination, a fresh 64-hex
  identifier nobody can connect to the published
  key. The one-payment public key travels with the
  payment in plain view; the recipient scans with
  their private key and lands on the same
  destination, and a checker returns `true`, `false`,
  or `null` for a malformed destination, so "not
  yours" and "cannot be checked" never blur. Two
  payments to the same person produce two unrelated
  destinations. Honestly labelled a teaching
  implementation, not an audited wallet: this models
  the recognition half of stealth addressing — real
  schemes derive a one-time public key on the curve
  with a matching spend key; the destination here is
  an identifier, not an address on any chain, and
  nothing moves funds; the sender necessarily knows
  the destination they made; scanning needs the
  one-payment key, and amounts, timing and metadata
  still leak. Never paste a real wallet key or a
  production private key into any web page,
  including this one.
- **The key that can spend it — one-time spend keys** —
  the spend half of stealth addressing that tool 29
  names as its gap, built with real P-256 curve
  arithmetic computed locally in plain BigInt code:
  the tool-18 shared secret is hashed once under the
  `privacy4all-spendkey-v1` label and read as a tweak
  under the curve order; the sender adds tweak×G to
  the recipient's published point to make the
  one-time public key, and the recipient adds the
  same tweak to their private scalar — (r + t)×G is
  the same point, so the derived one-time private
  key (a 138-byte PKCS#8 key in tool 18's format)
  matches it exactly, and a checker returns `true`,
  `false`, or `null` for malformed keys, so "not a
  pair" and "cannot be checked" never blur. Honestly
  labelled a teaching implementation, not an audited
  wallet: the key is not an address on any chain and
  nothing moves funds — real stealth schemes run on
  their own curves and encodings with different
  tweak hashes; whoever holds the recipient's
  ordinary private key plus the one-payment public
  key can derive the spend key, by design; and the
  affine curve code is written to be read and
  checked line by line, not for speed or
  side-channel resistance — production wallets use
  audited, constant-time libraries. Never paste a
  real wallet key or a production private key into
  any web page, including this one.
- **Eyes without hands — a view key that can watch
  but never spend** — the split tools 29 and 30 both
  name as their shared flaw (the scanning key is the
  spending key), built Monero-style from two tool 18
  pairs published side by side: senders mix with the
  view public key, so the view private key alone
  re-derives each payment's secret, its destination
  under the `privacy4all-viewscan-v1` label, and its
  one-time public key — watching is complete — while
  the spend tweak under the
  `privacy4all-viewspend-v1` label is added to the
  spend private scalar the view holder does not
  have, so claiming a spend key takes both private
  keys and a checker on destinations returns `true`,
  `false`, or `null` for malformed input, so "not
  theirs" and "cannot be checked" never blur.
  Honestly labelled a teaching implementation, not
  an audited wallet: nothing is an address on any
  chain and nothing moves funds; the spend key alone
  cannot even scan in this construction; and the
  view key still sees every payment the published
  pair ever receives, past and future, until the
  keys rotate — eyes without hands, not eyes that
  see nothing. Never paste a real wallet key or a
  production private key into any web page,
  including this one.
- **Prove you know the key — a zero-knowledge proof
  of knowledge** — the real proof tool 5's simulator
  points at: the Schnorr identification protocol on
  the hub's P-256 curve. The prover commits to a
  fresh secret nonce (state format
  `p4a-zkproof-v1`), the verifier draws a fresh
  challenge only after the commitment is fixed, and
  the answer `s = k + c·x mod n` is checked as
  `s×G = R + c×Y` against the published key — the
  equation balances only for whoever holds the
  private key, and the answer reveals neither it nor
  the nonce. A verifier's verdict returns `true`,
  `false`, or `null` for malformed pieces, so "not
  proved" and "cannot be checked" never blur.
  Honestly labelled a teaching implementation, not
  an audited wallet and not one of Midnight's
  Compact circuit proofs: the commitment coming
  first is the proof, not ceremony (a prover who
  sees the challenge first can work backwards and
  fake it); answering two challenges with the same
  commitment leaks the private key itself, so one
  state answers exactly one challenge; a completed
  proof is not a signature — it signs no message,
  authorises nothing, and proves knowledge of a key,
  not a legal name; and this one page plays both
  sides, so it demonstrates the maths, not a live
  exchange. Never paste a real wallet key or a
  production private key into any web page,
  including this one.
- **A proof that signs itself — a Schnorr
  signature** — tool 32's proof with the verifier
  taken out of the room: the Fiat–Shamir transform
  replaces the hand-drawn challenge with a hash —
  SHA-256 under the label `privacy4all-schnorr-v1`
  of the commitment and the message together,
  reduced under the curve order — so the signer
  computes the challenge alone and publishes the
  commitment and the answer as one signature line
  (format `p4a-schnorr-v1`), and anyone can rehash
  and check `s×G = R + e×Y` against the published
  key at any later time. A verifier's verdict
  returns `true`, `false`, or `null` for malformed
  pieces, so "not signed" and "cannot be checked"
  never blur. Honestly labelled a real Schnorr
  signature but not the signature format any chain
  or wallet checks — tool 17's ECDSA remains the
  signature a P-256 wallet would produce, and real
  Schnorr deployments such as BIP-340 use their own
  curves, encodings and hash constructions: a
  signature binds a message and can be shown around
  forever, which trades tool 32's freshness for
  transferability; and one nonce behind two
  signatures leaks the private key itself, so a
  fresh nonce is drawn for every signature. Never
  paste a real wallet key or a production private
  key into any web page, including this one.
- **One of us signed it — a ring signature** —
  tool 33's hashed challenges chained into a closed
  loop over a ring of 2–6 published public keys: the
  Abe–Ohkubo–Suzuki construction, where each link is
  `E_i = z_i×G + c_i×Y_i` and each challenge is
  SHA-256 under the label `privacy4all-ring-v1` of
  the previous link and the message. The signer
  invents the other members' answers forwards,
  walks the chain around, and answers the final
  challenge with the only private key used anywhere
  in the signature; a verifier walks the same chain
  from the seed and learns the loop closed — one of
  the listed keys signed (format `p4a-ring-v1`) —
  and never which one. The verdict returns `true`,
  `false`, or `null` for malformed pieces, so "not
  proved" and "cannot be checked" never blur.
  Honestly labelled: the ring is the whole anonymity
  set (two keys are a coin flip); nobody in the ring
  had to agree to be in it, so a ring signature is
  not a group endorsement; and this teaching version
  carries no key image, so two signatures by the
  same signer cannot be linked by the signatures
  alone — Monero, the best-known ring signature
  system, adds one deliberately. Not the signature
  format any chain or wallet checks. Never paste a
  real wallet key or a production private key into
  any web page, including this one.
- **Signed twice? It shows — a linkable ring
  signature** — the LSAG form of the ring above: the
  same Abe–Ohkubo–Suzuki chain doubled, each link a
  pair `E_i = z_i×G + c_i×Y_i` and
  `F_i = z_i×Hp(Y_i) + c_i×I`, each challenge SHA-256
  under the label `privacy4all-linkable-ring-v1` of
  both points and the message, and every signature
  carrying a key image `I = x×Hp(Y)` (format
  `p4a-lring-v1`). `Hp` hashes a public key to a
  curve point by try-and-increment under the label
  `privacy4all-linkable-hash-v1` — no known discrete
  log, so nobody can compute a member's image from
  their public key alone — yet the same key always
  yields the same image, in any ring, over any
  message, so `linkableRingSignaturesLinked` can say
  whether two lines came from one key: linked,
  without being identified. The verdict returns
  `true`, `false`, or `null` for malformed pieces.
  Honestly labelled: in this teaching version the
  image is tied to the member key itself, so the
  same signer is linkable across every ring and
  message — Monero ties its image to a one-time key
  per note, a narrower exposure. Not the signature
  format any chain or wallet checks. Never paste a
  real wallet key or a production private key into
  any web page, including this one.
- **Signed without seeing — a blind signature** —
  Chaum's construction in its Schnorr form, a
  four-move exchange over the same curve: the signer
  commits to a fresh nonce (state format
  `p4a-blindsigner-v1`); the requester shifts the
  commitment by two secret blinding factors,
  `R′ = R + α×G + β×Y`, hashes the real challenge
  out of `R′` and the message with tool 33's own
  challenge under the label `privacy4all-schnorr-v1`,
  and sends the signer only the blinded challenge
  `e = e′ + β` (request state format
  `p4a-blindreq-v1`); the signer answers with tool
  32's arithmetic, `s = k + e·x mod n`, over a
  challenge they cannot read; the requester lifts
  the answer by `α` and publishes an ordinary
  `p4a-schnorr-v1` line that tool 33's verifier
  checks — the signer signed the message, and never
  saw it, and nothing in the line points back to
  the signing session. Honestly labelled: the
  signer endorses sight unseen, so a blind-signing
  key is for tokens, vouchers and ballots, never
  statements; one nonce behind two blinded answers
  leaks the private scalar, and parallel sessions
  face the ROS attack on blind Schnorr — this
  teaching page does no session coordination. Not
  the signature format any chain or wallet checks.
  Never paste a real wallet key or a production
  private key into any web page, including this
  one.
- **It takes a quorum — a threshold signature** —
  one group key, split at setup by a dealer with
  tool 15's Shamir idea moved into the curve's own
  scalar field: the polynomial
  `f(t) = x + a₁t (+ a₂t²)` mod n deals holder i the
  single number f(i) in a share line
  (`p4a-threshshare-v1`), while the group public
  key stays the ordinary `Y = x×G`. Any quorum —
  2 or 3 of up to 5 holders — signs together: each
  commits to a fresh nonce (state format
  `p4a-threshsigner-v1`), the commitments sum to
  one aggregate, the challenge is tool 33's own
  hash of it under `privacy4all-schnorr-v1`, and
  each holder answers with their share weighted by
  their Lagrange coefficient for the participating
  set, `s_j = k_j + e·λ_j·f(j)`, so the answers sum
  to an ordinary `p4a-schnorr-v1` line — because
  `Σ λ_j·f(j)` is exactly `x`, interpolated at zero
  without ever being reconstructed — that tool
  33's verifier checks against the group key.
  Fewer than the quorum interpolate to a scalar
  that is not x, and the line verifies false.
  Honestly labelled: a trusted-dealer teaching
  construction — real threshold protocols such as
  FROST generate the key jointly, by distributed
  key generation, so the whole key never exists in
  one place, and add coordination against
  concurrent-session attacks this page does not
  attempt; one nonce behind two partial answers
  leaks the holder's share. Not the signature
  format any chain or wallet checks. Never paste
  a real wallet key or a production private key
  into any web page, including this one.
- **No dealer ever saw it — distributed key
  generation** — the fix for tool 37's named flaw,
  Pedersen's distributed key generation with
  Feldman's verifiable sharing as the check: there
  is no group key to split, so every holder deals a
  split of their own fresh random contribution
  instead. Each broadcasts one commitment line
  (`p4a-dkgcommit-v1`) carrying the Feldman
  commitments `C_jk = a_jk×G` and sends each holder
  one private share line (`p4a-dkgshare-v1`)
  carrying `f_j(i)`, computed by tool 37's own
  polynomial arithmetic. A recipient checks a dealt
  share against the broadcast commitments —
  `share × G` must equal `Σ_k i^k·C_jk` — and a
  share that fails is a dealer who dealt a
  different polynomial than the one they committed
  to. Finalizing is addition only: holder i sums
  the shares addressed to them, and the sum is a
  share of the summed polynomial, whose constant
  term — the group scalar — is never computed by
  anyone; only its public key exists, as the sum
  of the dealers' constant commitments. The
  finalized line is an ordinary
  `p4a-threshshare-v1` share, so a dealerless key
  signs in tool 37 unchanged. Honestly labelled: a
  simplified teaching round — this page plays
  every holder on one device, there is no
  complaint/dispute round (verification and
  finalizing simply refuse), and no claim to
  FROST's full security proofs. Not the key format
  any chain or wallet checks. It needs no existing
  key at all — every contribution is drawn fresh
  on the page.
- **A signature that waits for a secret — adaptor
  signatures** — a signature that is complete
  except for one missing number, built on tool
  33's Schnorr scheme. The missing number is an
  adaptor secret `t`; only its point `T = t×G` is
  published. The signer pre-signs by shifting
  their nonce commitment by the point —
  `R̂ = R + T` — and drawing tool 33's challenge
  over the shifted commitment; the answer `s′`
  (`p4a-adaptor-v1`) sits exactly one adaptor
  point short of balancing, so tool 33's verifier
  rejects the line as it stands, while anyone
  holding `T` can check it is a genuine
  pre-signature: `s′×G = (R̂ − T) + e×Y`. Adapting
  is one addition, `s = s′ + t`, and the result
  is an ordinary `p4a-schnorr-v1` signature;
  extraction is the same addition read backwards,
  `t = s − s′`, so publishing an adapted signature
  hands the secret to every holder of the
  pre-signature — the symmetry real systems build
  atomic swaps out of: two signatures on two
  chains, one secret, both complete or neither
  does. Honestly labelled: the pre-signature is
  worthless until adapted, a swapped adaptor
  point locks the signature to a stranger's
  secret, and publication is the reveal. Not the
  signature format any chain or wallet checks.
  Never paste a real wallet key or a production
  private key into any web page, including this
  one.
- **Many keys, one signature — aggregate
  signatures** — the MuSig shape, built on tool
  33's Schnorr scheme: every signer keeps their
  own ordinary key, all of them must sign, and
  the world sees one ordinary-looking key and one
  ordinary `p4a-schnorr-v1` signature. The
  aggregate key is a weighted sum,
  `Ỹ = Σ aᵢ·Yᵢ`, where each coefficient
  `aᵢ = SHA-256` under
  `privacy4all-musig-keyagg-v1` of the whole key
  list and that key — the weighting is what
  blocks the rogue-key attack, in which the last
  joiner crafts their key to cancel everyone
  else's out of a plain sum and ends up holding
  the group key alone. Each signer commits a
  fresh nonce for their position in the list
  (state `p4a-musigsigner-v1`), the challenge is
  tool 33's own over the summed commitment, each
  partial answer is tool 32's arithmetic over
  the weighted scalar `aᵢ·xᵢ`, and the partials
  sum into a signature tool 33's verifier judges
  against the aggregate key. Honestly labelled:
  everyone must sign — one missing signer is no
  signature, where tool 37's quorum would carry
  on; the list's order is part of the agreement;
  production MuSig2 (BIP-327) adds rounds this
  teaching page omits and works over secp256k1,
  not this page's P-256. Not the signature format
  any chain or wallet checks. Never paste a real
  wallet key or a production private key into
  any web page, including this one.
- **Check them all at once — batch
  verification** — many tool 33 signatures, each
  under its own key and message, checked in one
  weighted equation instead of one per line:
  `(Σ aᵢ·sᵢ)×G = Σ aᵢ×Rᵢ + Σ (aᵢ·eᵢ)×Yᵢ`. The
  weights are not plain ones: with every
  `aᵢ = 1` a forger can nudge one response up
  and another down by the same amount and the
  errors cancel in the sum, so each `aᵢ` is
  SHA-256 under `privacy4all-batch-v1` of the
  whole batch transcript and the entry's
  position — a commitment to the final pile
  that differently weights the errors so they
  no longer cancel. A failed batch cannot say
  which entry failed — that is the honest
  price of one equation — so a second form
  falls back to tool 33's per-entry check and
  names the failing positions. Entries are two
  to six, written key line, signature line,
  then the message, blank line between them;
  the same key may sign several entries.
  Honestly labelled: batching saves verifier
  work and strengthens nothing; production
  batch verifiers (BIP-340 among them) draw
  weights from verifier-side randomness and
  work over secp256k1. Not the signature format
  any chain or wallet checks. This tool takes
  public keys and published signatures only.
- **Hide the amount, keep the maths — Pedersen
  commitments** — a commitment that hides a value
  completely yet still does arithmetic: `C(v, r) =
  r×G + v×H`, where `H` is a second generator
  hashed into the curve under
  `privacy4all-pedersen-h-v1` by try-and-increment,
  so nobody knows the discrete logarithm between
  `G` and `H` — the unknown that makes the
  commitment binding. The blinding `r` is a fresh
  random scalar per commitment (zero refused, for
  the same reason tool 32 refuses a zero nonce),
  so the same value committed twice lands on two
  unrelated points. Commitments are homomorphic:
  `C(v₁, r₁) + C(v₂, r₂) = C(v₁ + v₂, (r₁ + r₂) mod n)`,
  checked by a third form that adds two commitments
  as points and verifies the sum opens to the total
  value under the total blinding — the balance
  check a shielded ledger runs without any amount
  in the clear. Values are whole numbers from 0 to
  1,000,000,000,000, so a sum of two can never wrap
  the curve order. Honestly labelled: a commitment
  hides a value but proves no range — real
  confidential systems pair commitments with range
  proofs; the opening is a secret of private-key
  rank. Not a Compact circuit proof, and not a
  format any chain or wallet checks. This tool
  needs no keys at all.
- **In range, and I can prove it — range proofs**
  — the answer to tool 42's named limit: prove the
  value inside a Pedersen commitment is a whole
  number from 0 to 255, revealing neither the value
  nor its blinding. The value is decomposed into
  eight bits, each with its own Pedersen commitment
  under the same `privacy4all-pedersen-h-v1`
  generator; the bit blindings are solved so the
  weighted sum of the bit commitments is the
  commitment itself, and each bit is proved to be
  0 or 1 with a Cramer–Damgård–Schoenmakers OR
  proof — the true branch answered like tool 32,
  the other simulated backwards — all bound by one
  Fiat–Shamir challenge hashed under
  `privacy4all-rangeproof-v1`, each bit's two branch
  challenges summing to it. The proof line is
  `p4a-rangeproof-v1`. Honestly labelled: eight
  bits is a teaching range — production proofs
  (Bulletproofs, Compact circuits) cover 64-bit
  amounts in logarithmic space; not a Compact
  circuit proof, and not a format any chain or
  wallet checks. The opening it is made from stays
  a secret of private-key rank. Tool 44 turns from
  one commitment to two: whether they hide the
  same value.
- **Same value, twice hidden — equality proofs**
  — prove two Pedersen commitments hide the same
  value, opening neither. Two commitments to one
  value under different blindings differ only in
  their blinding terms, so `C₁ − C₂ = (r₁ − r₂)×G`:
  the difference point is a plain multiple of the
  base point that any verifier computes from the
  pair alone, and the proof is tool 32's Schnorr
  proof of knowledge aimed at it — fresh nonce
  commitment, one Fiat–Shamir challenge hashed
  under `privacy4all-eqproof-v1` over the pair in
  order and the nonce commitment, response checked
  as `s×G = R + c×D`. Had the values differed, the
  difference would carry an `H` term whose
  logarithm under `G` nobody knows — that unknown
  is the soundness. The witness is the blinding
  difference alone: the value never enters the
  response, and anyone holding both blindings can
  make the proof. The proof line is
  `p4a-eqproof-v1`. Honestly labelled: identical
  commitments are refused — visibly equal already,
  and their difference is the identity this page
  does not spell; one nonce behind two responses
  hands back the blinding difference. Not a
  Compact circuit proof, and not a format any
  chain or wallet checks. The openings it is made
  from stay secrets of private-key rank. Tool 45
  returns to one commitment and asks whether its
  value sits on a public list.
- **One of these, I won't say which —
  set-membership proofs** — prove the value inside
  a Pedersen commitment is one entry on a small
  public list — two to six candidates — opening
  nothing and naming no entry. For each candidate
  `vᵢ` anyone can compute the shifted point
  `Dᵢ = C − vᵢ×H`; for the candidate that equals
  the hidden value the `H` term vanishes and
  `Dᵢ = r×G`, a statement whose logarithm the
  prover knows because the witness is their own
  blinding, and for every other candidate the
  logarithm runs through `H`, which nobody knows.
  Membership is a Cramer–Damgård–Schoenmakers OR
  proof run once per candidate — the true branch
  answered like tool 32, the rest simulated
  backwards — bound by one Fiat–Shamir challenge
  hashed under `privacy4all-setmember-v1` over the
  commitment, the canonical list and every
  branch's nonce commitment, with the branch
  challenges summing to it. The list is a set:
  duplicates are refused and the order it is typed
  in changes nothing. The proof line is
  `p4a-setmember-v1`. Honestly labelled: the set is
  public and membership is all it proves — a set
  of two is a coin flip about which entry; the
  witness is the blinding alone. Not a Compact
  circuit proof, and not a format any chain or
  wallet checks. The opening it is made from
  stays a secret of private-key rank. Tool 46
  changes the question from proving to asking.
- **Pick one, learn one — oblivious
  transfer** — a receiver takes exactly one of a
  sender's two messages while the sender learns
  nothing about which message was taken, and the
  receiver learns nothing about the one left
  behind: the Bellare–Micali construction, the
  primitive under private database lookups and
  private set intersection. One fixed public
  point whose logarithm nobody knows — tool 42's
  hashed generator — is the stage. The receiver
  picks a fresh scalar `r` and builds two keys
  that sum to that point: the chosen slot's key
  is `r×G`, the other is the point minus `r×G`,
  whose logarithm would need the public point's
  own. The request line is `p4a-otreq-v1`, the
  receiver's kept secret a `p4a-otstate-v1` line.
  The sender checks the two keys sum to the
  public point before sealing anything — the sum
  is what ties the receiver to knowing at most
  one key's logarithm, and a pair built from two
  chosen scalars fails it — then seals each
  message under a fresh ephemeral key, the pad
  hashed out of `kᵢ×keyᵢ` under
  `privacy4all-ot-v1`, answering with a
  `p4a-otresp-v1` line that favours neither slot.
  The receiver rebuilds one shared point,
  `r×E_b = k_b×key_b`, and opens exactly one
  message; the other is not locked but
  unreachable. Honestly labelled: the semi-honest
  teaching core — the sum check is what stands
  between it and a cheating receiver, metadata
  about the transfer itself is out of scope, and
  the state line is a secret of private-key rank.
  Not a Compact circuit proof, and not a format
  any chain or wallet checks. Tool 47 builds the
  private set intersection this primitive is
  famous for.
- **Common ground, nothing else — private set
  intersection** — two lists meet and only the
  entries they already share are named: the
  classic Diffie–Hellman private set
  intersection, the contact-discovery shape tool
  46 pointed at. Each entry is hashed into the
  curve under `privacy4all-psi-item-v1` by
  try-and-increment, so an entry becomes a point
  whose logarithm nobody knows and both sides
  land on the same point for the same entry. The
  initiator blinds every entry point with one
  fresh secret scalar `a` and sends a
  `p4a-psib-v1` line; the responder blinds their
  own entries with their own scalar `b`, blinds
  the initiator's points a second time, and
  answers with a `p4a-psid-v1` line in the
  request's own order plus their blinded list,
  shuffled. The initiator finishes on
  commutativity, `a×(b×H(entry)) = b×(a×H(entry))`:
  an entry is shared exactly when its
  double-blinded point stands among the
  responder's points raised by `a`. The
  initiator's kept secret is a `p4a-psistate-v1`
  line. Honestly labelled: the initiator learns
  the overlap and the other list's size and
  nothing else — unmatched points cannot be
  unblinded or dictionary-tested without `b` —
  and the responder learns the initiator's list
  size and nothing else at all. Semi-honest
  core: the double-blinded order is taken on
  trust, set sizes and the exchange itself leak,
  and entries are normalised (trimmed,
  lower-cased, whitespace collapsed) before any
  maths. Not a Compact circuit proof, and not a
  format any chain or wallet checks. Tool 48
  runs this same exchange for a count only.
- **Just the number, not the names — private set
  intersection, cardinality only** — tool 47's
  exchange, deliberately learning less: sometimes
  only "how many entries are on both lists?" is
  the question — a room size, a quorum check —
  and every name beyond that number is disclosure
  nobody asked for. The initiator starts exactly
  as in tool 47 (a `p4a-psib-v1` request, a kept
  `p4a-psistate-v1` line); the responder here
  shuffles BOTH halves of the reply — their own
  blinded points and the double-blinded
  `p4a-psid-v1` points too — so the reply carries
  no position information at all, and the finish
  never receives the initiator's list: it raises
  the responder's points by `a`, counts how many
  double-blinded points stand among them, and
  returns a number and only a number. A count is
  order-free by construction, so the reordering
  tool 47 takes on trust cannot change it.
  Honestly labelled: a count can itself leak —
  a count equal to your whole list, or a count
  of one on a list of one, is a name worn as a
  number — set sizes and the exchange itself
  still leak, the core is still semi-honest, and
  the privacy lives in this answer form's
  shuffle, not in the counting: a tool-47 reply
  counted here still carried its positions. Not
  a Compact circuit proof, and not a format any
  chain or wallet checks. Tool 49 starts from
  tool 47's exchange again and adds the
  responder's notes for shared entries instead.
- **Common ground, with the note attached —
  private set intersection with payloads** —
  tool 47's exchange, delivering more on
  purpose: the responder holds a short note for
  each of their entries — a room number, a
  handle, "ask for the blue folder" — and the
  initiator receives the notes for the shared
  entries and no others. The key is a point the
  earlier tools never needed, `b×H(entry)`: the
  responder computes it for every one of their
  entries directly, and the initiator obtains
  it for exactly the entries they sent by
  unblinding the reply's double-blinded points
  with `a`'s inverse under the curve order —
  for an entry they did not send, no unblindable
  form of that point ever reaches them. Each
  note is sealed under its entry's point:
  labelled SHA-256 pad blocks under
  `privacy4all-psi-payload-v1`, a truncated
  SHA-256 tag under
  `privacy4all-psi-payload-mac-v1`, the sealed
  notes shuffled on a `p4a-psip-v1` line. The
  reply pointedly carries NO blinded list: in
  tool 47 those points are harmless cargo, here
  they are the note keys, and a reply carrying
  them would open every note, shared or not.
  Honestly labelled: the initiator learns the
  shared entries with their notes, the
  responder's list size and roughly each note's
  length; the responder learns the initiator's
  list size and nothing else; the tag proves a
  note was sealed under its entry's true point,
  never that the note is true; the core is
  still semi-honest. Not a Compact circuit
  proof, and not a format any chain or wallet
  checks. Tool 50 leaves sets behind entirely
  and hides a single lookup instead.
- **Fetch one, tell neither — private
  information retrieval** — a different thing
  hidden: not data, not a set, but a lookup. A
  small catalogue sits on two servers and the
  reader wants exactly one row; asking in plain
  words gives the row away to whoever is asked.
  The reader draws a fresh random bit per row
  (a `p4a-pirq-v1` query: the XOR of the rows
  where the mask has a 1) and sends the second
  server the same query with exactly the wanted
  row's bit flipped, keeping a
  `p4a-pirstate-v1` line. Each server XORs the
  selected rows — every row padded into one
  common block with a two-byte length header
  inside the XOR, so no row's true length
  shows — and returns one `p4a-pirans-v1`
  block. XORing the answers cancels every row
  folded in twice and leaves the wanted row
  alone; its header is read and its padding
  must be exactly zero or the finish fails
  closed. Per server the privacy is
  information-theoretic: one query is a
  coin-flip pattern that fits any wanted row.
  Honestly labelled: the two servers must not
  compare queries — the XOR of their masks is
  a single 1 standing on the wanted row, so
  colluding servers (or one operator running
  both) learn it instantly; answers are not
  authenticated, so a carefully wrong answer
  could decode as a plausible row; the
  catalogue itself is public by design, and
  its size and longest row leak. Not a Compact
  circuit proof, and not a format any chain
  or wallet checks. Tool 51 leaves lookups
  behind and counts votes instead.
- **Count every vote, read none — a
  homomorphic tally** — each individual answer
  hidden, the total still exact. A counting
  authority holds a secret x and publishes
  Y = x×G (a `p4a-tallykey-v1` line; the secret
  stays in a `p4a-tallystate-v1` line). A ballot
  for a vote of exactly 0 or 1 under fresh
  randomness r is the point pair
  (r×G, v×G + r×Y), spelled `p4a-ballot-v1`:
  the vote rides masked by a point only the
  holder of r or x can compute, so the line
  names no vote. Exponential ElGamal is
  additively homomorphic, so anyone — no key
  involved — adds the ballots point by point
  into a `p4a-tally-v1` line: a ballot for the
  total under the summed randomness. Only the
  authority opens it: B − x×A cancels every
  mask at once, leaving (total)×G, counted
  off in base-point multiples from the
  identity up to the ballot count (sixteen
  ballots at most — the search needs a small,
  bounded answer). Honestly labelled: nothing
  here proves a ballot encrypts 0 or 1 — a
  ballot encrypting 2 counts double and only
  a cheat that pushes the total past the
  ballot count fails closed at the finish;
  real systems attach a {0, 1} set-membership
  proof (tool 45) to every ballot. The single
  authority's state can also open any one
  ballot, so real elections split it by
  threshold (tools 37–38); eligibility,
  double-voting by pasting a ballot twice,
  coercion resistance and receipt-freeness
  are out of scope. Not a Compact circuit
  proof, and not a format any chain or wallet
  checks. Tool 52 attaches the missing {0, 1}
  proof to ballots cast there.
- **Prove the ballot is honest — a ballot
  validity proof** — the proof tool 51 names as
  its load-bearing gap, built for this page's
  own ballots. A ballot (A, B) under a counting
  key Y claims one of two Chaum–Pedersen
  equalities (tool 44's statement, over two
  bases at once): the same r behind A and B —
  a vote of 0 — or the same r behind A and
  B − G — a vote of 1. The voter answers the
  true branch and simulates the other backwards
  (the CDS composition of tools 43 and 45);
  one Fiat–Shamir challenge hashed under
  `privacy4all-ballotproof-v1` over the key,
  the ballot and all four nonce points splits
  between the branches, which must sum to it,
  on a `p4a-ballotproof-v1` line. A ballot
  encrypting 2 satisfies neither branch — its
  B − G still carries a whole base point of
  unexplained vote — so no honest cast produces
  its proof, and a both-branches-simulated
  forgery fails the challenge sum. The checker
  holds no secret and learns no vote.
  Honestly labelled: the proof binds one
  ballot under one key and nothing else —
  eligibility, double voting, coercion and
  receipts stay out of scope, and tool 51's
  single authority can still open a single
  ballot (threshold, tools 37–38, remains the
  answer there). Proving needs the ballot's
  randomness, which is itself vote-revealing,
  so the cast form draws it, proves with it
  and never prints it. Not a Compact circuit
  proof, and not a format any chain or wallet
  checks.
- **No single opener — a threshold tally
  opening** — the fix tools 51 and 52 both name
  for the single counting authority, whose
  state can open any one ballot. The counting
  secret is dealt as Shamir shares under the
  curve order (tool 37's polynomial, evaluated
  by its own arithmetic), one
  `p4a-tallyshare-v1` line per trustee under a
  quorum of two or three, and setup also
  publishes a `p4a-tallytrustees-v1` line of
  share commitments (share × G, in index
  order). The counting key is tool 51's own
  line, unchanged — voters cast as in tools 51
  and 52. To finish, each participating
  trustee multiplies their share into the
  tally's summed randomness point
  (`p4a-tallypartial-v1`); the finish weights
  the partials by their Lagrange coefficients
  (tool 37's), whose sum is exactly the mask
  tool 51 strips — the secret is never
  reconstructed anywhere. The finish first
  demands the weighted commitments rebuild the
  counting key itself, and a wrong share's
  partial poisons the sum so the finish fails
  closed as no answer, never a false total.
  Honestly labelled: a dealer deals the split
  and holds the secret for that one moment
  (real elections use tool 38's joint key
  generation; tool 59 runs it for this
  counting key); the quorum is the whole privacy
  boundary — a quorum pooling shares, or
  pooling partials computed over a single
  ballot, holds the secret, while no one
  trustee and no sub-quorum group can open
  anything; coercion and receipts stay out of
  scope, and validity still comes from tool
  52. Eligibility and the voted-twice problem
  are tool 54's subject, below. Not a Compact
  circuit proof, and not a format any chain or
  wallet checks.
- **One person, one vote — an election
  nullifier** — the eligibility and
  double-voting answer tools 51, 52 and 53
  each leave open. The voter roll is public
  (2–6 eligible voters' keys, in an agreed
  order); the election's name is hashed into a
  curve point whose discrete log nobody knows
  (tool 35's try-and-increment, under this
  tool's own label), an independent generator
  for that election alone. A voter's
  nullifier is their secret times that
  generator, carried in a `p4a-votenull-v1`
  cast line with a Cramer–Damgård–Schoenmakers
  OR proof (tool 44's equal-log statement over
  two bases, composed as tool 52 composes it)
  that some roll member's secret made it — the
  checker learns that an eligible voter cast
  and which nullifier to record, and nothing
  about which member. Deterministic, so a
  second cast in the same election carries
  the same nullifier and a board can refuse
  it by equality alone; unrelated across
  elections, so nobody can follow a voter
  from one election to the next. Honestly
  labelled: the roll is public and the
  anonymity set is exactly the roll (a roll
  of two is a coin flip); the nullifier does
  not hide the ballot (tools 51 and 52 do
  that) and does not stop coercion or
  vote-selling — receipt-freeness is not
  offered; whoever holds a roll key can cast
  as that member, once; roll order and the
  election's name are part of the statement.
  Not a Compact circuit proof, and not a
  format any chain or wallet checks.

- **Check the whole election yourself — a
  public election auditor** — the capstone
  tools 51–54 compose into: no new
  cryptography, no new line format. Paste a
  posted board — the election's name, the
  roll, the counting key, the casts, ballots
  and ballot proofs in matching order, and
  the tally line the board claims — and the
  auditor re-runs each earlier tool's own
  verdict: every cast's eligibility proof
  verifies (tool 54), no nullifier appears
  twice (tool 54's equality), every ballot's
  validity proof verifies (tool 52), and the
  claimed tally is exactly the point-by-point
  sum of the posted ballots, count included
  (tool 51's public step). Each check is
  reported separately, because they fail
  differently; the verdict is all four
  together; anything unreadable gets no
  verdict at all. Honestly labelled: the
  auditor holds no key and cannot open the
  tally — reading the total stays tools 51
  and 53's step; it checks the board, not the
  world (that the roll, name and key pasted
  are the agreed ones is for the election's
  own publication to vouch for); coercion and
  receipt-freeness stay out of scope. Not a
  Compact circuit proof, and not a format any
  chain or wallet checks.

- **Same vote, new disguise — re-randomize a
  ballot** — the receipt gap tools 51–55
  name: a voter who kept their ballot's
  randomness can be made to prove how they
  voted, because that randomness strips the
  posted ballot's mask. Anyone, with no key,
  adds one fresh shift to both of a ballot's
  points — `A′ = A + s×G`, `B′ = B + s×Y` —
  and the shift cancels in the unmasking, so
  the disguised ballot encrypts exactly the
  original's vote and a tally swapping one
  for the other opens to the same total,
  while the voter's kept randomness no longer
  opens the posted ballot. The proof is a
  single Chaum–Pedersen equality over the
  pair's public differences (`D_A = s×G`,
  `D_B = s×Y`): a nonce pair, one SHA-256
  challenge under `privacy4all-rerand-v1`
  over the key, both ballots and both nonce
  points, and one response, in a
  `p4a-rerandproof-v1` line. Honestly
  labelled: the shift is the link (it is
  drawn inside the step and printed
  nowhere); the proof names the pair, so
  this is not a mixnet shuffle — no batch,
  no permutation; same vote is all it proves
  (validity stays tool 52, eligibility tool
  54, and the counting authority can still
  open the disguised ballot — tool 53 stays
  that answer). Not a Compact circuit proof,
  and not a format any chain or wallet
  checks.

- **Shuffle the whole board — a verifiable
  board shuffle** — the mixnet gap tool 56
  names: its proof names the pair, so a board
  in cast order can still be followed. The
  mixer re-randomizes every ballot under a
  fresh shift, publishes them in a permuted
  order, and proves the set, never the
  pairing, in two halves. Per published
  ballot, an OR proof over the whole input
  board (one branch per input: this output
  is that input re-randomized, the equality
  of tool 56 over the pair's differences;
  the true branch proved, the rest simulated
  backwards, branch challenges summing to
  one SHA-256 challenge under
  `privacy4all-shuffle-v1`), in a
  `p4a-shuffleproof-v1` line: the output came
  from some board ballot, and which one is
  the one thing unsaid. Plus one aggregate
  proof — tool 56's own, between the two
  boards' sums spelled as ballots — fixing
  the total. With equal counts, no repeated
  lines and binary votes (tool 52's input
  board), count + total fix the whole
  multiset of votes. Honestly labelled: one
  mixer knows the permutation (drawn inside
  the step, printed nowhere; real mixnets
  cascade several independent mixers); the
  OR proof grows with the square of the
  board, so boards are capped at six — real
  shuffles use Neff / Bayer–Groth arguments;
  the ballot column only (validity and
  eligibility stay tools 52/54/55 on the
  input board). Not a Compact circuit proof,
  and not a format any chain or wallet
  checks.

- **Name the bad partial — a proof for every
  partial opening** — the gap tool 53 names in
  its own text: a partial made from a wrong
  share is a well-formed point, so the
  finish's checks do not catch it — it poisons
  the weighted sum, the finish fails closed,
  and which trustee erred is not identified.
  Each trustee now attaches a Chaum–Pedersen
  proof (tool 44's equal-log statement, share
  side) that one scalar sits behind both their
  published commitment in the
  `p4a-tallytrustees-v1` line (share × G) and
  their `p4a-tallypartial-v1` partial (share ×
  the tally's summed point): a nonce pair, one
  SHA-256 challenge under
  `privacy4all-partialproof-v1` over the
  trustee's index, the commitment, the tally
  and the partial, and one response, in a
  `p4a-partialproof-v1` line. Anyone checks
  both balances with no secret; a wrong
  share's proof balances on the tally side
  alone and fails against the dealt
  commitment, so the bad partial can be named
  and excluded before the finish instead of
  silently costing the whole count. Honestly
  labelled: the proof names its trustee and
  its tally by design and hides only the
  share; one nonce behind two proofs hands
  back the share (pinned in the tests); the
  arithmetic cannot tell a partial over the
  tally's sum from one over a single ballot —
  the limit tool 53 states — so the proof
  covers the tally its challenge names, and
  tool 53's finish itself is unchanged. Not a
  Compact circuit proof, and not a format any
  chain or wallet checks.

- **No dealer ever held it — a jointly made
  counting key** — the gap tool 53 names in
  its own text: its setup is a trusted dealer
  who holds the whole counting secret for one
  moment, where real elections generate the
  key jointly. Every trustee deals a split of
  their own random contribution in tool 38's
  own lines (a broadcast `p4a-dkgcommit-v1`
  commitment line, one private
  `p4a-dkgshare-v1` line per trustee), and
  the election's public lines are derived
  from the broadcast commitments alone: the
  counting key is the sum of the
  contributions' constant commitments,
  spelled as tool 51's own
  `p4a-tallykey-v1` line, and the trustees
  line is the summed polynomial's commitments
  (each trustee's share × G, computed as
  points), spelled as tool 53's own
  `p4a-tallytrustees-v1` line. Finalizing is
  addition: a trustee sums the shares dealt
  to them — each passing its Feldman check —
  into a `p4a-tallyshare-v1` line that tool
  53's own share check judges before it is
  handed back, and tools 53 and 58 then run
  unchanged. The group secret is never
  computed by anyone, anywhere: only its
  public key exists. Honestly labelled: this
  page plays every trustee on one device;
  there is no complaint round, only refusal
  at finalizing; a dealer who waits on the
  others' commitments can bias the key (the
  Pedersen caveat tool 38 names); and the
  quorum remains the whole privacy boundary —
  the joint setup removes the dealer, not
  the quorum's power. Not a Compact circuit
  proof, and not a format any chain or
  wallet checks. Tool 60 below runs the
  complaint round this entry names as
  missing.

- **Name the bad dealer — a complaint round
  for the jointly made counting key** — the
  round tools 38 and 59 both leave off-page:
  what the group does about a dealer whose
  share fails its Feldman check. A trustee
  dealt a failing share — or no share at
  all — publishes a `p4a-jtcomplaint-v1`
  line naming the dealer and themselves; it
  carries no share and no secret. The
  dealer answers in public by broadcasting
  the very share line they claim to have
  dealt, and anyone can run the Feldman
  check on it: a share that checks out
  dismisses the complaint and leaves the
  dealer qualified; a share that fails, or
  silence, disqualifies the dealer on
  evidence anyone can recompute. The
  outcome is one `p4a-jtqualified-v1` line
  partitioning the round into qualified and
  disqualified trustees. If nobody stands
  disqualified the round stands untouched —
  the key and trustees lines are tool 59's
  own derivations and its finalize runs
  unchanged. If a dealer stands
  disqualified, NO key is derived from the
  broken round (its shares were evaluations
  at the old trustee numbers of abandoned
  polynomials); the qualified trustees
  re-deal fresh in tool 59 under a
  renumbering that comes back with the
  verdict, and if too few remain for the
  quorum the tool says so instead of
  papering over it. Honestly labelled: the
  answer deadline is the group's own rule
  (a page holds no clock), a false
  complaint cannot stick but costs an
  accusation to force a verdict, exclusion
  from the restarted round is the whole
  sanction, and the Pedersen bias caveat of
  tools 38 and 59 stands whole. Tool 64
  below judges the restarted round against
  this qualified set. Not a Compact circuit
  proof, and not a format any chain or
  wallet checks. Tool 61 below
  runs the first of the added rounds that
  caveat names. Tool 67 below composes
  this verdict with the restarted round's
  own, when the restart itself breaks.

- **Commit before you look — a sealed
  commitment round before the jointly made
  counting key** — the first of the production
  rounds the Pedersen bias caveat of tools
  38, 59 and 60 names: a dealer who waits to
  see the others' commitments before choosing
  their own can bias the key. Before any
  commitment line is revealed, every trustee
  seals theirs — a real SHA-256 digest, under
  the tool's own label, over the canonical
  spelling of their tool 59
  `p4a-dkgcommit-v1` line and a fresh random
  blinding scalar only they hold — spelled
  as one `p4a-jtseal-v1` line carrying the
  quorum, the dealer's number and the digest,
  and nothing else. Once every seal is in,
  each dealer reveals their commitment line
  with a `p4a-jtreveal-v1` line carrying the
  blinding, and anyone can re-hash the pair
  and compare it against the sealed digest:
  a match means the dealer dealt what they
  sealed; a mismatch is proof the dealing
  changed after the seal, recomputed from
  public lines alone. If every dealer
  sealed, revealed and matched, the round
  stands and the key and trustees lines are
  tool 59's own derivations, unchanged. If a
  dealer mismatches or never reveals, NO
  key is derived — the mismatched and the
  silent are named separately, because a
  changed dealing and an absent one are
  different facts. Honestly labelled: the
  page cannot hold a clock or police the
  seal-before-reveal order; sealing fixes
  only the adaptive move, not a pre-seal
  grind (worth nothing against unseen
  contributions), an abort at reveal
  (answered by exclusion, in tool 60's
  shape), or a blinding leaked early; and a
  seal is a hash, not a signature. Not a
  Compact circuit proof, and not a format
  any chain or wallet checks. Tool 62 below
  answers that last limit.

- **Prove you dealt it — sign the dealing** —
  the answer to tool 61's named limit: a seal
  binds a dealer by their number, it does not
  prove who typed it. Before the round, every
  trustee makes a signing key — a fresh P-256
  key pair in exactly the shapes tools 18 and
  33 already use — and publishes the public
  half as one `p4a-jtsignkey-v1` line under
  their trustee number. When they deal, they
  sign their tool 59 `p4a-dkgcommit-v1`
  commitment line with tool 33's own Schnorr
  signature, unchanged, over a labelled
  transcript of the line in its canonical
  spelling, and publish it as one
  `p4a-jtsig-v1` line. Anyone can check, from
  public lines alone, that the signature
  balances under the published key over
  exactly that dealing: a signature that
  verifies proves the key dealt that line,
  and one lifted onto a changed dealing, a
  different round or another dealer's line
  does not balance. If every dealer's
  signature verifies, the signed round stands
  — the key and trustees lines are tool 59's
  own derivations, unchanged, and every
  dealing in them is attributed. If a dealer
  never signed, or a signature does not
  verify, NO key is derived: the unsigned and
  the badly signed are named separately,
  because an unsigned dealing is an absence
  and a failed signature is a fact.
  Honestly labelled: a signature proves the
  key dealt it, not who holds the key —
  custody is a question no page can answer;
  that the keys were published before the
  round and belong to the trustees they name
  is the group's discipline over a trusted
  channel (the step tool 28's safety number
  exists for); a signature is transferable
  evidence forever, tool 33's standing
  warning; and the private key the tool
  hands back is a practice key that exists
  only in the page. Not a Compact circuit
  proof, and not a format any chain or
  wallet checks. Tool 63 below signs the
  share deliveries too.

- **Prove you sent that share — sign the
  share delivery** — the answer to tool 60's
  named hole: the accused dealer answers a
  complaint by broadcasting the share they
  *claim* to have dealt, and because the
  private deliveries were unsigned, a dealer
  who dealt a bad share can answer with a
  different share than the one they sent —
  the honest one, computed in a moment from
  their own polynomial — and stand dismissed,
  while the recipient cannot prove what
  arrived. Now the signing key of tool 62
  signs every private `p4a-dkgshare-v1`
  share line a dealer deals, with tool 33's
  own Schnorr signature over a labelled
  transcript of the line's canonical
  spelling, spelled as one
  `p4a-jtsharesig-v1` line naming quorum,
  dealer and recipient, travelling with the
  share over the same private channel. A
  signed bad share is evidence that needs
  no answer: the signature verifies over
  exactly the share that fails its Feldman
  check, so the bad delivery is attributable
  to the dealer's key, and a later honest
  broadcast does not balance against the
  held signature. A signed honest share
  clears the delivery on its face; an
  unsigned or badly signed pair attributes
  nothing, and that recipient is back to
  tool 60's round. Honestly labelled: the
  evidence is the share itself, so
  publishing it in a complaint shows that
  one dealt share to everyone (one summand,
  opening nothing — the same broadcast
  tool 60's answer already makes); a
  signature proves the key sent the share,
  not who holds the key; and a dealer who
  never signs cannot be convicted here —
  that absence is tool 60's missing-share
  ground. Tool 66 below runs these same
  two judgements on the restarted round's
  deliveries, under the renumbering —
  this check holds the key line's number
  against the share's, and the restart
  renumbers both. Not a Compact circuit proof, and
  not a format any chain or wallet checks.

- **Run it again, without them — judge the
  restarted round** — the step tool 60's
  verdict orders but no form ran: when a
  dealer stands disqualified, the qualified
  trustees re-deal fresh in tool 59,
  renumbered — yet tool 59's forms take any
  commitment set from any group, so nothing
  ties the restarted round to the order
  that sent the old one back, and a
  disqualified dealer dealing in under a
  renumbered slot is just a dealer there.
  This tool judges the restart against
  tool 60's `p4a-jtqualified-v1` line using
  tool 62's signing keys, published before
  the original round under the original
  numbers. A first form reads the plan off
  the qualified set alone — restart needed
  or not, viable at the quorum or not, the
  renumbering — and publishes it as one
  `p4a-jtrestart-v1` line. The restarted
  round deals fresh in tool 59 under the
  new numbers, each dealer signing their
  new commitment line in tool 62 with the
  same key as before; the remaining forms
  check one restarted dealing and judge
  the whole restarted round, deriving the
  counting key and trustees line (tool
  59's own derivations from the restarted
  commitments) only when every slot's
  signature verifies under the key the
  renumbering assigns to it — the key that
  held old number 3 signing the dealing
  that carries new number 2. A slot whose
  signature fails is named invalid, a slot
  nobody signed is named missing, and the
  disqualified dealer's own key signing
  into a renumbered slot does not balance.
  Honestly labelled: a signature proves
  the key dealt it, not who holds the key
  (tool 62's custody limit stands whole);
  the restarted round's own rounds — tool
  61's seals, tool 63's signed deliveries —
  rerun on it: the deliveries are signed
  unchanged, and tool 66 below judges them
  under the renumbering; tool 67 below
  composes this qualified set with the
  restarted round's own verdict, for when
  the restart itself breaks; and a group that
  re-deals without a published qualified
  set has issued no order for a restart to
  answer to. Not a Compact circuit proof,
  and not a format any chain or wallet
  checks.

- **Sealed, signed, and without them —
  judge the sealed restarted round** —
  the two judgements tools 61 and 64 run
  separately, as one judgement over one
  record. Tool 64 judges the restarted
  round by its signatures and names its
  remainder: the restarted dealing
  re-opens the bias caveat, which tool
  61's seal round answers run again on
  the restart. Tool 61 run again derives
  the key from the dealings that match
  their seals — and a seal binds a dealer
  by their number, not by their key, so
  a restarted round can pass the seal
  round carrying the disqualified
  dealer's dealing under a renumbered
  slot; a group that runs one judgement
  and not the other has checked half the
  restart. This tool takes tool 60's
  qualified-set line, the whole
  signing-key set from before the old
  round, and the restarted round's seal,
  commitment, reveal and signature sets,
  and judges the sealed restarted round
  against the qualified set under both
  gates at once: a slot stands only when
  its reveal re-hashes to the seal
  published before any restarted dealing
  was seen (tool 61's check, unchanged)
  AND its signature verifies under the
  key the renumbering assigns to that
  slot (tool 64's check, unchanged). Only
  then are the counting key and trustees
  line derived — tool 59's own
  derivations from the restarted
  commitments, the same key each parent
  judgement derives from this record
  separately. Failures are named in five
  lists, each slot once, for the first
  gate it fails, in the round's own
  order: unsealed, unrevealed,
  mismatched, unsigned, invalid — the
  disqualified dealer's key lands in
  invalid even when its dealing was
  honestly sealed and revealed.
  Honestly labelled: the page holds no
  clock, so that the seals were all in
  before any reveal is the group's
  discipline (tool 61); a signature
  proves the key dealt it, not who holds
  the key (tool 62's custody limit); and
  a restart that skips the seal round is
  tool 64's to judge, not this one's.
  Not a Compact circuit proof, and not a
  format any chain or wallet checks.

- **Prove you sent that share, in the
  restarted round — judge a signed
  delivery under the renumbering** — the
  judgement tool 63's forms cannot reach:
  tool 64's page says the restarted
  round's deliveries are tool 63's to
  sign unchanged, and signing them is
  unchanged — but tool 63's check holds
  the signing-key line's dealer number
  against the share line's, and in the
  restarted round those numbers differ
  by the round's whole design, the keys
  having been published before the old
  round under the old numbers. Every
  restarted delivery came back null from
  tool 63's check and evidence judge
  alike — not false, not evidence:
  unjudged — so a complaint round rerun
  on the restart left the accused dealer
  answering with the share they *claim*
  to have dealt, while the signature the
  recipient holds could be checked by no
  form. This tool is tool 63's two
  judgements under tool 60's renumbering,
  with tool 64's discipline: the delivery
  is checked against the key of the
  trustee the qualified set assigns to
  the share's slot, the transcript and
  signature line tool 63's own, unchanged.
  The evidence judgement meets tool 38's
  Feldman check against the restarted
  commitments and spells the same three
  verdicts — attributable-good-share,
  attributable-bad-share, unattributed —
  with the numbers in both spellings,
  new as dealt and old as the trustees
  are named. Honestly labelled: the
  evidence is the share itself, exactly
  as in tool 63; a signature proves the
  key sent the share, not who holds the
  key; a dealer who never signs a
  restarted delivery is tool 60's
  missing-share ground, rerun; and a
  round dealt without a published
  qualified set is an ordinary round,
  whose deliveries are tool 63's to
  judge. Tool 67 below composes the two
  verdicts for a second restart, and this
  judgement takes its composed line
  unchanged. Not a Compact circuit proof,
  and not a format any chain or wallet
  checks.

- **Run it again, again — compose two
  qualified sets into the order for a
  second restart** — the composition no
  form ran: tool 60's fork can fire
  twice, and a restarted round's own
  complaint round ends in a second
  `p4a-jtqualified-v1` line — but that
  line speaks the restarted round's
  numbers (its count is the first round's
  qualified count, its trustees positions
  in the first renumbering), while the
  first line speaks the original numbers
  and assigns slots a renumbering behind.
  Neither line can judge a second
  restart: against the second, tool 64's
  check refuses every dealing as the
  wrong question, because the signing
  keys name original trustees it never
  heard of; against the first, the
  trustee assigned to a slot may be
  exactly the dealer the second verdict
  disqualified. This tool reads the
  second verdict through the first
  verdict's qualified list — the list
  that IS the restarted round's
  numbering — and spells the composed
  verdict as one `p4a-jtqualified-v1`
  line in the original numbers: who
  still stands qualified after both
  rounds, who stands disqualified in
  either. Tools 64, 65 and 66 take the
  composed line unchanged, because their
  discipline needs nothing but a
  qualified list naming original
  trustees in order. A clean second
  verdict composes to the first line
  unchanged — the restarted round
  stands; a disqualification with the
  quorum intact orders the second
  restart, published as a
  `p4a-jtrestart-v1` line over the
  original count, and the second form
  checks one second-restart dealing
  under the composed order; a
  disqualification that starves the
  quorum leaves the composed line as
  the truthful record and orders
  nothing. Honestly labelled:
  composition is bookkeeping over two
  published verdicts — it judges
  nothing itself, and which record a
  verdict belongs to remains the
  group's discipline; the two lines
  must share a quorum and the second's
  count must be the first's qualified
  count, or the pair is refused; a
  signature proves the key dealt it,
  not who holds the key. Not a Compact
  circuit proof, and not a format any
  chain or wallet checks.

- **Quote the fee before anyone signs —
  the honest fee calculator** — the
  worked arithmetic of the fee-design
  guide, as a tool: an amount in
  smallest units and a rate in basis
  points in, the exact fee and the
  exact net out — BigInt integers,
  floor rounding, so `fee + net =
  amount` always, and the quote is the
  settlement's own numbers. It states
  the zero-fee threshold out loud (at
  25 bps, amounts under 400 units pay
  exactly 0), refuses a rate above
  10,000 bps rather than quoting it,
  and keeps DUST — the network's cost —
  out of the service fee entirely.
  Honestly labelled: it quotes; it
  does not collect. No fee is charged
  anywhere on this hub, no funds move
  and no wallet connects.

- **Split it fairly, fee first — a
  payment-split planner** — tool 68's
  arithmetic, extended to a split: the
  disclosed service fee is taken once,
  first, using the honest fee quote
  itself so the two can never disagree,
  then the net is split across 2 to 8
  recipients by whole-number weights.
  Each share is floored and the units
  flooring leaves over go one each to
  the largest fractional remainders,
  earliest recipient winning a tie —
  the largest-remainder method, stated
  in the UI so anyone can recompute
  the split. The parts sum to the net
  exactly; no unit is created, lost,
  or kept as a hidden rounding fee.
  Honestly labelled: it plans; it does
  not pay out. No fee is charged
  anywhere on this hub, no funds move
  and no wallet connects.

- **Escrow, both endings priced — a
  release-and-refund planner** — an
  escrow has two endings, and this
  planner prices both before anything
  is deposited, using the honest fee
  quote itself so the release fee can
  never disagree with tool 68. The
  disclosed fee is taken once, on
  release only: never on deposit, and
  never on a refund — on release,
  fee + seller = the held amount
  exactly; on refund, the fee is
  exactly 0 and the buyer receives the
  full held amount back. Honestly
  labelled: it plans; it does not
  hold. No fee is charged anywhere on
  this hub, no funds move and no
  wallet connects.

- **Name the leg the fee comes out
  of — a swap-fee planner** — a swap
  has two legs, and this planner takes
  the disclosed service fee from one
  named leg only, using the honest fee
  quote itself so the fee can never
  disagree with tool 68, quoted
  against the amount that leg will
  actually settle at — never against
  a mid-price. On the output leg,
  fee + what you receive = the
  settlement amount exactly and the
  full input reaches the pool; on the
  input leg, fee + what reaches the
  pool = the amount paid in exactly
  and the output is untouched. The
  other leg is never cut, and no
  exchange rate is invented: both
  amounts are entered as they will
  settle. Honestly labelled: it plans;
  it does not swap. No fee is charged
  anywhere on this hub, no funds move
  and no wallet connects.

- **Make the milestones sum to the
  total — a funding-budget checker** —
  the funding-readiness guide's budget
  invariant as a tool: enter the total
  requested and 2 to 12 milestone
  amounts, and it adds them in exact
  integers and returns one of three
  honest verdicts — balanced (the
  parts sum to the total exactly),
  under-allocated (the gap is
  unallocated money: name a milestone
  for it or lower the total, never a
  hidden contingency), or over (the
  parts ask for more than the total
  and the application contradicts
  itself). Honestly labelled: it
  checks; it does not apply. It names
  no programme, deadline or amount,
  submits nothing, no funds move and
  no wallet connects.

- **Report the milestones like they
  will be checked — a milestone
  payout tracker** — the
  funding-readiness guide's reporting
  rule as a tool: enter the milestone
  amounts as allocated and the amount
  paid against each so far, and every
  milestone gets one honest status in
  exact integers — paid in full
  (exactly its amount, exactly once),
  partial or unpaid (the exact
  remainder still outstanding), or
  overpaid (more paid than allocated:
  money claimed that was never
  allocated, a milestone paid twice
  lands there). Grant reporting stays
  separate from any service fee.
  Honestly labelled: it tracks; it
  does not pay. It names no programme,
  submits nothing, no funds move and
  no wallet connects.

- **Break-even, counted in sales — a
  fee break-even planner** — enter a
  stated cost for a period, a typical
  sale amount and the disclosed fee
  rate, and it counts the exact number
  of sales whose fees cover the cost:
  the fee per sale is the honest fee
  calculator's own quote, and the count
  is the smallest whole number of sales
  whose collected fees reach the cost,
  with the final sale's surplus named.
  A zero cost is already covered, and
  when the fee per sale rounds to zero
  the answer is never — no number of
  zero-fee sales covers any cost.
  Honestly labelled: it plans; it does
  not earn. Nothing is charged,
  collected or sold, no funds move and
  no wallet connects. DUST is never
  part of the fee.

- **Price it so the net is the
  price — a net-target pricing
  planner** — enter the amount you
  must actually receive and the
  disclosed fee rate, and it finds
  the smallest whole-unit price whose
  net reaches that target exactly:
  the fee is the honest fee
  calculator's own quote, one unit
  less falls short, and no extra
  unit is quietly kept. At a 100%
  rate the answer is never — the
  net is zero at any price.
  Honestly labelled: it prices; it
  does not sell. Nothing is charged,
  listed or sold, no funds move and
  no wallet connects. DUST is never
  part of the fee.

- **Say the fee out loud — a fee
  disclosure statement generator** —
  pick one of the fee-design guide's
  four placements, the disclosed
  rate, a worked example amount and
  the fee recipient, and it writes
  the complete disclosure statement:
  the rate exact, the fee taken once
  at the named moment (on release
  only for escrow, refunds never
  charged; one named leg only for a
  swap), a worked example quoted by
  the honest fee calculator itself,
  the zero-fee threshold stated, and
  DUST named as a separate network
  cost. The recipient is printed
  exactly as typed — nothing is
  looked up or verified. Honestly
  labelled: it writes; it does not
  charge. Nothing is charged,
  collected or signed, no funds move
  and no wallet connects.

- **Check the fee you were
  charged — a fee charge checker** —
  the after-the-fact companion to
  the disclosure generator: enter
  the amount, the fee rate that was
  disclosed and the fee actually
  charged, and it recomputes the
  disclosed fee with the honest fee
  calculator itself and names the
  verdict exactly — the charge
  matches the disclosure to the
  unit, or it is an overcharge or
  undercharge by the exact
  difference, with the net the
  amount settled for beside the
  disclosed net. Below the zero-fee
  threshold the disclosed fee is
  zero, so any charge there is an
  overcharge of the whole charged
  amount. Honestly labelled: it
  checks; it does not charge.
  Nothing is charged, refunded or
  disputed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **Check the refund came back
  whole — a fee refund checker** —
  the refund-side companion to the
  charge checker: a refund reverses
  the payment, so the disclosed
  fee — taken on settlement or
  release only, never on a refund —
  means the whole amount comes
  back. Enter the amount paid, the
  disclosed rate and the amount
  refunded, and it names the
  verdict exactly: a full refund,
  a fee taken from the refund (the
  amount that came back is exactly
  the disclosed net, so the fee
  was charged on the refund
  itself), or a refund short or
  over by the exact difference.
  Honestly labelled: it checks; it
  does not refund. Nothing is
  charged, refunded or disputed,
  no funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Reconcile a batch of fees,
  line by line — a fee batch
  checker** — the statement-scale
  companion to the charge checker:
  tools 77 and 78 check one line at
  a time, but a real statement has
  many. Enter 2 to 12 amounts
  charged at one disclosed rate and
  the fee charged on each, and it
  recomputes every line with the
  honest fee calculator itself and
  names each line exact, over or
  under by the exact difference.
  The verdict follows the lines,
  never the totals alone: an
  overcharge and an undercharge
  cancel out in a total while both
  lines are wrong, so a batch whose
  totals net to zero is still named
  mixed — a netted total is not a
  matched statement. Honestly
  labelled: it checks; it does not
  reconcile for you. Nothing is
  charged, refunded or disputed,
  no funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Check a batch of refunds came
  back whole — a refund batch
  checker** — the statement-scale
  companion to the refund checker:
  tool 78 checks one refund at a
  time, but refunds arrive in
  batches. Enter 2 to 12 amounts
  paid at one disclosed rate and
  the amount refunded on each, and
  it runs every line through the
  refund checker itself and names
  each line full, fee-taken, short
  or over by the exact difference.
  The verdict follows the lines,
  never the totals alone: a short
  refund and an over refund cancel
  out in a total while both are
  wrong, and a fee taken from one
  refund is invisible in any sum,
  so a batch whose totals net to
  the full amount is still named
  mixed — a netted total is not a
  batch of whole refunds. Honestly
  labelled: it checks; it does not
  refund for you. Nothing is
  charged, refunded or disputed,
  no funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Check the rate says the same
  thing twice — a rate wording
  checker** — every other fee
  checker takes the disclosed rate
  as one number, but a real
  disclosure states it at least
  twice: a percent in the prose
  and basis points in the terms.
  Enter the rate both ways it was
  stated, plus an example amount,
  and it converts the percent to
  the basis points it implies —
  exactly, in integer arithmetic,
  never a float — and names the
  verdict: agree, or mismatch by
  the exact implied rate. The
  verdict follows the wording, not
  the example amount: a small
  example can hide a real
  mismatch, so equal fees on the
  example never rescue a
  mismatched wording. Honestly
  labelled: it checks; it does not
  charge. Nothing is charged,
  refunded or disputed, no funds
  move and no wallet connects.
  DUST is never part of the fee.

- **Quote a fee with a floor and a
  ceiling — a minimum-and-maximum
  fee quote** — tool 68 quotes a
  pure rate, but a real disclosure
  often bounds it: a minimum fee
  and a maximum fee. Enter the
  amount, the rate and both bounds,
  and it prices the bounded fee
  exactly — the rate's own fee
  borrowed from tool 68, then the
  floor and the ceiling — and
  names which figure set the fee:
  floor, ceiling or rate. The
  sharpest case is the floor: a
  rate of zero with a minimum fee
  is not a free payment, and the
  quote says so. Honestly labelled:
  it quotes; it does not charge.
  Nothing is charged or moved, no
  funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Check the bounded fee you were
  charged — a floor-and-ceiling
  charge checker** — tool 82 quotes
  a bounded fee; this checker is
  the check afterwards, and tool
  77 cannot do it: a pure-rate
  check would call a correct floor
  charge an overcharge. Enter the
  amount, the rate, both bounds
  and the fee actually charged,
  and it recomputes the disclosed
  fee with tool 82 itself and names
  the verdict: exact, or over or
  under by the exact difference.
  Below the rate's zero-fee
  threshold a charge of zero is
  under by the whole minimum, not
  exact. Honestly labelled:
  it checks; it does not charge.
  Nothing is charged, refunded or
  disputed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **Check a bounded refund came
  back whole — a floor-and-ceiling
  refund checker** — tool 83 checks
  a bounded fee on the way in; this
  checker is the check on the way
  back, and tool 78 cannot do it:
  a pure-rate check sees only a
  generic shortfall where the
  bounded fee was taken from the
  refund, and names a fee taken
  that is not the fee the
  disclosure states where only the
  pure-rate net came back. Enter
  the amount, the rate, both
  bounds and the amount refunded,
  and it recomputes the disclosed
  fee with tool 82 itself and names
  the verdict: full, or fee-taken
  by exactly the bounded fee, or
  short by an exact difference
  that is not that fee, or over.
  Honestly labelled:
  it checks; it does not refund.
  Nothing is charged, refunded or
  disputed,
  no funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Reconcile a batch of bounded
  fees, line by line — a
  floor-and-ceiling batch
  checker** — tools 82–84 check
  bounded fees one at a time, and
  tool 79 reconciles a batch only
  at a pure rate, so on a bounded
  statement it misjudges every
  line a bound set. Enter the
  amounts, the rate, both bounds
  and the fee charged on each,
  and it runs every line through
  tool 83 itself and names each
  line exact, or over or under by
  the exact difference, with the
  bound that set its fee. The
  verdict follows the lines,
  never the totals alone: a
  netted total is not a matched
  statement. Honestly labelled:
  it checks; it does not charge.
  Nothing is charged, refunded or
  disputed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **Check a batch of bounded refunds
  came back whole — a
  floor-and-ceiling refund batch
  checker** — tool 85 reconciles a
  batch of bounded fee charges;
  refunds under a bounded
  disclosure arrive in batches
  too, and tool 80 checks a batch
  only at a pure rate, so on a
  bounded batch it misnames the
  fee-taken lines. Enter the
  amounts, the rate, both bounds
  and the amount refunded on
  each, and it runs every line
  through tool 84 itself and names
  each line full, or fee-taken by
  exactly the bounded fee, or
  short or over by the exact
  difference, with the bound that
  set its fee. The verdict follows
  the lines, never the totals
  alone: a netted total is not a
  batch of whole refunds.
  Honestly labelled:
  it checks; it does not refund.
  Nothing is charged, refunded or
  disputed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **Check a bounded rate says the
  same thing twice — a
  floor-and-ceiling rate wording
  checker** — tool 81 checks a
  disclosure's two rate wordings
  at a pure rate, so on a bounded
  disclosure the fees it shows are
  not the fees either wording
  would actually take. Enter both
  wordings, both bounds and an
  example amount, and it borrows
  the wording verdict from tool 81
  itself and the bounded fee from
  tool 82 itself, and bounds the
  percent wording's fee by exactly
  the same floor and ceiling. The
  verdict follows the wording,
  never the bounded fees: a floor
  or a ceiling can set both
  wordings to the same bounded fee
  and mask a mismatch the uncapped
  fees show plainly, so both pairs
  of fees are printed. Honestly
  labelled: it checks; it does not
  charge. Nothing is charged,
  refunded or disputed, no funds
  move and no wallet connects.
  DUST is never part of the fee.

- **Say the bounded fee out loud — a
  floor-and-ceiling disclosure
  statement generator** — the pure
  disclosure generator writes for a
  pure rate only, so a bounded
  statement is still composed by
  hand, and a hand-written statement
  can drop a bound, restate a promise
  the floor breaks, or carry two rate
  wordings that disagree. Pick a
  placement, state the rate both
  ways it will appear, enter both
  bounds, a worked example amount
  and the fee recipient, and it
  writes the complete bounded
  statement: the rate and both
  bounds in the opening line, the
  fee taken once at the named moment,
  and a worked example quoted by
  the bounded quote itself, naming
  which figure set its fee. Two
  honesty gates run first: the two
  wordings must agree — checked by
  the bounded wording checker
  itself — and a mismatch is refused,
  never written; and the zero-fee
  promise is printed only when the
  minimum is zero, because with a
  minimum above zero there is no
  amount that pays no fee, and a
  zero rate with a minimum fee is
  named as not a free payment. The
  recipient is printed exactly as
  typed — nothing is looked up or
  verified. Honestly labelled: it
  writes; it does not charge.
  Nothing is charged, collected or
  signed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **Split it fairly, bounded fee
  first — a floor-and-ceiling
  payment-split planner** — the
  pure split planner takes its fee
  at a pure rate only, and the
  bounded tools price for a single
  recipient, so a split under a
  bounded disclosure is planned by
  neither: at a pure rate it takes
  25 on 1,000 at 250 bps where the
  disclosed floor takes 100, and
  every share downstream of that
  wrong fee is wrong. Enter the
  amount, the rate, both bounds
  and 2 to 8 recipient weights,
  and it takes the bounded fee
  first — quoted by the bounded
  quote itself, so the two can
  never disagree — then splits the
  bounded net by the split
  planner's own largest-remainder
  method: each share floored, the
  leftover units one each to the
  largest fractional remainders,
  earliest recipient winning a
  tie. The parts sum to the net
  exactly and fee + net = amount,
  always; the plan names which
  figure set the fee — the minimum
  raised it, the maximum cut it,
  or neither bound changed it —
  and a zero rate with a minimum
  fee is not a free payment: the
  minimum is taken first, before
  anything splits. Honestly
  labelled: it plans; it does not
  pay out. Nothing is charged,
  moved or signed, no funds move
  and no wallet connects. DUST is
  never part of the fee.

- **Escrow, both endings priced,
  bounded fee — a floor-and-ceiling
  release-and-refund planner** — the
  escrow planner prices both endings
  at a pure rate only, and the
  bounded tools price everywhere
  except an escrow, so an escrow
  under a bounded disclosure is
  planned by neither: at a pure rate
  it takes 25 on release of 1,000 at
  250 bps where the disclosed floor
  takes 100, and the seller is
  promised 975 the disclosure never
  offered. Enter the held amount,
  the rate and both bounds, and it
  prices both endings with the
  bounded fee — quoted by the
  bounded quote itself, so the two
  can never disagree. The escrow
  rule stands, bounds included: the
  fee is taken once, on release
  only, never on deposit and never
  on a refund — a floor can raise
  the release fee, but it can never
  be collected out of a refund, and
  on refund the fee is exactly 0 and
  the buyer receives the full held
  amount back. On release, bounded
  fee + what the seller receives =
  the held amount, exactly.
  Honestly labelled: it plans; it
  does not hold. Nothing is held,
  charged, moved or signed, no
  funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Name the leg the fee comes
  out of, bounded fee — a
  floor-and-ceiling swap-fee
  planner** — the swap planner
  names the leg its fee comes out
  of at a pure rate only, and the
  bounded tools price everywhere
  except a swap, so a swap under a
  bounded disclosure is planned by
  neither: at a pure rate it takes
  25 out of a 1,000-unit output leg
  at 250 bps where the disclosed
  floor takes 100, and you are
  promised 975 out the disclosure
  never offered. Enter both leg
  amounts as they will settle, the
  rate, both bounds and the one
  named leg, and it prices the
  bounded fee on that leg alone —
  quoted by the bounded quote
  itself, so the two can never
  disagree. The swap rule stands,
  bounds included: the fee is taken
  once, from the named leg only,
  never both legs and never against
  a mid-price, and the bounds bind
  the named leg only — the other
  leg is never cut to meet a floor,
  and a minimum above the named
  leg's own amount is refused even
  when it would fit the other leg.
  A zero rate with a minimum is
  not a free swap. Honestly
  labelled: it plans; it does not
  swap. Nothing is swapped,
  charged, moved or signed, no
  funds move and no wallet
  connects. DUST is never part of
  the fee.

- **Break-even, counted in sales,
  bounded fee — a
  floor-and-ceiling fee
  break-even planner** — the
  break-even planner counts the
  sales whose fees cover a cost at
  a pure rate only, and the bounded
  tools price everywhere except
  that count, so break-even under
  a bounded disclosure is planned
  by neither, and the pure-rate
  count is wrong in both
  directions: on a 10,000-unit
  cost with 1,000-unit sales at
  250 bps it counts 400 sales
  where a disclosed 100-unit
  minimum breaks even at 100, and
  the same 400 where a disclosed
  10-unit maximum needs 1,000.
  Enter the cost, the typical
  sale, the rate and both bounds,
  and it counts with the bounded
  fee per sale — quoted by the
  bounded quote itself, so the two
  can never disagree. The bounds
  move the verdicts, not just the
  count: a floor rescues a sale
  the pure rate prices at zero,
  and a maximum of zero makes the
  answer never, whatever the rate
  says, and the planner names the
  ceiling as the reason.
  Honestly labelled: it plans; it
  does not earn. Nothing is
  charged, collected, sold or
  signed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **Price it so the net is the
  price, bounded fee — a
  floor-and-ceiling net-target
  pricing planner** — tool 75
  prices the net-target problem
  at a pure rate only, and the
  bounded tools price everywhere
  except that inverse problem,
  so net-target pricing under a
  bounded disclosure is planned
  by neither, and the pure-rate
  price is wrong in both
  directions: to receive 1,000
  at 250 bps it prices 1,025,
  which under a disclosed
  100-unit minimum nets only
  925, and at a 100% rate it
  answers never. Enter the
  amount you must receive, the
  rate and both bounds, and it
  finds the smallest price whose
  bounded net reaches the target
  exactly — every candidate
  quoted by the bounded quote
  itself, so the two can never
  disagree. A ceiling removes
  the never: the capped fee
  leaves net = price minus the
  maximum, so the target is
  reachable at the target plus
  the maximum. A minimum above
  the target is not refused —
  the price grows past it.
  Honestly labelled: it prices; it
  does not sell. Nothing is
  charged, listed, sold or
  signed, no funds move and no
  wallet connects. DUST is never
  part of the fee.

- **How big is your crowd? — an
  anonymity-set estimator** — a
  shielded transfer hides in the
  crowd of everyone else using
  the shielded pool at the same
  time, and the crowd shrinks
  every time a detail an observer
  knows about you divides it.
  Enter the size of your crowd
  and, for each known detail, how
  many groups it splits the crowd
  into, and it multiplies the
  combinations exactly in BigInt
  and divides the crowd by them,
  rounded down — rounding up
  would flatter the protection —
  and names what is left: a crowd,
  a small crowd, a handful, a few,
  or alone. Honestly labelled a
  best case, never a guarantee:
  it assumes every detail is
  independent and every group
  equally likely, and real crowds
  are skewed, so the real group
  can only be smaller. It estimates; it does not
  identify — nobody is looked up,
  no wallet connects, no chain
  data is read, and the crowd
  size is a number you type, not
  a live pool count.

- **How much room is left in your
  crowd? — an anonymity budget
  planner** — the planning inverse
  of the estimator above, asked
  before anything more is shared.
  Enter the crowd, the smallest
  group you refuse to drop below,
  and the details already known,
  and it divides exactly in
  BigInt: the budget is the crowd
  divided by the minimum group,
  rounded down, and the room left
  is that budget divided by the
  known details' combinations,
  rounded down again — and the
  room is also the largest single
  next detail you can afford.
  It names the position: room,
  at the limit, or over.
  Honestly labelled a best case,
  never a guarantee, on the same
  independence and equal-likelihood
  assumptions as the estimator,
  so the real room can only be
  smaller. It plans; it does not
  identify — nobody is looked up,
  no wallet connects, no chain
  data is read, and the crowd
  size is a number you type, not
  a live pool count.

- **How big a crowd do you need?
  — an anonymity crowd sizer** —
  the sizing inverse of the two
  tools above, asked when the
  crowd itself is the thing being
  chosen: which pool, which
  moment, how long to wait for
  more cover. Enter the smallest
  group you refuse to drop below
  and the details an observer
  knows, and it multiplies
  exactly in BigInt — the crowd
  needed is the minimum times the
  details' combinations, with no
  rounding anywhere, so one
  person fewer drops the expected
  group below the minimum and
  this crowd meets it exactly.
  It names the scale: the minimum
  itself, modest, large, or huge.
  Honestly labelled a best case,
  never a guarantee, on the same
  independence and equal-likelihood
  assumptions, so the real crowd
  needed can only be larger — a
  floor to plan from, not a
  promise. It sizes; it does not
  identify — nobody is looked up,
  no wallet connects, no chain
  data is read, and no crowd size
  here is a live pool count.

- **Which details should you
  withhold? — an anonymity
  withholding planner** — the
  repair inverse of the three
  tools above, asked when the
  budget planner reports you are
  over your line: the crowd is
  what it is and the minimum is
  set, so which known details do
  you withhold to get back above
  it? It withholds the largest
  splits first, exactly in BigInt
  — each withholding divides the
  combinations by that detail's
  whole group count, so the
  biggest split restores the most
  cover per detail given up, and
  the plan withholds the fewest
  details that reach the minimum,
  never one more. A detail that
  splits nothing is never
  withheld: it costs no cover.
  Honestly labelled a best case,
  never a guarantee, on the same
  independence and
  equal-likelihood assumptions,
  so the real group a withholding
  restores can only be smaller.
  It plans withholdings; it does
  not identify — nobody is looked
  up, no wallet connects, no
  chain data is read, and the
  crowd size is a number you
  type, not a live pool count.

- **What if they compare
  notes? — an anonymity
  combination planner** — the
  two-observer question the four
  tools above never ask: they all
  face one observer, but two
  observers who each leave you
  above your minimum alone can
  break it together if they pool
  what they know. It takes three
  lists — details only the first
  observer knows, only the
  second knows, and both know —
  and works out each observer's
  expected group and the combined
  group exactly in BigInt,
  counting a shared detail once
  in the pooled figure, never
  twice. The verdict names it:
  safe, collusion (the combination
  is what breaks you), or broken
  by one or both observers alone.
  Honestly labelled a best case,
  never a guarantee, on the same
  independence and
  equal-likelihood assumptions.
  It plans combinations; it does
  not identify — nobody is looked
  up, no wallet connects, no
  chain data is read, and the
  crowd size is a number you
  type, not a live pool count.

- **How common are your
  values? — an anonymity
  share estimator** — the
  skewed-crowd question the five
  tools above only warn about:
  they divide by total group
  counts, which prices the
  average group on the
  equal-likelihood assumption.
  This estimator takes, for each
  known detail, the share of the
  crowd holding your value of it
  as a fraction (37/1000, 1/8,
  90/100) and multiplies the
  crowd by every share exactly
  in BigInt, rounded down,
  pricing your group instead:
  common values leave more cover
  than a group count suggests,
  rare values less. Where every
  share is 1 in g it returns the
  estimator above's answer
  exactly. Honestly labelled a
  best case, never a guarantee:
  independence is still assumed,
  so correlated shares overstate
  the group. It estimates; it does
  not identify — nobody is looked
  up, no wallet connects, no
  chain data is read, and the
  crowd size and every share are
  numbers you type, not a live
  pool count.

- **What if your details travel
  together? — an anonymity
  correlation bounds planner** —
  the correlation question the
  six tools above only warn
  about: they assume the known
  details are independent. This
  planner prices both ends in
  exact BigInt — independent,
  the full product of group
  counts (tool 94's answer), and
  travelling together completely,
  every smaller detail's groups
  nested inside the largest
  detail's, so only the largest
  splits you — and judges your
  minimum against both: safe at
  both ends, safe only at the
  correlated end, or safe at
  neither. It bounds correlation; it does
  not identify — nobody
  is looked up, no wallet
  connects, no chain data is
  read, and the crowd size is a
  number you type, not a live
  pool count.

- **How many times can you share
  before your crowd runs out?
  — an anonymity repetition
  planner** — the repetition
  question the seven tools above
  never ask: they price one
  disclosure, but an observer who
  keeps fresh rounds of the same
  details can intersect them, so
  each round splits the group the
  rounds before left standing.
  This planner raises one round's
  combinations (tool 94's product)
  to the number of rounds in exact
  BigInt, returns the most rounds
  a crowd can pay for above a
  minimum, and judges the rounds
  you plan against it. It plans repetition; it does
  not identify — nobody
  is looked up, no wallet
  connects, no chain data is
  read, and the crowd size and
  the round count are numbers
  you type, not live pool counts.

## Guides

- [Getting started building on Midnight](guides/getting-started-midnight.md) —
  official docs, Compact, Lace, testnets and proof basics, in learning order.
- [Your first Compact contract](guides/compact-starter.md) — a starter
  walkthrough: install the toolchain, the ledger / witness / circuit split,
  the official Hello World and Counter contracts read line by line,
  `compact compile` (and why `--skip-zk` builds prove nothing), and the
  tNIGHT-for-DUST registration step that blocks most first deploys.
- [Charging honestly on Midnight](guides/fee-design-midnight.md) — a design
  guide for a disclosed service fee: quoted before committed, exact integer
  maths in basis points with floor rounding (`fee + net = amount`, always),
  the zero-fee threshold small amounts hit, where the fee sits in payment,
  swap and escrow flows, and why DUST — the network's renewable transaction
  resource — is never the app's fee. Design guidance only: no fee is charged
  anywhere on this hub, and any mainnet deployment stays a separate,
  explicitly approved step.
- [Getting funded to build on Midnight](guides/funding-readiness-midnight.md) —
  a readiness guide for developer funding (grants, accelerators,
  fellowships, hackathons, community rounds): funding as payment for
  named deliverables, claims a reviewer can verify in five minutes, a
  budget whose milestone amounts sum exactly to the total requested
  (`sum of milestones = total`), no hidden contingency, and a
  pre-submission checklist. Preparation only: it names no deadline or
  amount for any programme, submits nothing, and flags signing,
  identity, tax and legal steps as the applicant's own.
- [Reviewing a Compact contract for privacy leaks](guides/privacy-review-compact.md) —
  a reviewer's checklist built on the official smart-contract security
  guidance: start at every `disclose()` and justify it (an annotation,
  not a transformation, placed at the point of use), a hash is not a
  hiding place for enumerable values, commitment randomness is
  single-use, witnesses are claims the circuit must verify
  (`ownPublicKey()` never stands alone as caller verification), one
  domain separator per purpose, a nullifier for everything spendable
  once, sealed fields for configuration, an authorisation check on
  every exported circuit, and the disclosures reviewed together, not
  one by one. A checklist, not an audit, and not a guarantee.
- [Operating a Midnight dApp after launch](guides/operating-midnight.md) —
  a maintainer's checklist built on the official proof-server and
  version-mismatch guidance: the stack as one matched set with a
  written version inventory checked against the compatibility matrix
  (exact pins, `npm ci`, the proof server image tagged from the
  matrix, never `latest`), upgrades treated as migrations (back up
  first, recompile clean after a compiler change, verify on a test
  network before users), the proving path guarded (local by default,
  because a proof server run by someone else sees the witness
  values; hosted proving disclosed in the UI), users' local private
  state migrated, never stranded, and the public ledger re-read on a
  schedule as one publication. A checklist, not a runbook, and not
  a guarantee.

## How the hourly builder loop works

1. An hourly loop works this repo: building, fixing and improving for the
   Midnight blockchain — correctness first, then new privacy apps and tools,
   accessibility, performance and docs accuracy.
2. Anything shipped is tested (`node tests/test-site.js`) and verified against
   the live GitHub Pages site before it's claimed done. A run that can't produce
   a genuine improvement ships nothing — quiet runs beat mediocre changes.
3. Finished work is committed and pushed to `main` with a descriptive message —
   the commit history is the run log.
4. Every user-facing surface carries the builder's Cardano (ADA) donation
   address and X account, and tags the Midnight team (@midnightntwrk on GitHub,
   @MidnightNtwrk on X) where the platform supports it.

## Support

Cardano (ADA) donations (click-copy on the hub):
`addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Built by kshot — [@kshot9000 on X](https://x.com/kshot9000) ·
[github.com/Kshot3000](https://github.com/Kshot3000)

*Independent builder project — not affiliated with the Midnight Foundation
or IOG.*
