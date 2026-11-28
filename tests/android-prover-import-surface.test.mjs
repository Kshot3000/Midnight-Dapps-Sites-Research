import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// GROK-23: the app's import surface. Another app must not be able to point a
// file:// VIEW at the app's own private files, and the off-phone wording must
// not drift back to "cloud" servers (the shipped rule: https only, opt-in).
const root = fileURLToPath(new URL("../", import.meta.url));
const app = "apps/android-prover";
const read = (p) => readFileSync(join(root, p), "utf8");
const manifest = read(join(app, "app/src/main/AndroidManifest.xml"));
const srcDir = join(root, app, "app/src/main/java/tech/kshot/midnightprover");
const kotlin = readdirSync(srcDir).filter((f) => f.endsWith(".kt")).map((f) => [f, readFileSync(join(srcDir, f), "utf8")]);

const viewFilters = [...manifest.matchAll(/<intent-filter>[\s\S]*?<\/intent-filter>/g)]
  .map((m) => m[0])
  .filter((f) => f.includes("android.intent.action.VIEW"));

test("the manifest has VIEW filters, and they are content-only with no BROWSABLE", () => {
  assert.ok(viewFilters.length >= 1, "expected at least one ACTION_VIEW intent-filter");
  for (const f of viewFilters) {
    assert.doesNotMatch(f, /android:scheme="file"/, "a VIEW filter must not accept file://");
    assert.doesNotMatch(f, /category\.BROWSABLE/, "a VIEW filter must not be BROWSABLE");
    assert.match(f, /android:scheme="content"/);
  }
  assert.doesNotMatch(manifest, /android:scheme="file"/);
});

test("the import code refuses anything but content:// before opening a stream", () => {
  const vm = kotlin.find(([f]) => f === "ProverViewModel.kt")[1];
  const fn = vm.slice(vm.indexOf("fun importDocument"), vm.indexOf("openInputStream"));
  assert.match(fn, /isImportableUriScheme\(uri\.scheme\)/);
  assert.match(vm, /fun isImportableUriScheme\(scheme: String\?\): Boolean = scheme\.equals\("content", ignoreCase = true\)/);
});

test("the app's code and READMEs no longer describe an off-phone server as a cloud server", () => {
  for (const [f, text] of kotlin) {
    assert.doesNotMatch(text, /LAN or cloud|LAN\/cloud|in the cloud|\(or cloud\)/i, f + " still says cloud server");
  }
  for (const p of [join(app, "README.md"), join(app, "server-setup/README.md")]) {
    assert.doesNotMatch(read(p), /\(or cloud\)/i, p + " still says cloud server");
  }
});

test("the setup README says the off-phone opt-in lives on the Settings tab", () => {
  const setup = read(join(app, "server-setup/README.md"));
  assert.match(setup, /app's \*\*Settings\*\* tab, turn on \*\*Allow a server off this\s+phone\*\*/);
  assert.doesNotMatch(setup, /\*\*Server\*\* tab, turn on/);
});
