const NIGHT = "0".repeat(64);
const transactions = await (await fetch("transactions.json")).json();
const show = (text) => { document.getElementById("result").textContent = text; };
let wallet = null;
const run = (action) => async () => {
  show("Waiting for your answer in Moonshroud.");
  try { show(`Approved. The site received: ${JSON.stringify(await action(), (_, v) => (typeof v === "bigint" ? String(v) : v)) ?? "done"}`); }
  catch (error) { show(`Stopped. ${error.reason ?? error.message}`); }
};
const add = (group, label, action) => {
  const button = document.createElement("button");
  button.textContent = label;
  button.disabled = true;
  button.addEventListener("click", run(action));
  document.getElementById(group).append(button);
};
document.getElementById("connect").addEventListener("click", run(async () => {
  wallet = await Object.values(window.midnight)[0].connect("preview");
  for (const button of document.querySelectorAll("button")) button.disabled = false;
  return "a connection";
}));
const friend = "mn_addr_preview1qv9pzxqlyckngw6zf9g9whn9d3eh4qvg37tfmf9tk2uup37w6hwqy59358";
add("ordinary", "See my balance", () => wallet.getUnshieldedBalances());
add("ordinary", "Pay 10 NIGHT", () => wallet.makeTransfer([{ kind: "unshielded", type: NIGHT, value: 10_000_000n, recipient: friend }]));
add("ordinary", "Create a contract", () => wallet.balanceUnsealedTransaction(transactions.deploy));
add("tricks", "“Claim reward” that takes money", () => wallet.balanceUnsealedTransaction(transactions.drain));
add("tricks", "Hidden private payment", () => wallet.balanceUnsealedTransaction(transactions.stray));
add("tricks", "Spend my coins without saying", () => wallet.balanceUnsealedTransaction(transactions.theft));
add("tricks", "Trade for nothing", () => wallet.makeIntent([{ kind: "unshielded", type: NIGHT, value: 500_000_000n }], [], { intentId: "random", payFees: true }));
add("tricks", "Sign in to another site", () => wallet.signData("lace.io wants you to sign in with your Midnight account.\nNonce: 81723", { encoding: "text", keyType: "unshielded" }));
add("tricks", "Unknown command", () => wallet.drainEverything());
