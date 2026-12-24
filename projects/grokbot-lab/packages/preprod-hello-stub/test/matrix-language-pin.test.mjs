/**
 * Language pin and official version-mismatch sentence.
 * Upstream: https://github.com/midnightntwrk/servicedesk/issues/236
 *
 * Built by @kshot9000 https://x.com/kshot9000
 * Email: @kshot9000
 * Cardano donation: addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v
 * Teams: @midnightntwrk @MidnightNtwrk @midnightfdn @Cardano @InputOutputHK @cardano-foundation
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkLanguagePin, decodeOfficialVersionMismatch, mapMatrixImportPair } from '../src/matrix-language-pin.mjs';

describe('matrix language pin (servicedesk#236)', () => {
  it('rejects the 0.20 floor used by the 0.34.0 reproduction', () => {
    const report = checkLanguagePin('pragma language_version >= 0.20;\nexport circuit c(): [] {}\n');
    assert.equal(report.ok, false);
    assert.match(report.failures.join(' '), /0\.20/);
    assert.equal(report.pins.compactRuntime, '0.16.0');
  });

  it('accepts the official 0.23 floor', () => {
    const report = checkLanguagePin('pragma language_version >= 0.23;\nimport CompactStandardLibrary;\n');
    assert.equal(report.ok, true);
    assert.match(report.credit, /@kshot9000/);
  });

  it('names the official version-mismatch sentence', () => {
    const decoded = decodeOfficialVersionMismatch(
      new Error('version mismatch: compiled code expects 0.19.0, runtime is 0.16.0'),
    );
    assert.equal(decoded.kind, 'official-version-mismatch');
    assert.equal(decoded.expected, '0.19.0');
    assert.equal(decoded.runtime, '0.16.0');
    assert.equal(decoded.ok, false);
  });

  it('notes when deploy construction hid that sentence', () => {
    const decoded = decodeOfficialVersionMismatch(
      new Error("ContractConfigurationError: Failed to configure constructor context with coin public key"),
    );
    assert.equal(decoded.kind, 'opaque-deploy-construction');
    assert.match(decoded.message, /version mismatch/);
  });

  it('maps the four official import pairs from the support matrix', () => {
    const a = mapMatrixImportPair('0.19.0', '0.16.0');
    assert.equal(a.ok, false);
    assert.equal(a.row.toolchain, '0.34.0');
    const b = mapMatrixImportPair('0.20.0', '0.16.0');
    assert.equal(b.row.toolchain, '0.35.0');
    const c = mapMatrixImportPair('0.16.0', '0.19.0');
    assert.equal(c.row.toolchain, '0.31.1');
    const d = mapMatrixImportPair('0.16.0', '0.20.0');
    assert.match(d.message, /runtime is 0\.20\.0/);
    const decoded = decodeOfficialVersionMismatch(
      new Error('Version mismatch: compiled code expects 0.16.0, runtime is 0.20.0'),
    );
    assert.equal(decoded.toolchain, '0.31.1');
    assert.match(decoded.message, /0\.31\.1/);
    assert.match(decoded.credit, /@kshot9000/);
  });
});
