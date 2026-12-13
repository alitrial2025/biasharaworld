package com.biashara.app.ui

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.Alignment
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import com.biashara.app.data.parseMinor
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import com.biashara.app.BuildConfig
import com.biashara.app.data.DemoStore
import com.biashara.app.data.json
import com.biashara.app.data.minorMoney
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

@Composable
internal fun LiveShopSetupScreen(store: DemoStore, back: () -> Unit, defaultKind: String, verify: (Boolean) -> Unit, orders: () -> Unit) {
    val backend = store.backend ?: return
    val context = LocalContext.current
    val uri = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    val host = BuildConfig.API_URL.trimEnd('/').ifBlank { "https://biasharaworld.vercel.app" }
    var saved by remember(backend) { mutableStateOf<JSONObject?>(null) }
    var profile by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    val website = (profile["kind"] ?: defaultKind) == "website"
    val liveWebsite = saved?.optJSONObject("live")?.optString("kind") == "website"
    var editing by remember { mutableStateOf(false) }
    var mode by remember { mutableStateOf("all") }
    var selected by remember { mutableStateOf<Set<Int>>(emptySet()) }
    var filter by remember { mutableStateOf("") }
    var limit by remember { mutableIntStateOf(40) }
    var notice by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var pending by remember { mutableStateOf<Pair<Pair<String, Long>, String>?>(null) }

    var photoError by remember { mutableStateOf("") }
    fun upload(key: String, image: android.net.Uri?) {
        if (image == null || busy) return
        busy = true
        photoError = ""
        notice = ""
        scope.launch {
            try {
                val path = backend.uploadStorefrontImage(context.contentResolver, image)
                profile = profile + (key to path)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (failure: Exception) {
                photoError = failure.message ?: "Could not upload this photo."
            } finally {
                busy = false
            }
        }
    }
    val cover = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { upload("cover", it) }
    val logo = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { upload("logo", it) }

    suspend fun load() {
        val setup = backend.storefront()
        val draft = setup.getJSONObject("draft")
        profile = shopProfile(setup)
        editing = setup.optLong("revision") == 0L
        mode = draft.optString("catalog", "all")
        val ids = draft.optJSONArray("products") ?: JSONArray()
        selected = (0 until ids.length()).map { ids.getInt(it) }.toSet()
        saved = setup
    }
    fun run(action: String? = null) {
        if (busy) return
        busy = true
        error = ""
        notice = ""
        scope.launch {
            try {
                val setup = saved
                if (action == "save" && setup != null) {
                    val draft = editedShopDraft(setup, profile, mode, selected)
                    backend.storefront(json("action" to "save", "username" to profile.getValue("username"),
                        "revision" to setup.getLong("revision"), "draft" to draft))
                    notice = if (website) "Website draft saved." else "Shop draft saved."
                } else if (action == "restore" && setup != null) {
                    backend.storefront(json("action" to "restore", "revision" to setup.getLong("revision")))
                    notice = "Restored the last published version to your draft."
                } else if (action != null && setup != null) {
                    val revision = setup.getLong("revision")
                    val signature = action to revision
                    val requestId = pending?.takeIf { it.first == signature }?.second ?: UUID.randomUUID().toString()
                    pending = signature to requestId
                    backend.storefront(json("action" to action, "revision" to revision, "requestId" to requestId))
                    pending = null
                    notice = if (action == "publish") {
                        if (website) "Website published." else "Shop published."
                    } else if (liveWebsite) "Website hidden." else "Shop hidden."
                }
                load()
                if (action == "publish" || action == "unpublish" || action == "restore" ||
                    (action == "save" && profile["kind"] != defaultKind)) backend.load()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (failure: Exception) {
                error = failure.message ?: "Could not update this page."
            } finally {
                busy = false
            }
        }
    }
    LaunchedEffect(backend) { if (backend.role == "Owner") run() }

    val draft = saved?.optJSONObject("draft")
    val publication = saved?.optJSONObject("publication")
    val publicPath = publication?.takeUnless { it.isNull("publicPath") }?.optString("publicPath").orEmpty()
    val status = publication?.optString("status").orEmpty()
    val verified = publication?.optBoolean("verified") == true
    val issues = publication?.optJSONArray("issues")?.strings().orEmpty()
    val ready = saved?.optLong("revision")?.let { it > 0 } == true
    val storedIds = draft?.optJSONArray("products") ?: JSONArray()
    val original = remember(saved) { saved?.let(::shopProfile) }
    val dirty = saved != null && (profile != original || draft?.optString("catalog") != mode ||
        selected != (0 until storedIds.length()).map { storedIds.getInt(it) }.toSet())
    val username = profile["username"].orEmpty()
    val validName = username.length in 3..40 && username.matches(Regex("[a-z0-9]+(-[a-z0-9]+)*"))

    var confirm by remember { mutableStateOf<String?>(null) }
    confirm?.let { action ->
        val restore = action == "restore"
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { AppText(when {
                restore -> "Restore the last published version?"
                website -> "Replace the shop with a website?"
                else -> "Replace the website with a shop?"
            }) },
            text = { AppText(when {
                restore -> "This replaces your draft and unsaved edits. Your public page and its visibility stay the same."
                website -> "Checkout will close and the shop will leave the directory. Existing orders are kept."
                else -> "Your shop will appear in Shops with the catalogue you selected."
            }) },
            confirmButton = { TextButton(onClick = { confirm = null; run(action) }) {
                AppText(if (restore) "Restore draft" else "Replace and publish")
            } },
            dismissButton = { TextButton(onClick = { confirm = null }) { AppText("Keep editing") } },
        )
    }
    var discard by remember { mutableStateOf<(() -> Unit)?>(null) }
    val leave: () -> Unit = { if (!busy) { if (dirty) discard = back else back() } }
    BackHandler(dirty || busy, onBack = leave)
    discard?.let { action ->
        AlertDialog(
            onDismissRequest = { discard = null },
            title = { AppText("Discard unsaved changes?") },
            confirmButton = { TextButton(onClick = { discard = null; action() }) { AppText("Discard") } },
            dismissButton = { TextButton(onClick = { discard = null }) { AppText("Keep editing") } },
        )
    }

    Page {
        PageTitle(if (website) "Website builder" else "Online shop", onBack = leave)
        if (backend.role != "Owner") {
            AppText("Only the business owner can manage this page.")
            return@Page
        }
        if (error.isNotEmpty() && saved == null) AppText(error, color = Coral)
        SurfaceCard(color = shopColor(profile["palette"])) {
            Eyebrow(if (dirty) "Unsaved changes" else status.ifBlank { "Page status" }, Color.White)
            Text(profile["name"].orEmpty().ifBlank { tr(if (website) "Your website" else "Your shop") }, fontSize = 25.sp, fontFamily = HeadingFont,
                fontWeight = FontWeight.ExtraBold, color = Color.White)
            if (!profile["headline"].isNullOrBlank()) Text(profile.getValue("headline"), color = Color.White)
            if (publicPath.isNotEmpty()) {
                Text(host + publicPath, color = Color.White)
                TextButton(onClick = { uri.openUri(host + publicPath) }) { AppText(if (liveWebsite) "View live website" else "View live shop", color = Color.White) }
                TextButton(onClick = {
                    val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, host + publicPath)
                    context.startActivity(Intent.createChooser(intent, tr(if (liveWebsite) "Share website link" else "Share shop link")))
                }) { AppText(if (liveWebsite) "Share website link" else "Share shop link", color = Color.White) }
            } else if (username.isNotBlank()) Text("@$username", color = Color.White)
            if (publication?.optBoolean("hasDraftChanges") == true || (dirty && saved?.optJSONObject("live") != null)) {
                TextButton(enabled = !busy, onClick = { confirm = "restore" }) {
                    AppText("Restore last published", color = Color.White)
                }
            }
        }
        if (saved != null) {
            SurfaceCard {
                SectionTitle(if (website) "Website details" else "Shop profile", if (editing) "Close" else "Edit", onClick = { editing = !editing })
                if (editing) {
                    ToolSelect("Public page type", profile["kind"].orEmpty(),
                        listOf("website" to "Business website", "shop" to "Online shop")) {
                        if (!busy && it != profile["kind"]) {
                            // Website saves omit the catalogue. Keep it available while the owner compares formats.
                            profile = profile + ("kind" to it)
                        }
                    }
                    if (publicPath.isNotEmpty() && website != liveWebsite) {
                        AppText("Publishing replaces your current page at the same address.", color = Amber)
                    }
                    for ((key, picker) in listOf("cover" to cover, "logo" to logo)) {
                        val path = profile[key].orEmpty()
                        val isCover = key == "cover"
                        if (path.isNotBlank()) {
                            AsyncImage(
                                model = if (path.startsWith("/api/storefront-media/")) host + path else path,
                                contentDescription = tr(if (isCover) "Cover photo" else "Logo"),
                                contentScale = if (isCover) ContentScale.Crop else ContentScale.Fit,
                                modifier = (if (isCover) Modifier.fillMaxWidth().height(140.dp) else Modifier.size(72.dp))
                                    .clip(RoundedCornerShape(12.dp)),
                            )
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            TextButton(enabled = !busy, onClick = {
                                picker.launch(arrayOf("image/jpeg", "image/png", "image/webp"))
                            }) { AppText(if (isCover) "Choose cover photo" else "Choose logo") }
                            if (path.isNotBlank()) TextButton(enabled = !busy, onClick = {
                                profile = profile + (key to "")
                            }) { AppText("Remove", color = Coral) }
                        }
                    }
                    if (photoError.isNotEmpty()) AppText(photoError, color = Coral)
                    AppText("JPEG, PNG or WebP up to 2.5 MB. Save the draft to keep your photos.", color = Muted)
                    val branches = store.liveState.optJSONObject("operations")?.optJSONArray("branches") ?: JSONArray()
                    ShopProfileFields(profile, busy, !saved!!.isNull("live"), branches) { key, value ->
                        profile = profile + (key to value)
                    }
                } else {
                    Text("@$username", color = Green)
                    if (!website) AppText(if (profile["fulfillment"] == "pickup") "Pickup" else "Delivery", color = Muted)
                }
            }
            SurfaceCard {
                AppText(if (website) "Services" else "Catalogue visibility", style = MaterialTheme.typography.titleMedium)
                if (!website) ToolSelect("Public product catalogue", mode, listOf("all" to "Show all inventory products",
                    "selected" to "Choose products", "off" to "No product checkout")) { if (!busy) mode = it }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = profile["showServices"].toBoolean(), enabled = !busy,
                        onCheckedChange = { profile = profile + ("showServices" to it.toString()) })
                    AppText("Show active services")
                }
                if (!website && mode == "selected") {
                    OutlinedTextField(filter, { filter = it; limit = 40 }, label = { AppText("Find inventory products") },
                        modifier = Modifier.fillMaxWidth(), singleLine = true)
                    val results = store.products.filter { it.name.contains(filter.trim(), ignoreCase = true) }
                    results.take(limit).forEach { product ->
                        androidx.compose.foundation.layout.Row {
                            Checkbox(checked = product.id in selected, enabled = !busy, onCheckedChange = { checked ->
                                selected = if (checked) selected + product.id else selected - product.id
                            })
                            AppText(product.name + " · " + minorMoney(product.priceMinor))
                        }
                    }
                    if (results.size > limit) TextButton(onClick = { limit += 40 }) { AppText("Show more products") }
                }
                if (!validName) AppText("Use 3–40 letters or digits with single hyphens for the username.", color = Muted)
                PrimaryButton(if (website) "Save website draft" else "Save shop draft", { run("save") }, enabled = validName && dirty && !busy)
                if (error.isNotEmpty()) AppText(error, color = Coral)
                if (notice.isNotEmpty()) AppText(notice, color = Green)
            }
            if (ready) SurfaceCard {
                AppText("Publication checklist", style = MaterialTheme.typography.titleMedium)
                AppText(if (verified) "Merchant verification complete" else "Merchant verification required")
                if (!verified) {
                    TextButton(enabled = !busy && !dirty, onClick = {
                        verify(saved?.optString("verification") == "company_verification_required")
                    }) { AppText("Complete verification") }
                }
                AppText(if (website) "Your website has its own public address and stays out of Shops." else "Publishing lists the saved storefront in Shops, including edits made in Shop builder.", color = Muted)
                if (dirty) AppText("Save your changes before publishing.", color = Green)
                issues.forEach { issue -> AppText(issue, color = Muted) }
                PrimaryButton("Publish saved draft", {
                    if ((saved?.optJSONObject("live") != null || saved?.optBoolean("published") == true) && website != liveWebsite) confirm = "publish"
                    else run("publish")
                }, enabled = !busy && !dirty && verified && issues.isEmpty())
                if (!saved!!.isNull("live") && saved?.optBoolean("published") == true)
                    TextButton(enabled = !busy && !dirty, onClick = { run("unpublish") }) { AppText(if (liveWebsite) "Unpublish website" else "Unpublish shop") }
            }
        }
        if (!website || (publicPath.isNotEmpty() && !liveWebsite)) TextButton(enabled = !busy, onClick = { if (dirty) discard = orders else orders() }) { AppText("Manage shop orders") }
        val target = if (website) "website" else "online-shop"
        TextButton(onClick = { uri.openUri("$host/login?next=%2Fdashboard%2F$target") }) {
            AppText(if (website) "Open website editor on web" else "Open Shop builder")
        }
        TextButton(enabled = !busy, onClick = { if (dirty) discard = { run() } else run() }) {
            AppText(if (busy) "Loading…" else "Reload saved setup")
        }
    }
}

