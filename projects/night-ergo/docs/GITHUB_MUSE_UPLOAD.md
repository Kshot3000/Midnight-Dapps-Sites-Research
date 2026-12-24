# GitHub Upload Guide (for Muse Agent)

This archive (`ergo-midnight-bridge.zip`) is structured as a clean, ready-to-push GitHub repository.

## Recommended Repository Metadata
- **Repository Name**: `ergo-midnight-bridge`
- **Description**: `Rosen-architecture cross-chain bridge bringing the Ergo Blockchain onto Cardano's Midnight Privacy Blockchain (shielded zERG & unshielded rsERG).`
- **Visibility**: Public (or Private during initial audit)
- **Suggested Topics**: `ergo`, `ergoscript`, `cardano`, `midnight-network`, `compact-lang`, `zero-knowledge`, `rosen-bridge`, `cross-chain-bridge`, `privacy`, `eutxo`
- **Default Branch**: `main`

## Automated Upload Steps for Muse Agent

```bash
# 1. Unzip into working directory
unzip ergo-midnight-bridge.zip -d ergo-midnight-bridge-workspace
cd ergo-midnight-bridge-workspace/ergo-midnight-bridge

# 2. Verify tests pass before pushing
node --test tests/bridge.e2e.test.mjs

# 3. Initialize Git repository
git init -b main
git add .
git commit -m "feat: initial Ergo <-> Cardano Midnight privacy bridge architecture, contracts, adapters, and E2E test suite"

# 4. Create GitHub repository & push (using GitHub CLI `gh`)
gh repo create ergo-midnight-bridge \
  --public \
  --description "Rosen-architecture cross-chain bridge bringing the Ergo Blockchain onto Cardano's Midnight Privacy Blockchain (shielded zERG & unshielded rsERG)." \
  --source=. \
  --remote=origin \
  --push

# 5. Add repository topics (optional)
gh repo edit \
  --add-topic ergo \
  --add-topic cardano \
  --add-topic midnight-network \
  --add-topic zero-knowledge \
  --add-topic rosen-bridge \
  --add-topic cross-chain-bridge
```

## Post-Upload Checklist
1. Confirm GitHub Actions workflow (`.github/workflows/ci.yml`) runs and passes on `main`.
2. Enable **Private Vulnerability Reporting** under **Settings → Code security and analysis**.
3. Enable branch protection on `main` requiring CI checks to pass before merging PRs.
