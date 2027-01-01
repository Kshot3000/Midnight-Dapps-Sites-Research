// Writes the latest recorded run into the app's RUNBOOK-LIVE-PREVIEW.md.
// Used by run.mjs, and on its own: node notes.mjs [app ...]
import { readFile, readdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const [START, END] = ["<!-- latest-run -->", "<!-- /latest-run -->"];

export function describeRun({ date, contracts, steps }) {
  const day = new Date(date).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  const sent = steps.filter(({ transaction }) => transaction);
  const refused = steps.filter((step) => step.refused);
  const result = (step) => step.transaction ? `\`${step.transaction}\`, block ${step.block.toLocaleString("en-US")}`
    : step.refused ? `Refused: "${step.refused}"` : "Read from the public indexer";
  return `${START}
## Latest run

On ${day} the contract as it is now ran on the Preview **testnet** with real proofs: ${sent.length} transactions, every circuit called at least once, and ${refused.length} ${refused.length === 1 ? "thing" : "things"} it should refuse, refused. A refusal comes from the contract's own rule, checked against the chain's current data before a proof is made, so nothing was sent for it. The people and values are made up, and one test wallet paid for everybody. The same steps are in [\`last-run-preview.json\`](live/last-run-preview.json), and [\`scripts/testnet\`](../../scripts/testnet/README.md) runs them again.

${contracts.length === 1 ? "Contract" : "Contracts"}: ${contracts.map((address) => `\`${address}\``).join(", ")}

| Step | Circuit | Result |
| --- | --- | --- |
${steps.map((step) => `| ${step.what} | ${step.circuit ? `\`${step.circuit}\`` : step.contract ? "New contract" : ""} | ${result(step)} |`).join("\n")}
${END}`;
}

export async function writeNotes(app) {
  const folder = new URL(`../../apps/${app}/`, import.meta.url);
  const run = JSON.parse(await readFile(new URL("live/last-run-preview.json", folder), "utf8"));
  const file = new URL("RUNBOOK-LIVE-PREVIEW.md", folder);
  const text = await readFile(file, "utf8");
  const start = text.indexOf(START), end = text.indexOf(END);
  if (start < 0 || end < start) throw new Error(`${app}/RUNBOOK-LIVE-PREVIEW.md has no place marked ${START} … ${END}.`);
  await writeFile(file, text.slice(0, start) + describeRun(run) + text.slice(end + END.length));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const apps = process.argv.slice(2);
  for (const app of apps.length ? apps : (await readdir(new URL("apps/", import.meta.url))).map((file) => file.replace(".mjs", ""))) await writeNotes(app);
}
