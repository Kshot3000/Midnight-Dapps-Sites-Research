import assert from "node:assert/strict";
import { existsSync, globSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { buildIdeaPages } from "../scripts/build-idea-pages.mjs";
import { placeOf } from "../scripts/testnet/notes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const hubDirectory = join(root, "sites/hub");
const read = (path) => readFileSync(join(root, path), "utf8");
const projectFiles = (patterns) => globSync(patterns, {
  cwd: root,
  // Gradle output and NightAttest's Vite bundle are generated, not authored.
  // Held upstream-issue drafts are meant to be pasted into another repo and must not
  // carry this project's tip addresses. Guarded separately in tests/grok-16-fixup.test.mjs.
  exclude: ["**/node_modules", "apps/**/managed", "apps/nightattest/dist", "apps/moonshroud/guard/dist", "research/upstream-drafts/**", "apps/android-prover/**/build", "apps/android-prover/**/.gradle"],
})
  .map((path) => path.replaceAll("\\", "/"));
const hub = read("sites/hub/index.html");
const launchPage = read("sites/hub/android-prover/index.html");
const readme = read("README.md");

// These values come from the project brief, independently of the HTML.
const addresses = {
  cardano: "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v",
  midnight: "mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q",
};
const launchAddresses = {
  ...addresses,
  bitcoin: "3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK",
  usdc: "0xf7ce20703C9dA8AEAF62D5f7F15C68eEEd2E72d0",
};
const launchPages = new Set(["sites/hub/index.html", "sites/hub/android-prover/index.html"]);
// Windows where someone decides whether to send money. An extra payment address
// there could be mistaken for the recipient, so they must show none.
const walletPrompts = new Set(["apps/moonshroud/guard/src/review.html", "apps/moonshroud/guard/src/popup.html"]);
const affiliation = "Independent builder — not affiliated with the Midnight Foundation or IOG.";

function assertAttribution(content, path, expectedAddresses = addresses) {
  for (const [network, address] of Object.entries(expectedAddresses)) {
    const exactAddress = new RegExp("(?<![\\w-])" + address + "(?![\\w-])");
    assert.match(content, exactAddress, path + " must show the complete " + network + " address");
  }
  assert.match(content, /@kshot9000\b/, path + " needs the builder’s profile");
}

test("repository keeps the hub, apps, research, council and backlog structure", () => {
  for (const directory of ["sites/hub", "apps", "research", "ideas", "council/specs"]) {
    assert.ok(statSync(join(root, directory)).isDirectory(), directory);
  }
  for (const file of ["README.md", "council/board.md", "council/submissions.md", "ideas/backlog.md"]) {
    assert.ok(statSync(join(root, file)).isFile(), file);
  }
  assert.match(read("council/board.md"), /\| SOL-1 \|[^\n]+\| Sol \| [^\n]+\|/);
});

test("each authored HTML page has exact donation addresses and attribution in its footer", () => {
  const pages = projectFiles(["sites/**/*.html", "apps/**/*.html"]);
  assert.ok(pages.includes("sites/hub/index.html"));

  for (const path of pages) {
    if (walletPrompts.has(path)) continue;
    const html = read(path);
    const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)?.[1];
    assert.ok(footer, path + " is missing a footer");
    const footerText = footer.replace(/<[^>]*>/g, " ");
    assertAttribution(footerText, path, launchPages.has(path) ? launchAddresses : addresses);
    assert.ok(footerText.includes(affiliation), path + " is missing the independence line");
  }
});

test("wallet approval windows never show a donation address", () => {
  for (const path of walletPrompts) {
    for (const address of [...Object.values(addresses), ...Object.values(launchAddresses)]) assert.ok(!read(path).includes(address), path);
  }
});

