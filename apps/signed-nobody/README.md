# Signed, Nobody

Report something from inside a company, with proof that you work there, and without saying who you are.

Many company mail servers sign the emails their people send (DKIM). You send yourself one email from work. The contract checks the company's signature on it inside a zero-knowledge proof, so the company doesn't have to take part, and nobody else sees the email.

**It isn't ready for a real report.** Only made-up companies are listed, it hasn't been tried with a real company's email, and nobody outside has audited it.

## Try it

Open the [page](https://midnight.kshot.tech/tools/signed-nobody/). You play the reporter and the newspaper. It runs the compiled contract in your browser. No proof is made and nothing is sent.

## How it works

1. The tool makes a secret and turns it into a twenty-digit number that looks like a parcel number.
2. You send one email from work to a private address, with that number in the subject.
3. You wait. A week is better than an hour.
4. On your own computer, the proof shows that the company signed an email with your number in its subject. The report is sealed for one reader, such as a newspaper.
5. The reader can answer, and you can add more. Only the two of you can open those letters.
6. If you allowed it, the reader can publish the first letter by publishing its key. Anyone can then open the sealed letter on the chain and see that the words weren't changed.

| | What everyone sees | What stays private |
| --- | --- | --- |
| A report | The company, the reader, a tag, the sealed letter, whether it may be published | Your name and address, the email, its number and date, any hash of it |
| More letters | Which report they belong to, who of the two sent them | What they say |

The number stops people who don't work there. A customer has emails from the company too, but not with a number made from their own secret. If an outsider puts their number in an email and gets an answer, the answer's subject starts with "Re:" or similar, and the contract allows only letters and spaces before the number.

No hash of the email is published because the company has copies of its own email. It could hash them all and find yours.

[BlackBox](../blackbox/) in this repository also takes reports from insiders, but the company has to enrol them first.

## What could still give you away

- Your company can see that you emailed yourself, and what the subject was. Nothing on the chain matches it to a report. It can still ask who sent a twenty-digit number to a private address lately.
- What you write, when only a few people could know it.
- A small company. You are hidden among everybody who can send email from it.
- Sending from work, or over the company's network or device. The test network's servers also see the internet address you connect from.

## What a report doesn't prove

- That it is true.
- That the writer still works there, or is an employee. Contractors and anybody else with an address count.
- How many people reported. One person can send several emails and make several reports.
- That the company didn't write it. It runs the mail server, so it can sign anything.
- That nobody was tricked. An outsider could talk somebody at the company into sending an email with the outsider's number in the subject.
- That it was a person, where a server passes on outsiders' emails with the subject unchanged and signs them. Some mailing lists and web forms do.

One organiser keeps the list of companies' keys and readers. A dishonest one could list a false key or a false reader. Anyone can compare a real company's key with the one it publishes in DNS.

## Email sizes

Compact's SHA-256 takes a fixed number of bytes. The contract therefore hashes six sizes (567, 631, 695, 759, 823 and 887 signed bytes) every time and uses one of them, without showing which. You reach a size by making the subject longer, usually by fewer than 64 letters, and the tools say by how many. The company has to use RSA-2048 with SHA-256 and sign the subject line, and the signed part can't be longer than 887 bytes.

Sending a report takes 239,702 rows (2^18) and its proving file is 362 MB. Everything else is about 4,000 rows.

## Build and test

Needs Node 24 and compactc 0.37.0.

```sh
npm ci
npm run compile:quick
npm test
npm run build && npm run test:browser
```

## Send a report from your computer

The proof has to be made on your own computer, because it reads the email. You need a wallet with test NIGHT and a proof server.

```sh
npm run number -- secret.json earlier-email.eml   # makes the secret and suggests a subject
npm run check -- email.eml secret.json            # says whether the email fits
docker run -d --network host midnightntwrk/proof-server:9.0.2
compactc contract/signed-nobody.compact live/managed/signed-nobody
cd live && npm ci
SIGNEDNOBODY_NETWORK=preview SIGNEDNOBODY_SEED_FILE=/path/to/seed.json node report.mjs \
  --contract <address> --email ../email.eml --secret ../secret.json --reader "The Evening Ledger" --text ../report.txt
```

The seed file holds `{"seed": "<64 hex characters>"}`. Keep it, the secret and the email outside this repository. The private keys of the made-up companies were thrown away, so on the current test contract nobody can send new reports for them.

## Run on a real node

`live/run.mjs` deploys the contract and goes through every step with real proofs. On 2026-12-31 it ran on the public Preview testnet with contract `0e81d38901339b7c3f253872b550e29214339ff5f52ec883a8cb3b962aeac58f` ([record](live/last-run-preview.json)): four reports from people at two made-up companies, an answer, a second letter and two published reports, in 14 transactions. A report took 77 to 87 seconds on four processor cores, including the wait for the network. A customer's email, an edited email, a second report from the same email and people without the right secret were refused on the computer, before anything was sent. One test wallet paid for every step, so the run shows the contract working, not people being hidden from each other.

```sh
cd live && SIGNEDNOBODY_NETWORK=preview SIGNEDNOBODY_SEED_FILE=/path/to/seed.json node run.mjs
```

Without `SIGNEDNOBODY_NETWORK` it uses a private network on this computer. With 16 GB of memory, set `SIGNEDNOBODY_RESTART_PROOF_SERVER` to a command that restarts the proof server, so it doesn't run out.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
