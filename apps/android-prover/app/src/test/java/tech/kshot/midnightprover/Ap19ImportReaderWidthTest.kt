package tech.kshot.midnightprover

import androidx.compose.ui.unit.dp
import java.io.ByteArrayInputStream
import java.io.InputStream
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CLAUDE-AP-19: pin the previously untested [readNBytesCompat] import
 * reader and [widthClassOf] breakpoints.
 *
 * readNBytesCompat is the enforcement half of the GROK-23 import cap:
 * ProverViewModel.importDocument reads MAX_IMPORT_BYTES + 1 bytes through
 * it and refuses the import when more than MAX_IMPORT_BYTES come back, so
 * the reader's contract — never return more than the limit, return
 * everything up to the limit, accumulate across short reads — is exactly
 * what keeps an oversize or drip-fed shared file from slipping past the
 * cap or being silently truncated into a "valid" import.
 */
class Ap19ImportReaderTest {
    /** A stream that never returns more than [chunk] bytes per read. */
    private class DripFeedStream(private val data: ByteArray, private val chunk: Int) : InputStream() {
        private var pos = 0
        override fun read(): Int = if (pos < data.size) data[pos++].toInt() and 0xFF else -1
        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (pos >= data.size) return -1
            val n = minOf(chunk, len, data.size - pos)
            System.arraycopy(data, pos, b, off, n)
            pos += n
            return n
        }
    }

    @Test fun emptyStreamYieldsNoBytes() {
        val out = ByteArrayInputStream(ByteArray(0)).readNBytesCompat(16)
        assertEquals(0, out.size)
    }

    @Test fun shortStreamIsReturnedWhole() {
        val data = byteArrayOf(1, 2, 3, 4, 5)
        assertArrayEquals(data, ByteArrayInputStream(data).readNBytesCompat(16))
    }

    @Test fun streamExactlyAtLimitIsReturnedWhole() {
        val data = ByteArray(64) { it.toByte() }
        assertArrayEquals(data, ByteArrayInputStream(data).readNBytesCompat(64))
    }

    @Test fun streamOverLimitIsTruncatedToExactlyTheLimit() {
        val data = ByteArray(100) { it.toByte() }
        val out = ByteArrayInputStream(data).readNBytesCompat(64)
        assertEquals(64, out.size)
        assertArrayEquals(data.copyOf(64), out)
    }

    @Test fun dripFedShortReadsAccumulateUpToTheLimit() {
        val data = ByteArray(50) { (it * 3).toByte() }
        val out = DripFeedStream(data, chunk = 1).readNBytesCompat(50)
        assertArrayEquals(data, out)
    }

    @Test fun dripFedStreamStillStopsAtTheLimit() {
        val data = ByteArray(50) { (it * 3).toByte() }
        val out = DripFeedStream(data, chunk = 3).readNBytesCompat(20)
        assertEquals(20, out.size)
        assertArrayEquals(data.copyOf(20), out)
    }

    @Test fun zeroLimitReadsNothing() {
        val out = ByteArrayInputStream(byteArrayOf(9, 9, 9)).readNBytesCompat(0)
        assertEquals(0, out.size)
    }

    @Test fun importCapConstantIsTwoMegabytes() {
        assertEquals(2 * 1024 * 1024, MainActivity.MAX_IMPORT_BYTES)
    }

    @Test fun oversizeImportIsDetectableThroughTheCapPlusOneRead() {
        // importDocument's exact check: read MAX+1, refuse when the result
        // is larger than MAX. An oversize stream must therefore come back
        // with exactly MAX+1 bytes — never fewer (a false pass) and never
        // more (an unbounded read).
        val max = MainActivity.MAX_IMPORT_BYTES
        val out = ByteArrayInputStream(ByteArray(max + 500)).readNBytesCompat(max + 1)
        assertEquals(max + 1, out.size)
        assertTrue(out.size > max)
    }

    @Test fun importExactlyAtTheCapPassesTheSizeCheck() {
        val max = MainActivity.MAX_IMPORT_BYTES
        val out = ByteArrayInputStream(ByteArray(max)).readNBytesCompat(max + 1)
        assertEquals(max, out.size)
    }
}

/**
 * CLAUDE-AP-19: [widthClassOf] drives the navigation-rail vs bottom-bar
 * choice in ProverApp; pin the Material 3 breakpoints (600 / 840 dp) on
 * both sides so a boundary drift can't silently flip the layout class.
 */
class Ap19WidthClassTest {
    @Test fun below600IsCompact() {
        assertEquals(WidthClass.COMPACT, widthClassOf(0.dp))
        assertEquals(WidthClass.COMPACT, widthClassOf(599.dp))
    }

    @Test fun from600To839IsMedium() {
        assertEquals(WidthClass.MEDIUM, widthClassOf(600.dp))
        assertEquals(WidthClass.MEDIUM, widthClassOf(839.dp))
    }

    @Test fun from840IsExpanded() {
        assertEquals(WidthClass.EXPANDED, widthClassOf(840.dp))
        assertEquals(WidthClass.EXPANDED, widthClassOf(1280.dp))
    }
}
