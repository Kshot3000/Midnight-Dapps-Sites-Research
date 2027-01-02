// Writes the latest recorded run into the app's RUNBOOK-LIVE-PREVIEW.md.
// Used by run.mjs, and on its own: node notes.mjs [app ...]
import { readFile, readdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Some apps have two contracts, so the second one's run has a place of its own.
const OTHERS = { payday: { app: "payroll", name: "payday-run", title: "Latest payday run" }, "real-circle": { app: "rosca", name: "real-circle-run", title: "Latest run of a real circle" }, "group-vote": { app: "veil-vote", name: "group-vote-run", title: "Latest run of a real vote" }, "guest-list": { app: "nightpass", name: "guest-list-run", title: "Latest run of a real guest list" }, "real-box": { app: "blackbox", name: "real-box-run", title: "Latest run of a real box" }, "real-consent": { app: "nightward", name: "real-consent-run", title: "Latest run of a real study" }, "funded-auction": { app: "silent-gavel", name: "funded-auction-run", title: "Latest run of an auction with real bids" } };
/** Where a scenario's run is kept, and where it goes in the runbook. */
export function placeOf(scenario) {
  const { app, name, title } = OTHERS[scenario] ?? { app: scenario, name: "last-run", title: "Latest run" };
  const mark = name === "last-run" ? "latest-run" : name;
  return { title, mark, file: `${name}-preview.json`, run: new URL(`../../apps/${app}/live/${name}-preview.json`, import.meta.url), notes: new URL(`../../apps/${app}/RUNBOOK-LIVE-PREVIEW.md`, import.meta.url) };
}

export function describeRun({ date, contracts, steps }, { title, mark, file } = placeOf()) {
  const day = new Date(date).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  const sent = steps.filter(({ transaction }) => transaction);
  const refused = steps.filter((step) => step.refused);
  const result = (step) => step.transaction ? `\`${step.transaction}\`, block ${step.block.toLocaleString("en-US")}`
    : step.refused ? `Refused: "${step.refused}"` : "Read from the public indexer";
  return `<!-- ${mark} -->
## ${title}

On ${day} the contract as it is now ran on the Preview **testnet** with real proofs: ${sent.length} transactions, every circuit called at least once, and ${refused.length} ${refused.length === 1 ? "thing" : "things"} it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [\`${file}\`](live/${file}), and [\`scripts/testnet\`](../../scripts/testnet/README.md) runs them again.

${contracts.length === 1 ? "Contract" : "Contracts"}: ${contracts.map((address) => `\`${address}\``).join(", ")}

| Step | Circuit | Result |
| --- | --- | --- |
${steps.map((step) => `| ${step.what} | ${step.circuit ? `\`${step.circuit}\`` : step.contract ? "New contract" : ""} | ${result(step)} |`).join("\n")}
<!-- /${mark} -->`;
}

export async function writeNotes(scenario) {
  const place = placeOf(scenario), run = JSON.parse(await readFile(place.run, "utf8")), text = await readFile(place.notes, "utf8");
  const start = text.indexOf(`<!-- ${place.mark} -->`), close = `<!-- /${place.mark} -->`, end = text.indexOf(close);
  if (start < 0 || end < start) throw new Error(`The runbook has no place marked ${close} for ${scenario}.`);
  await writeFile(place.notes, text.slice(0, start) + describeRun(run, place) + text.slice(end + close.length));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const apps = process.argv.slice(2);
  for (const app of apps.length ? apps : (await readdir(new URL("apps/", import.meta.url))).map((file) => file.replace(".mjs", ""))) await writeNotes(app);
}
