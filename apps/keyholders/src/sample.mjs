// The practice contract: a small counter from the Midnight.js test suite, in an
// old and a newer build (see ../../upgrade-check/fixtures/README.md).
const urls = import.meta.glob("../../upgrade-check/fixtures/midnight-js/*/**/*.{json,verifier}", { query: "?url", import: "default", eager: true });

/** Files shaped like the ones a chosen folder gives. */
export function sampleFiles(version) {
  const prefix = `../../upgrade-check/fixtures/midnight-js/${version === "old" ? "toolchain-0.31.1" : "toolchain-0.38.0-rc.1"}/`;
  return Object.entries(urls).filter(([path]) => path.startsWith(prefix)).map(([path, url]) => ({
    path: `sample/${path.slice(prefix.length)}`,
    bytes: async () => new Uint8Array(await (await fetch(url)).arrayBuffer()),
  }));
}
