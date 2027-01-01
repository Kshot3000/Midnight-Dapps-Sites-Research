// Looks up whether the NIGHT at a public address is set up to make DUST, using
// a Midnight indexer. Reads public data only: no wallet, no keys, no transactions.
import { capSpecks, formatDust, formatNight, formatWait, generatedSpecks, generationPerSecond, SECONDS_PER_DAY, TIME_TO_CAP_SECONDS } from "./dust-model.js?v=6";

export class CheckError extends Error {}

// Midnight hosts Preview's indexer. For Mainnet and Preprod its docs name
// Blockfrost, which needs a project ID:
// https://docs.midnight.network/relnotes/network
export const NETWORKS = Object.freeze({
  preview: { name: "Preview testnet", http: "https://indexer.preview.midnight.network/api/v4/graphql", ws: "wss://indexer.preview.midnight.network/api/v4/graphql/ws" },
  preprod: { name: "Preprod testnet", http: "https://midnight-preprod.blockfrost.io/api/v0", ws: "wss://midnight-preprod.blockfrost.io/api/v0/ws", needsProject: true },
  mainnet: { name: "Mainnet", http: "https://midnight-mainnet.blockfrost.io/api/v0", ws: "wss://midnight-mainnet.blockfrost.io/api/v0/ws", needsProject: true },
});

const NIGHT_TOKEN = "0".repeat(64);
const QUIET_MS = 20_000;
const DATA = "[02-9ac-hj-np-z]";

const COINS = `subscription COINS($address: UnshieldedAddress!) {
  unshieldedTransactions(address: $address) {
    ... on UnshieldedTransaction {
      transaction { id }
      createdUtxos { tokenType value ctime intentHash outputIndex registeredForDustGeneration spentAtTransaction { id } }
      spentUtxos { intentHash outputIndex }
    }
    ... on UnshieldedTransactionsProgress { highestTransactionId }
  }
}`;

const STAKE = `query STAKE($addresses: [CardanoRewardAddress!]!) {
  dustGenerationStatus(cardanoRewardAddresses: $addresses) { registered nightBalance generationRate maxCapacity currentCapacity }
}`;

/** Says what was pasted, and refuses anything that is not a public address. */
export function readAddress(text) {
  const raw = String(text ?? "").trim();
  if (!raw) throw new CheckError("Paste an address first.");
  if (/\s/.test(raw)) {
    throw new CheckError("That is not one address, so nothing was sent. If it was a recovery phrase, never paste it into a website.");
  }
  const address = raw.toLowerCase();
  const night = address.match(new RegExp(`^mn_addr(?:_(preview|preprod))?1${DATA}{58}$`));
  if (night) return { kind: "midnight", address, network: night[1] ?? "mainnet" };
  if (new RegExp(`^stake1${DATA}{53}$`).test(address)) return { kind: "cardano", address, network: "mainnet" };
  // Preview and Preprod share one stake address format.
  if (new RegExp(`^stake_test1${DATA}{53}$`).test(address)) return { kind: "cardano", address, network: null };
  if (/^mn_shield-/.test(address)) throw new CheckError("That is a shielded address. NIGHT sits at your unshielded address, which starts with mn_addr.");
  if (/^mn_dust/.test(address)) throw new CheckError("That is a DUST address. Paste the address that holds your NIGHT, which starts with mn_addr.");
  if (/^addr(_test)?1/.test(address)) throw new CheckError("That is a Cardano payment address. DUST is tied to your stake address, which starts with stake.");
  throw new CheckError("That is not a complete Midnight address (mn_addr…) or Cardano stake address (stake…).");
}

function endpoint(network, project, type) {
  const { needsProject, name, [type]: url } = NETWORKS[network];
  if (!needsProject) return url;
  const id = String(project ?? "").trim();
  if (!id) throw new CheckError(`Reading ${name} needs a Blockfrost project ID.`);
  return `${url}?project_id=${encodeURIComponent(id)}`;
}

function indexerError(errors, address) {
  const message = String(errors?.[0]?.message ?? "no reason given");
  if (/invalid (address|Cardano reward address)/i.test(message)) {
    return new CheckError("The network does not accept that address. Check that it was copied in full.");
  }
  return new CheckError(`The indexer refused the request: ${message.replaceAll(address, "the address").slice(0, 200)}`);
}

const whole = (value) => {
  if (!/^\d+$/.test(String(value))) throw new CheckError("The indexer sent an amount this page cannot read.");
  return BigInt(value);
};

