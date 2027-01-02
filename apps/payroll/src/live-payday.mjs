// A real payday on Midnight's Preview network. An employer pays a team in private
// test dollars, everybody finds their own payslip here, and can prove it to a landlord.
import { Buffer } from "buffer/";
import { openBook } from "./book.mjs";
import { TEST_DOLLARS, employerKey, holderKey, payday, questionKey, startedWith, testDollars } from "./contracts.mjs";
import { answerLink, askLink, payCode, payrollLink, publicKey, readLink, readPayCode } from "./links.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { SAID_NO_CODES, explain } from "./reasons.mjs";
import { choose, findSlips, lockSlip, nameBytes, nameNumber, places, publicBox } from "./slips.mjs";

globalThis.Buffer ??= Buffer; // Midnight's runtime needs it as soon as a contract makes a coin, and browsers have none.

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", AT_ONCE = 4, MOST_PAY = 1_000_000, book = openBook();
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const color = fromHex(TEST_DOLLARS.color);
const STEPS = {
  proving: "Making the proof in your browser. It takes about half a minute.",
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Something changed while you were busy. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
const random = () => crypto.getRandomValues(new Uint8Array(32));
const money = (value) => Number(value).toLocaleString("en-US");
const dollars = (value) => `${money(value)} test ${Number(value) === 1 ? "dollar" : "dollars"}`;
const day = (seconds) => new Date(Number(seconds) * 1000).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
const people = (count) => `${count} ${count === 1 ? "person" : "people"}`;
const now = () => Math.floor(Date.now() / 1000);
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const page = () => `${location.origin}${location.pathname}`;
const titleOf = (record) => new TextDecoder().decode(record.title).replace(/\0+$/, "") || "A payroll without a name";
const say = (text, bad = false) => { $("pay-status").textContent = text; if (bad) $("pay-status").dataset.tone = "error"; else delete $("pay-status").dataset.tone; };

let api, prover, chain, purse, working = false, looked = 0;
let side = "employer";     // employer, employee or landlord
let paying;                // the payroll this browser pays from: its address
let job;                   // the payroll that pays whoever is here: { address, record, slips, mine }
let question, verdict;     // what a landlord asked, and what became of it
const seen = new Map();    // payslips already tried, by payroll

const proving = async () => (prover ??= (await import("./prover.mjs")).openProver());
const read = (address) => chain.readContract(NETWORK, address);
/** Throws unless this is a payroll with this page's rules, which nobody can change. */
async function genuine(address, record) {
  const [{ inspect, checkStart }, first] = await Promise.all([import("./send.mjs"), chain.readFirst(NETWORK, address)]), ours = { contract: payday, prover: await proving() };
  await inspect(record, ours);
  await checkStart(first, { ...ours, args: startedWith });
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = () => document.querySelectorAll("#real button, #real input");
  for (const each of controls()) each.disabled = true;
  say(text);
  try { await work(); } catch (error) {
    console.warn(error);
    say(explain(error), true);
  } finally {
    working = false;
    for (const each of controls()) each.disabled = false;
    render();
  }
}
/** unsent hears about a failure after which the transaction can't be on its way. */
async function send(contract, address, options, { first = STEPS.proving, unsent = () => {} } = {}) {
  const { call } = await import("./send.mjs");
  let sent = false;
  try {
    await call({ api, network: NETWORK, contract, address, prover: await proving(), ...options, onStep: (step) => { sent ||= step === "submitting"; say(step === "proving" ? first : STEPS[step]); } });
  } catch (error) { if (!sent || SAID_NO_CODES.includes(error.code)) unsent(); throw error; }
}
const myKeys = async () => { const keys = await api.getShieldedAddresses(); return { coinPublicKey: publicKey(keys.shieldedCoinPublicKey), encryptionPublicKey: publicKey(keys.shieldedEncryptionPublicKey) }; };
const inWallet = async () => BigInt((await api.getShieldedBalances())[TEST_DOLLARS.color] ?? 0);
const copy = async (text, thanks) => { try { await navigator.clipboard.writeText(text); say(thanks); } catch { say(text); } };
const button = (words, run, className = "button") => { const item = Object.assign(document.createElement("button"), { type: "button", className, textContent: words }); item.addEventListener("click", run); return item; };
const line = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });

