package com.biashara.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.biashara.app.data.minorMoney
import com.biashara.app.data.parseMinor

internal data class RepaymentTerms(val monthly: String, val months: String, val fees: String) {
    fun total(cash: Long): Long? {
        if (cash <= 0 || !months.matches(Regex("[0-9]{1,3}")) || months.toInt() !in 1..360) return null
        val payment = amount(monthly) ?: return null
        val extra = amount(fees.ifEmpty { "0" }) ?: return null
        if (payment <= 0) return null
        return (payment * months.toInt() + extra).takeIf { it >= cash }
    }
}

private fun amount(text: String) =
    if (text.trim() != text) null else runCatching { parseMinor(text) }.getOrNull()

@Composable
private fun MoneyField(label: String, value: String, months: Boolean = false, change: (String) -> Unit) {
    OutlinedTextField(value, { if (it.length <= (if (months) 3 else 12)) change(it) },
        label = { AppText(label) }, singleLine = true, modifier = Modifier.fillMaxWidth(),
        keyboardOptions = KeyboardOptions(keyboardType = if (months) KeyboardType.Number else KeyboardType.Decimal))
}

private val examples = listOf(RepaymentTerms("9000", "6", "500"), RepaymentTerms("4700", "12", "0"))

@Composable
fun FinanceScreen(onBack: () -> Unit) {
    var cash by remember { mutableStateOf("50000") }
    var options by remember { mutableStateOf(examples) }
    val received = amount(cash) ?: 0
    val totals = options.map { it.total(received) }
    val a = totals[0]
    val b = totals[1]
    Page {
        PageTitle("Business borrowing", onBack = onBack)
        SurfaceCard(color = Sand) {
            Eyebrow("Loan applications · Coming soon")
            AppText("Applications and eligibility checks are closed. No details are sent to a lender.")
        }
        AppText("Repayment planner", style = MaterialTheme.typography.titleLarge)
        AppText("Replace the examples with your own figures. Your entries stay on this screen.", color = Muted)
        MoneyField("Cash received in both options (KES)", cash) { cash = it }
        AppText("Use the amount you receive after deductions. Only add fees paid separately.", color = Muted)
        options.forEachIndexed { index, option ->
            fun edit(next: RepaymentTerms) { options = options.toMutableList().also { it[index] = next } }
            SurfaceCard {
                AppText(if (index == 0) "Option A" else "Option B", style = MaterialTheme.typography.titleMedium)
                MoneyField("Monthly payment (KES)", option.monthly) { edit(option.copy(monthly = it)) }
                MoneyField("Months (1–360)", option.months, true) { edit(option.copy(months = it)) }
                MoneyField("Separate fees (KES)", option.fees) { edit(option.copy(fees = it)) }
                val total = totals[index]
                if (total == null) AppText("Use positive amounts and whole months. Total payments must cover the cash received.", color = Coral)
                else {
                    AppText("Total paid · " + minorMoney(total))
                    AppText("Cost of borrowing · " + minorMoney(total - received), color = Green)
                }
            }
        }
        if (a != null && b != null) SurfaceCard(color = Mint) {
            AppText(if (a == b) "Both options cost the same"
                else "Option " + (if (a < b) "A" else "B") + " costs " + minorMoney(kotlin.math.abs(a - b)) + " less",
                style = MaterialTheme.typography.titleMedium)
            AppText("Assumes equal monthly payments and no final lump sum. Compare the monthly commitment as well as the total cost.")
        }
        TextButton(onClick = { cash = "50000"; options = examples }) { AppText("Reset example") }
    }
}
