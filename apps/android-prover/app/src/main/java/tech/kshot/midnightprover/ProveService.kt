package tech.kshot.midnightprover

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * Foreground service that keeps the app alive while a proof runs (Android
 * 14/15 restrict background work, and the HTTP request to the proof server
 * must stay open). It shows an ongoing notification with a live timer and a
 * Cancel action, then a completion notification, and stops itself.
 */
class ProveService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var wakeLock: PowerManager.WakeLock? = null
    private var watchJob: kotlinx.coroutines.Job? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val app = application as ProverApplication
        val session = app.engine.session.value
        when (proveServiceStartDecision(intent?.action, session.isRunning)) {
            ProveServiceStartDecision.CANCEL -> {
                app.engine.cancel()
                return START_NOT_STICKY
            }
            ProveServiceStartDecision.STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ProveServiceStartDecision.RUN -> Unit
        }
        startInForeground(ongoing(session))
        acquireWakeLock(app.store.loadSettings().proveTimeoutMinutes)
        if (watchJob?.isActive != true) {
            watchJob = scope.launch {
                val done = app.engine.session.first { !it.isRunning }
                notifyFinished(done)
                releaseWakeLock()
                ServiceCompat.stopForeground(this@ProveService, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }
        return START_NOT_STICKY
    }

    private fun startInForeground(n: Notification) {
        ServiceCompat.startForeground(this, ONGOING_ID, n, foregroundServiceType(Build.VERSION.SDK_INT))
    }

    private fun ongoing(s: ProveSession): Notification {
        val cancel = PendingIntent.getService(
            this, 1, Intent(this, ProveService::class.java).setAction(ACTION_CANCEL),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val (title, text) = ongoingNotificationText(s)
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_popup_sync)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setUsesChronometer(true)
            .setWhen(ongoingNotificationWhen(s.startedAtMillis, System.currentTimeMillis()))
            .setProgress(0, 0, true)
            .setContentIntent(openApp())
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, Copy.CANCEL, cancel)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .build()
    }

    private fun notifyFinished(s: ProveSession) {
        val (title, text) = finishedNotificationText(s) ?: return
        val n = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(finishedNotificationIcon(s.state))
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(openApp())
            .build()
        val granted = androidx.core.content.ContextCompat.checkSelfPermission(
            this, android.Manifest.permission.POST_NOTIFICATIONS
        ) == android.content.pm.PackageManager.PERMISSION_GRANTED
        if (canPostCompletionNotification(Build.VERSION.SDK_INT, granted)) {
            runCatching { NotificationManagerCompat.from(this).notify(DONE_ID, n) }
        }
    }

    private fun openApp(): PendingIntent = PendingIntent.getActivity(
        this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun acquireWakeLock(timeoutMinutes: Int) {
        if (wakeLock?.isHeld == true) return
        releaseWakeLock()
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MidnightProver:prove").apply {
            setReferenceCounted(false)
            acquire(wakeLockTimeoutMs(timeoutMinutes))
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }

    override fun onDestroy() {
        releaseWakeLock()
        scope.cancel()
        super.onDestroy()
    }

    companion object {
        const val CHANNEL_ID = "proving"
        const val ACTION_CANCEL = "tech.kshot.midnightprover.CANCEL"
        private const val ONGOING_ID = 6300
        private const val DONE_ID = 6301

        fun createChannel(context: Context) {
            val ch = NotificationChannel(CHANNEL_ID, "Proof jobs", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Progress and results of proofs"
            }
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }

        /** Starts the foreground service; falls back silently (the engine still runs) if Android refuses. */
        fun start(context: Context) {
            runCatching {
                ContextCompat.startForegroundService(context, Intent(context, ProveService::class.java))
            }
        }
    }
}

/**
 * What the completion notification says for a finished session, as
 * (title, text) — or null when no notification may be posted at all.
 * A user-cancelled job stays silent: the user already knows, and the
 * pre-extraction code returned early for exactly this case. Every other
 * terminal state speaks: DONE with its duration and proof size, anything
 * else with the stored failure's title/message, falling back to a generic
 * "Proof failed" title and an empty body when no failure was recorded.
 * Pure so the JVM tests can pin it (CLAUDE-AP-22).
 */
/**
 * What the ongoing (in-progress) notification says for a running session,
 * as (title, text). The title names the proof server's host, parsed from
 * the session's server URL; an unparseable URL or one with no host falls
 * back to a generic "proof server". The body names the payload's circuit
 * key location when the payload carries one, and falls back to a generic
 * "proving payload" when there is no payload (or none can be read from
 * it). Pure so the JVM tests can pin it (CLAUDE-AP-23).
 */
internal fun ongoingNotificationText(s: ProveSession): Pair<String, String> {
    val circuit = s.info?.keyLocation ?: "proving payload"
    val host = runCatching { java.net.URI(s.serverUrl).host }.getOrNull() ?: "proof server"
    return Copy.notificationTitle(host) to "$circuit · keep the proof server running"
}

