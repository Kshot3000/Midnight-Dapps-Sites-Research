// One group, as one person sees it. A backend runs the contract: in memory for
// practice, or through a wallet on the test network.
import { inviteKey, newSeat, randomBytes, readGroup, seatNumber } from "./contract.mjs";
import { CURRENCIES } from "./pay.mjs";
import { fromHex, toHex } from "./hex.mjs";
import { readTotal } from "./total.mjs";

const KEY = (id) => `underpaid:${id}`;

export class Room {
  /** mine: { id, invite, currency, opener?, seat? } with bytes as Uint8Array. */
  constructor(backend, mine, store) {
    Object.assign(this, { backend, mine, store, group: undefined, total: undefined });
  }

  static async open(backend, { lowest, highest, currency }, store) {
    const mine = { id: randomBytes(), invite: randomBytes(), opener: randomBytes(), currency };
    const room = new Room(backend, mine, store);
    room.save(); // Before sending, so a closed tab does not lose the opener's secret.
    try { await backend.call("openGroup", { opener: mine.opener }, mine.id, inviteKey(mine.invite), BigInt(lowest), BigInt(highest)); } catch (error) {
      store?.removeItem(KEY(toHex(mine.id)));
      throw error;
    }
    return room;
  }

  get number() { return this.group && this.mine.seat ? seatNumber(this.group, this.mine.seat) : -1; }
  get isOpener() { return Boolean(this.mine.opener); }
  get full() { return this.group.stage !== "seating" && this.group.added === this.group.seats.length; }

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
    await this.backend.call("join", { invite: this.mine.invite, seat: this.mine.seat }, this.mine.id);
  }
  close() { return this.backend.call("closeSeats", { opener: this.mine.opener }, this.mine.id); }
  add() { return this.backend.call("addPay", { seat: this.mine.seat }, this.mine.id, BigInt(this.number)); }
  async speakUp(percent) {
    await this.refresh();
    if (this.group.stage === "adding") await this.backend.call("openTotal", {}, this.mine.id, BigInt(this.total));
    await this.backend.call("speakUp", { seat: this.mine.seat }, this.mine.id, BigInt(percent));
    (this.mine.spoke ??= []).push(percent);
    this.save();
  }

  save() {
    const { id, invite, opener, seat, currency, spoke } = this.mine;
    this.store?.setItem(KEY(toHex(id)), JSON.stringify({
      invite: toHex(invite), currency, spoke, ...(opener && { opener: toHex(opener) }),
      ...(seat && { seat: { secret: toHex(seat.secret), scalar: String(seat.scalar), pay: String(seat.pay) } }),
    }));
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
  let kept;
  try { kept = JSON.parse(store.getItem(KEY(toHex(invited.id)))); } catch { /* damaged, so start fresh */ }
  if (!kept) return { ...invited };
  const seat = kept.seat && { secret: fromHex(kept.seat.secret), scalar: BigInt(kept.seat.scalar), pay: BigInt(kept.seat.pay) };
  return { ...invited, spoke: kept.spoke, ...(kept.opener && { opener: fromHex(kept.opener) }), ...(seat && { seat }) };
}
