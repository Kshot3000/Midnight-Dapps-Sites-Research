package tech.kshot.midnightprover

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** GROK-23: another app must not be able to point an import at this app's private files. */
class ImportSchemeTest {
    @Test fun contentUrisAreImportable() {
        assertTrue(isImportableUriScheme("content"))
        assertTrue(isImportableUriScheme("CONTENT"))
    }

    @Test fun fileAndOtherSchemesAreRefused() {
        assertFalse(isImportableUriScheme("file"))
        assertFalse(isImportableUriScheme("FILE"))
        assertFalse(isImportableUriScheme("http"))
        assertFalse(isImportableUriScheme("https"))
        assertFalse(isImportableUriScheme("android.resource"))
        assertFalse(isImportableUriScheme(null))
        assertFalse(isImportableUriScheme(""))
    }
}
