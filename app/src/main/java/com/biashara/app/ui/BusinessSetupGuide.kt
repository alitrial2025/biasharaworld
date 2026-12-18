package com.biashara.app.ui

import android.content.Context
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.biashara.app.data.records
import kotlinx.coroutines.CancellationException
import org.json.JSONObject

@Composable
internal fun BusinessSetupGuide(
    business: String, load: suspend () -> JSONObject, open: (String, String) -> Unit,
) {
    val context = LocalContext.current
    val preferences = remember(context) { context.getSharedPreferences("business-tour", Context.MODE_PRIVATE) }
    var steps by remember(business) { mutableStateOf(emptyList<JSONObject>()) }
    var failed by remember(business) { mutableStateOf(false) }
    var retry by remember { mutableIntStateOf(0) }
    var expanded by rememberSaveable(business) { mutableStateOf(false) }
    var tour by rememberSaveable(business) { mutableStateOf(false) }
    var position by remember(business) { mutableStateOf(preferences.getString(business, "").orEmpty()) }
    fun saveStep(value: String) {
        position = value
        preferences.edit().putString(business, value).apply()
    }
    fun visit(step: JSONObject) {
        tour = false
        open(step.getString("slug"), step.optString("module"))
    }
    LaunchedEffect(business, retry) {
        failed = false
        try {
            steps = load().records("steps")
            failed = steps.isEmpty()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            failed = true
        }
    }
    if (failed) {
        TextButton(onClick = { retry++ }) { AppText("Retry business setup") }
        return
    }
    if (steps.isEmpty()) return
    val required = steps.filterNot { it.optBoolean("optional") }
    val complete = required.count { it.optBoolean("done") }
    val next = required.firstOrNull { !it.optBoolean("done") }
    val index = steps.indexOfFirst { it.optString("slug") == position }.coerceAtLeast(0)
    val current = steps[index]
    SurfaceCard(color = Mint) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AppText(if (next == null) "Your workspace is ready" else "Finish setting up",
                Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            AppText("$complete / ${required.size}", color = Green)
        }
        LinearProgressIndicator(progress = { complete.toFloat() / required.size.coerceAtLeast(1) },
            modifier = Modifier.fillMaxWidth(), color = Green, trackColor = Line)
        if (next != null && !expanded) {
            TextButton(onClick = { visit(next) }) { AppText(next.getString("title"), color = Green) }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onClick = { saveStep(current.getString("slug")); tour = true }, modifier = Modifier.weight(1f)) {
                AppText(when (position) {
                    "finished" -> "Replay tour"
                    "" -> "Take the tour"
                    else -> "Resume tour"
                })
            }
            TextButton(onClick = { expanded = !expanded }, modifier = Modifier.weight(1f)) {
                AppText(if (expanded) "Hide steps" else "View setup")
            }
        }
        if (expanded) {
            steps.forEach { step ->
                SurfaceCard(modifier = Modifier.clickable { visit(step) }) {
                    AppText(step.getString("title"), style = MaterialTheme.typography.titleMedium)
                    AppText(step.getString("status"), color = Green)
                    AppText(step.getString("detail"), color = Muted)
                }
            }
            TextButton(onClick = { retry++ }) { AppText("Refresh progress") }
        }
    }
    if (tour) {
        AlertDialog(
            onDismissRequest = { tour = false },
            title = { AppText("Workspace tour") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    AppText("${index + 1} / ${steps.size}", color = Green)
                    AppText(current.getString("title"), style = MaterialTheme.typography.titleLarge)
                    AppText(current.getString("detail"))
                    AppText(current.getString("status"), color = Green)
                    PrimaryButton("Open this step", { visit(current) })
                }
            },
            dismissButton = {
                TextButton(onClick = { tour = false }) { AppText("Finish later") }
                if (index > 0) TextButton(onClick = { saveStep(steps[index - 1].getString("slug")) }) { AppText("Back") }
            },
            confirmButton = {
                TextButton(onClick = {
                    if (index == steps.lastIndex) {
                        saveStep("finished")
                        tour = false
                        expanded = true
                    } else saveStep(steps[index + 1].getString("slug"))
                }) { AppText(if (index == steps.lastIndex) "Finish tour" else "Next") }
            },
        )
    }
}
