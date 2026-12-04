package com.biashara.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.biashara.app.data.BackendException
import com.biashara.app.data.DemoStore
import com.biashara.app.data.LiveBackend
import com.biashara.app.data.json
import com.biashara.app.data.todayLocal
import java.time.LocalDate
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

private data class Sector(
    val id: String,
    val title: String,
    val starter: String,
    val shortcuts: List<Pair<String, String>>,
)

private val sectors = listOf(
    Sector("transport", "Transport and logistics", "Delivery run", listOf(
        "deliveries" to "Customer deliveries", "expenses" to "Expenses",
    )),
    Sector("construction", "Construction and trades", "Site job", listOf(
        "documents" to "Quotes & invoices", "expenses" to "Expenses",
    )),
    Sector("agriculture", "Agriculture and farming", "Harvest preparation", listOf(
        "expiry" to "Batches & expiry", "stocktakes" to "Stocktaking",
    )),
    Sector("education", "Education and training", "Class preparation", listOf(
        "service-bookings" to "Services and bookings", "documents" to "Quotes & invoices",
    )),
    Sector("healthcare", "Healthcare administration", "Supplies check", listOf(
        "expiry" to "Batches & expiry", "stocktakes" to "Stocktaking",
    )),
    Sector("nonprofit", "Nonprofits and community groups", "Outreach event", listOf(
        "expenses" to "Expenses", "financial-overview" to "Financial overview",
    )),
)

private val sectorOptions = sectors.map { it.id to it.title }
private val statuses = listOf(
    "planned" to "Planned",
    "in_progress" to "In progress",
    "completed" to "Completed",
)
private val isoDate = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")

private data class WorkItem(
    val id: String,
    val title: String,
    val dueDate: String?,
    val status: String,
)

private fun JSONObject.workItem() = WorkItem(
    getString("id"),
    getString("title"),
    if (isNull("dueDate")) null else getString("dueDate"),
    getString("status"),
)

@Composable
fun SectorWorkScreen(
    store: DemoStore,
    selectedId: String,
    onSelect: (String) -> Unit,
    onBack: () -> Unit,
    openTool: (String) -> Unit,
) {
    val backend = store.backend
    val canManage = backend?.role in listOf("Owner", "Manager")
    val sector = sectors.firstOrNull { it.id == selectedId } ?: sectors.first()

    key(backend?.slug, sector.id, canManage) {
        SectorWorkContent(
            sector,
            backend?.takeIf { canManage },
            onSelect = onSelect,
            onBack = onBack,
            openTool = openTool,
        )
    }
}

