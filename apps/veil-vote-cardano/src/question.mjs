import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

/** The contract keeps a fingerprint of the question, so nobody can swap the words later. */
export const questionId = (question) => sha256(utf8ToBytes(question));
