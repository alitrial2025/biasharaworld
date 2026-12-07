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
    var notice by remember(backend?.slug) { mutableStateOf("") }

    suspend fun request(plan: String? = null) {
        if (backend == null || busy) return
        busy = true
        error = ""
        notice = ""
        try {
            data = backend.subscription(plan)
            if (plan != null) notice = "Plan request saved."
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
            val activeLabel = plans.firstOrNull { it.getString("id") == active }?.getString("label")
            val requestedLabel = plans.firstOrNull { it.getString("id") == requested }?.getString("label")
            SurfaceCard(color = Mint) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    AppText(
                        when (status) {
                            "pilot" -> "Pilot access"
                            "expired" -> "Previous plan expired"
                            else -> activeLabel ?: "Current plan"
                        },
                        style = MaterialTheme.typography.titleLarge,
                    )
                    when (status) {
                        "pilot" -> AppText("Your business has pilot access while subscription billing is being set up.")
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
            AppText(
                if (backend?.role == "Owner") "Requesting a plan does not charge your business or change your access."
                else "Only the business owner can request a plan change.",
                color = Muted,
            )
            for (plan in plans) {
                val id = plan.getString("id")
                val label = plan.getString("label")
                SurfaceCard {
                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        AppText(label, style = MaterialTheme.typography.titleMedium)
                        AppText("KES ${plan.getInt("monthlyKes")} per month after activation", color = Muted)
                        AppText("${plan.getInt("branchLimit")} branches · ${plan.getInt("teamLimit")} team seats")
                        if (plan.getBoolean("advancedReports")) AppText("Advanced reports")
                        if (plan.getBoolean("csvExports")) AppText("CSV exports")
                        if (backend?.role == "Owner" && id != active && id != requested) {
                            TextButton(enabled = !busy, onClick = { scope.launch { request(id) } }) {
                                AppText("Request $label")
                            }
                        }
                    }
                }
            }
        }
        if (error.isNotEmpty()) AppText(error, color = Coral)
        if (notice.isNotEmpty()) AppText(notice, color = Green)
    }
}
