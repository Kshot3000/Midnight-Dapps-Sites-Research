// Keeps the contract's arithmetic off the page's own thread.
import { openPractice } from "./practice.mjs";

let practice;
const jobs = {
  async open(you) {
    practice = await openPractice(you, (record) => postMessage({ record }));
    return practice.text;
  },
  signIn: (answer) => practice.signIn(answer),
  vote: (choice) => practice.vote(choice),
  voteAgain: (choice) => practice.voteAgain(choice),
  count: () => practice.count(),
};
addEventListener("message", async ({ data: { id, job, input } }) => {
  try { postMessage({ id, value: await jobs[job](input) }); } catch (error) { postMessage({ id, error: error.message }); }
});
// Loading the contract takes a moment, and messages sent before that would be lost.
postMessage({ ready: true });