// ---- The employer ---------------------------------------------------------------------------------

const payroll = () => book.payrolls()[paying];
const saveTeam = (edit) => { const team = payroll().team; edit(team); book.notePayroll(paying, { team }); };

$("pay-open").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("pay-title").value.trim().replace(/\s+/g, " "), title = new Uint8Array(64), words = new TextEncoder().encode(name);
  busy("Setting up the payroll…", async () => {
    if (!words.length || words.length > 64) throw new Error("Use a name of 1 to 64 letters.");
    title.set(words);
    const { deploy } = await import("./send.mjs"), secret = random();
    let where;
    await deploy({
      api, network: NETWORK, contract: payday, prover: await proving(), args: [color, employerKey(secret), title],
      onAddress: (at) => { where = at; book.notePayroll(at, { title: name, secret }); }, onStep: (step) => say(STEPS[step]),
    }).catch((error) => { if (error.step !== "send") book.forgetPayroll(where); throw error; });
    await chain.waitFor(NETWORK, where, () => true);
    paying = where;
    event.target.reset();
    say("Your payroll is open. Now send its link to everyone you pay.");
  });
});

$("pay-take").addEventListener("click", () => busy("Getting test dollars…", async () => {
  const before = await inWallet(), keys = await myKeys();
  await send(testDollars, TEST_DOLLARS.address, {
    calls: [{ circuit: "take", privateState: { freshNonce: random(), payTo: { bytes: fromHex(keys.coinPublicKey) } } }], payees: [keys],
    landed: async () => { purse = await inWallet(); return purse > before; },
  });
  say("10,000 test dollars are in your wallet. It shows them as a private token without a name.");
}));

$("pay-add").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const code = $("pay-code").value.trim(), person = readPayCode(code);
    if (payroll().team.some((each) => readPayCode(each.code).holder === person.holder)) throw new Error(`${person.name} is already on the list.`);
    saveTeam((team) => team.push({ code, pay: 1000, paid: [] }));
    event.target.reset();
    say(`${person.name} is on the list. Check that it’s really them, and set their pay.`);
  } catch (error) { say(explain(error), true); }
  render();
});

const isFiled = (record, { locked }) => [...record.filed].some(([, filed]) => same(filed.locked, locked));
/** Writes down which payments have arrived. One that was sent half an hour ago and didn't arrive can't any more. */
function settle(record) {
  saveTeam((team) => team.forEach((each) => {
    if (!each.due) return;
    if (isFiled(record, each.due)) { each.paid.push({ amount: each.due.amount, at: each.due.at }); delete each.due; } else if (now() - each.due.at > 31 * 60) delete each.due;
  }));
}

$("pay-run").addEventListener("submit", (event) => {
  event.preventDefault();
  const memo = $("pay-memo").value.trim();
  busy("Looking at the payroll…", async () => {
    settle((await read(paying)).ledger);
    const wanted = payroll().team.filter(({ pay }) => pay > 0), total = wanted.reduce((sum, { pay, due }) => sum + (due?.amount ?? BigInt(pay)), 0n);
    const late = wanted.find(({ pay, due }) => due && due.amount !== BigInt(pay));
    if (late) throw new Error(`${money(late.due.amount)} for ${readPayCode(late.code).name} may still be on its way. Set that amount again, or wait half an hour.`);
    purse = await inWallet();
    if (purse < total) throw new Error(`You have ${dollars(purse)}, and this payday needs ${money(total)}. Get some more first.`);
    for (let i = 0; i < wanted.length; i += AT_ONCE) {
      const group = wanted.slice(i, i + AT_ONCE);
      for (const each of group) {
        // A payment keeps its number until it has arrived, so trying again can't pay anybody twice.
        each.due ??= await (async () => {
          const made = { amount: BigInt(each.pay), nonce: random(), salt: BigInt(`0x${[...random().slice(1)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`), at: now() };
          return { ...made, locked: await lockSlip(readPayCode(each.code).box, { ...made, memo }) };
        })();
      }
      saveTeam((team) => { for (const each of group) team.find(({ code }) => code === each.code).due = each.due; });
      const { secret } = payroll(), part = wanted.length > AT_ONCE ? ` Group ${i / AT_ONCE + 1} of ${Math.ceil(wanted.length / AT_ONCE)}.` : "";
      await send(payday, paying, {
        calls: ({ block }) => group.map(({ code, due }) => {
          const { holder, name, coinPublicKey } = readPayCode(code);
          return { circuit: "pay", args: [BigInt(Math.min(now(), Math.floor(block.timestamp / 1000))), due.locked], privateState: { employerSecret: secret, payment: { to: { bytes: fromHex(coinPublicKey) }, holder, name: nameNumber(name), amount: due.amount, nonce: due.nonce, salt: due.salt } } };
        }),
        payees: group.map(({ code }) => readPayCode(code)),
        landed: ({ ledger }) => group.every(({ due }) => isFiled(ledger, due)),
      }, {
        first: `Making a proof for each payment in your browser. It takes a minute or two, so leave this tab open.${part}`,
        unsent: () => saveTeam((team) => { for (const { code } of group) delete team.find((each) => each.code === code)?.due; }),
      });
      settle((await read(paying)).ledger);
      render();
    }
    say(`Payday. ${dollars(total)} went to ${people(wanted.length)}, and nobody else can see who got what.`);
    purse = await inWallet().catch(() => purse);
  });
});