/**
 * How long the prove wake lock is held, in the pre-extraction form:
 * the prove timeout converted to milliseconds, plus a fixed 30-second
 * grace so the lock outlives the HTTP wait it protects — a lock that
 * expired exactly with the read timeout could let the device sleep in
 * the gap between the proof returning and the completion notification
 * posting. The conversion does not clamp: clamping happens when the
 * timeout choice is made ([clampedProveTimeoutMinutes], CLAUDE-AP-30),
 * so a stored value converts exactly (and even a zero timeout still
 * gets the grace). Pure so the JVM tests can pin it (CLAUDE-AP-33).
 */
internal fun wakeLockTimeoutMs(timeoutMinutes: Int): Long = timeoutMinutes * 60_000L + 30_000L

/**
 * Whether the completion notification may be posted, in the
 * pre-extraction form: POST_NOTIFICATIONS only became a runtime
 * permission in API 33 (Android 13), so below 33 the notification is
 * always allowed — the permission check's result is irrelevant there,
 * exactly as the old short-circuit `||` behaved. On API 33 and above
 * the notification posts only when the user has granted the
 * permission; a denied permission means the finished proof stays
 * silent rather than the app posting against the user's choice.
 * Pure so the JVM tests can pin it (CLAUDE-AP-34).
 */
internal fun canPostCompletionNotification(sdkInt: Int, permissionGranted: Boolean): Boolean =
    sdkInt < 33 || permissionGranted

/**
 * Which foreground-service type the ongoing prove notification is
 * posted with, in the pre-extraction form: typed foreground services
 * arrived in API 29 (Android 10, Q), so on 29 and above the service
 * declares DATA_SYNC — the type its manifest entry and Android 14's
 * requirements expect for a long network wait — and below 29 it
 * passes 0, the only value older Android accepts for an untyped
 * foreground service. Pure so the JVM tests can pin it (CLAUDE-AP-35).
 */
internal fun foregroundServiceType(sdkInt: Int): Int =
    if (sdkInt >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0

/** What a start command delivered to [ProveService] becomes. */
internal enum class ProveServiceStartDecision { CANCEL, STOP, RUN }

/**
 * The decision behind [ProveService.onStartCommand], in the
 * pre-extraction order: the cancel action is honoured first — it wins
 * whether or not a job is running, because the notification's Cancel
 * action must always reach the engine; a start while idle (or after
 * the job already finished) stops the service instead of running, so
 * it cannot post a spurious "Proof failed" notification; and any
 * other start (a null action, or any action that is not the cancel
 * action) runs only while a job is running. Pure so the JVM tests
 * can pin it (CLAUDE-AP-36).
 */
internal fun proveServiceStartDecision(action: String?, isRunning: Boolean): ProveServiceStartDecision = when {
    action == ProveService.ACTION_CANCEL -> ProveServiceStartDecision.CANCEL
    !isRunning -> ProveServiceStartDecision.STOP
    else -> ProveServiceStartDecision.RUN
}

/**
 * What timestamp the ongoing notification's chronometer counts from,
 * in the pre-extraction form: the session's recorded start time when
 * it carries one (strictly positive — a real prove stamps it when the
 * job starts), otherwise the current time supplied by the caller, so
 * a session with no recorded start (0, or a negative placeholder)
 * counts from "now" instead of from the epoch. Pure so the JVM tests
 * can pin it (CLAUDE-AP-37).
 */
internal fun ongoingNotificationWhen(startedAtMillis: Long, nowMillis: Long): Long =
    if (startedAtMillis > 0) startedAtMillis else nowMillis

/**
 * Which small icon the completion notification carries, in the
 * pre-extraction form: a DONE job gets the upload-done icon and
 * every other state gets the error icon. In practice only DONE,
 * FAILED and INTERRUPTED reach this — a CANCELLED job posts no
 * notification at all ([finishedNotificationText] returns null for
 * it and `notifyFinished` returns before building one), and the
 * non-terminal states never reach the finished path — but the
 * decision itself is a plain DONE-or-error split with no special
 * case, exactly as the inline `if` behaved. Pure so the JVM tests
 * can pin it (CLAUDE-AP-38).
 */
internal fun finishedNotificationIcon(state: JobState): Int =
    if (state == JobState.DONE) android.R.drawable.stat_sys_upload_done else android.R.drawable.stat_notify_error

internal fun finishedNotificationText(s: ProveSession): Pair<String, String>? = when (s.state) {
    JobState.DONE -> Copy.doneTitle(JobHistoryFormat.formatDuration(s.elapsedSeconds)) to
        "${JobHistoryFormat.formatBytes(s.proofBytes)} proof. Tap to copy or share it."
    JobState.CANCELLED -> null
    else -> (s.failure?.title ?: "Proof failed") to (s.failure?.message ?: "")
}
