package com.biashara.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.biashara.app.data.LiveBackend
import com.biashara.app.data.json
import com.biashara.app.data.minorMoney
import com.biashara.app.data.records
import java.util.UUID
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable
internal fun ApartmentScreen(backend: LiveBackend, back: () -> Unit, records: () -> Unit, receipts: () -> Unit) {
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var building by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("All units") }
    var limit by remember { mutableIntStateOf(30) }
    var mode by remember { mutableStateOf("") }
    var target by remember { mutableStateOf<JSONObject?>(null) }
    var value by remember { mutableStateOf("") }
    var reference by remember { mutableStateOf("") }
    var pending by remember { mutableStateOf<JSONObject?>(null) }
    var preview by remember { mutableStateOf<JSONObject?>(null) }
    fun change(kind: String, item: JSONObject? = null) {
        mode = kind
        target = item
        value = when (kind) {
            "bill" -> data?.optString("today").orEmpty()
            "payment" -> java.math.BigDecimal.valueOf(item!!.getLong("balance"), 2).toPlainString()
            "assign" -> item!!.optString("agent")
            else -> ""
        }
        reference = ""
        pending = null
        preview = null
        error = ""
        notice = ""
    }
    fun runTask(task: suspend () -> Unit) {
        if (busy) return
        busy = true
        notice = ""
        error = ""
        scope.launch {
            try { task() }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { error = e.message ?: "Could not finish. Refresh and try again." }
            finally { busy = false }
        }
    }
    fun reload() = runTask { data = backend.rentRoll() }
    LaunchedEffect(backend) { reload() }
    val load = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) runTask {
            value = ""
            value = withContext(Dispatchers.IO) { readCsvText(resolver, uri, 90_000) }
        }
    }
    val download = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) runTask {
            val text = if (mode == "import") data!!.getString("headers") else backend.rentRoll(true).getString("csv")
            withContext(Dispatchers.IO) {
                val stream = resolver.openOutputStream(uri) ?: throw java.io.IOException("Could not access this file.")
                stream.use { it.write(("\uFEFF" + text + "\r\n").toByteArray()) }
            }
            notice = "CSV saved."
        }
    }
    val rows = data?.records("rows").orEmpty()
    val matches = rows.filter { row ->
        (building.isBlank() || row.optString("building") == building) &&
            listOf("name","unit","address","tenant","agent","landlord","building","lease").any { row.optString(it).contains(search.trim(), true) }
    }
    val visible = matches.filter {
        when (filter) {
            "Arrears" -> it.optLong("arrears") > 0
            "Vacant" -> it.optString("occupancy") == "Vacant"
            "Expiring" -> it.optBoolean("expiring")
            "Repairs" -> it.optInt("repairs") > 0
            else -> true
        }
    }
    Page {
        PageTitle("Apartment rent roll", onBack = back) { TextButton(enabled = !busy, onClick = ::reload) { AppText("Refresh") } }
        if (mode.isBlank() && error.isNotEmpty()) AppText(error, color = Coral)
        if (mode.isBlank() && notice.isNotEmpty()) AppText(notice, color = Green)
        if (data == null) { if (busy) CircularProgressIndicator(); return@Page }
        SurfaceCard(color = Forest) {
            Eyebrow("As of ${data!!.optString("today")}", Spring)
            AppText("${matches.count { it.optString("occupancy") == "Occupied" }} / ${matches.size} occupied", style = MaterialTheme.typography.titleLarge, color = Spring)
            for ((label, field) in listOf("Monthly rent" to "monthly", "Outstanding" to "balance", "Overdue" to "arrears")) {
                AppText("$label · ${minorMoney(matches.sumOf { it.optLong(field) })}", color = androidx.compose.ui.graphics.Color.White)
            }
        }
        PrimaryButton("Import apartments", { change("import") }, enabled = !busy, tone = Green)
        OutlinedButton(onClick = records) { AppText("Units, leases and maintenance") }
        TextButton(onClick = receipts) { AppText("Reminders and receipts") }
        if (rows.isEmpty()) { AppText("Add one unit or import a building from your spreadsheet."); return@Page }
        OutlinedTextField(search, { search = it }, label = { AppText("Search agent, unit, landlord or tenant") }, modifier = Modifier.fillMaxWidth())
        ToolSelect("Building", building, listOf("" to "All buildings") + rows.map { it.getString("building") }.distinct().map { it to it }) { building = it }
        PrimaryButton("Prepare monthly rent", { change("bill") }, enabled = !busy, tone = Green)
        OutlinedButton(onClick = { download.launch("rent-roll.csv") }, enabled = !busy) { AppText("Export all units") }
        FilterPills(listOf("All units", "Vacant", "Arrears", "Expiring", "Repairs"), filter) { filter = it }
        if (visible.isEmpty()) AppText("No units match these filters.")
        visible.take(limit).forEach { row -> key(row.getString("id")) {
            var expanded by remember { mutableStateOf(false) }
            SurfaceCard {
                AppText("${row.getString("building")} · ${row.getString("unit")}", style = MaterialTheme.typography.titleMedium)
                AppText(row.optString("tenant").ifBlank { row.getString("occupancy") } + " · " + minorMoney(row.getLong("monthly")))
                AppText("Agent · " + row.optString("agent").ifBlank { "Unassigned" }, color = Muted)
                if (row.optBoolean("expiring")) AppText("Lease expires in 30 days or less", color = Coral)
                if (row.getLong("arrears") > 0) AppText(minorMoney(row.getLong("arrears")) + " overdue", color = Coral)
                TextButton(onClick = { expanded = !expanded }) { AppText(if (expanded) "Hide details" else "View rent and details") }
                if (expanded) {
                    AppText(row.getString("address") + " · " + row.optString("landlord"))
                    AppText("Open repairs · " + row.getInt("repairs"))
                    if (row.getString("lease").isNotBlank()) AppText(row.getString("lease") + " · Ends " + row.getString("end"))
                    TextButton(onClick = { change("assign", row) }) { AppText("Assign agent") }
                    row.records("bills").forEach { bill ->
                        HorizontalDivider()
                        AppText(bill.getString("tenant") + " · " + bill.getString("due"))
                        AppText(bill.getString("name"), color = Muted)
                        bill.records("instalments").forEach { part ->
                            AppText(showtimeLabel(part.getString("at")) + " · " + part.getString("reference") + " · " + minorMoney(part.getLong("amount")), color = Muted)
                        }
                        AppText(minorMoney(bill.getLong("paid")) + " received · " + minorMoney(bill.getLong("balance")) + " left")
                        if (bill.getLong("balance") > 0) OutlinedButton(onClick = { change("payment", bill) }) { AppText("Record payment") }
                        else AppText("Paid · " + bill.getString("reference"), color = Green)
                    }
                }
            }
        } }
        if (visible.size > limit) TextButton(onClick = { limit += 30 }) { AppText("Show more units") }
    }
    if (mode.isNotBlank()) AlertDialog(
        onDismissRequest = { if (!busy) change("") },
        title = { AppText(when (mode) { "import" -> "Import apartments"; "assign" -> "Assign agent"; "payment" -> "Record received rent"; else -> "Prepare monthly rent" }) },
        text = {
            Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (preview != null) {
                    val lines = preview!!.getJSONArray("lines").strings()
                    AppText("Review ${lines.size} entries")
                    if (preview!!.getLong("total") > 0) AppText(minorMoney(preview!!.getLong("total")), color = Green)
                    lines.forEach { AppText(it) }
                } else {
                    when (mode) {
                        "import" -> {
                            AppText("Up to 100 units. Use YYYY-MM-DD dates. Leave the last six columns blank for a vacant unit.")
                            OutlinedButton(onClick = { download.launch("apartments.csv") }, enabled = !busy) { AppText("Save CSV template") }
                            OutlinedButton(onClick = { load.launch(arrayOf("text/csv","text/plain","application/vnd.ms-excel")) }, enabled = !busy) { AppText("Choose CSV file") }
                        }
                        "bill" -> AppText(building.ifBlank { "All buildings" } + " · Full monthly rent for leases active on the due date. Billed leases are skipped. No money is collected.")
                        "assign" -> AppText(target!!.getString("name") + " · Assignment is for tracking. Manage access under Team.")
                        "payment" -> AppText(target!!.getString("name") + " · Record full or partial payments already received.")
                    }
                    OutlinedTextField(value, { value = it }, enabled = !busy, label = { AppText(when(mode) { "payment" -> "Received (KES)"; "import" -> "Paste spreadsheet or CSV"; "assign" -> "Managing agent"; else -> "Due date (YYYY-MM-DD)" }) }, maxLines = if (mode == "import") 6 else 1)
                    if (mode == "payment") OutlinedTextField(reference, { reference = it }, enabled = !busy, label = { AppText("Payment reference") })
                }
                if (error.isNotBlank()) AppText(error, color = Coral)
                if (notice.isNotBlank()) AppText(notice, color = Green)
            }
        },
        confirmButton = {
            TextButton(enabled = !busy && value.isNotBlank() && (mode != "payment" || reference.isNotBlank()), onClick = {
                runTask {
                    if (preview == null) {
                        val task = when(mode) {
                            "import" -> json("kind" to mode, "csv" to value)
                            "bill" -> json("kind" to mode, "building" to building, "due" to value.trim())
                            "assign" -> json("kind" to mode, "agent" to value.trim(), "property" to target!!.getString("id"))
                            else -> {
                                require(value.matches(Regex("[0-9]{1,11}([.][0-9]{1,2})?"))) { "Enter a KES amount with up to two decimal places." }
                                json("kind" to mode, "rent" to target!!.getString("id"), "reference" to reference.trim(), "amount" to value.toBigDecimal().movePointRight(2).longValueExact())
                            }
                        }
                        val command = json("action" to "apartments", "sector" to "real-estate", "revision" to data!!.getLong("revision"), "requestId" to UUID.randomUUID().toString(), "task" to task)
                        preview = backend.industryRecords(command.put("preview", true))
                        pending = command.put("preview", false)
                    } else {
                        backend.industryRecords(pending!!)
                        change("")
                        data = null
                        notice = "Changes saved."
                        data = backend.rentRoll()
                    }
                }
            }) { AppText(if (preview == null) "Review changes" else "Confirm and save") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = { change("") }) { AppText("Cancel") } },
    )
}
