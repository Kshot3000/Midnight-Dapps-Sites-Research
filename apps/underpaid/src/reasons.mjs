// What went wrong, in words.
import { CopyError } from "./keep.mjs";
import { WalletFailure, isStillBusy } from "./patience.mjs";

/** An error whose message is written for the person reading the page. */
export class Expected extends Error {}

const REASONS = [
  [/outside the range/, "That pay is outside the limits this group accepts."],
  [/closed to new people/, "The group closed before you could join."],
  [/invite is not for this group/, "This invite doesn’t open this group. Ask for the link again."],
  [/already spoken up|already added/, "That is already done."],
  [/not the pay you sealed/, "That isn’t the pay you sealed when you joined."],
  [/Insufficient|InsufficientFunds|dust/i, "Your wallet has too little test DUST for the fee. Hold test NIGHT from the Preview faucet and wait for it to make some."],
];
const SAID_NO = ["Rejected", "PermissionRejected"];

export function explain(error) {
  if (error instanceof Expected || error instanceof CopyError) return error.message;
  const codes = [], parts = [];
  let step;
  for (let at = error; at && parts.length < 24; at = at.cause) {
    if (at instanceof WalletFailure) { step = at.step; continue; }
    // Midnight.js says "rejected" about every failure of a wallet or a proof.
    if (at.name === "ProviderFailedError") continue;
    codes.push(at.code);
    parts.push(at.code ?? "", at.reason ?? "", at.message ?? String(at));
  }
  const all = parts.join(" ");
  // After "send" the network may be the one that refused, unless the wallet says it was the person.
  if (codes.some((code) => SAID_NO.includes(code)) || (step && step !== "send" && /Rejected|declined|denied/i.test(all))) return "Your wallet did not go ahead, so nothing was sent.";
  console.warn(error);
  if (step === "fee" && isStillBusy(all)) return "Your wallet is still finishing your last transaction, so nothing was sent. Wait a minute and try again.";
  const known = REASONS.find(([pattern]) => pattern.test(all))?.[1];
  if (known) return known;
  if (step === "proof") return "Your browser couldn’t make the proof, so nothing was sent. Close other tabs or use a current Chrome, Firefox or Safari, then try again.";
  if (step === "fee") return "Your wallet couldn’t add the fee, so nothing was sent. Check that it is unlocked and up to date with Preview, then try again.";
  return "That didn’t go through. Someone may have acted at the same moment, so try again.";
}
