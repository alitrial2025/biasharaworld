package com.biashara.app.ui

import android.view.HapticFeedbackConstants
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Article
import androidx.compose.material.icons.automirrored.outlined.FactCheck
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.outlined.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private enum class Tab(val target: Screen, val label: String, val outline: ImageVector, val solid: ImageVector) {
    Home(Screen.HOME, "Home", Icons.Outlined.Home, Icons.Rounded.Home),
    Sales(Screen.SALES, "Sales", Icons.Outlined.ShoppingBag, Icons.Rounded.ShoppingBag),
    Stock(Screen.STOCK, "Stock", Icons.Outlined.Inventory2, Icons.Rounded.Inventory2),
    Shops(Screen.SHOPS, "Shops", Icons.Outlined.Storefront, Icons.Rounded.Storefront),
    Website(Screen.SHOP_SETUP, "Website", Icons.Outlined.Language, Icons.Rounded.Language),
    Search(Screen.SEARCH, "Search", Icons.Outlined.Search, Icons.Rounded.Search),
    More(Screen.MORE, "More", Icons.Outlined.GridView, Icons.Rounded.GridView),
}

// Null is the action button. Website staff have no public page editor.
private fun tabs(live: Boolean, industry: Industry, role: String): List<Tab?> = when {
    !live -> listOf(Tab.Home, Tab.Sales, null, Tab.Stock, Tab.More)
    industry.siteKind == "shop" -> listOf(Tab.Home, Tab.Shops, null, Tab.Search, Tab.More)
    industry.allows("website", role) -> listOf(Tab.Home, Tab.Website, null, Tab.Search, Tab.More)
    else -> listOf(Tab.Home, Tab.Search, Tab.More, null)
}

internal fun IndustryCatalog.quickActions(
    industry: Industry, role: String, live: Boolean, cart: Int,
): List<WorkspaceTool> {
    val actions = if (live) buildList {
        addAll(search(industry, role, "").take(3))
        if ("inventory" in industry.tools && industry.allows("sales/new", role)) {
            add(WorkspaceTool("scanner", "Barcode scanner"))
        }
    } else listOf(
        WorkspaceTool("sales/new", "New sale"),
        WorkspaceTool("scanner", "Barcode scanner"),
        WorkspaceTool("customers", "Customers"),
    )
    val resume = cart > 0 && (!live || industry.allows("sales/new", role))
    return if (resume) listOf(WorkspaceTool("sales/new", "Resume sale")) +
        actions.filterNot { it.slug == "sales/new" } else actions
}

