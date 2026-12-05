package tech.kshot.midnightprover

import android.content.pm.ServiceInfo
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * CLAUDE-AP-35: pin the foreground-service type gate that used to live
 * inline in ProveService.startInForeground — typed foreground services
 * arrived in API 29 (Q), so on 29+ the ongoing prove notification
 * declares DATA_SYNC, and below 29 it passes 0 (untyped). These tests
 * keep the extraction behaviour-identical.
 */
class Ap35ForegroundServiceTypeTest {

    @Test fun belowApi29IsUntyped() {
        assertEquals(0, foregroundServiceType(28))
        assertEquals(0, foregroundServiceType(26))
        assertEquals(0, foregroundServiceType(21))
    }

    @Test fun api29IsTheBoundaryAndDeclaresDataSync() {
        // API 29 (Android 10, Q) is the exact boundary where the typed
        // foreground-service overload arrived.
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC, foregroundServiceType(29))
    }

    @Test fun aboveApi29DeclaresDataSync() {
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC, foregroundServiceType(30))
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC, foregroundServiceType(34))
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC, foregroundServiceType(35))
    }

    @Test fun dataSyncIsTheOnlyBitDeclaredOnModernApis() {
        // No other type bit (media playback, location, …) may sneak in:
        // the prove service does exactly one kind of work.
        for (sdk in 29..40) {
            assertEquals("sdk $sdk", ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC, foregroundServiceType(sdk))
        }
    }

    @Test fun everyLegacyApiIsUntyped() {
        for (sdk in 21..28) {
            assertEquals("sdk $sdk", 0, foregroundServiceType(sdk))
        }
    }
}
