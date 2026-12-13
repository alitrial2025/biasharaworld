package com.biashara.app

import android.app.Application
import android.content.Intent
import androidx.lifecycle.ViewModelProvider
import com.biashara.app.data.LiveBackend
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.Role
import androidx.core.view.WindowCompat
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.biashara.app.data.DemoStore
import com.biashara.app.data.objectAt
import com.biashara.app.ui.*

class ShopViewModel(application: Application) : AndroidViewModel(application) {
    private val ephemeral=System.getProperty("biashara.demo.ephemeral")=="true"
    val store = DemoStore(real=!ephemeral)
    val backend:LiveBackend? = if(ephemeral)null else LiveBackend(application,viewModelScope,store)
    init {store.backend=backend;backend?.start()}

}

class MainActivity : ComponentActivity() {
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        receiveAccountLink(intent)
    }

    private fun receiveAccountLink(intent: Intent) {
        if (intent.action != Intent.ACTION_VIEW) return
        val uri = intent.data ?: return
        ViewModelProvider(this)[ShopViewModel::class.java].backend?.handleLink(uri)
        setIntent(Intent(intent).setData(null))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) intent?.let(::receiveAccountLink)
        setContent {
            val model: ShopViewModel = viewModel()
            BiasharaTheme(model.store.operations.state.objectAt("preferences")) {
                val lightBackground = MaterialTheme.colorScheme.background.luminance() > 0.5f
                SideEffect {
                    WindowCompat.getInsetsController(window, window.decorView).apply {
                        isAppearanceLightStatusBars = lightBackground
                        isAppearanceLightNavigationBars = lightBackground
                    }
                }
                val backend=model.backend
                when {
                    backend!=null&&!backend.ready->Box(Modifier.fillMaxSize(),contentAlignment=Alignment.Center){CircularProgressIndicator(color=Green)}
                    backend != null && (!backend.authenticated || !backend.workspaceLoaded || !backend.hasBusiness || backend.recovery) -> AccountScreen(backend)
                    else->BiasharaApp(model)
                }
            }
        }
    }
}

private fun routeScreen(route: String): Screen =
    Screen.entries.firstOrNull { it.name == route.substringBefore('/') } ?: Screen.HOME

