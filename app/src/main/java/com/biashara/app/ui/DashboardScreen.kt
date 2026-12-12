package com.biashara.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.border
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.biashara.app.data.DemoStore
import com.biashara.app.data.report
import com.biashara.app.data.minorMoney
import com.biashara.app.data.money

@Composable
fun DashboardScreen(store: DemoStore, navigate: (Screen) -> Unit, onBranch: () -> Unit = {}) {
    var search by remember { mutableStateOf("") }
    var period by remember { mutableStateOf(if (store.real) "Week" else "Day") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        Column(
            Modifier.fillMaxWidth().background(Forest).padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).padding(end = 12.dp)) {
                    AppText("Jambo, ${store.ownerName}", style = MaterialTheme.typography.headlineMedium, color = Color.White)
                    Row(
                        Modifier.clickable { onBranch() }.heightIn(min = 38.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AppText(
                            "${store.businessName} · ${store.operations.branchName}",
                            modifier = Modifier.weight(1f, fill = false),
                            fontSize = 12.sp,
                            color = Color(0xFFD0E7D9),
                        )
                        AppIcon(Icons.Outlined.KeyboardArrowDown, null, Modifier.size(18.dp), tint = Spring)
                    }
                }
                OwnerAvatar(
                    store.ownerName,
                    Modifier.clip(CircleShape).clickable { navigate(Screen.PROFILE) }
                        .semantics { contentDescription = tr("Business Profile") },
                )
            }
            SearchBox(search, { search = it }, "Search products…")
        }
        Column(
            Modifier.padding(horizontal = 18.dp).padding(top = 18.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            if (search.isNotBlank()) {
                val results = store.products.filter { it.name.contains(search, true) }
                if (results.isEmpty()) AppText("No products found", fontSize = 12.sp, color = Muted)
                results.take(3).forEach { p ->
                    Row(
                        Modifier.fillMaxWidth().clickable { navigate(Screen.STOCK) }.padding(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        ProductArt(p.art, Modifier.size(32.dp, 39.dp))
                        AppText(
                            p.name,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(start = 10.dp).weight(1f),
                        )
                        AppText(minorMoney(p.priceMinor), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val actions =
                    listOf(
                        Triple("New Sale", Icons.Outlined.PointOfSale, Screen.NEW_SALE),
                        Triple("Add Stock", Icons.Outlined.Inventory2, Screen.STOCK),
                        Triple("Expenses", Icons.Outlined.Receipt, if (store.real) Screen.EXPENSES else Screen.REPORTS),
                        Triple("Customers", Icons.Outlined.PeopleOutline, Screen.CUSTOMERS),
                    )
                actions.forEachIndexed { i, (label, icon, route) ->
                    Column(
                        Modifier.weight(1f)
                            .clickable { navigate(route) }
                            .padding(vertical = 3.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(9.dp),
                    ) {
                        IconTile(icon, if (i == 0) Forest else Green, if (i == 0) Spring else Surface, 46)
                        AppText(label, fontSize = 11.sp, fontWeight = FontWeight.Medium, color = Ink)
                    }
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    SummaryCard(
                        "Total Sales",
                        com.biashara.app.data.minorMoney(store.branchSalesMinor),
                        if(store.real)"Recorded today" else "↑ 12%",
                        Modifier.weight(1f),
                        featured = true,
                    )
                    SummaryCard(
                        "Profit",
                        if(store.real)minorMoney(store.report().profit) else "KES 3,890",
                        if(store.real)"Recorded today" else "↑ 8%",
                        Modifier.weight(1f),
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    SummaryCard(
                        "Expenses",
                        if(store.real)minorMoney(store.report().expenses) else "KES 2,300",
                        if(store.real)"Recorded today" else "↑ 5%",
                        Modifier.weight(1f),
                    )
                    SummaryCard(
                        "Pending Debts",
                        "KES ${money(store.customers.sumOf{it.balance})}",
                        "${store.customers.count{it.balance>0}} customers",
                        Modifier.weight(1f),
                    )
                }
            }
            SurfaceCard {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    AppText(
                        "Sales Trend",
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.weight(1f),
                    )
                    Row(
                        Modifier.background(Canvas, CircleShape)
                            .clickable { period = if (period == "Day") "Week" else "Day" }
                            .padding(horizontal = 16.dp, vertical = 11.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AppText(period, fontSize = 11.sp)
                        AppIcon(Icons.Outlined.KeyboardArrowDown, null, Modifier.size(14.dp))
                    }
                }
                if (store.real && period == "Day") {
                    val today = store.report()
                    AppText(minorMoney(today.sales), style = MaterialTheme.typography.headlineSmall)
                    AppText("${today.receipts.size} sales", color = Muted)
                } else {
                    SalesChart(
                        bars = period == "Day",
                        modifier = Modifier.fillMaxWidth(),
                        series = if (store.real) store.report(7).series else null,
                    )
                }
            }
            if (store.lowStock.isNotEmpty()) Row(
                Modifier.fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(Sand)
                    .clickable { navigate(Screen.STOCK) }
                    .padding(13.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AppIcon(Icons.Outlined.Inventory2, null, Modifier.size(20.dp), tint = Amber)
                Column(Modifier.weight(1f).padding(start = 10.dp)) {
                    AppText(
                        "${store.lowStock.size} products need restocking",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                    AppText(
                        "Check your inventory",
                        fontSize = 12.sp,
                        color = Amber,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
                AppIcon(Icons.Outlined.ChevronRight, null, Modifier.size(17.dp), tint = Amber)
            }
            Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
                SectionTitle("Recent Sales", "View all", { navigate(Screen.SALES) })
                val recent = store.sales.filter { it.branch == store.operations.branch }.take(3)
                if (recent.isEmpty()) AppText("Completed sales will appear here.", color = Muted)
                recent.forEach { s ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        IconTile(Icons.Outlined.ShoppingBag, Green, Mint, 35)
                        Column(Modifier.weight(1f).padding(start = 10.dp)) {
                            AppText(s.customer, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                            AppText(
                                "#${s.id} · ${s.method}",
                                fontSize = 12.sp,
                                color = Muted,
                                modifier = Modifier.padding(top = 3.dp),
                            )
                        }
                        AppText(
                            minorMoney(s.amountMinor),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
            Row(
                Modifier.fillMaxWidth()
                    .clip(RoundedCornerShape(15.dp))
                    .background(Mint)
                    .clickable { navigate(Screen.ASSISTANT) }
                    .padding(15.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AppIcon(
                    Icons.Outlined.AutoAwesome,
                    null,
                    Modifier.size(24.dp),
                    tint = Green,
                )
                Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                    AppText("BiasharaAI", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    AppText(
                        "Your business assistant",
                        fontSize = 12.sp,
                        color = Muted,
                        modifier = Modifier.padding(top = 3.dp),
                    )
                }
                AppIcon(Icons.Outlined.ChevronRight, null, Modifier.size(18.dp), tint = Muted)
            }
        }
    }
}

@Composable
private fun SummaryCard(
    title: String,
    value: String,
    detail: String,
    modifier: Modifier,
    featured: Boolean = false,
) {
    val shape = RoundedCornerShape(14.dp)
    val label = if (featured) Color(0xFFD0E7D9) else Muted
    Column(
        modifier.clip(shape)
            .background(if (featured) Forest else Surface)
            .border(1.dp, if (featured) Forest else Line, shape)
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        AppText(title, fontSize = 12.sp, color = label, fontWeight = FontWeight.Medium)
        AppText(value, fontSize = 19.sp, fontWeight = FontWeight.Bold,
            letterSpacing = (-.5).sp, color = if (featured) Spring else Ink)
        AppText(detail, fontSize = 11.sp, color = label)
    }
}
