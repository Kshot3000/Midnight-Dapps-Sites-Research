#!/usr/bin/env bash
set -euo pipefail

# GitHub-hosted Ubuntu x64. Use the release asset directly because the version
# is pinned and the Compact CLI's release discovery can hit GitHub API limits.
# With "0.37.0" it leaves PATH alone and puts that compiler's path in COMPACTC_037.
version="${1:-0.36.1}"
asset="compactc_v${version}_x86_64-unknown-linux-musl.zip"
case "$version" in
  0.36.1) sha256="9d5fedfec9ae775a1e47d5c6f785130b314c1c5c52cd1a4eb9fc56d1fc61d23a" ;;
  0.37.0) sha256="883166d4f9aff4eca22173728335d6697dc5ff00ca447892905b57d903391f27" ;;
  *) echo "No checksum on record for compactc $version" >&2; exit 2 ;;
esac
install_dir="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/midnight-compact.XXXXXXXX")"
archive="${install_dir}/${asset}"

curl --fail --location --silent --show-error --retry 3 --max-time 120 \
  "https://github.com/midnightntwrk/compact/releases/download/compactc-v${version}/${asset}" \
  --output "$archive"
printf '%s  %s\n' "$sha256" "$archive" | sha256sum --check
unzip -q "$archive" -d "$install_dir"
"$install_dir/compactc" --version
if [ "$version" = 0.37.0 ]; then
  printf 'COMPACTC_037=%s\n' "$install_dir/compactc" >> "$GITHUB_ENV"
else
  printf '%s\n' "$install_dir" >> "$GITHUB_PATH"
fi
