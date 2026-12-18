package com.biashara.app.ui

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.biashara.app.BuildConfig
import com.biashara.app.R
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import org.json.JSONObject

private val filters = listOf("all" to "All shops", "products" to "Products",
    "services" to "Services", "pickup" to "Pickup", "delivery" to "Delivery")

@Composable
internal fun ShopsScreen(
    load: suspend (String, String, List<String>?, String?) -> JSONObject,
    back: (() -> Unit)? = null,
    manage: (() -> Unit)? = null,
) {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("shop-directory", Context.MODE_PRIVATE) }
    var saved by remember { mutableStateOf(prefs.getStringSet("saved", null).orEmpty().toSet()) }
    var savedOnly by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("all") }
    val handles = if (savedOnly) saved.sorted() else null
    val search = query.trim()
    var shops by remember(search, filter, handles) { mutableStateOf(emptyList<JSONObject>()) }
    var next by remember(search, filter, handles) { mutableStateOf<String?>(null) }
    var after by remember(search, filter, handles) { mutableStateOf<String?>(null) }
    var retry by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var failed by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    LaunchedEffect(search, filter, handles, after, retry) {
        failed = false
        loading = true
        try {
            if (handles?.isEmpty() == true) return@LaunchedEffect
            if (search.isNotEmpty() && after == null) delay(260)
            val result = load(search, filter, handles, after)
            val page = result.getJSONArray("shops")
            shops = shops + List(page.length()) { page.getJSONObject(it) }
            next = if (result.isNull("next")) null else result.getString("next")
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            failed = true
        } finally {
            loading = false
        }
    }
    fun reset() {
        query = ""
        filter = "all"
        savedOnly = false
        focus.clearFocus()
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().imePadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Row(Modifier.widthIn(max = 620.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                if (back != null) IconButton(onClick = back) { AppIcon(Icons.AutoMirrored.Outlined.ArrowBack, "Go back") }
                AppText("Shops", Modifier.weight(1f), fontFamily = HeadingFont, fontWeight = FontWeight.ExtraBold,
                    color = Ink, fontSize = 26.sp, letterSpacing = (-1).sp)
                if (manage != null) TextButton(onClick = manage) { AppText("My shop", color = Green) }
                FilterChip(
                    selected = savedOnly, onClick = { savedOnly = !savedOnly },
                    label = { AppText("Saved") },
                    leadingIcon = { AppIcon(if (savedOnly) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        null, Modifier.size(17.dp)) }, shape = CircleShape,
                )
            }
        }
        item {
            Box(Modifier.widthIn(max = 620.dp).fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Forest)) {
                Box(Modifier.matchParentSize()) {
                    Image(painterResource(R.drawable.shops_textiles), null,
                        Modifier.fillMaxHeight().fillMaxWidth(.80f).align(Alignment.CenterEnd),
                        contentScale = ContentScale.Crop, alignment = androidx.compose.ui.BiasAlignment(0f, -0.55f))
                }
                Box(Modifier.matchParentSize().background(Brush.horizontalGradient(
                    0f to Forest, .39f to Forest.copy(.94f), .80f to Forest.copy(.03f))))
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(22.dp)) {
                    Column(Modifier.fillMaxWidth(.65f)) {
                        AppText("Shop local.", fontFamily = HeadingFont, color = Color.White, fontSize = 30.sp,
                            fontWeight = FontWeight.ExtraBold, letterSpacing = (-1.4).sp)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            AppIcon(Icons.Filled.Verified, null, Modifier.size(16.dp), Spring)
                            AppText("Verified merchants", color = Spring, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    OutlinedTextField(
                        query, { query = it.take(100) }, modifier = Modifier.fillMaxWidth(),
                        placeholder = { AppText("Search shops, products or services", fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        singleLine = true, shape = CircleShape,
                        leadingIcon = { AppIcon(Icons.Outlined.Search, null, tint = Green) },
                        trailingIcon = if (query.isEmpty()) null else ({
                            IconButton(onClick = { query = "" }) { AppIcon(Icons.Outlined.Close, "Clear search") }
                        }),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
                        colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = Surface,
                            unfocusedContainerColor = Surface, unfocusedBorderColor = Color.Transparent, focusedBorderColor = Spring),
                    )
                }
            }
        }
        item {
            Row(Modifier.widthIn(max = 620.dp).fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                filters.forEach { (id, label) ->
                    FilterChip(
                        selected = filter == id, onClick = { filter = id; focus.clearFocus() },
                        label = { AppText(label) }, shape = CircleShape,
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Forest, selectedLabelColor = Color.White),
                    )
                }
            }
        }
        if (savedOnly) item { AppText("Saved on this device", fontSize = 13.sp, color = Muted) }
        items(shops, key = { it.getString("username") }) { shop ->
            val username = shop.getString("username")
            ShopCard(shop, username in saved) {
                if (username !in saved && saved.size >= 50) {
                    Toast.makeText(context, tr("Remove a saved shop to add another."), Toast.LENGTH_SHORT).show()
                } else {
                    saved = if (username in saved) saved - username else saved + username
                    prefs.edit().putStringSet("saved", saved).apply()
                }
            }
        }
        item {
            Column(Modifier.padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                when {
                    loading -> CircularProgressIndicator(color = Green)
                    failed -> {
                        AppText("Could not load shops.", color = Ink)
                        TextButton(onClick = { retry++ }) { AppText("Retry") }
                    }
                    shops.isEmpty() -> {
                        val browsing = !savedOnly && search.isEmpty() && filter == "all"
                        AppIcon(Icons.Outlined.Storefront, null, Modifier.size(40.dp), Green)
                        AppText(when {
                            browsing -> "No shops published yet"
                            handles?.isEmpty() == true -> "No saved shops yet"
                            else -> "No matching shops"
                        }, color = Ink, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        if (browsing) {
                            AppText("New shops will appear here when merchants publish them.", color = Muted)
                            TextButton(onClick = { retry++ }) { AppText("Refresh") }
                        } else {
                            TextButton(onClick = ::reset) { AppText("Browse all shops") }
                        }
                    }
                    next != null -> OutlinedButton(onClick = { after = next }) { AppText("Load more shops") }
                }
            }
        }
    }
}

