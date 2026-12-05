package tech.kshot.midnightprover

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-39: pin the incoming-intent import decision that used to
 * live inline in MainActivity.handleIntent — shared text wins on a
 * SEND intent, then the SEND stream, then a VIEW intent's data URI,
 * and everything else imports nothing. This is the front door of the
 * GROK-23 import surface: what another app can hand this app is
 * decided here, before importDocument's content://-only refusal.
 */
class Ap39IncomingImportTest {

    @Test fun sendWithTextImportsTheText() {
        assertEquals(
            IncomingImport.TEXT,
            incomingImport(Intent.ACTION_SEND, hasText = true, hasStream = false, hasData = false)
        )
    }

    @Test fun sendTextWinsOverStreamAndData() {
        // Pre-extraction: the text branch returned before the stream
        // was ever read, and a SEND intent's data URI was never used.
        assertEquals(
            IncomingImport.TEXT,
            incomingImport(Intent.ACTION_SEND, hasText = true, hasStream = true, hasData = true)
        )
    }

    @Test fun sendWithoutTextImportsTheStream() {
        assertEquals(
            IncomingImport.STREAM,
            incomingImport(Intent.ACTION_SEND, hasText = false, hasStream = true, hasData = false)
        )
    }

    @Test fun sendStreamWinsOverData() {
        assertEquals(
            IncomingImport.STREAM,
            incomingImport(Intent.ACTION_SEND, hasText = false, hasStream = true, hasData = true)
        )
    }

    @Test fun sendWithNothingImportsNothing() {
        assertEquals(
            IncomingImport.NONE,
            incomingImport(Intent.ACTION_SEND, hasText = false, hasStream = false, hasData = false)
        )
        // A SEND intent's data URI alone is not an import route.
        assertEquals(
            IncomingImport.NONE,
            incomingImport(Intent.ACTION_SEND, hasText = false, hasStream = false, hasData = true)
        )
    }

    @Test fun viewWithDataImportsTheData() {
        assertEquals(
            IncomingImport.VIEW_DATA,
            incomingImport(Intent.ACTION_VIEW, hasText = false, hasStream = false, hasData = true)
        )
    }

    @Test fun viewIgnoresTextAndStreamExtras() {
        // Pre-extraction: the VIEW branch read only intent.data.
        assertEquals(
            IncomingImport.VIEW_DATA,
            incomingImport(Intent.ACTION_VIEW, hasText = true, hasStream = true, hasData = true)
        )
        assertEquals(
            IncomingImport.NONE,
            incomingImport(Intent.ACTION_VIEW, hasText = true, hasStream = true, hasData = false)
        )
    }

    @Test fun otherActionsImportNothing() {
        for (action in listOf(Intent.ACTION_MAIN, Intent.ACTION_EDIT, "com.example.CUSTOM")) {
            assertEquals(
                IncomingImport.NONE,
                incomingImport(action, hasText = true, hasStream = true, hasData = true)
            )
        }
    }

    @Test fun nullActionImportsNothing() {
        assertEquals(
            IncomingImport.NONE,
            incomingImport(null, hasText = true, hasStream = true, hasData = true)
        )
    }

    @Test fun actionMatchingIsExact() {
        // Intent actions are exact strings: a differently-cased or
        // suffixed lookalike must not open an import route.
        assertEquals(
            IncomingImport.NONE,
            incomingImport("android.intent.action.send", hasText = true, hasStream = false, hasData = false)
        )
        assertEquals(
            IncomingImport.NONE,
            incomingImport(Intent.ACTION_SEND + "_MULTIPLE", hasText = true, hasStream = false, hasData = false)
        )
    }
}