test("the hub and launch page copy buttons reference the exact visible address text", () => {
  for (const html of [hub, launchPage]) {
    for (const [network, address] of Object.entries(launchAddresses)) {
      const codeId = network + "-address";
      const code = html.match(new RegExp('<code id="' + codeId + '">([^<]*)</code>'))?.[1];
      assert.equal(code, address);
      assert.match(html, new RegExp('<button[^>]*data-copy="' + codeId + '"[^>]*>'));
    }
    assert.match(html, /<h3>USDC <span>on Base/, "USDC tips need their network");
    assert.match(html, /<a href="https:\/\/x\.com\/kshot9000">@kshot9000<\/a>/);
  }
});

test("project Markdown carries both addresses and the builder handle", () => {
  const docs = projectFiles(["README.md", "{apps,council,ideas,research,sites}/**/*.md"]);
  for (const path of docs) {
    const content = read(path);
    assertAttribution(content, path);
    if (/(^|\/)README\.md$/.test(path)) {
      assert.ok(content.includes(affiliation), path + " is missing the independence line");
    }
  }
});

const entries = [...hub.matchAll(/<li class="[^"]+" data-project="([^"]+)" data-kind="([^"]+)">([\s\S]*?)\n {10}<\/li>/g)]
  .map(([, slug, kinds, html]) => ({ slug, kinds: kinds.split(" "), html }));

test("the hub lists every app, tool and idea with the right status", () => {
  const slugs = (kind) => entries.filter(({ kinds }) => kinds.includes(kind)).map(({ slug }) => slug);
  const contracts = ["nightpass", "silent-gavel", "veilvote", "escrow", "blackbox", "payroll", "eligibility", "nightward", "rosca"];
  assert.equal(entries.length, [...hub.matchAll(/\bdata-project="/g)].length);
  assert.deepEqual(slugs("try"), ["renters-pass", "veil-vote-cardano", "signed-nobody", "underpaid", "same-price", ...contracts, "dust-planner", "upgrade-check", "keyholders", "dapp-auditor", "compact-playground", "privacy-score", "moonshroud", "nightsage", "nocturnals", "darklaunch"]);
  assert.deepEqual(slugs("testnet"), ["renters-pass", "veil-vote-cardano", "signed-nobody", "underpaid", "same-price", ...contracts, "keyholders", "umbra", "darklaunch"]);
  const run = JSON.parse(read("apps/keyholders/live/last-run-preview.json"));
  assert.equal(run.network, "preview");
  assert.equal(run.steps.length, 8);
  const prices = JSON.parse(read("apps/same-price/live/last-run-preview.json"));
  assert.equal(prices.network, "preview");
  assert.match(prices.address, /^(?!0{64})[0-9a-f]{64}$/);
  assert.ok(prices.steps.filter(({ tx }) => tx).length >= 20);
  const pay = JSON.parse(read("apps/underpaid/live/last-run-preview.json"));
  assert.equal(pay.network, "preview");
  assert.match(pay.address, /^(?!0{64})[0-9a-f]{64}$/);
  assert.ok(pay.steps.filter(({ tx }) => tx).length >= 15);
  const ballot = JSON.parse(read("apps/veil-vote-cardano/live/last-run-preview.json"));
  assert.equal(ballot.network, "preview");
  assert.match(ballot.address, /^(?!0{64})[0-9a-f]{64}$/);
  assert.match(ballot.steps.at(-1).step, /^result published/);
  const reports = JSON.parse(read("apps/signed-nobody/live/last-run-preview.json"));
  assert.equal(reports.network, "preview");
  assert.match(reports.address, /^(?!0{64})[0-9a-f]{64}$/);
  assert.match(reports.steps.at(-1).step, /four reports, two of them published/);
  const homes = JSON.parse(read("apps/renters-pass/live/last-run-preview.json"));
  assert.equal(homes.network, "preview");
  assert.match(homes.address, /^(?!0{64})[0-9a-f]{64}$/);
  assert.match(homes.steps.at(-1).step, /^roommate 3 introduced/);
  assert.deepEqual(slugs("idea"), ["eclipse", "moonmanifest"]);
  for (const { slug, kinds, html } of entries) {
    for (const kind of kinds) assert.ok(hub.includes('data-filter="' + kind + '"'), slug + " needs a " + kind + " filter");
    if (!contracts.includes(slug)) continue;
    assert.match(html, /<dt>On the ledger<\/dt><dd>[^<]+<[\s\S]*<dt>Kept off it<\/dt><dd>[^<]+</, slug);
    assert.ok(html.includes("/apps/" + (slug === "veilvote" ? "veil-vote" : slug) + "/RUNBOOK-LIVE-PREVIEW.md#latest-run"), slug + " needs its testnet run");
  }
});

test("contracts with an open High finding in their QA brief state the limit on the hub", () => {
  // Contract entries are the ones that say what the ledger shows.
  for (const { slug: app, html } of entries.filter((entry) => entry.html.includes("<dt>On the ledger</dt>"))) {
    const brief = "research/" + app + "-qa.md";
    if (!existsSync(join(root, brief)) || !/^\| F\d+ \| High \| (?!\**RESOLVED)/m.test(read(brief))) continue;
    assert.match(html, /<strong>Limit:<\/strong> [^<]+</, app);
  }
});

test("the testnet table matches the recorded Preview runs", () => {
  const rows = [...hub.matchAll(/<tr data-run="([^"]+)">([\s\S]*?)<\/tr>/g)];
  // Each of these has a scenario in scripts/testnet. tests/testnet-runs.test.mjs checks the records.
  assert.deepEqual(rows.map(([, app]) => app).sort(), readdirSync(join(root, "scripts/testnet/apps")).map((file) => file.replace(".mjs", "")).sort());
  let sent = 0;
  for (const [, app, row] of rows) {
    const { contracts: [address, ...more], steps } = JSON.parse(readFileSync(placeOf(app).run, "utf8"));
    assert.ok(row.includes("<code>" + address + "</code>" + (more.length ? " and " + more.length + " more" : "") + "</td>"), app + " contract address");
    assert.ok(row.includes(">" + steps.find(({ contract }) => contract).block.toLocaleString("en-US") + "</td>"), app + " block");
    sent += steps.filter(({ transaction }) => transaction).length;
  }
  assert.ok(hub.includes("with real proofs, in " + sent + " transactions."));
});

test("the example viewer shows the values recorded in the runs", () => {
  const run = (app, date) => JSON.parse(read("apps/" + app + "/live-run-results-" + date + ".json"));
  const example = (id) => hub.match(new RegExp('id="example-' + id + '"[\\s\\S]*?example-note'))[0];
  const auction = run("silent-gavel", "2026-11-29");
  for (const value of [auction.clearingPrice, String(auction.commits.length), auction.bidAmounts[0], auction.reserveAmount]) {
    assert.ok(example("auction").includes(">" + value + "<"), "auction " + value);
  }
  const escrow = run("escrow", "2026-11-29");
  for (const value of [escrow.demoAmount, Number(escrow.releaseBlockHeight).toLocaleString("en-US")]) {
    assert.ok(example("escrow").includes(">" + value + "<"), "escrow " + value);
  }
  const credential = run("nightpass", "2026-11-29");
  for (const value of [Number(credential.presentBlockHeight).toLocaleString("en-US"), credential.credentialCommitment.slice(0, 8) + "…"]) {
    assert.ok(example("credential").includes(">" + value + "<"), "credential " + value);
  }
});

test("the hub shows Proof Station and links to the launched Android mainnet release", () => {
  assert.match(hub, /Windows x64 · v0\.2\.0/);
  const card = hub.match(/<article\b[^>]*\bid="android-prover"[^>]*>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(card, "hub needs an #android-prover card");
  assert.match(card, /href="\.\/android-prover\/"[^>]*>Explore Midnight Prover/);
  assert.match(card, /Mainnet live on Android/);
  assert.match(card, /research\/in-app-prove-verification\.md/);
  assert.match(launchPage, /Mainnet live on Android/);
  assert.match(launchPage, /\/releases\/tag\/v0\.8\.2-mainnet/);
  assert.doesNotMatch(launchPage, /href="[^"]*\.apk"/);
  assert.match(launchPage, /prover\.kshot\.tech\/whitepaper\//);
  assert.match(launchPage, /\/releases\/tag\/v0\.8\.3">Testnet developer preview v0\.8\.3/);
  assert.match(launchPage, /http:\/\/127\.0\.0\.1:6300/);
  assert.match(launchPage, /tech\.kshot\.midnightprover\.mainnet/);
});

test("hub links and assets resolve from a GitHub Pages project path", async (t) => {
  const generated = mkdtempSync(join(tmpdir(), "midnight-hub-links-"));
  t.after(() => rmSync(generated, { recursive: true, force: true }));
  await buildIdeaPages(generated);
  const deployment = new URL("https://example.invalid/Midnight-Dapps-Sites-Research/");
  const ids = [...hub.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "IDs must be unique");

  for (const [, attribute, value] of hub.matchAll(/\s(href|src|srcset)="([^"]+)"/g)) {
    const targets = attribute === "srcset"
      ? value.split(",").map((candidate) => candidate.trim().split(/\s+/)[0])
      : [value];

    for (const target of targets) {
      const url = new URL(target, deployment);
      assert.equal(url.protocol, "https:");
      assert.ok(!url.username && !url.password, target + " contains credentials");
      if (url.origin !== deployment.origin) continue;

      assert.ok(url.pathname.startsWith(deployment.pathname), target + " leaves the Pages project path");
      const path = url.pathname.slice(deployment.pathname.length) || "index.html";
      assert.ok(existsSync(join(hubDirectory, path)) || existsSync(join(generated, path)), target + " does not exist");
      if (url.hash) {
        const anchor = decodeURIComponent(url.hash.slice(1));
        const destination = path.endsWith("/") ? path + "index.html" : path;
        const destinationIds = destination === "index.html"
          ? ids
          : [...read("sites/hub/" + destination).matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
        assert.ok(destinationIds.includes(anchor), target + " has no anchor");
      }
      if (/\.(css|js)$/.test(path)) assert.match(url.search, /^\?v=[1-9]\d*$/, target + " needs a cache key");
    }
  }
});

test("local README links resolve and point to the hub and council", () => {
  for (const [, target] of readme.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    if (!/^[a-z][a-z\d+.-]*:/i.test(target)) {
      assert.ok(existsSync(resolve(root, target.split("#")[0])), target);
    }
  }
  assert.match(readme, /\]\(sites\/hub\/\)/);
  assert.match(readme, /\]\(council\/board\.md\)/);
});

test("README gives the versions the apps really use, and the hub includes DUST testnet registration", () => {
  for (const [component, newer, earlier] of [["Compact toolchain", "0.37.0", "0.36.1"], ["Compact runtime", "0.22.0", "0.21.0"], ["Midnight.js", "6.0.0", "5.0.1"]]) {
    assert.ok(readme.includes(`| ${component} | \`${newer}\` | \`${earlier}\` |`), component);
  }
  const runtime = (path) => JSON.parse(read(path)).dependencies["@midnight-ntwrk/compact-runtime"];
  for (const app of ["veil-vote-cardano", "signed-nobody", "underpaid", "renters-pass", "same-price"]) assert.equal(runtime(`apps/${app}/package.json`), "0.22.0", app);
  assert.equal(runtime("scripts/testnet/package.json"), "0.21.0");
  assert.ok(readme.includes("midnightntwrk/proof-server:9.0.2"));
  assert.match(hub, /Preview or Preprod testnet/);
  assert.match(hub, /Register tNIGHT for DUST generation/);
  assert.match(hub, /self-hosted for Preview and Blockfrost Midnight for Preprod/);
});
