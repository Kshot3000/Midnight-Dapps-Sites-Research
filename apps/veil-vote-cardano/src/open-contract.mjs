// The light contract behind the ballots people start themselves, with the secrets each call asks for.
import { Contract, ledger, pureCircuits } from "../managed/open-ballot/contract/index.js";

const given = (name) => ({ privateState }) => {
  if (privateState[name] === undefined) throw new Error(`${name} is missing.`);
  return [privateState, privateState[name]];
};
export const openContract = new Contract(Object.fromEntries(
  ["invitation", "keeperSecret", "ticketSecret", "ticketWeight", "rollPath", "choice", "locks"].map((name) => [name, given(name)])));
export { ledger as readOpenLedger };
export const { ballotMarker, invitationHash, rollLine, rollNode, signInId, ticketFor } = pureCircuits;
