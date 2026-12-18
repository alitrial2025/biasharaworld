package com.biashara.app.ui

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import com.biashara.app.data.DemoStore
import com.biashara.app.data.json
import com.biashara.app.data.records
import org.json.JSONObject

@Composable
fun LivePaymentSettingsScreen(store: DemoStore, onBack: () -> Unit, onVerify: (company: Boolean) -> Unit) {
    val backend = store.backend
    var settlement by remember { mutableStateOf<JSONObject?>(null) }
    var bankCode by remember { mutableStateOf("") }
    var accountNumber by remember { mutableStateOf("") }
    LaunchedEffect(backend, backend?.role) {
        if (backend?.role == "Owner") backend.action { settlement = backend.paymentSettlement() }
    }

    Page {
        PageTitle("Payment methods", onBack = onBack)
        if (backend == null || backend.role != "Owner") {
            AppText("Ask the business owner to manage payment methods.")
        } else {
            val verification = settlement?.optString("verification").orEmpty()
            if (verification.isNotBlank() && verification != "verified") {
                AppText("You can save direct methods now. Verify your business before customers can use them.")
                PrimaryButton("Complete verification", { onVerify(verification == "company_verification_required") }, tone = Green)
            }
            DirectPaymentSettings(backend)
            if (settlement == null || settlement?.optString("status") == "unavailable") {
                AppText("Buyers pay your own M-Pesa Till or PayBill. Confirm each payment against your merchant statement.")
                return@Page
            }
            AppText("Online checkout", style = MaterialTheme.typography.titleLarge)
            AppText("Connect a Kenyan bank account for settlement from card and M-Pesa payments.")
            AppText("Enabled direct methods take precedence for new payments.")
            val status = settlement?.optString("status")
            when (status) {
                null -> if (backend.error.isBlank()) AppText("Checking settlement setup…")
                "unavailable" -> AppText("Online payment setup is unavailable.")
                "verification_required" -> {
                    AppText("Complete merchant verification to connect a settlement account.")
                }
                "unconnected" -> {
                    val banks = settlement?.records("banks").orEmpty().map { it.getString("code") to it.getString("name") }
                    ToolSelect("Settlement bank", bankCode.ifBlank { "Choose your bank" }, banks) { bankCode = it }
                    OutlinedTextField(
                        accountNumber, { value -> accountNumber = value.filter(Char::isDigit).take(24) },
                        label = { AppText("Bank account number") }, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        visualTransformation = PasswordVisualTransformation(),
                    )
                    AppText("Paystack verifies the account. BiasharaOS saves the bank name and last four digits.")
                    PrimaryButton("Connect bank account", {
                        val details = json("bankCode" to bankCode, "accountNumber" to accountNumber)
                        backend.action {
                            settlement = backend.paymentSettlement(details)
                            accountNumber = ""
                        }
                    }, enabled = bankCode.isNotBlank() && accountNumber.length in 6..24 && !backend.busy, tone = Green)
                }
                "review" -> AppText("Bank setup is not confirmed. Check again shortly. Contact support before resubmitting.")
                "pending", "connected" -> {
                    val current = settlement
                    AppText("${current?.optString("bankName")} · ending ${current?.optString("lastFour")}")
                    AppText(if (status == "connected") "Your Paystack settlement account is verified."
                        else "Paystack must verify the account before customers can pay online.")
                }
            }
            if (backend.error.isNotBlank()) AppText(backend.error, color = Coral)
            PrimaryButton("Check settlement status", {
                backend.action { settlement = backend.paymentSettlement() }
            }, enabled = !backend.busy, tone = Green)
        }
    }
}
