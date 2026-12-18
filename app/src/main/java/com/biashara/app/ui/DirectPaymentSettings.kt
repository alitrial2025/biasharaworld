package com.biashara.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.biashara.app.data.BackendException
import com.biashara.app.data.LiveBackend
import com.biashara.app.data.json
import com.biashara.app.data.records
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

private enum class DirectMethod(val id: String, val title: String, val numberLabel: String) {
    Till("mpesa_till", "M-Pesa Till", "Till number"),
    Paybill("mpesa_paybill", "M-Pesa Paybill", "Paybill number"),
    Bank("bank_transfer", "Bank transfer", "Bank account number"),
}

private val DirectMethod.numberLength: IntRange
    get() = if (this == DirectMethod.Bank) 6..24 else 4..12

private data class DirectDestination(
    val method: DirectMethod,
    val enabled: Boolean = false,
    val recipient: String = "",
    val number: String = "",
    val bank: String = "",
    val account: String = "",
) {
    fun toJson(): JSONObject = json(
        "type" to method.id,
        "recipient" to recipient.trim(),
        "number" to number.trim(),
    ).apply {
        if (method == DirectMethod.Bank) put("bank", bank.trim())
        if (method == DirectMethod.Paybill) put("account", account.trim())
    }
}

private fun readDestinations(result: JSONObject): List<DirectDestination> {
    val methods = result.records("methods").associateBy { it.getString("type") }
    return DirectMethod.entries.map { method ->
        val saved = methods[method.id]
        DirectDestination(
            method,
            enabled = saved != null,
            recipient = saved?.optString("recipient").orEmpty(),
            number = saved?.optString("number").orEmpty(),
            bank = saved?.optString("bank").orEmpty(),
            account = saved?.optString("account").orEmpty(),
        )
    }
}

@Composable
internal fun DirectPaymentSettings(backend: LiveBackend) {
    val scope = rememberCoroutineScope()
    var destinations by remember(backend.slug) { mutableStateOf<List<DirectDestination>?>(null) }
    var busy by remember(backend.slug) { mutableStateOf(false) }
    var error by remember(backend.slug) { mutableStateOf("") }
    var notice by remember(backend.slug) { mutableStateOf("") }

    suspend fun request(save: Boolean) {
        if (busy) return
        busy = true
        error = ""
        notice = ""
        try {
            val input = if (save) {
                val enabled = destinations.orEmpty().filter { it.enabled }
                json("methods" to JSONArray(enabled.map { it.toJson() }))
            } else null
            destinations = readDestinations(backend.directPayments(input))
            if (save) notice = "Direct payment methods saved."
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failure: BackendException) {
            error = failure.message ?: "Could not save or load payment methods."
        } catch (_: Exception) {
            error = "Could not reach payment settings. Try again."
        } finally {
            busy = false
        }
    }

    LaunchedEffect(backend, backend.slug) { request(false) }
    AppText("Direct payments", style = MaterialTheme.typography.titleLarge)
    AppText(
        "Only enabled M-Pesa Till and PayBill details appear on new orders. Bank details are inactive. Check your own statement before confirming payment.",
        color = Muted,
    )
    AppText("Customers see these details once your business is verified.", color = Muted)
    val methods = destinations
    if (methods == null && error.isEmpty()) AppText("Loading direct payments…", color = Muted)
    if (methods == null && error.isNotEmpty()) {
        TextButton(enabled = !busy, onClick = { scope.launch { request(false) } }) {
            AppText("Retry payment settings")
        }
    }
    methods?.forEach { destination ->
        DirectDestinationCard(destination, !busy) { updated ->
            destinations = destinations?.map { if (it.method == updated.method) updated else it }
            notice = ""
        }
    }
    if (methods != null) {
        val complete = methods.filter { it.enabled }.all {
            it.recipient.isNotBlank() && it.number.length in it.method.numberLength &&
                (it.method != DirectMethod.Bank || it.bank.isNotBlank()) &&
                (it.method != DirectMethod.Paybill || it.account.isNotBlank())
        }
        PrimaryButton(
            if (busy) "Saving payment methods…" else "Save direct payment methods",
            { scope.launch { request(true) } },
            enabled = complete && !busy,
            tone = Green,
        )
    }
    if (error.isNotEmpty()) AppText(error, color = Coral)
    if (notice.isNotEmpty()) AppText(notice, color = Green)
}

@Composable
private fun DirectDestinationCard(
    destination: DirectDestination,
    editable: Boolean,
    onChange: (DirectDestination) -> Unit,
) {
    val method = destination.method
    SurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AppText(method.title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                Switch(
                    checked = destination.enabled,
                    onCheckedChange = { onChange(destination.copy(enabled = it)) },
                    enabled = editable,
                    modifier = Modifier.semantics { contentDescription = tr(method.title) },
                )
            }
            if (destination.enabled) {
                OutlinedTextField(
                    value = destination.recipient,
                    onValueChange = { onChange(destination.copy(recipient = it.take(100))) },
                    label = { AppText("Account holder or business name") },
                    enabled = editable, singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                if (method == DirectMethod.Bank) {
                    OutlinedTextField(
                        value = destination.bank,
                        onValueChange = { onChange(destination.copy(bank = it.take(100))) },
                        label = { AppText("Bank name") },
                        enabled = editable, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )
                }
                OutlinedTextField(
                    value = destination.number,
                    onValueChange = { value ->
                        onChange(destination.copy(number = value.filter { it in '0'..'9' }.take(method.numberLength.last)))
                    },
                    label = { AppText(method.numberLabel) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    enabled = editable, singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                if (method == DirectMethod.Paybill) {
                    OutlinedTextField(
                        value = destination.account,
                        onValueChange = { onChange(destination.copy(account = it.take(50))) },
                        label = { AppText("Paybill account reference") },
                        enabled = editable, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}