function renderEmployer() {
  const mine = payroll();
  $("pay-open").hidden = Boolean(mine) || !api;
  $("pay-office").hidden = !mine;
  if (!mine) return;
  $("pay-name").textContent = mine.title;
  $("pay-purse").textContent = purse === undefined ? "" : `You have ${dollars(purse)}.`;
  $("pay-take").hidden = !api;
  $("pay-run").hidden = !mine.team.length;
  $("pay-team").replaceChildren(...mine.team.map((each) => {
    const { name } = readPayCode(each.code), last = each.paid.at(-1), item = line("li", "", "post-it");
    const pay = Object.assign(document.createElement("input"), { type: "number", min: 0, max: MOST_PAY, step: 1, value: each.pay, required: true });
    pay.setAttribute("aria-label", `Pay for ${name}, in test dollars`);
    pay.addEventListener("input", () => { saveTeam((team) => { team.find(({ code }) => code === each.code).pay = Math.max(0, Math.min(MOST_PAY, Math.floor(pay.valueAsNumber || 0))); }); total(); });
    const windowed = line("label", "", "pay-window");
    windowed.append(pay, line("span", "test dollars"));
    const gone = button("Remove", () => { saveTeam((team) => team.splice(team.findIndex(({ code }) => code === each.code), 1)); render(); }, "plain");
    gone.setAttribute("aria-label", `Remove ${name}`);
    item.append(line("b", name), windowed, line("small", last ? `Paid ${money(last.amount)}\n${day(last.at)}` : "Not paid yet", last ? "stamped" : ""), gone);
    return item;
  }));
  total();
}
function total() {
  const team = payroll()?.team.filter(({ pay }) => pay > 0) ?? [];
  $("pay-go").textContent = team.length ? `Pay ${people(team.length)} ${dollars(team.reduce((sum, { pay }) => sum + Number(pay), 0))}` : "Nobody to pay";
  $("pay-go").disabled = working || !api || !team.length;
}
$("pay-link").addEventListener("click", () => copy(payrollLink(page(), paying), "Link copied. Send it to everyone you pay. It isn’t a secret."));

// ---- The employee ---------------------------------------------------------------------------------

async function lookAtJob(address = job.address) {
  const record = await read(address), { ledger } = record, mine = book.jobs()[address];
  if (!seen.has(address)) {
    await genuine(address, record);
    seen.set(address, new Map());
  }
  const slips = mine ? await findSlips(ledger, mine, seen.get(address)) : [];
  job = { address, record: ledger, mine, slips };
  looked = now();
}

$("pay-join").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("pay-who").value.trim().replace(/\s+/g, " ");
  busy("Making your pay code…", async () => {
    nameBytes(name); // Says so if the name doesn't fit.
    book.noteJob(job.address, { name, secret: random(), box: random(), title: titleOf(job.record) });
    await lookAtJob();
    await copyCode();
  });
});
const code = async () => payCode({ name: job.mine.name, holder: holderKey(job.mine.secret), box: await publicBox(job.mine.box), ...await myKeys() });
const copyCode = async () => copy(await code(), "Pay code copied. Send it back to your employer. Your payslips show up here.");
$("pay-again").addEventListener("click", () => busy("Making your pay code…", copyCode));

