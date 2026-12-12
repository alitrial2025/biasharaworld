@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.biashara.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.biashara.app.data.*

@Composable
fun NewSaleScreen(
    store: DemoStore,
    onBack: () -> Unit,
    onComplete: () -> Unit,
    onTool: (String) -> Unit = {},
) {
    var query by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("All") }
    var payment by remember { mutableStateOf(false) }
    var paymentError by remember { mutableStateOf("") }
    var paymentAttempted by remember { mutableStateOf(false) }
    var method by rememberSaveable { mutableStateOf("M-Pesa") }
    var receipt by remember { mutableStateOf<Sale?>(null) }
    val backend = store.backend
    val canSell = !store.real || backend?.role in listOf("Owner", "Manager", "Cashier")
    val blocked = backend?.busy == true || backend?.hasPending == true
    val quote = if (store.itemCount > 0) runCatching { store.operations.price() } else null
    val total = quote?.getOrNull()?.optLong("total")
    val readyToRecord = canSell && !blocked && total != null

    fun openPayment(nextMethod: String) {
        method = nextMethod
        paymentError = ""
        paymentAttempted = false
        payment = true
    }

    Column(Modifier.fillMaxSize().imePadding().padding(horizontal = 18.dp).padding(top = 12.dp)) {
        PageTitle("New Sale", onBack = onBack) {
            if (store.itemCount > 0)
                TextButton(
                    enabled = canSell && !blocked,
                    onClick = { store.operations.command("clearCart") },
                ) {
                    AppText(
                        "Clear cart",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = Green,
                    )
                }
        }
        Spacer(Modifier.height(18.dp))
        SearchBox(query, { query = it }, "Search name, SKU or barcode") {
            IconButton(onClick = { onTool("scanner") }, enabled = canSell && !blocked) {
                AppIcon(Icons.Outlined.QrCodeScanner, "Scan barcode", Modifier.size(19.dp), tint = Muted)
            }
        }
        Spacer(Modifier.height(16.dp))
        FilterPills(listOf("All", "In cart", "Recent"), filter, { filter = it })
        Row(
            Modifier.fillMaxWidth().padding(top = 10.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
        ) {
            listOf("Hold" to "baskets", "Offers" to "promotions", "Split pay" to "split-payments")
                .forEach { (label, tool) ->
                    TextButton(enabled = canSell && !blocked, onClick = { onTool(tool) }) {
                        AppText(label, fontSize = 11.sp, color = Green)
                    }
                }
        }
        Spacer(Modifier.height(8.dp))
        val recentProductIds = if (filter == "Recent") {
            store.operations.state.records("receipts")
                .asSequence().filter { it.optString("branch") == store.operations.branch }.take(10)
                .flatMap { it.records("lines").asSequence() }.map { it.optInt("productId") }.toSet()
        } else emptySet()
        val term = query.trim()
        val products =
            store.products.filter {
                (it.name.contains(term, true) || it.sku.contains(term, true) || it.barcode.contains(term)) &&
                    when (filter) {
                        "In cart" -> (store.cart[it.id] ?: 0) > 0
                        "Recent" -> it.id in recentProductIds
                        else -> true
                    }
            }
        LazyColumn(
            Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            contentPadding = PaddingValues(bottom = 12.dp),
        ) {
            if (products.isEmpty())
                item {
                    EmptyState(
                        if (filter == "In cart") "Your basket is waiting" else "No products found",
                        if (filter == "In cart") "Add something from All products."
                        else if (filter == "Recent" && term.isBlank()) "Products from recent sales at this branch will appear here."
                        else "Try a different name, SKU, or barcode.",
                    )
                }
            items(products, key = { it.id }) { p ->
                Row(
                    Modifier.fillMaxWidth().padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ProductArt(p.art)
                    Column(Modifier.weight(1f).padding(horizontal = 11.dp)) {
                        AppText(
                            p.name,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        AppText(
                            p.detail.substringBefore(" ·"),
                            fontSize = 11.sp,
                            color = Muted,
                            modifier = Modifier.padding(top = 3.dp),
                        )
                        AppText(
                            minorMoney(p.priceMinor),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Ink,
                            modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                    val qty = store.cart[p.id] ?: 0
                    if (qty > 0) {
                        Row(
                            Modifier.background(Mint, RoundedCornerShape(12.dp)),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            IconButton(
                                onClick = { store.remove(p.id) },
                                enabled = canSell && !blocked,
                            ) {
                                AppIcon(
                                    Icons.Outlined.Remove,
                                    "Remove ${p.name}",
                                    Modifier.size(15.dp),
                                    tint = Ink,
                                )
                            }
                            AppText(
                                qty.toString(),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.widthIn(min = 12.dp),
                            )
                            IconButton(
                                onClick = { store.add(p.id) },
                                enabled = canSell && !blocked && qty < store.operations.available(p.id),
                            ) {
                                AppIcon(
                                    Icons.Outlined.Add,
                                    "Add ${p.name}",
                                    Modifier.size(15.dp),
                                    tint =
                                        if (qty < store.operations.available(p.id)) Green
                                        else Muted,
                                )
                            }
                        }
                    } else if (store.operations.available(p.id) > 0) {
                        IconButton(
                            onClick = { store.add(p.id) },
                            enabled = canSell && !blocked,
                            modifier =
                                Modifier.background(Mint, RoundedCornerShape(12.dp)),
                        ) {
                            AppIcon(
                                Icons.Outlined.Add,
                                "Add ${p.name}",
                                Modifier.size(19.dp),
                                tint = Ink,
                            )
                        }
                    } else
                        AppText(
                            "Sold out",
                            fontSize = 10.sp,
                            color = Coral,
                            fontWeight = FontWeight.SemiBold,
                        )
                }
                HorizontalDivider(color = Line, modifier = Modifier.padding(top = 7.dp))
            }
        }
        Column(Modifier.fillMaxWidth().padding(vertical = 16.dp).navigationBarsPadding()) {
            Row(
                Modifier.fillMaxWidth().padding(bottom = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AppIcon(Icons.Outlined.ShoppingBag, null, Modifier.size(21.dp), tint = Ink)
                AppText(
                    "${store.itemCount} ${if(store.itemCount==1)"item" else "items"} in basket",
                    fontSize = 12.sp,
                    color = Muted,
                    modifier = Modifier.weight(1f).padding(start = 9.dp),
                )
                if (quote == null || total != null)
                    AppText(minorMoney(total ?: 0L), style = MaterialTheme.typography.titleLarge)
            }
            if (!canSell) AppText("Ask an owner, manager, or cashier to record this sale.", color = Muted)
            quote?.exceptionOrNull()?.let {
                AppText(it.message ?: "Review the basket to calculate its total.", color = Coral)
            }
            PrimaryButton(
                if (store.real) "Review sale" else "Pay with M-Pesa →",
                { openPayment("M-Pesa") },
                enabled = readyToRecord,
                tone = Green,
            )
            if (!store.real) Row(
                Modifier.fillMaxWidth().padding(top = 10.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                listOf("Cash", "Card", "More").forEach { m ->
                    Row(
                        Modifier.background(Mint, RoundedCornerShape(9.dp))
                            .clickable(enabled = readyToRecord) { openPayment(if (m == "More") "M-Pesa" else m) }
                            .padding(horizontal = 18.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AppIcon(
                            if (m == "Cash") Icons.Outlined.Payments
                            else if (m == "Card") Icons.Outlined.CreditCard
                            else Icons.Outlined.MoreHoriz,
                            null,
                            Modifier.size(15.dp),
                        )
                        AppText(m, fontSize = 11.sp, modifier = Modifier.padding(start = 5.dp))
                    }
                }
            }
        }
    }

    if (payment)
        ModalBottomSheet(
            onDismissRequest = { if (backend?.busy != true) payment = false },
            containerColor = Canvas,
        ) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                val error = paymentError.ifBlank { if (paymentAttempted) backend?.error.orEmpty() else "" }
                if (error.isNotBlank()) AppText(error, color = Coral, fontSize = 12.sp)
                if (backend?.hasPending == true && backend.busy.not()) {
                    AppText("A save is unconfirmed. Close this sheet and use Retry before recording another payment.", color = Coral)
                }
                Eyebrow("Payment")
                AppText("Complete your sale", style = MaterialTheme.typography.headlineMedium)
                SurfaceCard {
                    quote?.getOrNull()?.records("lines").orEmpty().forEach { line ->
                            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                                AppText(
                                    "${line.optInt("quantity")} × ${line.optString("name").substringBefore(" ·")}",
                                    fontSize = 12.sp,
                                    modifier = Modifier.weight(1f),
                                )
                                AppText(
                                    minorMoney(line.optLong("net")),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    HorizontalDivider(Modifier.padding(vertical = 13.dp), color = Line)
                    Row(Modifier.fillMaxWidth()) {
                        AppText(
                            "Total to collect",
                            fontSize = 13.sp,
                            modifier = Modifier.weight(1f),
                        )
                        AppText(total?.let { minorMoney(it) } ?: "Review basket", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold)
                    }
                }
                listOf("M-Pesa", "Cash", "Card", "Bank transfer").forEach { choice ->
                    Row(
                        Modifier.fillMaxWidth().selectable(
                            selected = method == choice,
                            enabled = !blocked,
                            onClick = { method = choice },
                            role = Role.RadioButton,
                        ),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = method == choice, onClick = null)
                        AppText(choice, modifier = Modifier.padding(start = 8.dp))
                    }
                }
                AppText(
                    "Record a payment you have received. No payment request is sent; the confirmed sale updates shared stock.",
                    fontSize = 11.sp,
                    color = Muted,
                )
                PrimaryButton(
                    "Record received payment",
                    {
                        paymentAttempted = true
                        paymentError = ""
                        if (store.real) {
                            backend?.perform("checkout", mapOf("method" to method)) {
                                receipt = store.sales.firstOrNull { it.id == store.operations.lastId }
                                payment = false
                            }
                        } else {
                            receipt = store.checkout(method)
                            if (receipt != null) payment = false
                            else paymentError = "Review the basket and current stock before recording the sale."
                        }
                    },
                    enabled = readyToRecord,
                    icon = Icons.Outlined.Check,
                )
            }
        }
    receipt?.let { sale ->
        AlertDialog(
            onDismissRequest = {
                receipt = null
                onComplete()
            },
            containerColor = Canvas,
            icon = {
                AppIcon(Icons.Outlined.CheckCircle, null, Modifier.size(56.dp), tint = Green)
            },
            title = { AppText("Sale complete", fontWeight = FontWeight.Bold) },
            text = {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    AppText(
                        minorMoney(sale.amountMinor),
                        fontFamily = AppFont,
                        style = MaterialTheme.typography.headlineMedium,
                    )
                    AppText(
                        "${if (store.real) "Receipt" else "Demo receipt"} #${sale.id}\n${sale.items} items · ${sale.method}\nYour stock has been updated.",
                        fontSize = 13.sp,
                        color = Muted,
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        receipt = null
                        onComplete()
                    }
                ) {
                    AppText("View sales")
                }
            },
            dismissButton = { TextButton(onClick = { receipt = null }) { AppText("Another sale") } },
        )
    }
}

@Composable
fun SalesScreen(store: DemoStore, navigate: (Screen) -> Unit) {
    var filter by rememberSaveable { mutableStateOf("All sales") }
    var period by rememberSaveable { mutableStateOf("Today") }
    var selected by remember { mutableStateOf<Sale?>(null) }
    val branch = store.operations.branch
    val receiptsById = store.operations.state.records("receipts").associateBy { it.optInt("id") }
    val branchSales = store.sales.filter { sale ->
        (receiptsById[sale.id]?.optString("branch", sale.branch) ?: sale.branch) == branch
    }
    val todayReport = if (store.real) store.report() else null
    val todayIds = todayReport?.receipts?.map { it.optInt("id") }?.toSet()
    val sales = branchSales.filter { sale ->
        (!store.real || period == "All time" || todayIds?.contains(sale.id) == true) &&
            (filter == "All sales" || sale.method.contains(filter) ||
                (filter == "Bank transfer" && sale.method.split(" + ").contains("Bank")))
    }
    val canSell = !store.real || store.backend?.role in listOf("Owner", "Manager", "Cashier")
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, top = 18.dp, end = 18.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { PageTitle("Sales", store.operations.branchName) }
        item {
            SurfaceCard(color = Forest) {
                Eyebrow(if (store.real) "Net sales today" else "Demo sales", Color.White)
                AppText(
                    minorMoney(todayReport?.sales ?: store.branchSalesMinor),
                    fontFamily = AppFont,
                    style = MaterialTheme.typography.headlineLarge,
                    color = Spring,
                    modifier = Modifier.padding(top = 4.dp),
                )
                AppText(
                    "${todayReport?.receipts?.size ?: branchSales.size} sales",
                    fontSize = 12.sp,
                    color = Color(0xFFD0E7D9),
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
        }
        if (canSell) item {
            PrimaryButton("Make a new sale", { navigate(Screen.NEW_SALE) }, icon = Icons.Outlined.Add)
        }
        if (store.real) item {
            FilterPills(listOf("Today", "All time"), period, { period = it })
        }
        item {
            FilterPills(listOf("All sales", "M-Pesa", "Cash", "Card", "Bank transfer"), filter, { filter = it })
        }
        if (sales.isEmpty()) item {
                EmptyState(
                    "No matching sales",
                    "Completed sales appear here. Try a different payment method or period.",
                    Icons.AutoMirrored.Outlined.ReceiptLong,
                )
        }
        items(sales, key = { it.id }) { sale ->
                SurfaceCard(Modifier.clickable { selected = sale }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconTile(Icons.AutoMirrored.Outlined.ReceiptLong)
                        Column(Modifier.weight(1f).padding(start = 13.dp)) {
                            AppText(sale.customer, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            AppText(
                                "#${sale.id} · ${sale.items} ${if(sale.items==1)"item" else "items"} · ${sale.method}",
                                fontSize = 10.sp,
                                color = Muted,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                        }
                        AppText(
                            minorMoney(sale.amountMinor),
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
        }
    }
    selected?.let { sale ->
        AlertDialog(
            onDismissRequest = { selected = null },
            title = { AppText("Receipt #${sale.id}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppText("${sale.customer}\n${sale.items} items · ${sale.method}\n${minorMoney(sale.amountMinor)}")
                    if (!store.real) AppText("Sample transaction in your demo store.")
                    receiptsById[sale.id]?.records("payments").orEmpty().forEach { payment ->
                        val reference = payment.optString("reference")
                        if (reference.isNotBlank()) {
                            AppText("${payment.optString("method")} reference: $reference")
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { selected = null }) { AppText("Done") } },
        )
    }
}
