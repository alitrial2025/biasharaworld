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

    var returned by remember { mutableStateOf(false) }
    val launch = rememberProviderBrowser("checkout.paystack.com") { returned = true }

    suspend fun request(plan: String? = null, billing: Boolean = false) {
        if (backend == null || busy) return
        busy = true
        error = ""
        notice = ""
        try {
            val current = data?.optJSONObject("subscription")
            val end = current?.takeUnless { it.isNull("periodEndsAt") }?.optString("periodEndsAt")
            val response = if (billing) backend.planCheckout(plan, end) else backend.subscription(plan)
            data = response
            if (billing && plan != null) {
                if (!launch(response.getString("checkoutUrl"))) {
                    error = "Could not open Paystack. Check the payment status before retrying."
                }
            } else if (billing) notice = if (response.optJSONObject("billing")?.optJSONObject("pending") != null)
                "Payment is still pending." else "Subscription status updated."
            else if (plan != null) notice = "Plan request saved."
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
    LaunchedEffect(returned, busy) {
        if (returned && !busy && backend?.role == "Owner") {
            returned = false
            scope.launch { request(billing = true) }
        }
    }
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
            val billing = result.optJSONObject("billing")?.takeIf { backend?.role == "Owner" && it.optBoolean("enabled") }
            val pending = billing?.optJSONObject("pending")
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
                        "pilot" -> AppText("Your business has pilot access.")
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
            if (billing != null) SurfaceCard {
                AppText(if (billing.optBoolean("test")) "Test checkout" else "Pay for BiasharaOS", style = MaterialTheme.typography.titleMedium)
                AppText("One calendar month through Paystack. No automatic renewal. Shop payments stay separate.")
                billing.optJSONObject("lastPayment")?.let { paid ->
                    val day = OffsetDateTime.parse(paid.getString("paidAt")).atZoneSameInstant(ZoneId.of("Africa/Nairobi")).toLocalDate()
                    AppText("Last payment · KES ${paid.getLong("amountMinor") / 100} · $day")
                }
                if (pending != null) {
                    val label = plans.firstOrNull { it.optString("id") == pending.optString("plan") }?.optString("label")
                    AppText("$label · KES ${pending.getLong("amountMinor") / 100} pending. Check the status if you already paid.")
                    if (pending.optBoolean("ready")) PrimaryButton("Resume checkout", {
                        scope.launch { request(pending.getString("plan"), billing = true) }
                    }, enabled = !busy, tone = Green)
                    else AppText("Checkout is not confirmed. Contact support if this persists.")
                }
                TextButton(enabled = !busy, onClick = { scope.launch { request(billing = true) } }) { AppText("Check payment status") }
            }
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
                        if (billing != null && pending == null && plan.getInt("monthlyKes") > 0 &&
                            (status != "active" || subscription.isNull("periodEndsAt") || active == id)) {
                            PrimaryButton("Pay KES ${plan.getInt("monthlyKes")} for $label", {
                                scope.launch { request(id, billing = true) }
                            }, enabled = !busy, tone = Green)
                        }
                        if (backend?.role == "Owner" && (id != active || status == "expired") && id != requested) {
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