private val textFields = listOf("name", "headline", "description", "cover", "logo", "template", "palette", "email", "phone",
    "whatsapp", "hours", "fulfillment", "branch", "pickup", "location", "actionLabel", "actionUrl")

internal fun shopProfile(setup: JSONObject): Map<String, String> {
    val draft = setup.getJSONObject("draft")
    return textFields.associateWith { draft.optString(it) } + mapOf(
        "kind" to draft.optString("kind", "shop"),
        "username" to setup.optString("username"),
        "fee" to java.math.BigDecimal.valueOf(draft.optLong("fee"), 2).toPlainString(),
        "showServices" to draft.optBoolean("showServices").toString(),
    )
}

// Preserve media and per-product descriptions authored in the web builder.
internal fun editedShopDraft(
    setup: JSONObject, profile: Map<String, String>, mode: String, selected: Set<Int>,
): JSONObject {
    val draft = JSONObject(setup.getJSONObject("draft").toString())
    for (key in textFields) draft.put(key, profile.getValue(key).trim())
    draft.put("kind", profile["kind"])
    if (profile["kind"] == "website") {
        return draft.put("catalog", "off").put("products", JSONArray()).put("fee", 0)
            .put("showServices", profile["showServices"].toBoolean())
    }
    if (profile["fulfillment"] == "delivery") {
        val fee = parseMinor(profile.getValue("fee"))
        require(fee <= 1_000_000_000L) { "Delivery fee must be at most KES 10,000,000." }
        draft.put("fee", fee)
    }
    return draft.put("catalog", mode).put("products", JSONArray(selected.toList()))
        .put("showServices", profile["showServices"].toBoolean())
}

