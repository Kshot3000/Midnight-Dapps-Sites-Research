// Copies Kshot3000's other Midnight repositories into projects/<slug>/, from
// projects/sources.json. The original repositories are only read.
//
//   node scripts/import-projects.mjs            copy every project at its pinned commit
//   node scripts/import-projects.mjs <slug>...  copy only these
//   add --latest to move the pins to each repository's newest commit
//
// Three edits are made to the copies, to keep this repository's rules: the
// owner's full name becomes "kshot", personal email becomes "@kshot9000", and
// home folder names in recorded paths become "user".
// CNAME is left out: only the original repository serves that domain. Copied
// .github/ folders are inert here, since GitHub reads them at the root only.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifestPath = join(root, "projects/sources.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const args = process.argv.slice(2);
const latest = args.includes("--latest");
const wanted = args.filter((a) => !a.startsWith("--"));
const unknown = wanted.filter((slug) => !manifest.imported.some((p) => p.slug === slug));
if (unknown.length) throw new Error(`not in projects/sources.json: ${unknown.join(", ")}`);

const SKIP = /^CNAME$/;
const git = (cwd, ...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...a], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });

function clean(buffer) {
  if (buffer.includes(0)) return buffer; // binary
  const text = buffer.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(buffer)) return buffer;
  return text
    .replace(/Kyle\s+Cox/gi, "kshot")
    .replace(/kshot9000@gmail\.com/gi, "@kshot9000")
    .replace(/([\\/]Users[\\/]+)\w+/g, "$1user");
}

for (const project of manifest.imported) {
  if (wanted.length && !wanted.includes(project.slug)) continue;
  const work = mkdtempSync(join(tmpdir(), "import-"));
  try {
    git(work, "init", "-q");
    const ref = latest || !project.commit ? "HEAD" : project.commit;
    git(work, "fetch", "-q", "--depth", "1", `https://github.com/Kshot3000/${project.repo}`, ref);
    git(work, "checkout", "-q", "FETCH_HEAD");
    project.commit = git(work, "rev-parse", "HEAD").trim();
    const files = git(work, "ls-files", "-z", "--", ...(project.paths ?? ["."])).split("\0").filter((f) => f && !SKIP.test(f));
    const dest = join(root, "projects", project.slug);
    if (existsSync(dest)) rmSync(dest, { recursive: true });
    for (const file of files) {
      const to = join(dest, file);
      mkdirSync(dirname(to), { recursive: true });
      cpSync(join(work, file), to); // keeps the executable bit
      const before = readFileSync(to);
      const after = clean(before);
      if (after !== before) writeFileSync(to, after);
    }
    console.log(`${project.slug}: ${files.length} files from ${project.repo}@${project.commit.slice(0, 7)}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