@Composable
private fun SectorWorkContent(
    sector: Sector,
    backend: LiveBackend?,
    onSelect: (String) -> Unit,
    onBack: () -> Unit,
    openTool: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf(emptyList<WorkItem>()) }
    var nextPage by remember { mutableStateOf<Int?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var recordsWorkId by rememberSaveable { mutableStateOf<String?>(null) }
    var recordsWorkTitle by rememberSaveable { mutableStateOf("") }
    var requestId by rememberSaveable { mutableStateOf<String?>(null) }
    var title by rememberSaveable { mutableStateOf("") }
    var dueDate by rememberSaveable { mutableStateOf("") }
    var submittedTitle by rememberSaveable { mutableStateOf<String?>(null) }
    var submittedDate by rememberSaveable { mutableStateOf("") }
    var dateError by rememberSaveable { mutableStateOf(false) }

    suspend fun request(block: suspend (LiveBackend) -> Unit) {
        if (busy || backend == null) return
        busy = true
        error = ""
        try {
            block(backend)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failure: BackendException) {
            error = failure.message ?: "Could not update industry work."
        } catch (_: Exception) {
            error = "Could not reach industry work. Try again."
        } finally {
            busy = false
        }
    }

    suspend fun load(page: Int) = request { client ->
        val response = client.sectorWork(sector.id, page)
        val records = response.getJSONArray("items")
        val received = List(records.length()) { index -> records.getJSONObject(index).workItem() }
        items = if (page == 0) received else (items + received).distinctBy { it.id }
        nextPage = if (response.isNull("nextPage")) null else response.getInt("nextPage")
        loaded = true
    }

    val recordId = recordsWorkId
    if (backend != null && recordId != null) {
        IndustryRecordsScreen(
            workId = recordId,
            workTitle = recordsWorkTitle,
            sector = sector.id,
            role = backend.role,
            requestRecords = { page, command -> backend.sectorRecords(recordId, page, command) },
            requestCsv = { backend.sectorRecordsCsv(recordId) },
            onBack = { recordsWorkId = null },
        )
        return
    }

    LaunchedEffect(backend) { if (!loaded) load(0) }

    LazyColumn(
        contentPadding = PaddingValues(start = 18.dp, top = 12.dp, end = 18.dp, bottom = 22.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            PageTitle(
                "Industry workflows",
                "Plan work, set due dates and track progress with your team on web and Android.",
                onBack,
            )
        }
        item {
            ToolSelect("Business sector", sector.id, sectorOptions, onSelect)
        }
        item {
            SurfaceCard(color = Mint) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppText(sector.starter, style = MaterialTheme.typography.titleMedium)
                    if (sector.id == "healthcare") {
                        AppText("Track supplies and administrative work. Keep patient names and health records out of this workspace.", color = Muted)
                    }
                    if (backend != null) {
                        PrimaryButton("Use this starter", {
                            title = sector.starter
                            dueDate = ""
                            submittedTitle = null
                            submittedDate = ""
                            dateError = false
                            error = ""
                            requestId = UUID.randomUUID().toString()
                        }, enabled = !busy, tone = Green)
                    }
                    sector.shortcuts.forEach { (target, label) ->
                        val needsAccount = target in listOf("expenses", "financial-overview", "service-bookings")
                        if (!needsAccount || backend != null) {
                            OutlinedButton(onClick = { openTool(target) }, modifier = Modifier.fillMaxWidth()) {
                                AppText(label)
                            }
                        }
                    }
                }
            }
        }

        if (backend == null) {
            item { AppText("An owner or manager can track work for this sector.", color = Muted) }
        } else {
            item {
                PageTitle("Work items", action = {
                    TextButton(enabled = !busy, onClick = { scope.launch { load(0) } }) {
                        AppText(if (!loaded && error.isNotEmpty()) "Retry" else "Refresh")
                    }
                })
            }
            if (requestId == null && error.isNotEmpty()) {
                item { AppText(error, color = Coral) }
            }
            if (busy && requestId == null) {
                item { AppText(if (loaded) "Updating work items…" else "Loading work items…", color = Muted) }
            }
            if (loaded && items.isEmpty()) {
                item { AppText("No work items yet. Use the starter to add one.", color = Muted) }
            }
            items(items, key = { it.id }) { item ->
                WorkItemCard(item, busy, onRecords = {
                    recordsWorkId = item.id
                    recordsWorkTitle = item.title
                }) { status ->
                    scope.launch {
                        request { client ->
                            val response = client.sectorWork(
                                sector.id,
                                command = json("action" to "set-status", "id" to item.id, "status" to status),
                            )
                            val updated = response.getJSONObject("item").workItem()
                            items = items.map { if (it.id == updated.id) updated else it }
                        }
                    }
                }
            }
            nextPage?.let { page ->
                item {
                    OutlinedButton(
                        enabled = !busy,
                        onClick = { scope.launch { load(page) } },
                        modifier = Modifier.fillMaxWidth(),
                    ) { AppText("Load more") }
                }
            }
        }
    }

    requestId?.let { id ->
        AlertDialog(
            onDismissRequest = { if (!busy) requestId = null },
            title = { AppText("New work item") },
            text = {
                Column(
                    Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { if (it.length <= 160) title = it },
                        label = { AppText("Work title") },
                        enabled = !busy,
                        singleLine = true,
                    )
                    OutlinedTextField(
                        value = dueDate,
                        onValueChange = {
                            if (it.length <= 10) dueDate = it
                            dateError = false
                        },
                        label = { AppText("Due date (optional)") },
                        placeholder = { AppText("YYYY-MM-DD") },
                        isError = dateError,
                        supportingText = {
                            if (dateError) AppText("Enter a valid date in YYYY-MM-DD format.")
                        },
                        enabled = !busy,
                        singleLine = true,
                    )
                    if (sector.id == "healthcare") {
                        AppText("Use an administrative title without patient details.", color = Muted)
                    }
                    if (error.isNotEmpty()) AppText(error, color = Coral)
                }
            },
            confirmButton = {
                TextButton(enabled = !busy && title.isNotBlank(), onClick = {
                    val date = dueDate.trim()
                    val workTitle = title.trim()
                    dateError = date.isNotEmpty() &&
                        (!isoDate.matches(date) || date.startsWith("0000-") ||
                            runCatching { LocalDate.parse(date) }.isFailure)
                    if (!dateError) scope.launch {
                        request { client ->
                            val createId = if (submittedTitle != null &&
                                (submittedTitle != workTitle || submittedDate != date)
                            ) UUID.randomUUID().toString() else id
                            requestId = createId
                            submittedTitle = workTitle
                            submittedDate = date
                            val response = client.sectorWork(
                                sector.id,
                                command = json(
                                    "action" to "create",
                                    "id" to createId,
                                    "sector" to sector.id,
                                    "title" to workTitle,
                                    "dueDate" to (date.ifEmpty { null } ?: JSONObject.NULL),
                                ),
                            )
                            val created = response.getJSONObject("item").workItem()
                            items = (listOf(created) + items).distinctBy { it.id }
                            loaded = true
                            requestId = null
                        }
                    }
                }) { AppText(if (busy) "Saving…" else "Save") }
            },
            dismissButton = {
                TextButton(enabled = !busy, onClick = { requestId = null; error = "" }) { AppText("Cancel") }
            },
        )
    }
}

@Composable
private fun WorkItemCard(
    item: WorkItem,
    busy: Boolean,
    onRecords: () -> Unit,
    onStatus: (String) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    SurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(item.title, style = MaterialTheme.typography.titleMedium)
            item.dueDate?.let { date ->
                AppText("${tr("Due date")}: $date", color = Muted)
                if (item.status != "completed" && date < todayLocal()) {
                    AppText("Overdue", color = Coral)
                }
            }
            Box {
                OutlinedButton(enabled = !busy, onClick = { expanded = true }) {
                    AppText(statuses.firstOrNull { it.first == item.status }?.second ?: item.status)
                }
                DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                    statuses.forEach { (status, label) ->
                        DropdownMenuItem(
                            enabled = !busy && status != item.status,
                            text = { AppText(label) },
                            onClick = {
                                expanded = false
                                onStatus(status)
                            },
                        )
                    }
                }
            }
            TextButton(enabled = !busy, onClick = onRecords) { AppText("Open work records") }
        }
    }
}
