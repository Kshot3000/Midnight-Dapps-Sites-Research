// What somebody dishonest can write as a contract's first record: the one on the network, but with the
// roots of another contract's tree mixed in. Its passes are then good here too, and nobody sees them.
import { ChargedState, ContractState, StateValue } from "@midnight-ntwrk/compact-runtime";

const isTree = (item) => item.type() === "array" && item.asArray()[0].type() === "boundedMerkleTree";
const arrayOf = (items) => items.reduce((all, item) => all.arrayPush(item), StateValue.newArray());

/** honest, other: two contracts as readContract gives them. edit: gets [tree, next free place, history] of both, and gives the first back changed. */
export function withTree(honest, other, edit) {
  const items = honest.state.data.state.asArray(), at = items.findIndex(isTree), theirs = other.state.data.state.asArray()[at].asArray(), state = ContractState.deserialize(honest.bytes);
  items[at] = arrayOf(edit(items[at].asArray(), theirs));
  state.data = new ChargedState(arrayOf(items));
  return { ...honest, state, bytes: state.serialize() };
}
/** An empty tree that still takes every root the other one ever had. */
export const remembers = ([tree, free], [, , history]) => [tree, free, history];
/** The same, without the empty root an honest tree starts with, so the count looks right. */
export const swapped = ([tree, free, history], [, , theirs]) => {
  let left = theirs.asMap();
  for (const key of history.asMap().keys()) left = left.remove(key);
  return [tree, free, StateValue.newMap(left)];
};
/** The other tree itself, with its passes in it, said to be empty. */
export const uncounted = ([, free], [tree, , history]) => [tree, free, history];