internal fun shopColor(palette: String?) = when (palette) {
    "clay" -> Color(0xFF7A3826)
    "plum" -> Color(0xFF513565)
    "ocean" -> Color(0xFF174371)
    else -> Forest
}

@Composable
private fun ShopCard(shop: JSONObject, saved: Boolean, toggle: () -> Unit) {
    val username = shop.getString("username")
    val host = BuildConfig.API_URL.trimEnd('/')
    val url = "$host/$username"
    val uri = LocalUriHandler.current
    val context = LocalContext.current
    val photo = shop.optString("image")
    val image = when {
        photo.startsWith("/api/storefront-media/") -> host + photo
        photo.startsWith("https://") -> photo
        else -> null
    }
    fun visit(link: String) {
        try {
            uri.openUri(link)
        } catch (_: IllegalArgumentException) {
            Toast.makeText(context, tr("Could not open this link."), Toast.LENGTH_SHORT).show()
        }
    }
    Column(Modifier.widthIn(max = 620.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp))
        .background(Surface).clickable { visit(url) }) {
        Box(Modifier.fillMaxWidth().height(146.dp).background(shopColor(shop.optString("palette")))
            .drawBehind {
                val stripe = size.width / 10
                for (i in 0..6) {
                    val start = i * 2 * stripe
                    drawLine(Color.White.copy(.05f), Offset(start, 0f),
                        Offset(start - stripe * 2, size.height), stripe)
                }
            }) {
            AppIcon(Icons.Outlined.Storefront, null, Modifier.align(Alignment.Center).size(50.dp), Color.White)
            if (image != null) AsyncImage(image, null, Modifier.matchParentSize(), contentScale = ContentScale.Crop)
            Row(Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.End) {
                IconButton(onClick = toggle, modifier = Modifier.background(Surface, CircleShape)) {
                    AppIcon(if (saved) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        if (saved) "Unsave shop" else "Save shop", tint = Green)
                }
            }
        }
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(shop.getString("name"), fontFamily = HeadingFont, fontWeight = FontWeight.Bold,
                        color = Ink, fontSize = 20.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text("@$username", fontSize = 13.sp, color = Green)
                }
                IconButton(onClick = {
                    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url)
                    context.startActivity(Intent.createChooser(send, null))
                }) { AppIcon(Icons.Outlined.Share, "Share shop", tint = Green) }
            }
            val headline = shop.optString("headline")
            if (headline.isNotBlank()) Text(headline, color = Muted, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val products = shop.optInt("products")
            val services = shop.optInt("services")
            val details = listOfNotNull(
                tr(if (shop.optString("fulfillment") == "pickup") "Pickup" else "Delivery"),
                if (products > 0) "$products " + tr(if (products == 1) "product" else "products") else null,
                if (services > 0) "$services " + tr(if (services == 1) "service" else "services") else null,
            )
            Text(details.joinToString("  ·  "), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Green)
            shop.optJSONObject("product")?.let { product ->
                OutlinedButton(onClick = { visit("$url?product=${product.getInt("id")}") }) {
                    Text(product.getString("name"))
                    AppIcon(Icons.Outlined.NorthEast, null, Modifier.size(18.dp))
                }
            }
        }
    }
}
