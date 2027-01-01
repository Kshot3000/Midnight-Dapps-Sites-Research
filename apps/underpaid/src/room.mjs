// One group, as one person sees it. A backend runs the contract: in memory for
// practice, or through a wallet on the test network.
import { inviteKey, newSeat, randomBytes, readGroup, seatNumber, speakingMark } from "./contract.mjs";
import { cleanGroups, keepGroup, keptGroup, pack, unpack } from "./keep.mjs";
import { CURRENCIES } from "./pay.mjs";
import { fromHex, toHex } from "./hex.mjs";
import { readTotal } from "./total.mjs";

export class Room {
  /** mine: { id, invite, currency, opener?, seat? } with bytes as Uint8Array. */
  constructor(backend, mine, store) {
    Object.assign(this, { backend, mine, store, group: undefined, total: undefined });
  }

  static async open(backend, { lowest, highest, currency }, store) {
    const mine = { id: randomBytes(), invite: randomBytes(), opener: randomBytes(), currency };
    const room = new Room(backend, mine, store);
    room.save(); // Before sending, so a closed tab does not lose the opener's secret.
    // Kept even if this fails: the group may reach the network after all.
    await room.#send("openGroup", { opener: mine.opener }, [inviteKey(mine.invite), BigInt(lowest), BigInt(highest)], Boolean);
    return room;
  }

  get number() { return this.group && this.mine.seat ? seatNumber(this.group, this.mine.seat) : -1; }
  get isOpener() { return Boolean(this.mine.opener); }
  get full() { return this.group.stage !== "seating" && this.group.added === this.group.seats.length; }

  /** done(group, state): whether the group, as anyone can read it, shows that this step happened. */
  #send(circuit, secrets, args, done) {
    const landed = (state) => { const group = readGroup(state, this.mine.id); return Boolean(group) && done(group, state); };
    return this.backend.call(circuit, secrets, [this.mine.id, ...args], landed);
  }

  async refresh() {
    const group = readGroup(await this.backend.ledger(), this.mine.id);
    if (!group) return this.group;
    this.group = group;
    if (this.full) this.total ??= await readTotal(group);
    return group;
  }

  async join(pay) {
    // An earlier try may have gone through after all. Never lose that seat's secret.
    await this.refresh();
    if (this.number >= 0) return;
    if (this.mine.seat?.pay !== BigInt(pay)) this.mine.seat = newSeat(pay);
    this.save();
    await this.#send("join", { invite: this.mine.invite, seat: this.mine.seat }, [], (group) => seatNumber(group, this.mine.seat) >= 0);
  }
  close() { return this.#send("closeSeats", { opener: this.mine.opener }, [], ({ stage }) => stage !== "seating"); }
  add() {
    const { number } = this;
    return this.#send("addPay", { seat: this.mine.seat }, [BigInt(number)], ({ seats }) => seats[number].added);
  }
  async speakUp(percent) {
    await this.refresh();
    if (this.group.stage === "adding") await this.#send("openTotal", {}, [BigInt(this.total)], ({ stage }) => stage === "done");
    const mark = speakingMark(this.mine.seat.secret, this.mine.id, BigInt(percent));
    await this.#send("speakUp", { seat: this.mine.seat }, [BigInt(percent)], (_, { usedMarks }) => usedMarks.member(mark));
    (this.mine.spoke ??= []).push(percent);
    this.save();
  }

  save() {
    if (this.store) keepGroup(this.store, toHex(this.mine.id), pack({ ...this.mine, at: this.mine.at ??= Date.now() }));
  }
}

/** The link's part after #. Browsers never send it to a server. */
export const inviteHash = ({ id, invite, currency }) => `#group=${toHex(id)}&invite=${toHex(invite)}&money=${currency}`;

export function readInvite(hash) {
  const parts = new URLSearchParams(hash.replace(/^#/, ""));
  const [id, invite, currency] = ["group", "invite", "money"].map((name) => parts.get(name) ?? "");
  if (!/^[0-9a-f]{64}$/.test(id) || !/^[0-9a-f]{64}$/.test(invite) || !CURRENCIES.includes(currency)) return undefined;
  return { id: fromHex(id), invite: fromHex(invite), currency };
}

/** What this browser kept about a group: your seat, your pay and the opener's secret. */
export function recall(invited, store) {
  const id = toHex(invited.id);
  let kept;
  try { kept = cleanGroups({ [id]: JSON.parse(keptGroup(store, id)) })[id]; } catch { /* damaged, so start fresh */ }
  return { ...(kept && unpack(id, kept)), ...invited };
}
