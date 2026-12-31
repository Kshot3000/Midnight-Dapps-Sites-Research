# Can a Midnight contract check an email's signature?

Yes for a receipt in a fixed layout. Not yet for the emails real shops send. Tested on 2026-12-27 with compactc 0.37.0 and proof server 9.0.2.

## What works

Nearly all shops sign their email with DKIM ([RFC 6376](https://www.rfc-editor.org/rfc/rfc6376)), usually RSA-2048 with SHA-256. Compact has SHA-256 (`persistentHash`) but no RSA, so `contract/same-price.compact` does the arithmetic itself:

- A 2048-bit number is eighteen 120-bit pieces, so sums of products stay inside Compact's `Field`.
- The prover works out each of the 17 multiplications in private and the contract checks that it adds up.
- The last result has to be the standard padding around the email's hash.

| Circuit | Rows | Size |
| --- | --- | --- |
| Add a receipt (signature, hash, price) | 129,262 | 2^17 |
| Compare a price | 12,295 | 2^14 |
| Join a claim | 12,241 | 2^14 |

About nine tenths of the first one is RSA. Its proving key is 181 MB. The proof took 15 to 18 seconds on four processor cores, and Midnight's public Preview testnet accepted it.

## What stops real emails

**The length.** `persistentHash` takes a fixed number of bytes, and it adds the end-of-message marker itself. A circuit can therefore check emails of one exact signed length. Real ones vary with every name, date and server. The made-up shops pad theirs to 375 bytes.

**Where the price is.** The signature covers the headers and a hash of the body. Shops put the price in the body, which means hashing all of it. Hashing costs about 2,000 rows per 64 bytes:

| Bytes hashed | Rows | Size |
| --- | --- | --- |
| 375 | 12,095 | 2^14 |
| 1,015 | 32,200 | 2^15 |
| 8,183 | 257,385 | 2^18 |

**Finding the price.** Every shop's layout is different, so each needs its own reading rules, and they break when the shop changes its template.

**Keys.** A contract can't look up DNS. Somebody has to keep the list of shops' keys, and shops replace them.

## What would unlock it

The smallest change would be for Compact to offer SHA-256's inner step (its compression function), or a hash of a varying number of bytes. With the inner step, most of a long body can be hashed outside the proof and only the part with the price inside it, which is how [zk-email](https://docs.zk.email/zk-email-verifier/packages/zk-email-circuits) handles long emails on other systems. SHA-256 could also be written out in Compact bit by bit. That was not tried, and would cost far more rows than the built-in one.

## Update, 2026-12-31

[Signed, Nobody](../signed-nobody/) got around the length for emails that a person sends themselves. Its contract hashes six sizes in one proof and the sender makes the subject a little longer to reach one of them. It also reads a line from a place that isn't fixed. That helps for the subject line, not for a price in the body of a shop's email.

## Support

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Bitcoin: `3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK` · USDC on Base: `0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0`

@kshot9000 · Independent builder — not affiliated with the Midnight Foundation or IOG.