private val dockBrush = Brush.linearGradient(listOf(Color(0xFF17483A), Color(0xFF0C3027), Color(0xFF09291F)))
private val actionBrush = Brush.verticalGradient(listOf(Color(0xFFD6FF98), Spring))
private val dimIcon = Color(0xFFC2D6CC)

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun WorkspaceDock(
    parent: Screen,
    live: Boolean,
    industry: Industry,
    role: String,
    catalog: IndustryCatalog,
    cart: Int,
    navigate: (Screen) -> Unit,
    open: (String, String) -> Unit,
) {
    val tabs = remember(live, industry, role) { tabs(live, industry, role) }
    val actions = remember(live, industry, role, cart, catalog) { catalog.quickActions(industry, role, live, cart) }
    var expanded by remember(live, industry, role) { mutableStateOf(false) }
    val view = LocalView.current
    val index = tabs.indexOfFirst { it?.target == parent }.coerceAtLeast(0)
    val position by animateFloatAsState(index.toFloat(), spring(0.86f, 410f), label = "Selected tab")
    val resume = cart > 0 && actions.firstOrNull()?.slug == "sales/new"
    if (expanded) {
        ActionSheet(actions, if (live) industry.label else "Sales", { expanded = false }) {
            expanded = false
            open(it.slug, it.module)
        }
    }
    if (WindowInsets.isImeVisible) return
    Box(
        Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal))
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .shadow(9.dp, CircleShape, ambientColor = Forest, spotColor = Forest)
            .background(dockBrush, CircleShape)
            .border(1.dp, Color.White.copy(alpha = .12f), CircleShape)
            .padding(7.dp),
    ) {
        // Position the indicator independently so it can travel behind the centre button.
        BoxWithConstraints(Modifier.matchParentSize()) {
            val width = maxWidth / tabs.size
            Box(Modifier.width(width).fillMaxHeight().offset { androidx.compose.ui.unit.IntOffset((width * position).roundToPx(), 0) }
                .clip(CircleShape).background(Color.White.copy(alpha = .115f))
                .border(1.dp, Color.White.copy(alpha = .09f), CircleShape))
        }
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).selectableGroup(), verticalAlignment = Alignment.CenterVertically) {
            tabs.forEachIndexed { i, tab ->
                val interactions = remember { MutableInteractionSource() }
                val pressed by interactions.collectIsPressedAsState()
                val press by animateFloatAsState(if (pressed) .90f else 1f, spring(.7f, 720f), label = "Press")
                val cell = Modifier.weight(1f).heightIn(min = 58.dp).fillMaxHeight()
                    .graphicsLayer { scaleX = press; scaleY = press }.clip(CircleShape)
                if (tab != null) {
                    val selected = i == index
                    val color by animateColorAsState(if (selected) Spring else dimIcon, tween(170), label = "Tab tint")
                    val lift by animateFloatAsState(if (selected) 1f else 0f, spring(.64f, 460f), label = "Tab lift")
                    Column(
                        cell.selectable(selected, interactions, ripple(), role = Role.Tab) {
                            if (!selected) view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                            navigate(tab.target)
                        }.padding(vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
                    ) {
                        Icon(if (selected) tab.solid else tab.outline, null,
                            Modifier.size(23.dp).graphicsLayer {
                                translationY = -lift * 1.dp.toPx()
                                scaleX = 1f + lift * .075f
                                scaleY = scaleX
                            }, tint = color)
                        AppText(tab.label, color = if (selected) Color.White else dimIcon,
                            fontSize = 11.sp, lineHeight = 14.sp,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    }
                } else {
                    val label = if (live) "Quick actions" else if (resume) "Resume sale" else "New sale"
                    val angle by animateFloatAsState(if (expanded) (if (live) -15f else 45f) else 0f, spring(.8f, 460f), label = "Action rotation")
                    val badge = tr("Items in cart") + " · " + cart
                    val shortcut = actions.firstOrNull()
                    Box(cell.combinedClickable(
                        interactionSource = interactions, indication = null, role = Role.Button,
                        onLongClickLabel = tr(if (live && shortcut != null) shortcut.label else "Quick actions"),
                        onLongClick = {
                            if (live && shortcut != null) open(shortcut.slug, shortcut.module) else expanded = true
                        },
                        onClick = {
                            view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                            if (live) expanded = true else navigate(Screen.NEW_SALE)
                        },
                    ).semantics { if (resume) stateDescription = badge }, contentAlignment = Alignment.Center) {
                        Box(Modifier.size(50.dp), contentAlignment = Alignment.Center) {
                            Box(Modifier.matchParentSize().background(actionBrush, CircleShape)
                                .border(1.dp, Color.White.copy(alpha = .52f), CircleShape))
                            Icon(if (live) Icons.Rounded.Bolt else Icons.Rounded.Add, tr(label),
                                Modifier.size(30.dp).graphicsLayer { rotationZ = angle }, tint = Forest)
                            if (resume) {
                                Box(Modifier.align(Alignment.TopEnd).defaultMinSize(20.dp, 20.dp)
                                    .background(Forest, CircleShape).border(1.dp, Spring, CircleShape)
                                    .clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
                                    AppText(if (cart > 99) "99+" else cart.toString(), Modifier.padding(horizontal = 3.dp),
                                        color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun actionIcon(tool: WorkspaceTool) = when (tool.slug) {
    "sales/new" -> Icons.Outlined.ShoppingBag
    "inventory" -> Icons.Outlined.Inventory2
    "scanner" -> Icons.Outlined.QrCodeScanner
    "customers" -> Icons.Outlined.People
    "expenses", "register" -> Icons.Outlined.Payments
    "bookings", "bookings/today" -> Icons.Outlined.CalendarMonth
    "deliveries", "transfers" -> Icons.Outlined.LocalShipping
    "online-shop" -> Icons.Outlined.Storefront
    "website" -> Icons.Outlined.Language
    "industry/attention" -> Icons.AutoMirrored.Outlined.FactCheck
    else -> Icons.AutoMirrored.Outlined.Article
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ActionSheet(actions: List<WorkspaceTool>, subtitle: String, dismiss: () -> Unit, choose: (WorkspaceTool) -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var closing by remember { mutableStateOf(false) }
    fun close(action: WorkspaceTool? = null) {
        if (closing) return
        scope.launch {
            closing = true
            try {
                sheet.hide()
                if (action == null) dismiss() else choose(action)
            } finally {
                closing = false
            }
        }
    }
    ModalBottomSheet(onDismissRequest = dismiss, sheetState = sheet, containerColor = Surface,
        shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp)) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
            .padding(horizontal = 22.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Eyebrow(subtitle, Green)
                    AppText("Quick actions", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
                }
                IconButton(onClick = { close() }) { Icon(Icons.Rounded.Close, tr("Close"), tint = Ink) }
            }
            Spacer(Modifier.height(2.dp))
            actions.forEachIndexed { i, action ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(if (i == 0) Forest else Canvas)
                    .clickable(role = Role.Button) { close(action) }.padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(42.dp).background(if (i == 0) Spring else Mint, CircleShape), contentAlignment = Alignment.Center) {
                        Icon(actionIcon(action), null, tint = if (i == 0) Forest else Green)
                    }
                    AppText(action.label, Modifier.weight(1f), color = if (i == 0) Color.White else Ink,
                        style = MaterialTheme.typography.titleMedium)
                    Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.size(19.dp), tint = if (i == 0) Spring else Muted)
                }
            }
        }
    }
}