@Composable
fun BiasharaApp(model: ShopViewModel = viewModel()) {
    val store = model.store
    val online = rememberDeviceOnline()
    val catalog = rememberIndustryCatalog()
    val industry = catalog.industry(store.liveState.optJSONObject("profile")?.optString("type").orEmpty(), model.backend?.siteKind)
    val role = model.backend?.role.orEmpty()
    var industryModule by rememberSaveable { mutableStateOf("") }
    var industryAttention by rememberSaveable { mutableStateOf(false) }
    var bookingsToday by rememberSaveable { mutableStateOf(false) }
    var routes by rememberSaveable { mutableStateOf<List<String>>(listOf(Screen.HOME.name)) }
    var industrySector by rememberSaveable(store.backend?.slug) { mutableStateOf("transport") }
    var supplier by rememberSaveable { mutableIntStateOf(0) }
    val supplierCart = store.supplierCart
    val activeRoute = routes.last()
    val screen = routeScreen(activeRoute)
    fun navigateRoute(target: String) {
        routes =
            when {
                routeScreen(target) in listOf(Screen.HOME, Screen.SALES, Screen.STOCK, Screen.MORE, Screen.SEARCH, Screen.SHOPS) ->
                    arrayListOf(target)
                target in routes -> ArrayList(routes.take(routes.indexOf(target) + 1))
                else -> ArrayList(routes + target)
            }
    }
    val navigate: (Screen) -> Unit = { target -> navigateRoute(target.name) }
    val back: () -> Unit = {
        routes =
            if (routes.size > 1) ArrayList(routes.dropLast(1)) else arrayListOf(Screen.HOME.name)
    }
    BackHandler(screen != Screen.HOME, onBack = back)
    val focused = screen in listOf(Screen.NEW_SALE, Screen.ASSISTANT, Screen.SETUP, Screen.SHOP_SETUP)
    val openTool: (String) -> Unit = { target ->
        if (target == "checkout") navigate(Screen.NEW_SALE)
        else if (target in listOf("online-shop", "website") && store.real) navigate(Screen.SHOP_SETUP)
        else navigateRoute(Screen.FEATURE.name + "/" + target)
    }
    val openWorkspace: (String, String) -> Unit = { slug, module ->
        val destination = when (slug) {
            "industries" -> Screen.SECTOR_WORK
            "industry", "industry/attention" -> Screen.INDUSTRY
            "sales" -> Screen.SALES
            "sales/new" -> Screen.NEW_SALE
            "inventory" -> Screen.STOCK
            "customers" -> Screen.CUSTOMERS
            "suppliers" -> Screen.SUPPLIERS
            "supplier-network" -> Screen.SUPPLIER_NETWORK
            "expenses" -> Screen.EXPENSES
            "reports" -> Screen.REPORTS
            "team" -> Screen.TEAM
            "settings" -> Screen.PROFILE
            "verification" -> Screen.VERIFICATION
            "company-verification" -> Screen.COMPANY_VERIFICATION
            "payments" -> Screen.PAYMENT_SETTINGS
            "subscription" -> Screen.SUBSCRIPTION
            "payment-activity" -> Screen.PAYMENT_ACTIVITY
            "settlements" -> Screen.SETTLEMENT_RECONCILIATION
            "imports" -> Screen.BUSINESS_IMPORT
            "financial-overview" -> Screen.FINANCIAL_OVERVIEW
            "bookings", "bookings/today" -> Screen.SERVICE_BOOKINGS
            "customer-access" -> Screen.CUSTOMER_ACCESS
            "customer-service" -> Screen.CUSTOMER_SERVICE
            "assistant" -> Screen.ASSISTANT
            "financing" -> Screen.FINANCE
            else -> null
        }
        if (destination == Screen.INDUSTRY) {
            industryModule = module
            industryAttention = slug == "industry/attention"
        }
        if (destination == Screen.SERVICE_BOOKINGS) bookingsToday = slug == "bookings/today"
        when {
            destination == null -> openTool(slug)
            module.isNotBlank() && destination in listOf(Screen.STOCK, Screen.CUSTOMERS) ->
                navigateRoute(destination.name + "/" + android.net.Uri.encode(module))
            else -> navigate(destination)
        }
    }
    Box(Modifier.fillMaxSize().background(Canvas), contentAlignment = Alignment.TopCenter) {
        Scaffold(
            modifier = Modifier.widthIn(max = 600.dp).fillMaxSize(),
            containerColor = Canvas,
            contentWindowInsets =
                WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal),
            bottomBar = { if (!focused) BottomBar(screen, navigate, store.real, industry.siteKind, role) },
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
                val backend=model.backend
                if(backend!=null){
                    Row(Modifier.fillMaxWidth().background(if(backend.error.isBlank())Mint else RoseMist).padding(8.dp),verticalAlignment=Alignment.CenterVertically){
                        AppText(if(backend.busy)"Saving to your business…" else backend.error.ifBlank{backend.notice.ifBlank{"Connected · ${backend.role}"}},modifier=Modifier.weight(1f),fontSize=11.sp,color=Ink)
                        TextButton(onClick={if(backend.hasPending)backend.retry()else backend.action{backend.load()}}){AppText(if(backend.hasPending)"Retry" else "Refresh",fontSize=11.sp)}
                    }
                }
                val status = store.operations.state.objectAt("sync").optString("mode")
                if (
                    store.operations.storageWarning.isNotBlank() ||
                        (!store.real && status != "Local only") ||
                        !online
                ) {
                    Row(
                        Modifier.fillMaxWidth()
                            .background(Sand)
                            .clickable { openTool("sync") }
                            .padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        AppText(
                            if (store.operations.storageWarning.isNotBlank())
                                store.operations.storageWarning
                            else
                                (if (!online) tr("Device reports offline") else tr(status)) +
                                    " · " +
                                    tr(if(store.real)"Reconnect before saving." else "Changes stay on this device. No server sync."),
                            modifier = Modifier.weight(1f),
                            fontSize = 11.sp,
                            color = Ink,
                        )
                    }
                }
                Box(Modifier.weight(1f)) {
                    Crossfade(
                        targetState = activeRoute,
                        animationSpec = tween(180),
                        label = "Screen transition",
                    ) { route ->
                        when (routeScreen(route)) {
                            Screen.HOME -> if (store.real) {
                                LiveIndustryHome(store, catalog, industry, role, openWorkspace)
                            } else DashboardScreen(store, navigate, { openTool("branches") })
                            Screen.SHOPS -> model.backend?.let { backend ->
                                ShopsScreen(
                                    load = backend::browseShops,
                                    manage = if (role == "Owner") ({ navigate(Screen.SHOP_SETUP) }) else null,
                                )
                            }
                            Screen.SEARCH -> WorkspaceSearchScreen(store, catalog, industry, role, openWorkspace)
                            Screen.INDUSTRY -> model.backend?.let { backend ->
                                key(industry.id, role, industryModule, industryAttention) {
                                    LiveIndustryRecordsScreen(backend, industry, role, industryModule, industryAttention,
                                        catalog.dailyActions(industry, role).orEmpty(), back, { navigate(Screen.CUSTOMER_ACCESS) })
                                }
                            }
                            Screen.TEAM -> LiveTeamScreen(store, back)
                            Screen.SALES -> SalesScreen(store, navigate)
                            Screen.NEW_SALE ->
                                NewSaleScreen(store, back, { navigate(Screen.SALES) }, openTool)
                            Screen.STOCK -> InventoryScreen(store, android.net.Uri.decode(route.substringAfter('/', "")))
                            Screen.MORE -> if (store.real) {
                                LiveWorkspaceMore(store, role, industry, openWorkspace)
                            } else MoreScreen(store, navigate)
                            Screen.CUSTOMERS -> CustomersScreen(store, back, android.net.Uri.decode(route.substringAfter('/', "")))
                            Screen.SUPPLIERS ->
                                if(store.real) LiveSuppliersScreen(store, back, { openTool("orders") }, { navigate(Screen.SUPPLIER_NETWORK) }) else SuppliersScreen(store, back) { i ->
                                    supplier = i
                                    supplierCart.clear()
                                    navigate(Screen.SUPPLIER)
                                }
                            Screen.SUPPLIER_NETWORK -> LiveSupplierNetworkScreen(store, back)
                            Screen.SUPPLIER ->
                                SupplierDetailScreen(
                                    store.suppliers[supplier],
                                    store,
                                    supplierCart,
                                    { id, delta ->
                                        val v = (supplierCart[id] ?: 0) + delta
                                        if (v <= 0) supplierCart.remove(id)
                                        else supplierCart[id] = v
                                    },
                                    back,
                                    { navigate(Screen.ORDER) },
                                )
                            Screen.ORDER ->
                                OrderScreen(
                                    store.suppliers[supplier],
                                    store,
                                    supplierCart,
                                    back,
                                    {
                                        supplierCart.clear()
                                        navigate(Screen.SUPPLIERS)
                                    },
                                )
                            Screen.REPORTS -> if (store.real) {
                                LiveReportsScreen(store, back, onExpenses = { navigate(Screen.EXPENSES) }, onPayments = { navigate(Screen.PAYMENT_ACTIVITY) },
                                    onFinance = { navigate(Screen.FINANCIAL_OVERVIEW) })
                            } else ReportsScreen(store, back)
                            Screen.EXPENSES -> LiveExpensesScreen(store, back)
                            Screen.VERIFICATION -> LiveVerificationScreen(store, back, open = openWorkspace, siteKind = industry.siteKind)
                            Screen.COMPANY_VERIFICATION -> LiveVerificationScreen(store, back, company = true, open = openWorkspace, siteKind = industry.siteKind)
                            Screen.PAYMENT_SETTINGS -> LivePaymentSettingsScreen(store, back) { company ->
                                navigate(if (company) Screen.COMPANY_VERIFICATION else Screen.VERIFICATION)
                            }
                            Screen.SUBSCRIPTION -> LiveSubscriptionScreen(store, back)
                            Screen.PAYMENT_ACTIVITY -> LivePaymentActivityScreen(store, back) { navigate(Screen.SETTLEMENT_RECONCILIATION) }
                            Screen.SETTLEMENT_RECONCILIATION -> LiveSettlementReconciliationScreen(store, back)
                            Screen.BUSINESS_IMPORT -> LiveBusinessImportScreen(store, back)
                            Screen.SERVICE_BOOKINGS -> key(bookingsToday) {
                                val publicPage: (() -> Unit)? = if (industry.id == "services") ({ navigate(Screen.CUSTOMER_ACCESS) }) else null
                                LiveServiceBookingsScreen(store, back, bookingsToday, publicPage)
                            }
                            Screen.CUSTOMER_ACCESS -> LiveCustomerAccessScreen(store, industry.id, back) { company ->
                                navigate(if (company) Screen.COMPANY_VERIFICATION else Screen.VERIFICATION)
                            }
                            Screen.SHOP_SETUP -> LiveShopSetupScreen(store, back, industry.siteKind, verify = { company ->
                                navigate(if (company) Screen.COMPANY_VERIFICATION else Screen.VERIFICATION)
                            }) { openTool("deliveries") }
                            Screen.CUSTOMER_SERVICE -> LiveCustomerServiceScreen(store, back)
                            Screen.FINANCIAL_OVERVIEW -> LiveFinancialOverviewScreen(store, back) { navigate(Screen.SETTLEMENT_RECONCILIATION) }
                            Screen.ASSISTANT -> AssistantScreen(store, back, catalog.dailyActions(industry, role).orEmpty(), openWorkspace, industry.id, role)
                            Screen.FINANCE -> FinanceScreen(back)
                            Screen.PROFILE -> ProfileScreen(store, back)
                            Screen.SETUP -> SetupScreen(store) { navigate(Screen.HOME) }
                            Screen.TOOLS -> ToolsHubScreen(store, back, openTool) { navigate(Screen.SECTOR_WORK) }
                            Screen.SECTOR_WORK -> SectorWorkScreen(store, industrySector, { industrySector = it }, back) { shortcut ->
                                when (shortcut) {
                                    "expenses" -> navigate(Screen.EXPENSES)
                                    "financial-overview" -> navigate(Screen.FINANCIAL_OVERVIEW)
                                    "service-bookings" -> navigate(Screen.SERVICE_BOOKINGS)
                                    else -> openTool(shortcut)
                                }
                            }
                            Screen.FEATURE -> {
                                val tool = route.substringAfter('/', "scanner")
                                key(tool) { if (store.real && tool == "sync") LiveSyncScreen(store, back) else FeatureScreen(store, tool, back, openTool) }
                            }
                        }
                    }
                }
            }
        }
        if(model.backend?.busy==true)Box(Modifier.fillMaxSize().background(Canvas.copy(alpha=.5f)).clickable{},contentAlignment=Alignment.Center){CircularProgressIndicator(color=Green)}
    }
}