/** Reads an address's whole history and returns the NIGHT it still holds. */
export function readCoins({ address, network, project, WebSocket = globalThis.WebSocket, quietMs = QUIET_MS }) {
  const url = endpoint(network, project, "ws");
  return new Promise((resolve, reject) => {
    const coins = new Map();
    const spent = new Set();
    let last = 0;
    let highest = null;
    let timer;
    let settled = false;
    const socket = new WebSocket(url, "graphql-transport-ws");
    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      settle(value);
      socket.close();
    };
    const fail = (message) => finish(reject, message instanceof Error ? message : new CheckError(message));
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail("The indexer stopped answering before the whole history was read. Try again."), quietMs);
    };
    const key = ({ intentHash, outputIndex }) => `${intentHash}:${outputIndex}`;
    alive();
    socket.onopen = () => socket.send(JSON.stringify({ type: "connection_init" }));
    socket.onerror = () => fail("Could not reach the indexer. Check your connection, or the project ID if you entered one.");
    socket.onclose = () => fail("The indexer closed the connection before the whole history was read. Try again.");
    socket.onmessage = ({ data }) => {
      try {
        const message = JSON.parse(data);
        if (message.type === "ping") return socket.send(JSON.stringify({ type: "pong" }));
        if (message.type === "connection_ack") {
          return socket.send(JSON.stringify({ id: "1", type: "subscribe", payload: { query: COINS, variables: { address } } }));
        }
        if (message.type === "error") return fail(indexerError(message.payload, address));
        if (message.type === "complete") return fail("The indexer ended the lookup early. Try again.");
        if (message.type !== "next") return;
        if (message.payload.errors?.length) return fail(indexerError(message.payload.errors, address));
        const event = message.payload.data.unshieldedTransactions;
        if (event.transaction) {
          alive();
          last = Math.max(last, event.transaction.id);
          for (const coin of event.spentUtxos) spent.add(key(coin));
          for (const coin of event.createdUtxos) {
            if (coin.tokenType !== NIGHT_TOKEN || coin.spentAtTransaction) continue;
            coins.set(key(coin), {
              stars: whole(coin.value),
              registered: coin.registeredForDustGeneration === true,
              since: Number.isFinite(coin.ctime) ? coin.ctime : null,
            });
          }
        } else {
          highest = event.highestTransactionId;
        }
        // The first progress message names the address's newest transaction.
        if (highest !== null && last >= highest) {
          finish(resolve, [...coins].filter(([id]) => !spent.has(id)).map(([, coin]) => coin));
        }
      } catch (error) {
        fail(error instanceof CheckError ? error : "The indexer sent something this page cannot read.");
      }
    };
  });
}

export async function readStake({ address, network, project, fetch = globalThis.fetch }) {
  const url = endpoint(network, project, "http");
  let body;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: STAKE, variables: { addresses: [address] } }),
      signal: AbortSignal.timeout(QUIET_MS),
    });
    body = await response.json();
  } catch {
    throw new CheckError("Could not read the indexer. Check your connection, or the project ID if you entered one.");
  }
  if (body.errors?.length) throw indexerError(body.errors, address);
  const status = body.data?.dustGenerationStatus?.[0];
  if (!status) throw new CheckError("The indexer sent something this page cannot read.");
  return {
    registered: status.registered === true,
    stars: whole(status.nightBalance),
    perSecond: whole(status.generationRate),
    cap: whole(status.maxCapacity),
    made: whole(status.currentCapacity),
  };
}

const night = (stars) => `${formatNight(stars)} NIGHT`;

/** Rounds down, so a figure is never more than the real one. */
export function shortDust(specks) {
  const step = 10n ** 11n;
  const shown = (specks / step) * step;
  return shown === 0n && specks > 0n ? "under 0.0001 DUST" : `${formatDust(shown)} DUST`;
}

/** Plain-language result for a Midnight address. `now` is in seconds. */
export function explainCoins(coins, now) {
  const rows = coins.map((coin) => {
    const age = coin.since === null ? 0n : BigInt(Math.max(0, Math.floor(now - coin.since)));
    return { ...coin, made: generatedSpecks(coin.stars, age, coin.registered), wait: age < TIME_TO_CAP_SECONDS ? TIME_TO_CAP_SECONDS - age : 0n };
  }).sort((a, b) => (a.stars < b.stars ? 1 : a.stars > b.stars ? -1 : 0));
  const sum = (list, pick) => list.reduce((total, row) => total + pick(row), 0n);
  const active = rows.filter((row) => row.registered);
  const working = sum(active, (row) => row.stars);
  const idle = sum(rows, (row) => row.stars) - working;
  const wait = active.reduce((longest, row) => (row.wait > longest ? row.wait : longest), 0n);
  let tone, title, advice;
  if (!rows.length) {
    tone = "none";
    title = "No NIGHT at this address";
    advice = "Check that this is your unshielded address and the right network. NIGHT held on Cardano is not listed here: check your stake address instead.";
  } else if (!working) {
    tone = "no";
    title = `No. None of this ${night(idle)} is making DUST`;
    advice = "Holding NIGHT is not enough. Register it for DUST generation in your wallet. A first registration can pay its own fee, so you do not need DUST to start.";
  } else if (idle) {
    tone = "partly";
    title = `Partly. ${night(idle)} is not making DUST`;
    advice = `The other ${night(working)} is registered. Register the rest in your wallet to put it to work.`;
  } else {
    tone = "yes";
    title = `Yes. All ${night(working)} is making DUST`;
    advice = wait
      ? `It is still filling up. With no fees paid, it is full in ${formatWait(wait)}. Moving this NIGHT starts it again from zero.`
      : "It has been still long enough to be full. Moving this NIGHT starts it again from zero.";
  }
  return {
    tone, title, advice, rows,
    figures: working ? [
      ["Made so far, at most", shortDust(sum(active, (row) => row.made)), "If no fees were paid since this NIGHT last moved. Your wallet shows what is left."],
      ["Makes each day", shortDust(generationPerSecond(working) * SECONDS_PER_DAY), "Until it is full."],
      ["Full at", shortDust(capSpecks(working)), "5 DUST for each registered NIGHT."],
    ] : [],
  };
}

