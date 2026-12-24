# Contributing to `ergo-midnight-bridge`

We welcome contributions to the Ergo ↔ Cardano Midnight Privacy Bridge across ErgoScript contracts, Midnight Compact circuits, Watcher/Guard services, and security auditing.

## Development Workflow
1. Fork the repository and create a feature branch (`git checkout -b feat/midnight-zerg-relay`).
2. Run the end-to-end cryptographic test suite locally before committing:
   ```bash
   node --test tests/bridge.e2e.test.mjs
   ```
3. Ensure any Compact contract changes compile cleanly against `pragma language_version 0.27` and regenerate ZK artifacts cleanly.
4. Ensure any ErgoScript changes preserve register compatibility (`R4`, `R5`, `R6`, `R7`) documented in `docs/PROTOCOL_SPEC.md`.
5. Open a Pull Request describing the motivation, security implications, and test coverage.

## Security Disclosures
Cross-chain bridges secure real user funds. **Do not open public GitHub issues for suspected vulnerabilities** in ErgoScript lock contracts, Compact ZK circuits, Guard quorum signing, or replay-protection logic. Instead, use GitHub Private Vulnerability Reporting (Security Advisories) on the repository.
