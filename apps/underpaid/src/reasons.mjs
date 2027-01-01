// What went wrong, in words for the person at the page.
import { CopyError } from "./keep.mjs";

/** An error whose message is written for the person reading the page. */
export class Expected extends Error {}

// 1AM refuses a new transaction while its last one is settling.
const STILL_BUSY = /already pending|isn['’]t spendable yet/i;
const NO_FUNDS = /insufficient|not enough|\bdust\b/i;
const SAID_NO = /\b(rejected|declined|denied|cancell?ed)\b/i;
/** The codes of Midnight's DApp Connector for a person who said no. */
export const SAID_NO_CODES = ["Rejected", "PermissionRejected"];

const answer = (error) => [error?.reason, error?.message ?? (typeof error === "string" ? error : "")].filter(Boolean).join(" ");
export const isStillBusy = (error) => STILL_BUSY.test(answer(error));

/**
 * What a wallet answered instead of doing what it was asked.
 * step: "connect", "fee" (nothing has been sent) or "send" (it may have been).
 */
export class WalletFailure extends Error {
  constructor(step, cause) {
    super(answer(cause) || "The wallet gave no reason.", { cause });
    this.name = "WalletFailure";
    this.step = step;
    this.code = cause?.code;
  }
  get disconnected() { return this.code === "Disconnected"; }
}

function walletWords({ step, code, disconnected, message }) {
  const unsent = step === "connect" ? "" : ", so nothing was sent";
  if (SAID_NO_CODES.includes(code)) return step === "connect" ? "Your wallet did not connect. Allow this page in the wallet, then try again." : `Your wallet did not go ahead${unsent}.`;
  if (step === "send") return `${disconnected ? "Your wallet disconnected while it was sending this." : "Your wallet could not confirm that it sent this."} If it went through, it shows here within a few minutes. If not, ${disconnected ? "connect again and retry" : "try again"}.`;
  if (disconnected) return `Your wallet disconnected${unsent}. Connect it again.`;
  if (step === "connect" && /pending/i.test(message)) return "Your wallet already has a request open. Unlock it, answer that request, then try again.";
  if (step === "connect") return SAID_NO.test(message) ? "Your wallet did not connect. Allow this page in the wallet, then try again." : "Your wallet could not connect. Check that it is unlocked and set to Preview, the test network, then try again.";
  if (STILL_BUSY.test(message)) return "Your wallet is still finishing your last transaction, so nothing was sent. Wait a minute and try again.";
  if (NO_FUNDS.test(message)) return "Your wallet has too little test DUST for the fee, so nothing was sent. In Lace, get free test NIGHT, turn on DUST generation and give it some minutes. 1AM pays the test fees for you.";
  if (SAID_NO.test(message)) return "Your wallet did not go ahead, so nothing was sent.";
  return "Your wallet could not add the fee, so nothing was sent. Check that it is unlocked, set to Preview and up to date, then try again.";
}

const REASONS = [
  [/outside the range/, "That pay is outside the limits this group accepts."],
  [/closed to new people/, "The group closed before you could join."],
  [/group is full/, "This group is full. It holds 100 people."],
  [/invite is not for this group/, "This invite doesn’t open this group. Ask for the link again."],
  [/already spoken up|already added/, "That is already done."],
  [/not the pay you sealed/, "That isn’t the pay you sealed when you joined."],
];

export function explain(error) {
  if (error instanceof Expected || error instanceof CopyError) return error.message;
  console.warn(error);
  if (error instanceof WalletFailure) return walletWords(error);
  const message = String(error?.message ?? error);
  return REASONS.find(([pattern]) => pattern.test(message))?.[1] ?? message.replace(/^failed assert: /, "").replace(/([^.!?])$/, "$1.");
}
