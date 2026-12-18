package com.biashara.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.biashara.app.data.BackendException
import com.biashara.app.data.DemoStore
import com.biashara.app.data.records
import java.time.OffsetDateTime
import java.time.ZoneId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
internal fun LiveSubscriptionScreen(store: DemoStore, back: () -> Unit) {
    val backend = store.backend
    val scope = rememberCoroutineScope()
    var data by remember(backend?.slug) { mutableStateOf<JSONObject?>(null) }
    var busy by remember(backend?.slug) { mutableStateOf(false) }
    var error by remember(backend?.slug) { mutableStateOf("") }
    suspend fun request() {
        if (backend == null || busy) return
        busy = true
        error = ""
        try {
            data = backend.subscription()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failure: BackendException) {
            error = failure.message ?: "Could not load your subscription."
        } catch (_: Exception) {
            error = "Could not reach subscription settings. Try again."
        } finally {
            busy = false
        }
    }

    LaunchedEffect(backend, backend?.slug, backend?.role) { request() }
    Page {
        PageTitle("Plan and subscription", onBack = back)
        val result = data
        if (result == null) {
            if (error.isEmpty()) AppText("Loading subscription…", color = Muted)
            else TextButton(enabled = !busy, onClick = { scope.launch { request() } }) {
                AppText("Retry subscription settings")
            }
        } else {
            val plans = result.records("plans")
            val subscription = result.getJSONObject("subscription")
            val active = subscription.optString("activePlan")
            val requested = subscription.optString("requestedPlan")
            val status = subscription.getString("status")
            val trial = subscription.optString("trialEndsAt").takeIf { !subscription.isNull("trialEndsAt") }
                ?.let { OffsetDateTime.parse(it).atZoneSameInstant(ZoneId.of("Africa/Nairobi"))
                    .format(java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm")) }
            val freeTerm = if(subscription.optBoolean("bonus")) "Extended Growth access" else "Growth trial"
            val activeLabel = plans.firstOrNull { it.getString("id") == active }?.getString("label")
            val requestedLabel = plans.firstOrNull { it.getString("id") == requested }?.getString("label")
            SurfaceCard(color = Mint) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    AppText(
                        when (status) {
                            "pilot" -> if (trial != null) freeTerm else "Pilot access"
                            "expired" -> "Starter access"
                            else -> activeLabel ?: "Current plan"
                        },
                        style = MaterialTheme.typography.titleLarge,
                    )
                    when (status) {
                        "pilot" -> AppText(if (trial == null) "Your business has pilot access." else "$freeTerm ends $trial EAT. Starter limits follow. No automatic charges.")
                        "expired" -> AppText("Starter plan limits apply until a plan is activated.")
                        "active" -> if (!subscription.isNull("periodEndsAt")) {
                            val until = runCatching {
                                OffsetDateTime.parse(subscription.getString("periodEndsAt"))
                                    .atZoneSameInstant(ZoneId.of("Africa/Nairobi")).toLocalDate()
                            }.getOrNull()
                            if (until != null) AppText("Current period ends $until.")
                        }
                    }
                    if (requestedLabel != null) AppText("Requested plan: $requestedLabel", color = Green)
                }
            }
            AppText("One plan covers your business on web and Android.")
            val access = plans.firstOrNull { it.optString("id") == when (status) {
                "pilot" -> if (trial != null) "growth" else ""
                "expired" -> "starter"
                else -> active
            }}
            if (access != null) {
                SurfaceCard {
                    AppText("Current limits", style = MaterialTheme.typography.titleMedium)
                    AppText("Branches · " + access.getInt("branchLimit"))
                    AppText("Team seats including owner · " + access.getInt("teamLimit"))
                    if (access.getBoolean("advancedReports")) AppText("Advanced reports")
                    if (access.getBoolean("csvExports")) AppText("Industry CSV exports")
                }
            }
            TextButton(enabled = !busy, onClick = { scope.launch { request() } }) { AppText("Refresh access") }
        }
        if (error.isNotEmpty()) AppText(error, color = Coral)
    }
}