@Composable
private fun BottomBar(screen: Screen, navigate: (Screen) -> Unit, live: Boolean, siteKind: String, role: String) {
    val active =
        when (screen) {
            Screen.HOME -> Screen.HOME
            Screen.SALES -> Screen.SALES
            Screen.STOCK -> Screen.STOCK
            Screen.SEARCH -> Screen.SEARCH
            Screen.MORE -> Screen.MORE
            else -> if (live) screen else Screen.MORE
        }
    Column(Modifier.fillMaxWidth().background(Surface).navigationBarsPadding()) {
        HorizontalDivider(color = Line)
        Row(Modifier.fillMaxWidth().heightIn(min = 68.dp).selectableGroup(), verticalAlignment = Alignment.CenterVertically) {
            val tabs = if (live) listOfNotNull(
                Triple("Home", Icons.Outlined.Home, Screen.HOME),
                when {
                    siteKind == "shop" -> Triple("Shops", Icons.Outlined.Storefront, Screen.SHOPS)
                    role == "Owner" -> Triple("Website", Icons.Outlined.Language, Screen.SHOP_SETUP)
                    else -> null
                },
                Triple("Search", Icons.Outlined.Search, Screen.SEARCH),
                Triple("More", Icons.Outlined.MoreHoriz, Screen.MORE),
            ) else listOf(
                    Triple("Home", Icons.Outlined.Home, Screen.HOME),
                    Triple("Sales", Icons.Outlined.ShoppingBag, Screen.SALES),
                    Triple("New sale", Icons.Outlined.Add, Screen.NEW_SALE),
                    Triple("Stock", Icons.Outlined.Inventory2, Screen.STOCK),
                    Triple("More", Icons.Outlined.MoreHoriz, Screen.MORE),
                )
            tabs.forEach { (label, icon, target) ->
                Column(
                    Modifier.weight(1f).selectable(selected = target == active, role = Role.Tab) { navigate(target) }.padding(vertical = 5.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    if (target == Screen.NEW_SALE)
                        Box(
                            Modifier.size(48.dp).background(Spring, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            AppIcon(icon, label, Modifier.size(26.dp), tint = Forest)
                        }
                    else {
                        AppIcon(
                            icon,
                            null,
                            Modifier.size(23.dp),
                            tint = if (target == active) Green else Muted,
                        )
                        AppText(
                            label,
                            fontSize = 11.sp,
                            color = if (target == active) Green else Muted,
                            fontWeight =
                                if (target == active) FontWeight.SemiBold else FontWeight.Normal,
                        )
                    }
                }
            }
        }
    }
}
