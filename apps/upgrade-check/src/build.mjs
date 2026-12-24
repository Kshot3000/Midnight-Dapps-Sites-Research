// Reads the folder that `compact compile` writes and keeps only what an
// upgrade depends on: each circuit's verifier key, its ZKIR, and the shape
// of the public ledger state.

const MAX_FILE = 5_000_000;
const WANTED = /(?:^|\/)(compiler\/contract-(?:info|manifest)\.json|keys\/[^/]+\.verifier|zkir\/[^/]+\.b?zkir)$/;

export class BuildError extends Error {}

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The version tag at the front of a serialized key, such as "verifier-key[v7]". */
export function keyTag(bytes) {
  const head = String.fromCharCode(...bytes.subarray(0, 64));
  return head.match(/^midnight:([a-z-]+\[v\d+\]):/)?.[1] ?? null;
}

function parseJson(text, path) {
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch { /* reported below */ }
  throw new BuildError(`${path} is not valid JSON.`);
}

/**
 * @param {Array<{path: string, size?: number, bytes: () => Promise<Uint8Array>}>} files
 *   Every file in the folder. Only the small ones this tool needs are read,
 *   so prover keys are never loaded.
 */
export async function readBuild(files) {
  const found = new Map();
  let root;
  for (const file of files) {
    const path = file.path.replaceAll("\\", "/").replace(/^\.\//, "");
    const bare = path.match(/(?:^|\/)contract-manifest\.json$/) && files.length === 1;
    const relative = bare ? "compiler/contract-manifest.json" : path.match(WANTED)?.[1];
    if (!relative) continue;
    const prefix = bare ? "" : path.slice(0, path.length - relative.length);
    if (root !== undefined && prefix !== root) {
      throw new BuildError("That folder holds more than one compiled contract. Choose the folder of a single contract, the one with compiler, keys and zkir inside.");
    }
    root = prefix;
    if (file.size > MAX_FILE) throw new BuildError(`${relative} is larger than expected for a compiled contract.`);
    found.set(relative, file);
  }
  const text = async (path) => found.has(path) ? new TextDecoder().decode(await found.get(path).bytes()) : null;
  const infoText = await text("compiler/contract-info.json");
  const manifestText = await text("compiler/contract-manifest.json");
  if (infoText === null && manifestText === null) {
    throw new BuildError("No compiled contract found. Choose the output folder of compact compile, the one with a compiler folder inside.");
  }
  const info = infoText === null ? null : parseJson(infoText, "contract-info.json");
  const manifest = manifestText === null ? null : parseJson(manifestText, "contract-manifest.json");
  const about = info ?? manifest;

  const circuits = {};
  const circuit = (name) => (circuits[name] ??= { keyHash: null, keyTag: null, zkir: {} });
  if (info) {
    if (!Array.isArray(info.circuits)) throw new BuildError("contract-info.json lists no circuits.");
    for (const { name, proof, pure } of info.circuits) if (proof ?? !pure) circuit(name);
  }

  const problems = [];
  const record = (path, hash) => {
    const [, folder, name, extension] = path.match(/^(keys|zkir)\/(.+)\.([^.]+)$/) ?? [];
    if (!folder || (info && !Object.hasOwn(circuits, name))) return;
    if (extension === "verifier") circuit(name).keyHash = hash;
    if (folder === "zkir") circuit(name).zkir[extension] = hash;
  };
  for (const folder of ["keys", "zkir"]) {
    for (const [name, entry] of Object.entries(manifest?.[folder] ?? {})) {
      if (entry?.type === "file" && typeof entry.hash === "string") record(`${folder}/${name}`, entry.hash.toLowerCase());
    }
  }
  for (const [path, file] of found) {
    if (path.startsWith("compiler/")) continue;
    const bytes = await file.bytes();
    const [folder, name] = path.split("/");
    // An interrupted compile leaves empty key files behind.
    if (bytes.length === 0) {
      problems.push(`${path} is empty. The compile probably stopped early, so run it again.`);
      continue;
    }
    const hash = await sha256(bytes);
    const promised = manifest?.[folder]?.[name]?.hash?.toLowerCase();
    if (manifest && promised !== hash) {
      problems.push(promised
        ? `${path} does not match contract-manifest.json. The folder mixes files from different compiles.`
        : `${path} is not listed in contract-manifest.json. The folder mixes files from different compiles.`);
    }
    record(path, hash);
    const circuitName = name.replace(/\.verifier$/, "");
    if (folder === "keys" && Object.hasOwn(circuits, circuitName)) circuits[circuitName].keyTag = keyTag(bytes);
  }

  return {
    compiler: String(about["compiler-version"] ?? "unknown"),
    language: String(about["language-version"] ?? "unknown"),
    runtime: String(about["runtime-version"] ?? "unknown"),
    circuits,
    ledger: Array.isArray(info?.ledger) ? info.ledger : null,
    problems,
  };
}
