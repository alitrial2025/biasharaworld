package com.biashara.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import com.biashara.app.data.DemoStore
import com.biashara.app.data.json
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val importKinds = listOf("products" to "Products and opening stock", "customers" to "Customers and opening balances")
private val importHeadings = mapOf(
    "products" to listOf("name", "sku", "category", "unit", "price_kes", "cost_kes", "opening_stock", "reorder_level"),
    "customers" to listOf("name", "email", "phone", "opening_balance_kes"),
)

@Composable
fun LiveBusinessImportScreen(store: DemoStore, onBack: () -> Unit) {
    val backend = store.backend
    val allowed = backend?.role in listOf("Owner", "Manager")
    var kind by remember { mutableStateOf("products") }
    var csv by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }
    val resolver = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val template = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null && allowed) scope.launch {
            notice = try {
                withContext(Dispatchers.IO) {
                    val file = resolver.openOutputStream(uri) ?: throw IOException("File unavailable")
                    file.writeCsv(importHeadings.getValue(kind), emptyList())
                }
                "CSV template saved."
            } catch (_: IOException) {
                "Could not save the CSV template."
            } catch (_: SecurityException) {
                "Could not access the selected location."
            }
        }
    }
    val open = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null && allowed) scope.launch {
            notice = try {
                csv = withContext(Dispatchers.IO) { readCsvText(resolver, uri, 90_000) }
                "CSV loaded. Review it before importing."
            } catch (failure: IllegalArgumentException) {
                failure.message ?: "The CSV file is too large."
            } catch (_: IOException) {
                "Could not read the CSV file."
            } catch (_: SecurityException) {
                "Could not access the selected file."
            }
        }
    }
    Page {
        PageTitle("Import business records", onBack = onBack)
        if (backend == null || !allowed) {
            AppText("Ask an owner or manager to import records.")
            return@Page
        }
        SurfaceCard {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                ToolSelect("Records to import", kind, importKinds) {
                    kind = it
                    csv = ""
                    notice = ""
                }
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    AppText("Import up to 100 records per file. The whole import is checked before it is saved.", color = Muted)
                    if (kind == "products") {
                        AppText("Opening stock will be recorded in the active branch.", color = Muted)
                    }
                    AppText(importHeadings.getValue(kind).joinToString(", "), style = MaterialTheme.typography.bodySmall)
                }
                OutlinedButton(onClick = { template.launch("import-$kind.csv") }, enabled = !backend.busy) {
                    AppText("Save CSV template")
                }
            }
        }
        SurfaceCard {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(
                    onClick = { open.launch(arrayOf("text/csv", "text/plain", "application/vnd.ms-excel")) },
                    enabled = !backend.busy,
                ) {
                    AppText("Choose CSV file")
                }
                OutlinedTextField(
                    csv,
                    { csv = it.take(90_000) },
                    label = { AppText("CSV text") },
                    modifier = Modifier.fillMaxWidth(),
                    textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
                    minLines = 5,
                    maxLines = 8,
                )
                PrimaryButton("Import records", {
                    backend.action {
                        val result = backend.command(json("type" to "importBusiness", "kind" to kind, "csv" to csv))
                        notice = result.optString("message")
                        csv = ""
                    }
                }, enabled = csv.isNotBlank() && !backend.busy, tone = Green)
                if (notice.isNotBlank()) AppText(notice)
                if (backend.error.isNotBlank()) AppText(backend.error, color = Coral)
            }
        }
    }
}