/** The payrolls of this browser that can answer the question, with the payslips to use. */
async function whoCanAnswer() {
  for (const address of Object.keys(book.jobs())) {
    try { await lookAtJob(address); } catch { continue; }
    if (!same(nameBytes(job.mine.name), nameBytes(question.name))) continue;
    if (job.record.answers.member(keyOf(question))) verdict = "answered";
    const picked = choose(job.slips, question);
    if (picked) return picked;
  }
  return undefined;
}
const keyOf = ({ name, minimum, since, nonce }) => questionKey(nameNumber(name), minimum, since, nonce);

const answer = () => busy("Looking at your payslips…", async () => {
  const picked = await whoCanAnswer();
  if (verdict === "answered") return say("You’ve already said yes to this.");
  if (!picked) throw new Error(cannot());
  const { address, mine } = job, { name, minimum, since, nonce } = question;
  await send(payday, address, {
    calls: ({ ledger }) => [{ circuit: "prove", args: [nameNumber(name), minimum, since, nonce], privateState: { holderSecret: mine.secret, chosen: places(ledger, picked) } }],
    landed: ({ ledger }) => ledger.answers.member(keyOf(question)),
  });
  verdict = "answered";
  await copy(answerLink(page(), address, question), "That’s a yes. The link to your answer is copied, so send it to whoever asked.");
});
const cannot = () => {
  const jobs = Object.values(book.jobs());
  if (!jobs.length) return "This browser has no payslips. Open this link in the browser where you get paid.";
  if (!jobs.some(({ name }) => same(nameBytes(name), nameBytes(question.name)))) return `This question is about ${question.name}, and your payslips say ${jobs[0].name}. Ask for a new link with that name.`;
  return "Your payslips since that date don’t add up to that much, so there’s no yes to send. Whoever asked hears nothing.";
};

function renderEmployee() {
  const { mine, slips = [], record } = job ?? {};
  $("pay-nojob").hidden = Boolean(job) || Boolean(question);
  $("pay-join").hidden = !record || Boolean(mine) || !api || Boolean(question);
  $("pay-mine").hidden = !mine;
  $("pay-employer").textContent = record && !question ? titleOf(record) : "";
  $("pay-question").hidden = !question;
  if (question) {
    $("pay-asked").textContent = `Was ${question.name} paid at least ${dollars(question.minimum)} since ${day(question.since)}?`;
    $("pay-answer").replaceChildren(...(api ? [verdict === "answered" ? button("Copy the link to your answer", () => copy(answerLink(page(), job.address, question), "Copied. Send it to whoever asked.")) : button("Answer yes", answer, "button primary")] : []));
  }
  if (!mine) return;
  $("pay-again").hidden = !api || Boolean(question);
  $("pay-total").textContent = slips.length ? `${dollars(slips.reduce((sum, { amount }) => sum + amount, 0n))} so far` : "No payslips yet";
  $("pay-slips").replaceChildren(...slips.toReversed().map(({ amount, paidAt, memo }) => {
    const item = line("li", "", "payslip real-slip");
    item.append(line("b", money(amount)), line("span", memo || "Pay"), line("small", day(paidAt)));
    return item;
  }));
}

// ---- The landlord ---------------------------------------------------------------------------------

$("pay-ask").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("pay-tenant").value.trim().replace(/\s+/g, " ");
  try {
    nameBytes(name);
    const asked = { name, minimum: BigInt($("pay-least").valueAsNumber), since: BigInt(now() - sinceDays() * 86_400), nonce: random() };
    book.noteQuestion(asked);
    copy(askLink(page(), asked), `Link copied. Send it to ${name}. Only payslips made out to that name can answer it.`);
    event.target.reset();
  } catch (error) { say(explain(error), true); }
  render();
});

async function judge(address, asked) {
  verdict = undefined;
  const now = await read(address);
  await genuine(address, now);
  verdict = { yes: now.ledger.answers.member(keyOf(asked)), title: titleOf(now.ledger), address, count: now.ledger.count, mine: book.questions().some((each) => keyOf(each) === keyOf(asked)) };
}

