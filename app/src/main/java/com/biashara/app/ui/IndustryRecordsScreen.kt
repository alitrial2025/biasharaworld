package com.biashara.app.ui

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.biashara.app.data.BackendException
import com.biashara.app.data.json
import com.biashara.app.data.records
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private data class RecordField(val key: String, val label: String, val kind: String, val required: Boolean)
private data class RecordType(
    val id: String,
    val label: String,
    val fields: List<RecordField>,
    val ownerOnly: Boolean,
)

private data class IndustryRecord(
    val id: String,
    val type: String,
    val values: Map<String, String>,
    val createdAt: String,
    val voided: Boolean,
)

private fun JSONObject.recordType() = RecordType(
    getString("id"),
    getString("label"),
    records("fields").map { RecordField(it.getString("key"), it.getString("label"), it.getString("kind"), it.getBoolean("required")) },
    optBoolean("ownerOnly"),
)

private fun JSONObject.industryRecord(): IndustryRecord {
    val values = getJSONObject("values")
    return IndustryRecord(
        getString("id"),
        getString("type"),
        values.keys().asSequence().associateWith(values::getString),
        getString("createdAt"),
        !isNull("voidedAt"),
    )
}

private val kenyaZone = ZoneId.of("Africa/Nairobi")
private val recordDateTime = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
private val recordDate = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")
private val moneyAmount = Regex("[0-9]{1,9}(\\.[0-9]{1,2})?")
private val quantityAmount = Regex("[0-9]{1,9}(\\.[0-9]{1,3})?")

private fun RecordField.validate(value: String): String? {
    if (value.isBlank()) return if (required) "Enter a value." else null
    return when (kind) {
        "date" -> if (!recordDate.matches(value) || value.startsWith("0000-") ||
            runCatching { LocalDate.parse(value) }.isFailure
        ) "Enter a valid date in YYYY-MM-DD format." else null
        "money" -> if (!moneyAmount.matches(value)) "Use up to 9 whole digits and 2 decimal places." else null
        "quantity" -> if (!quantityAmount.matches(value)) "Use up to 9 whole digits and 3 decimal places." else null
        else -> if (value.length > 200 || value.any { it <= '\u001f' || it == '\u007f' }) {
            "Use a single line up to 200 characters."
        } else null
    }
}

