import assert from "node:assert/strict";
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { buildIdeaPages } from "../scripts/build-idea-pages.mjs";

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
  cardano: addresses.cardano,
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
    if (launchPages.has(path)) assert.ok(!html.includes(addresses.midnight), path + " still shows the retired address");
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

test("the eleven projects appear in backlog order with status and primitive descriptions", () => {
  const expected = [
    ["nightattest", "NightAttest", "spec"],
    ["umbra", "UMBRA", "live-testnet"],
    ["private-voting", "Private Voting", "idea"],
    ["sealed-bid-auction", "Sealed-Bid Auction", "idea"],
    ["confidential-freelance-escrow", "Confidential Freelance Escrow", "idea"],
    ["eligibility-without-kyc", "Eligibility-Without-KYC Widget", "idea"],
    ["private-payroll-proof", "Private Payroll Proof", "idea"],
    ["privacy-auditor", "“What Does This dApp See?”", "idea"],
    ["privacy-score-directory", "Privacy Score Directory", "idea"],
    ["compact-playground", "Compact Playground + Snippet Library", "idea"],
    ["dust-planner-pro", "DUST Planner Pro", "local-tool"],
  ];
  const statusLabels = { idea: "Idea", spec: "Spec", "local-tool": "Local tool", "live-testnet": "Live on testnet" };
  const cards = [...hub.matchAll(/<li\b[^>]*\bdata-project="([^"]+)"[^>]*\bdata-category="([^"]+)"[^>]*\bdata-status="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)];
  assert.equal(cards.length, expected.length);
  for (const [index, [, slug, category, status, card]] of cards.entries()) {
    const title = card.match(/<h3 id="[^"]+">([^<]+)<\/h3>/)?.[1];
    assert.deepEqual([slug, title, status], expected[index]);
    assert.ok(hub.includes('data-filter="' + category + '"'), slug + " needs a category filter");
    assert.match(card, /class="honesty">[^<]+</);
    assert.ok(card.includes('<span class="status">' + statusLabels[status] + "</span>"));
    assert.ok(hub.includes('<option value="' + status + '">' + statusLabels[status] + "</option>"));
    for (const primitive of ["Selective disclosure", "Private state + Compact ZK", "Shielded DUST fees"]) {
      assert.ok(card.includes("<dt>" + primitive + "</dt><dd>"), slug + " needs " + primitive);
    }
  }
});

test("the hub shows Proof Station and links to the launched Android mainnet release", () => {
  assert.match(hub, /Windows x64 · v0\.2\.0/);
  assert.doesNotMatch(hub, /v0\.1\.2/);
  const android = hub.match(/<section\b[^>]*\bid="android-prover"[^>]*>([\s\S]*?)<\/section>/);
  assert.ok(android, "hub needs an #android-prover section");
  const card = android[1];
  assert.match(card, /href="\.\/android-prover\/"[^>]*>Explore Midnight Prover/);
  assert.match(card, /Mainnet live on Android/);
  assert.match(launchPage, /Mainnet live on Android/);
  assert.match(launchPage, /\/releases\/tag\/v0\.8\.2-mainnet/);
  assert.doesNotMatch(launchPage, /href="[^"]*\.apk"/);
  assert.match(launchPage, /prover\.kshot\.tech\/whitepaper\//);
  assert.match(launchPage, /\/releases\/tag\/v0\.8\.3">Testnet developer preview v0\.8\.3/);
  assert.match(launchPage, /http:\/\/127\.0\.0\.1:6300/);
  assert.match(launchPage, /tech\.kshot\.midnightprover\.mainnet/);
  assert.match(card, /research\/in-app-prove-verification\.md/);
  assert.match(card, /Holographic Android artwork · Sol/);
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

test("README pins the verified stack and the hub includes DUST testnet registration", () => {
  for (const [component, version] of [
    ["Compact toolchain", "0.36.1"],
    ["Midnight.js", "5.0.1"],
    ["Wallet SDK", "2.0.1"],
    ["Proof server", "midnightntwrk/proof-server:9.0.2"],
    ["Indexer", "4.4.101"],
  ]) {
    assert.ok(
      readme.includes("| " + component + " | `" + version + "` |"),
      "Missing " + component + " version " + version,
    );
  }
  assert.match(hub, /Preview or Preprod testnet/);
  assert.match(hub, /Register tNIGHT for DUST generation/);
  assert.match(hub, /self-hosted for Preview and Blockfrost Midnight for Preprod/);
});
