@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.biashara.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.biashara.app.data.*

@Composable
fun InventoryScreen(store: DemoStore, initialQuery: String = "") {
    var query by rememberSaveable(initialQuery) { mutableStateOf(initialQuery) }
    var filter by rememberSaveable { mutableStateOf("All stock") }
    var adding by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<Int?>(null) }
    var quantity by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var cost by remember { mutableStateOf("") }
    var opening by remember { mutableStateOf("") }
    val backend = store.backend
    val canManage = !store.real || backend?.role in listOf("Owner", "Manager")
    val blocked = backend?.busy == true || backend?.hasPending == true
    val reorderLevels = if (store.real) {
        store.liveState.records("products").associate { it.optInt("id") to it.optInt("reorder", 10) }
    } else emptyMap()
    fun lowStock(product: Product) = product.stock > 0 && product.stock <= (reorderLevels[product.id] ?: 9)
    val salePrice = if (store.real) runCatching { parseMinor(price) }.getOrNull()
        else price.toIntOrNull()?.times(100L)
    val costPrice = runCatching { parseMinor(cost.ifBlank { "0" }) }.getOrNull()
    val openingQuantity = opening.ifBlank { "0" }.toIntOrNull()
    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp).padding(top = 12.dp)) {
        PageTitle("Inventory", store.operations.branchName)
        Spacer(Modifier.height(18.dp))
        SearchBox(query, { query = it }, "Search name, SKU or barcode")
        Spacer(Modifier.height(14.dp))
        FilterPills(listOf("All stock", "Low stock", "Out of stock"), filter, { filter = it })
        Spacer(Modifier.height(12.dp))
        val term = query.trim()
        val products =
            store.products.filter {
                (it.name.contains(term, true) || it.sku.contains(term, true) || it.barcode.contains(term)) &&
                    when (filter) {
                        "Low stock" -> lowStock(it)
                        "Out of stock" -> it.stock == 0
                        else -> true
                    }
            }
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 12.dp)) {
            if (products.isEmpty())
                item {
                    EmptyState(
                        if (store.products.isEmpty()) "No products yet" else "No matching products",
                        if (store.products.isEmpty() && canManage) "Add a product to start tracking stock."
                        else if (store.products.isEmpty()) "Products added by your team will appear here."
                        else "Try another filter or search.",
                    )
                }
            items(products, key = { it.id }) { p ->
                Row(
                    Modifier.fillMaxWidth()
                        .clickable {
                            selected = p.id
                            quantity = if (store.real) "" else "12"
                        }
                        .padding(vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ProductArt(p.art)
                    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                        AppText(p.name, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        AppText(
                            if (lowStock(p)) "${p.stock} in stock · ${tr("Low stock")}" else "${p.stock} in stock",
                            fontSize = 12.sp,
                            color = when {
                                p.stock == 0 -> Coral
                                lowStock(p) -> Amber
                                else -> Green
                            },
                            modifier = Modifier.padding(top = 4.dp),
                        )
                    }
                    AppText(minorMoney(p.priceMinor), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    AppIcon(Icons.Outlined.ChevronRight, null, Modifier.size(18.dp), tint = Muted)
                }
                HorizontalDivider(color = Line)
            }
        }
        if (canManage) PrimaryButton(
            "Add Product",
            { adding = true },
            enabled = !blocked,
            icon = Icons.Outlined.Add,
            tone = Green,
            modifier = Modifier.padding(vertical = 14.dp),
        )
    }
    selected?.let { id ->
        store.products
            .firstOrNull { it.id == id }
            ?.let { p ->
                ModalBottomSheet(
                    onDismissRequest = { if (backend?.busy != true) selected = null },
                    containerColor = Canvas,
                ) {
                    Column(
                        Modifier.imePadding().verticalScroll(rememberScrollState())
                            .padding(horizontal = 24.dp).padding(bottom = 32.dp),
                        verticalArrangement = Arrangement.spacedBy(18.dp),
                    ) {
                        ProductArt(
                            p.art,
                            Modifier.align(Alignment.CenterHorizontally).size(100.dp, 115.dp),
                        )
                        AppText(p.name, style = MaterialTheme.typography.headlineMedium)
                        AppText(
                            "${p.detail}\n${minorMoney(p.priceMinor)} per unit · ${p.stock} currently in stock",
                            fontSize = 13.sp,
                            color = Muted,
                        )
                        if (canManage && p.components.isEmpty()) {
                            backend?.error?.takeIf { it.isNotBlank() }?.let { AppText(it, color = Coral) }
                            OutlinedTextField(
                            quantity,
                            { quantity = it.filter(Char::isDigit).take(5) },
                            label = { AppText("Quantity to add") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp),
                            singleLine = true,
                        )
                            PrimaryButton(
                            "Add to stock",
                            {
                                if(store.real)store.backend?.perform("batch",mapOf("product" to id.toString(),"quantity" to quantity,"code" to "RESTOCK-$id","expires" to "2099-12-31")){selected=null}
                                else {store.restock(id, quantity.toIntOrNull() ?: 0);selected=null}
                            },
                            enabled = !blocked && (quantity.toIntOrNull() ?: 0) > 0,
                            icon = Icons.Outlined.Add,
                        )
                        } else if (p.components.isNotEmpty()) {
                            AppText("Receive its individual components to increase bundle stock.", fontSize = 12.sp, color = Muted)
                        }
                    }
                }
            }
    }
    if (adding && canManage)
        ModalBottomSheet(
            onDismissRequest = { if (backend?.busy != true) adding = false },
            containerColor = Canvas,
        ) {
            Column(
                Modifier.imePadding().verticalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp).padding(bottom = 32.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                AppText("Add product", style = MaterialTheme.typography.headlineMedium)
                backend?.error?.takeIf { it.isNotBlank() }?.let { AppText(it, color = Coral) }
                OutlinedTextField(
                    name,
                    { name = it.take(60) },
                    label = { AppText("Product name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                )
                OutlinedTextField(
                    price,
                    { price = if (store.real) it.take(12) else it.filter(Char::isDigit).take(6) },
                    label = { AppText("Selling price (KES)") },
                    keyboardOptions = KeyboardOptions(keyboardType = if (store.real) KeyboardType.Decimal else KeyboardType.Number),
                    isError = price.isNotBlank() && (salePrice == null || salePrice <= 0),
                    supportingText = if (price.isNotBlank() && (salePrice == null || salePrice <= 0))
                        ({ AppText("Enter a positive price${if (store.real) " with up to two decimal places" else ""}.") }) else null,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                )
                if (store.real) OutlinedTextField(
                    cost,
                    { cost = it.take(12) },
                    label = { AppText("Cost price (KES, optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    isError = costPrice == null,
                    supportingText = if (costPrice == null)
                        ({ AppText("Enter a non-negative cost with up to two decimal places.") }) else null,
                )
                OutlinedTextField(
                    opening,
                    { opening = it.filter(Char::isDigit).take(5) },
                    label = { AppText("Opening quantity (optional)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                )
                PrimaryButton(
                    "Add product",
                    {
                        val enteredPrice = salePrice ?: return@PrimaryButton
                        val stock = openingQuantity ?: return@PrimaryButton
                        fun done() {
                            name = ""
                            price = ""
                            cost = ""
                            opening = ""
                            adding = false
                        }
                        if (store.real) {
                            val enteredCost = costPrice ?: return@PrimaryButton
                            backend?.action {
                                backend.command(json("type" to "addProduct", "product" to json(
                                    "name" to name.trim(), "size" to "", "sku" to "SKU-${System.currentTimeMillis()}",
                                    "category" to "General", "price" to enteredPrice / 100.0,
                                    "cost" to enteredCost / 100.0, "stock" to stock, "reorder" to 10, "art" to 7,
                                )))
                                done()
                            }
                        } else {
                            store.addProduct(name, (enteredPrice / 100).toInt(), stock)
                            done()
                        }
                    },
                    enabled =
                        !blocked && name.isNotBlank() && (salePrice ?: 0) > 0 && costPrice != null && openingQuantity != null,
                    icon = Icons.Outlined.Check,
                )
            }
        }
}