@Composable
internal fun ShopProfileFields(
    profile: Map<String, String>, busy: Boolean, locked: Boolean, branches: JSONArray,
    change: (String, String) -> Unit,
) {
    @Composable
    fun field(key: String, label: String, limit: Int, keyboard: KeyboardType = KeyboardType.Text) {
        OutlinedTextField(
            value = profile[key].orEmpty(),
            onValueChange = { change(key, if (key == "username") it.lowercase().trim().take(limit) else it.take(limit)) },
            label = { AppText(label) }, modifier = Modifier.fillMaxWidth(),
            singleLine = key != "description", enabled = !busy && !(key == "username" && locked),
            keyboardOptions = KeyboardOptions(keyboardType = keyboard),
        )
    }
    @Composable
    fun choice(key: String, label: String, options: List<Pair<String, String>>) {
        ToolSelect(label, profile[key].orEmpty(), options) { if (!busy) change(key, it) }
    }
    val website = profile["kind"] == "website"
    field("username", if (website) "Website username" else "Shop username", 40, KeyboardType.Ascii)
    field("name", if (website) "Public business name" else "Public shop name", 100)
    field("headline", "Homepage headline", 100)
    field("description", "About the business", 600)
    if (website) choice("template", "Website design", listOf("" to "Choose a design", "studio" to "Studio",
        "market" to "Panorama", "directory" to "Profile"))
    else choice("template", "Storefront design", listOf("" to "Choose a design", "market" to "Market", "studio" to "Studio", "directory" to "Directory"))
    AppText("Colour palette", style = MaterialTheme.typography.titleMedium)
    val colours = listOf("forest" to "Forest", "clay" to "Clay", "plum" to "Plum", "ocean" to "Ocean")
    for (pair in colours.chunked(2)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((id, label) in pair) {
                val ink = shopColor(id)
                val active = profile["palette"] == id
                val shape = RoundedCornerShape(12.dp)
                Row(
                    Modifier.weight(1f).clip(shape)
                        .background(if (active) ink.copy(alpha = .09f) else Color.Transparent)
                        .border(if (active) 2.dp else 1.dp, if (active) ink else Muted.copy(alpha = .28f), shape)
                        .selectable(selected = active, enabled = !busy, role = Role.RadioButton) { change("palette", id) }
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(Modifier.size(24.dp).background(ink, CircleShape))
                    AppText(label, fontWeight = if (active) FontWeight.Bold else FontWeight.Normal)
                }
            }
        }
    }
    AppText("Public contact details", style = MaterialTheme.typography.titleMedium)
    AppText("Add at least one contact method for customers.", color = Muted)
    field("email", "Public email address", 200, KeyboardType.Email)
    field("phone", "Phone", 30, KeyboardType.Phone)
    field("whatsapp", "WhatsApp", 18, KeyboardType.Phone)
    field("hours", "Opening hours", 240)
    if (website) {
        field("location", "Public location", 180)
        AppText("Add an optional button. Without a custom link, published appointments or tickets appear when available, otherwise visitors see your contact details.", color = Muted)
        field("actionLabel", "Button label", 48)
        field("actionUrl", "Button link (HTTPS)", 2048, KeyboardType.Uri)
        return
    }
    if (branches.length() > 1) choice("branch", "Fulfilment branch", List(branches.length()) {
        val branch = branches.getJSONObject(it)
        branch.getString("id") to branch.getString("name")
    })
    choice("fulfillment", "Fulfilment", listOf("pickup" to "Pickup", "delivery" to "Delivery"))
    if (profile["fulfillment"] == "pickup") field("pickup", "Pickup location", 240)
    else field("fee", "Delivery fee (KES)", 12, KeyboardType.Decimal)
}