@Composable
internal fun IndustryRecordsScreen(
    workId: String,
    workTitle: String,
    sector: String,
    role: String,
    requestRecords: suspend (page: Int, command: JSONObject?) -> JSONObject,
    requestCsv: suspend () -> String,
    onBack: () -> Unit,
) {
    BackHandler(onBack = onBack)
    val scope = rememberCoroutineScope()
    val resolver = LocalContext.current.applicationContext.contentResolver
    var recordTypes by remember { mutableStateOf(emptyList<RecordType>()) }
    var records by remember { mutableStateOf(emptyList<IndustryRecord>()) }
    var summary by remember { mutableStateOf(emptyList<Pair<String, String>>()) }
    var nextPage by remember { mutableStateOf<Int?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }
    var exporting by remember { mutableStateOf(false) }
    var exportError by remember { mutableStateOf("") }
    var exportNotice by remember { mutableStateOf("") }
    var selectedType by rememberSaveable { mutableStateOf("") }
    var editingType by rememberSaveable { mutableStateOf<String?>(null) }
    var draft by rememberSaveable { mutableStateOf(hashMapOf<String, String>()) }
    var submitted by rememberSaveable { mutableStateOf<HashMap<String, String>?>(null) }
    var requestId by rememberSaveable { mutableStateOf("") }
    var pendingVoid by rememberSaveable { mutableStateOf<String?>(null) }
    val typesById = remember(recordTypes) { recordTypes.associateBy { it.id } }
    val allowedTypes = recordTypes.filter { !it.ownerOnly || role == "Owner" }
    val currentType = allowedTypes.firstOrNull { it.id == selectedType } ?: allowedTypes.firstOrNull()
    val csvExport = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            exporting = true
            exportError = ""
            exportNotice = ""
            try {
                val csv = requestCsv()
                withContext(Dispatchers.IO) {
                    ensureActive()
                    val stream = resolver.openOutputStream(uri, "wt")
                        ?: throw BackendException("Could not open the selected file.")
                    stream.bufferedWriter(Charsets.UTF_8).use { it.write(csv) }
                }
                exportNotice = "Work records exported."
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (failure: BackendException) {
                exportError = failure.message ?: "Could not export work records."
            } catch (_: Exception) {
                exportError = "Could not export work records. Try again."
            } finally {
                exporting = false
            }
        }
    }

    suspend fun fetch(page: Int) {
        val response = requestRecords(page, null)
        val received = response.records("records").map { it.industryRecord() }
        val types = response.records("types").map { it.recordType() }
        val totals = response.records("summary").map { it.getString("label") to it.getString("value") }
        val followingPage = if (response.isNull("nextPage")) null else response.getInt("nextPage")
        records = if (page == 0) received else (records + received).distinctBy { it.id }
        recordTypes = types
        summary = totals
        nextPage = followingPage
        loaded = true
    }

    suspend fun request(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = ""
        notice = ""
        try {
            block()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failure: BackendException) {
            if (failure.status == 401 || failure.status == 403) {
                recordTypes = emptyList()
                records = emptyList()
                summary = emptyList()
                nextPage = null
                loaded = false
                editingType = null
                pendingVoid = null
                draft = hashMapOf()
                submitted = null
            }
            error = failure.message ?: "Could not load or save work records."
        } catch (_: Exception) {
            error = "Could not reach work records. Try again."
        } finally {
            busy = false
        }
    }

    suspend fun save(command: JSONObject, message: String, closeDialog: () -> Unit) {
        val saved = requestRecords(0, command)
            .getJSONObject("record").industryRecord()
        records = if (records.any { it.id == saved.id }) {
            records.map { if (it.id == saved.id) saved else it }
        } else {
            listOf(saved) + records
        }
        closeDialog()
        notice = message
        summary = emptyList()
        try {
            fetch(0)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            error = "Refresh work records to update the summary."
        }
    }

    LaunchedEffect(role, workId) { request { fetch(0) } }

    LazyColumn(
        contentPadding = PaddingValues(start = 18.dp, top = 12.dp, end = 18.dp, bottom = 22.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            PageTitle("Work records", onBack = onBack)
            Text(workTitle, style = MaterialTheme.typography.titleMedium)
        }
        if (sector == "healthcare") {
            item { AppText("Record supply and facility information. Keep patient names and clinical details out of work records.", color = Muted) }
        }
        if (summary.isNotEmpty()) {
            item {
                SurfaceCard(color = Mint) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        AppText("Work summary", style = MaterialTheme.typography.titleMedium)
                        summary.forEach { (label, value) ->
                            Column {
                                AppText(label, color = Muted)
                                Text(value, style = MaterialTheme.typography.titleSmall)
                            }
                        }
                    }
                }
            }
        }
        if (loaded) {
            item {
                OutlinedButton(
                    enabled = !busy && !exporting,
                    onClick = { csvExport.launch("sector-records.csv") },
                    modifier = Modifier.fillMaxWidth(),
                ) { AppText(if (exporting) "Exporting…" else "Download CSV") }
                if (exportError.isNotEmpty()) AppText(exportError, color = Coral)
                if (exportNotice.isNotEmpty()) AppText(exportNotice, color = Green)
            }
        }
        currentType?.let { type ->
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ToolSelect("Record type", type.id, allowedTypes.map { it.id to it.label }) {
                        selectedType = it
                    }
                    PrimaryButton("Add record", {
                        draft = hashMapOf()
                        submitted = null
                        requestId = UUID.randomUUID().toString()
                        error = ""
                        editingType = type.id
                    }, enabled = !busy, tone = Green)
                }
            }
        }
        item {
            PageTitle("Activity", action = {
                TextButton(enabled = !busy, onClick = { scope.launch { request { fetch(0) } } }) {
                    AppText(if (!loaded && error.isNotEmpty()) "Retry" else "Refresh")
                }
            })
        }
        if (error.isNotEmpty() && editingType == null && pendingVoid == null) {
            item { AppText(error, color = Coral) }
        }
        if (notice.isNotEmpty()) item { AppText(notice, color = Green) }
        if (busy && editingType == null && pendingVoid == null) {
            item { AppText(if (loaded) "Updating work records…" else "Loading work records…", color = Muted) }
        }
        if (loaded && records.isEmpty()) item { AppText("No work records yet.", color = Muted) }
        items(records, key = { it.id }) { record ->
            val type = typesById[record.type]
            IndustryRecordCard(
                record,
                type,
                canVoid = type != null && (!type.ownerOnly || role == "Owner"),
                busy = busy,
            ) {
                error = ""
                pendingVoid = record.id
            }
        }
        nextPage?.let { page ->
            item {
                OutlinedButton(
                    enabled = !busy,
                    onClick = { scope.launch { request { fetch(page) } } },
                    modifier = Modifier.fillMaxWidth(),
                ) { AppText("Load more") }
            }
        }
    }

    val type = allowedTypes.firstOrNull { it.id == editingType }
    if (type != null) {
        IndustryRecordForm(
            type,
            draft,
            busy,
            error,
            onFieldChange = { key, value -> draft = HashMap(draft).apply { put(key, value) } },
            onDismiss = {
                editingType = null
                error = ""
            },
            onSave = { values ->
                scope.launch {
                    request {
                        if (submitted != null && submitted != values) requestId = UUID.randomUUID().toString()
                        submitted = HashMap(values)
                        val command = json(
                            "action" to "record", "workId" to workId, "id" to requestId,
                            "type" to type.id, "values" to JSONObject(values),
                        )
                        save(command, "Work record saved.") { editingType = null }
                    }
                }
            },
        )
    }

    pendingVoid?.let { id ->
        val dismiss = {
            if (!busy) {
                pendingVoid = null
                error = ""
            }
        }
        AlertDialog(
            onDismissRequest = dismiss,
            title = { AppText("Void work record?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppText("The record stays in the activity history and is excluded from the work summary.")
                    if (error.isNotEmpty()) AppText(error, color = Coral)
                }
            },
            confirmButton = {
                TextButton(enabled = !busy, onClick = {
                    scope.launch {
                        request {
                            val command = json("action" to "void", "workId" to workId, "id" to id)
                            save(command, "Work record voided.") { pendingVoid = null }
                        }
                    }
                }) { AppText(if (busy) "Voiding…" else "Void record", color = Coral) }
            },
            dismissButton = { TextButton(enabled = !busy, onClick = dismiss) { AppText("Cancel") } },
        )
    }
}

