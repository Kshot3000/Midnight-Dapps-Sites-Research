// Checks the test network count away from the page's own thread. The list alone
// takes tens of thousands of hashes.
import run from "../live/last-run-preview.json";
import snapshotUrl from "../data/preprod-333.json?url";
import { readLedger } from "./chain.mjs";
import { ballotsAddUp, listMatches, practiceLines, totalsFit } from "./check.mjs";

let state;
const jobs = {
  async check() {
    state = await readLedger(run.address);
    if (!state.result.is_some) throw new Error("This vote has no result yet.");
    postMessage({ step: "ballots", ok: ballotsAddUp(state) });
    postMessage({ step: "totals", ok: totalsFit(state) });
    const response = await fetch(snapshotUrl);
    if (!response.ok) throw new Error("The list of wallets could not be loaded.");
    const { accounts } = await response.json();
    let shown = 0;
    const ok = listMatches(state, [...accounts, ...practiceLines(run.practiceVoters)], (share) => {
      const percent = Math.floor(share * 100);
      if (percent > shown) postMessage({ step: "list", percent: shown = percent });
    });
    postMessage({ step: "list", ok });
  },
  /** The same check on a result that is off by one. Only this page's copy changes. */
  wrong() {
    const totals = { ...state.result.value, no: state.result.value.no + 1n };
    postMessage({ step: "wrong", ok: totalsFit(state, totals), no: totals.no });
  },
};
addEventListener("message", async ({ data: { job } }) => {
  try { await jobs[job](); } catch (error) { postMessage({ error: error.message }); }
});
postMessage({ ready: true });
