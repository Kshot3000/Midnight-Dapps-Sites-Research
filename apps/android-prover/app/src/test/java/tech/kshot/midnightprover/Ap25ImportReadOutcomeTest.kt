package tech.kshot.midnightprover

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

/**
 * CLAUDE-AP-25: pin the import-read outcome decision that used to live
 * inline in ProverViewModel.importDocument — a failed read is "couldn't
 * read" (and wins over the no-bytes case, since a failed read also has
 * no bytes), an empty stream is "couldn't open", a read past the 2 MB
 * import cap is refused with the cap named, and a read at or under the
 * cap is imported byte for byte. The extraction is behaviour-identical;
 * these tests keep it that way.
 */
class Ap25ImportReadOutcomeTest {

    @Test fun failedReadReportsCouldntRead() {
        val outcome = importReadOutcome(Result.failure(IOException("boom")), "a shared file")
        assertEquals(ImportReadOutcome.Failed("Couldn't read a shared file."), outcome)
    }

    @Test fun failedReadWinsOverTheNoBytesCase() {
        // A failed Result's getOrNull() is null too; the read failure
        // must be reported, not the "couldn't open" message.
        val outcome = importReadOutcome(Result.failure<ByteArray?>(IllegalStateException()), "an opened file")
        assertEquals(ImportReadOutcome.Failed("Couldn't read an opened file."), outcome)
    }

    @Test fun nullStreamReportsCouldntOpen() {
        val outcome = importReadOutcome(Result.success(null), "a shared file")
        assertEquals(ImportReadOutcome.Failed("Couldn't open a shared file."), outcome)
    }

    @Test fun oversizeReadIsRefusedWithTheCapNamed() {
        val big = ByteArray(MainActivity.MAX_IMPORT_BYTES + 1)
        val outcome = importReadOutcome(Result.success(big), "an opened file")
        assertEquals(
            ImportReadOutcome.Failed("That file from an opened file is larger than 2 MB, so it wasn't imported."),
            outcome
        )
    }

    @Test fun readAtExactlyTheCapIsImported() {
        val atCap = ByteArray(MainActivity.MAX_IMPORT_BYTES) { (it % 251).toByte() }
        val outcome = importReadOutcome(Result.success(atCap), "a shared file")
        assertTrue(outcome is ImportReadOutcome.Ready)
        assertArrayEquals(atCap, (outcome as ImportReadOutcome.Ready).bytes)
    }

    @Test fun smallReadIsImportedByteForByte() {
        val bytes = Fixtures.dustSpend
        val outcome = importReadOutcome(Result.success(bytes), "the bundled sample")
        assertTrue(outcome is ImportReadOutcome.Ready)
        assertArrayEquals(bytes, (outcome as ImportReadOutcome.Ready).bytes)
    }

    @Test fun emptyReadIsImportedAsEmpty() {
        // Zero bytes is a successful read, not "couldn't open": it flows
        // on to the payload decision, which reports it unusable.
        val outcome = importReadOutcome(Result.success(ByteArray(0)), "a shared file")
        assertTrue(outcome is ImportReadOutcome.Ready)
        assertEquals(0, (outcome as ImportReadOutcome.Ready).bytes.size)
    }
}
