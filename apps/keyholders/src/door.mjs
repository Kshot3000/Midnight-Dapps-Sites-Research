// The vault door: three keyholders, a change that needs two of them, and six
// ways to cheat. It runs the same code as the rest of the page, on a contract
// that exists only in memory, and the refusals come from Midnight's own ledger.
const $ = (id) => document.getElementById(id);
const NAMES = ["Mina", "Otto", "Ravi"];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, still.matches ? 0 : ms));

export function openDoor({ load, sampleKeys }) {
  const vault = $("vault"), holes = [...vault.querySelectorAll(".hole")], said = $("door-said"), pull = $("door-pull"), again = $("door-again");

  async function fresh() {
    const lib = await load();
    const people = NAMES.map(() => lib.createKey());
    const committee = people.map(({ publicKey }) => publicKey);
    const chain = await lib.PracticeChain.create({ keys: await sampleKeys(), committee, threshold: 2 });
    const contract = await lib.readContract(chain.state());
    const propose = (change) => lib.createProposal({ network: lib.PRACTICE, address: chain.address, contract, ...change });
    return { lib, people, committee, chain, contract, propose, proposal: await propose({ remove: ["reset"] }) };
  }

  // --- The door ---

  let scene = null, busy = false;
  const signed = () => holes.filter((hole) => hole.getAttribute("aria-pressed") === "true").length;

  function showSheet(circuits) {
    for (const row of $("sheet-circuits").children) row.classList.toggle("gone", !circuits.includes(row.dataset.circuit));
  }

  function shut() {
    scene = null;
    vault.classList.remove("open");
    for (const hole of holes) { hole.setAttribute("aria-pressed", "false"); hole.disabled = false; }
    showSheet(["increment1", "increment2", "reset"]);
    said.textContent = "The change on the table: switch off “reset”, for good.";
    pull.hidden = false;
    again.hidden = true;
  }

  const once = (work) => async () => {
    if (busy) return;
    busy = true;
    vault.setAttribute("aria-busy", "true");
    try { await work(); } catch (error) {
      console.error(error);
      said.textContent = "Something went wrong. Reload the page to start again.";
    } finally {
      busy = false;
      vault.removeAttribute("aria-busy");
    }
  };

  async function ready() {
    if (scene) return scene;
    const before = said.textContent;
    const slow = setTimeout(() => { said.textContent = "Loading Midnight’s ledger…"; }, 400);
    try { scene = await fresh(); } finally { clearTimeout(slow); }
    said.textContent = before;
    return scene;
  }

  holes.forEach((hole, i) => hole.addEventListener("click", once(async () => {
    const now = await ready();
    if (hole.getAttribute("aria-pressed") === "true") {
      said.textContent = `${NAMES[i]} has signed already. It still counts once.`;
      return;
    }
    now.proposal = now.lib.signProposal(now.proposal, now.contract, now.people[i]);
    hole.setAttribute("aria-pressed", "true");
    said.textContent = [``, `${NAMES[i]} read it and signed. One key turns, and the door stays shut.`, `${NAMES[i]} signed too. That is enough.`, "All three signed. Two would have done."][signed()];
  })));

  pull.addEventListener("click", once(async () => {
    const { lib, chain, contract, proposal } = await ready();
    const count = signed();
    if (count < contract.threshold) {
      // Hand it to the ledger anyway, as if this page had not counted.
      let refusal = "";
      if (count) {
        try { chain.apply(await lib.buildTransaction(proposal, { ...contract, threshold: count }, lib.PRACTICE)); } catch (error) { refusal = error.message; }
        if (!/required threshold/.test(refusal)) throw new Error(refusal || "The ledger let it through.");
      }
      if (!still.matches) $("leaf").animate([0, -4, 2, -3, 1, 0].map((turn) => ({ transform: `rotateY(${turn}deg)` })), 420);
      said.textContent = count ? "Refused by the ledger. It has 1 signature and needs 2." : "Refused. Nobody has signed it.";
      return;
    }
    chain.apply(await lib.buildTransaction(proposal, contract, lib.PRACTICE));
    const { circuits } = await lib.readContract(chain.state());
    vault.classList.add("open");
    for (const hole of holes) hole.disabled = true;
    said.textContent = "It went through. “reset” is gone from the contract.";
    pull.hidden = true;
    again.hidden = false;
    again.focus({ preventScroll: true });
    await wait(900);
    showSheet(Object.keys(circuits).filter((name) => circuits[name].hash));
  }));
  again.addEventListener("click", () => { if (busy) return; shut(); holes[0].focus({ preventScroll: true }); });

  // --- The cheats. Each gets a contract of its own, and skips the page's own checks where it can. ---

  const sign = (at, proposal, people, contract = at.contract) => people.reduce((file, who) => at.lib.signProposal(file, contract, who), proposal);
  const send = async (at, proposal, contract) => at.chain.apply(await at.lib.buildTransaction(proposal, contract, at.lib.PRACTICE));
  const tricks = {
    force: {
      refusal: /required threshold/, says: "Refused. The ledger counts for itself, whatever the sender claims.",
      run: (at) => send(at, sign(at, at.proposal, [at.people[0]]), { ...at.contract, threshold: 1 }),
    },
    twice: {
      refusal: /used more than once/, says: "Refused. One person is one signature, even in two seats.",
      run: (at) => send(at, sign(at, at.proposal, [at.people[0]]), { ...at.contract, committee: [at.committee[0], at.committee[0], at.committee[2]] }),
    },
    stranger: {
      refusal: /signature for key id 1 invalid/, says: "Refused. That key isn’t on the contract’s list.",
      run: (at) => {
        const friend = at.lib.createKey(), list = { ...at.contract, committee: [at.committee[0], friend.publicKey, at.committee[2]] };
        return send(at, sign(at, at.proposal, [at.people[0], friend], list), list);
      },
    },
    edit: {
      refusal: /needs 2 signatures and has 0/, says: "Refused. Both signatures were for the old text, so none are left.",
      run: (at) => {
        const file = sign(at, at.proposal, at.people.slice(0, 2));
        return send(at, { ...file, changes: [{ ...file.changes[0], circuit: "increment1" }] }, at.contract);
      },
    },
    takeover: {
      refusal: /required threshold/, says: "Refused. Throwing people out needs two signatures too.",
      run: async (at) => send(at, sign(at, await at.propose({ authority: { committee: [at.committee[0]], threshold: 1 } }), [at.people[0]]), { ...at.contract, threshold: 1 }),
    },
    replay: {
      refusal: /replay/, says: "Refused the second time. Signatures are good for one change, once.",
      run: async (at) => {
        const file = sign(at, at.proposal, at.people.slice(0, 2));
        await send(at, file, at.contract);
        at.went = 1;
        await send(at, file, at.contract);
      },
    },
  };

  for (const card of document.querySelectorAll("[data-trick]")) {
    const button = card.querySelector("button"), outcome = card.querySelector(".outcome"), trick = tricks[card.dataset.trick];
    button.disabled = false;
    button.addEventListener("click", async () => {
      button.disabled = true;
      card.dataset.state = "trying";
      outcome.textContent = "";
      let held = false;
      try {
        const at = await fresh();
        await wait(500);
        try { await trick.run(at); } catch (error) {
          const { counter } = await at.lib.readContract(at.chain.state());
          held = trick.refusal.test(error.message) && counter === (at.went ?? 0);
          if (!held) console.error(error);
        }
      } catch (error) { console.error(error); }
      card.dataset.state = held ? "held" : "broke";
      outcome.textContent = held ? trick.says : "That should have been refused. Please tell us.";
      button.disabled = false;
    });
  }

  shut();
  pull.disabled = false;
}