/** What the answer will look like, while the question is being typed. */
function preview() {
  const least = Math.floor($("pay-least").valueAsNumber || 0);
  $("pay-yes").textContent = "Yes?";
  $("pay-about").textContent = `${$("pay-tenant").value.trim() || "Sam Rivera"} was paid at least ${dollars(least)} since ${day(now() - sinceDays() * 86_400)}`;
}
const sinceDays = () => Number(document.querySelector('[name="pay-since"]:checked').value);
$("pay-ask").addEventListener("input", () => { if (verdict) { verdict = question = undefined; render(); } else preview(); });

function renderLandlord() {
  const judged = typeof verdict === "object";
  $("pay-verdict").dataset.state = judged ? verdict.yes ? "yes" : "no" : "open";
  $("pay-check").hidden = !judged;
  $("pay-stranger").hidden = !judged || verdict.mine;
  if (!judged) preview();
  else {
    $("pay-yes").textContent = verdict.yes ? "Yes" : "No answer";
    $("pay-about").textContent = `${question.name} was paid at least ${dollars(question.minimum)} since ${day(question.since)}`;
    $("pay-check").textContent = verdict.yes
      ? `The payroll calls itself “${verdict.title}” and has filed ${verdict.count} ${verdict.count === 1n ? "payslip" : "payslips"}. Anyone can open a payroll under any name, so ask the employer if this address is theirs: ${verdict.address}`
      : "This payroll has no answer to this question. It can take a minute to show up. Until then, take it as no answer.";
  }
  const asked = book.questions();
  $("pay-askedlist").hidden = !asked.length;
  $("pay-questions").replaceChildren(...asked.slice(-5).reverse().map((each) => {
    const item = line("li", `${each.name}: at least ${money(each.minimum)} since ${day(each.since)} `);
    item.append(button("Copy the link", () => copy(askLink(page(), each), `Link copied. Send it to ${each.name}.`), "plain"));
    return item;
  }));
}

// ---- All of them ----------------------------------------------------------------------------------

function render() {
  for (const tab of document.querySelectorAll("#pay-sides button")) tab.setAttribute("aria-pressed", String(tab.dataset.side === side));
  for (const each of ["employer", "employee", "landlord"]) $(`pay-${each}-side`).hidden = each !== side;
  renderEmployer(); renderEmployee(); renderLandlord();
  $("pay-connect").hidden = Boolean(api) || side === "landlord" || (side === "employee" && !job && !question);
  if (working) for (const each of document.querySelectorAll("#real button, #real input")) each.disabled = true;
}
for (const tab of document.querySelectorAll("#pay-sides button")) tab.addEventListener("click", () => { side = tab.dataset.side; say(""); render(); });

function listWallets() {
  const found = findWallets();
  $("pay-none").hidden = found.length > 0;
  $("pay-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say("Connected.");
    try { purse = await inWallet(); } catch { purse = 0n; }
  }), "button primary")));
}

async function visit() {
  const link = readLink(location.hash);
  job = question = verdict = undefined;
  say("");
  if (!link) return render();
  side = link.address && link.question ? "landlord" : "employee";
  ({ question } = link);
  render();
  $("real").scrollIntoView({ behavior: "instant" });
  if (link.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  say("Looking on the test network…");
  try {
    if (side === "landlord") await judge(link.address, question);
    else if (link.address) await lookAtJob(link.address);
    else if (!await whoCanAnswer()) { say(cannot(), true); return render(); }
    say("");
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no payroll at this link on the test network. A new one can take a minute to show up." : explain(error), true);
  }
  render();
}

export async function start() {
  chain = await import("./chain.mjs");
  [paying] = Object.keys(book.payrolls()).slice(-1);
  listWallets();
  // Off in the page itself: a press before this file has loaded would be lost.
  for (const tab of document.querySelectorAll("#pay-sides button")) tab.disabled = false;
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  addEventListener("hashchange", () => { if (!working) visit(); });
  await visit();
  setInterval(() => {
    if (document.hidden || working || side !== "employee" || !job?.mine || question || now() - looked < 6) return;
    const before = job.slips.length;
    looked = now();
    lookAtJob().then(() => { if (!working && job.slips.length !== before) { say("You’ve been paid."); render(); } }, () => {});
  }, 1000);
}
