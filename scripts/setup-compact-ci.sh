#!/usr/bin/env bash
set -euo pipefail

# GitHub-hosted Ubuntu x64. Use the release asset directly because the version
# is pinned and the Compact CLI's release discovery can hit GitHub API limits.
version=0.36.1
asset="compactc_v${version}_x86_64-unknown-linux-musl.zip"
sha256="9d5fedfec9ae775a1e47d5c6f785130b314c1c5c52cd1a4eb9fc56d1fc61d23a"
install_dir="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/midnight-compact.XXXXXXXX")"
archive="${install_dir}/${asset}"

curl --fail --location --silent --show-error --retry 3 --max-time 120 \
  "https://github.com/midnightntwrk/compact/releases/download/compactc-v${version}/${asset}" \
  --output "$archive"
printf '%s  %s\n' "$sha256" "$archive" | sha256sum --check
unzip -q "$archive" -d "$install_dir"
"$install_dir/compactc" --version
printf '%s\n' "$install_dir" >> "$GITHUB_PATH"