export function explainStake(status) {
  if (!status.registered) {
    return {
      tone: "no",
      title: "No. This stake address is not registered",
      advice: "NIGHT held on Cardano makes DUST only after its stake address is registered. The DUST guide lists how. If you just registered, allow time for Midnight to see it.",
      rows: [], figures: [],
    };
  }
  if (!status.stars) {
    return {
      tone: "none",
      title: "Registered, but no NIGHT is making DUST",
      advice: "The registration is in place, and the indexer reports no NIGHT behind it.",
      rows: [], figures: [],
    };
  }
  return {
    tone: "yes",
    title: `Yes. ${night(status.stars)} is making DUST`,
    advice: "This is what the indexer reports. Midnight’s docs warn that it may count only one of several NIGHT amounts at the same stake address.",
    rows: [],
    figures: [
      ["Made so far, at most", shortDust(status.made), "Fees already paid are not taken off. Your wallet shows what is left."],
      ["Makes each day", shortDust(status.perSecond * SECONDS_PER_DAY), "Until it is full."],
      ["Full at", shortDust(status.cap), "The most this NIGHT can hold."],
    ],
  };
}

const MAX_ROWS = 10;

function render(doc, ui, result, networkName) {
  const element = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const parts = [element("p", "check-network", networkName), element("h3", `verdict verdict-${result.tone}`, result.title), element("p", "", result.advice)];
  if (result.figures.length) {
    const grid = element("div", "results-grid check-grid");
    for (const [label, value, note] of result.figures) {
      const card = element("article", "estimate-card");
      card.append(element("h4", "", label), element("p", "estimate-value", value), element("p", "estimate-note", note));
      grid.append(card);
    }
    parts.push(grid);
  }
  if (result.rows.length) {
    const list = element("ul", "coin-list");
    for (const row of result.rows.slice(0, MAX_ROWS)) {
      const item = element("li");
      const since = row.since === null ? "" : `Here since ${new Date(row.since * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
      const state = !row.registered ? "Not registered" : row.wait ? `Full in ${formatWait(row.wait)}` : "Full";
      item.append(element("strong", "", night(row.stars)), element("span", row.registered ? "coin-on" : "coin-off", state), element("small", "", since));
      list.append(item);
    }
    parts.push(element("h4", "coin-heading", "Each amount held"), list);
    if (result.rows.length > MAX_ROWS) parts.push(element("p", "estimate-note", `And ${result.rows.length - MAX_ROWS} more amounts, counted above.`));
  }
  ui.result.replaceChildren(...parts);
}

export function bindAddressCheck(doc) {
  const form = doc.querySelector("#check-form");
  const ui = {
    address: doc.querySelector("#check-address"),
    testnet: doc.querySelector("#check-testnet"),
    testnetField: doc.querySelector("#check-testnet-field"),
    project: doc.querySelector("#check-project"),
    projectField: doc.querySelector("#check-project-field"),
    button: doc.querySelector("#check-button"),
    result: doc.querySelector("#check-result"),
  };
  let run = 0;

  const target = () => {
    const read = readAddress(ui.address.value);
    return { ...read, network: read.network ?? ui.testnet.value };
  };
  const say = (text, className = "") => {
    const node = doc.createElement("p");
    node.className = className;
    node.textContent = text;
    ui.result.replaceChildren(node);
  };
  // Shows only the extra questions this address needs, and drops old answers.
  const refresh = () => {
    run += 1;
    ui.button.disabled = false;
    say("The answer appears here.");
    let read = null;
    try { read = target(); } catch { /* Not a full address yet. */ }
    ui.testnetField.hidden = !(read && /^stake_test/.test(read.address));
    ui.projectField.hidden = !(read && NETWORKS[read.network].needsProject);
  };
  ui.address.addEventListener("input", refresh);
  ui.testnet.addEventListener("change", refresh);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const mine = ++run;
    ui.button.disabled = true;
    try {
      const read = target();
      const request = { ...read, project: ui.project.value };
      say(`Reading ${NETWORKS[read.network].name}…`);
      const result = read.kind === "midnight"
        ? explainCoins(await readCoins(request), Date.now() / 1000)
        : explainStake(await readStake(request));
      if (mine === run) render(doc, ui, result, NETWORKS[read.network].name);
    } catch (error) {
      if (mine === run) say(error instanceof CheckError ? error.message : "The check failed. Try again.", "check-error");
    } finally {
      if (mine === run) ui.button.disabled = false;
    }
  });
  refresh();
}