@Composable
private fun IndustryRecordForm(
    type: RecordType,
    draft: Map<String, String>,
    busy: Boolean,
    error: String,
    onFieldChange: (String, String) -> Unit,
    onDismiss: () -> Unit,
    onSave: (Map<String, String>) -> Unit,
) {
    var fieldErrors by remember { mutableStateOf(emptyMap<String, String>()) }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { AppText(type.label) },
        text = {
            Column(
                Modifier.heightIn(max = 440.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                type.fields.forEach { field ->
                    val issue = fieldErrors[field.key]
                    OutlinedTextField(
                        value = draft[field.key].orEmpty(),
                        onValueChange = { value ->
                            onFieldChange(field.key, value)
                            fieldErrors = fieldErrors - field.key
                        },
                        label = { AppText(field.label) },
                        placeholder = if (field.kind == "date") ({ AppText("YYYY-MM-DD") }) else null,
                        supportingText = when {
                            issue != null -> ({ AppText(issue) })
                            !field.required -> ({ AppText("Optional") })
                            else -> null
                        },
                        keyboardOptions = if (field.kind in listOf("money", "quantity")) {
                            KeyboardOptions(keyboardType = KeyboardType.Decimal)
                        } else KeyboardOptions.Default,
                        isError = issue != null,
                        enabled = !busy,
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                if (error.isNotEmpty()) AppText(error, color = Coral)
            }
        },
        confirmButton = {
            TextButton(enabled = !busy, onClick = {
                val values = type.fields.associate { it.key to draft[it.key].orEmpty().trim() }
                fieldErrors = type.fields.mapNotNull { field ->
                    field.validate(values.getValue(field.key))?.let { field.key to it }
                }.toMap()
                if (fieldErrors.isEmpty()) onSave(values.filterValues { it.isNotEmpty() })
            }) { AppText(if (busy) "Saving…" else "Save record") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { AppText("Cancel") } },
    )
}

@Composable
private fun IndustryRecordCard(
    record: IndustryRecord,
    type: RecordType?,
    canVoid: Boolean,
    busy: Boolean,
    onVoid: () -> Unit,
) {
    SurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            AppText(type?.label ?: record.type, style = MaterialTheme.typography.titleMedium)
            val date = remember(record.createdAt) {
                runCatching { OffsetDateTime.parse(record.createdAt).atZoneSameInstant(kenyaZone).format(recordDateTime) }
                    .getOrDefault(record.createdAt)
            }
            Text(date, color = Muted)
            if (record.voided) AppText("Voided", color = Muted)
            val fields = type?.fields.orEmpty().associateBy { it.key }
            for (key in (fields.keys + record.values.keys)) {
                val value = record.values[key] ?: continue
                val field = fields[key]
                Column {
                    AppText(field?.label ?: key.replace('_', ' ').replaceFirstChar { it.uppercaseChar() }, color = Muted)
                    Text(if (field?.kind == "money" || key == "total_cost") "KES $value" else value)
                }
            }
            if (canVoid && !record.voided) {
                TextButton(enabled = !busy, onClick = onVoid) { AppText("Void record", color = Coral) }
            }
        }
    }
}
